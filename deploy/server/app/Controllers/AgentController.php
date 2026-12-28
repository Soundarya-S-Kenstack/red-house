<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Env;
use App\Core\Request;
use App\Core\Uploads;
use App\Helpers\Str;
use App\Repositories\AgentRepository;
use App\Repositories\AgentServiceAreaRepository;
use App\Repositories\UserRepository;
use App\Services\AuthService;
use App\Services\DirectoryAccess;
use App\Services\OtpService;
use App\Validators\Validator;

class AgentController
{
    private const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5MB
    private const ALLOWED_DOC_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    private const DOC_KEYS = ['idProof', 'addressProof', 'rera', 'gst'];
    private const DELETE_OTP_PURPOSE = 'account_delete';

    private AgentRepository $agents;
    private AgentServiceAreaRepository $serviceAreas;
    private UserRepository $users;
    private AuthService $auth;

    public function __construct()
    {
        $this->agents = new AgentRepository();
        $this->serviceAreas = new AgentServiceAreaRepository();
        $this->users = new UserRepository();
        $this->auth = new AuthService();
    }

    /** GET /api/agents — the partner directory, behind its password. */
    public function index(Request $request): array
    {
        (new DirectoryAccess())->assertAllowed($request);
        $limit = (int) ($request->query('limit') ?? 100);
        $rows = $this->agents->listWithUser($limit);
        return array_map([$this, 'mapRow'], $rows);
    }

    /** POST /api/agents/directory/unlock — body: { password }. */
    public function unlockDirectory(Request $request): array
    {
        return (new DirectoryAccess())->unlock((string) $request->input('password', ''), $request->ip());
    }

    public function show(Request $request): array
    {
        $id = (int) $request->param('id');
        $row = $this->agents->findWithUser($id);
        if (!$row) {
            throw new ApiException('Agent not found', 404);
        }
        // Public profile: KYC documents are only for the agent (/agents/me)
        // and admins, never for anyone who opens the profile.
        $agent = $this->mapWithAreas($row);
        unset($agent['documents']);
        return $agent;
    }

    /** GET /api/agents/me — the logged-in user's own agent profile (dashboard). */
    public function me(Request $request): array
    {
        $agent = $this->agents->findByUserId((int) $request->userId);
        if (!$agent) {
            throw new ApiException('You are not registered as an agent yet', 404);
        }
        return $this->mapWithAreas($this->agents->findWithUser((int) $agent['id']));
    }

    /**
     * Agent Registration — upgrades the current user's account to the
     * "agent" role and creates their agent profile. Re-issues tokens so the
     * new JWT carries role=agent immediately (no re-login required).
     */
    public function register(Request $request): void
    {
        $userId = (int) $request->userId;
        if ($userId <= 0) {
            throw new ApiException('You must be signed in to register as a channel partner', 401);
        }
        if ($this->agents->findByUserId($userId)) {
            throw new ApiException('This account is already registered as an agent', 409);
        }

        // Onboarding asks only for name, phone and district — an agency name is
        // optional and can be filled in later from Settings. Requiring it here
        // was turning a 30-second signup into a blocker.
        $data = (new Validator())->validate($request->all(), [
            'name' => 'max:120',
            'phone' => 'max:15',
            'agencyName' => 'max:150',
            'specialization' => 'in:Residential,Commercial,Plots',
        ]);
        // Stored as bare 10 digits like every other path: a raw "+91 98765 43210"
        // slipped past uq_users_phone as a second copy of the same number.
        $data = Validator::assertPhones($data, ['phone' => 'Mobile number']);

        // `uq_users_phone` is global, so a number another account holds can't be
        // claimed. Checked before anything is written (it used to run after the
        // profile insert), and 422 because the page treats 409 as "already a
        // partner" and would wave them through.
        if (!empty($data['phone'])) {
            $owner = $this->users->findByPhone($data['phone']);
            if ($owner && (int) $owner['id'] !== $userId) {
                throw new ApiException('That mobile number is already registered to another account. Sign in with that number instead.', 422);
            }
        }

        // Several towns / districts the partner serves; older bundles send a
        // single district + city instead. The first area doubles as the
        // profile's own district and town.
        $serviceAreas = $this->serviceAreas->normalize(
            is_array($request->input('serviceAreas')) ? $request->input('serviceAreas') : []
        );
        if (!$serviceAreas && !empty($request->input('district'))) {
            $district = $request->input('district');
            $serviceAreas = $this->serviceAreas->normalize([['district' => $district, 'city' => $request->input('city')]])
                ?: $this->serviceAreas->normalize([['district' => $district]]);
        }
        $districtId = $serviceAreas[0]['district_id'] ?? null;
        $cityId = $serviceAreas[0]['city_id'] ?? null;

        // Another partner already shown under this name. 422, not 409: the
        // register page reads 409 as "you're already a partner".
        $agencyName = trim((string) ($data['agencyName'] ?? ''));
        $shownName = $agencyName !== '' ? $agencyName
            : (trim((string) ($data['name'] ?? '')) ?: (string) ($this->users->find($userId)['name'] ?? ''));
        if ($this->agents->findByDisplayName($shownName)) {
            throw new ApiException('A Channel Partner named "' . $shownName . '" already exists. Please use a different business name.', 422);
        }

        $profile = [
            'agency_name' => $data['agencyName'] ?? null,
            'specialization' => $data['specialization'] ?? 'Residential',
            'bio' => $request->input('bio'),
            'district_id' => $districtId,
            'city_id' => $cityId,
        ];

        // A previously closed profile still holds this user's slot in
        // `uq_agents_user`, so re-registering has to revive that row rather
        // than insert a second one (which fails on the unique key).
        $existing = $this->agents->findAnyByUserId($userId);
        if ($existing) {
            $this->agents->update((int) $existing['id'], $profile + [
                'deleted_at' => null,
                'suspended' => 0,
            ]);
            $agentId = (int) $existing['id'];
        } else {
            $agentId = $this->agents->insert($profile + [
                'user_id' => $userId,
                'rating' => 0,
                'listings_count' => 0,
                'verified' => 0,
            ]);
        }
        $this->serviceAreas->replaceForAgent($agentId, $serviceAreas);

        // Onboarding doubles as the place a first-time partner supplies their
        // name and mobile, so persist those onto the account too.
        $userUpdate = ['role_id' => 2]; // role_id 2 = agent (see roles table)
        if (!empty($data['name'])) {
            $userUpdate['name'] = $data['name'];
        }
        if (!empty($data['phone'])) {
            $userUpdate['phone'] = $data['phone'];
        }
        $this->users->update($userId, $userUpdate);

        $tokens = $this->auth->reissueTokens($userId, $request->ip(), $request->userAgent());
        $this->setRefreshCookie($tokens['refresh_token'], $tokens['refresh_token_ttl']);

        \App\Core\Response::success([
            'agent' => $this->mapWithAreas($this->agents->findWithUser($agentId)),
            'user' => $tokens['user'],
            'access_token' => $tokens['access_token'],
            'expires_in' => $tokens['access_token_expires_in'],
        ], 'Agent profile created', 201);
    }

    /** PUT /api/agents/me — edit the logged-in agent's profile. */
    public function updateMe(Request $request): array
    {
        $agent = $this->agents->findByUserId((int) $request->userId);
        if (!$agent) {
            throw new ApiException('You are not registered as an agent', 404);
        }

        $updates = [];
        foreach (['agencyName' => 'agency_name', 'specialization' => 'specialization', 'bio' => 'bio'] as $key => $col) {
            if ($request->input($key) !== null) {
                $updates[$col] = $request->input($key);
            }
        }
        if (array_key_exists('agency_name', $updates)) {
            $agency = trim((string) $updates['agency_name']);
            $shownName = $agency !== '' ? $agency : (string) ($this->users->find((int) $request->userId)['name'] ?? '');
            if ($this->agents->findByDisplayName($shownName, (int) $agent['id'])) {
                throw new ApiException('A Channel Partner named "' . $shownName . '" already exists. Please use a different business name.', 422);
            }
        }
        if (!empty($updates)) {
            $this->agents->update((int) $agent['id'], $updates);
        }

        return $this->mapRow($this->agents->findWithUser((int) $agent['id']));
    }

    /** POST /api/agents/me/avatar — profile photo, stored on the user account. */
    public function avatar(Request $request): array
    {
        $userId = (int) $request->userId;
        if (!$this->agents->findByUserId($userId)) {
            throw new ApiException('You are not registered as an agent', 404);
        }

        $url = $this->storeFile($request, 'avatar', 'agents/avatars');
        $this->users->update($userId, ['avatar' => $url]);

        return ['url' => $url];
    }

    /** POST /api/agents/me/documents/{key} — a single KYC document upload. */
    public function uploadDocument(Request $request): array
    {
        $key = (string) $request->param('key');
        if (!in_array($key, self::DOC_KEYS, true)) {
            throw new ApiException('Unknown document type', 422);
        }

        $agent = $this->agents->findByUserId((int) $request->userId);
        if (!$agent) {
            throw new ApiException('You are not registered as an agent', 404);
        }

        $url = $this->storeFile($request, 'file', 'agents/documents');

        $documents = json_decode((string) ($agent['documents'] ?? ''), true) ?: [];
        $documents[$key] = ['url' => $url, 'status' => 'pending', 'uploadedAt' => date('c')];
        $this->agents->update((int) $agent['id'], ['documents' => json_encode($documents)]);

        return ['url' => $url];
    }

    /**
     * POST /api/agents/me/delete-otp — send the confirmation code for account
     * deletion to the account's own registered phone. The number is never taken
     * from the request body: an attacker holding a stolen access token must not
     * be able to redirect the code to a handset they control.
     */
    public function requestDeleteOtp(Request $request): array
    {
        $userId = (int) $request->userId;
        if (!$this->agents->findByUserId($userId)) {
            throw new ApiException('You are not registered as an agent', 404);
        }

        $user = $this->users->find($userId);
        $phone = trim((string) ($user['phone'] ?? ''));
        if ($phone === '') {
            throw new ApiException('Add a mobile number to your account before deleting it', 422);
        }

        $result = (new OtpService())->request($phone, self::DELETE_OTP_PURPOSE, 'sms');

        return [
            'sent' => true,
            'expiresIn' => $result['expires_in'] ?? null,
            // Masked so the UI can say where the code went without exposing the
            // full number to anyone who got hold of the session.
            'phoneHint' => substr($phone, 0, 2) . str_repeat('•', max(0, strlen($phone) - 4)) . substr($phone, -2),
        ];
    }

    /**
     * DELETE /api/agents/me — permanently closes the channel-partner account
     * after verifying the OTP sent to the registered phone. Both the agent
     * profile and the underlying user are soft-deleted, and every refresh token
     * is revoked so no other device keeps a live session.
     */
    public function deleteMe(Request $request): void
    {
        $userId = (int) $request->userId;
        $agent = $this->agents->findByUserId($userId);
        if (!$agent) {
            throw new ApiException('You are not registered as an agent', 404);
        }

        $data = (new Validator())->validate($request->all(), [
            'code' => 'required',
        ]);

        $user = $this->users->find($userId);
        $phone = trim((string) ($user['phone'] ?? ''));
        if ($phone === '') {
            throw new ApiException('Add a mobile number to your account before deleting it', 422);
        }

        // Throws on a wrong/expired/used code, so reaching the next line means
        // the holder of the registered handset approved this deletion.
        (new OtpService())->verify($phone, (string) $data['code'], self::DELETE_OTP_PURPOSE);

        $this->agents->delete((int) $agent['id']);

        // The unique keys on email/phone would block the person from ever
        // signing up again while the soft-deleted row still holds their
        // number, so release the identifiers as part of closing the account.
        $this->users->update($userId, [
            'status' => 'suspended',
            'email' => null,
            'phone' => null,
            'deleted_at' => date('Y-m-d H:i:s'),
        ]);

        $this->auth->logoutAllDevices($userId);
        $this->clearRefreshCookie();

        \App\Core\Logger::auth("Agent account deleted user_id={$userId} agent_id={$agent['id']}");

        \App\Core\Response::success(['deleted' => true], 'Your account has been deleted');
    }

    /** Validates and stores an uploaded image/PDF, returning its public URL. */
    private function storeFile(Request $request, string $field, string $folder): string
    {
        $files = $request->files();
        if (empty($files[$field]) || ($files[$field]['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new ApiException('No file uploaded', 422);
        }

        $file = $files[$field];
        if ($file['size'] > self::MAX_DOC_BYTES) {
            throw new ApiException('File exceeds the ' . round(self::MAX_DOC_BYTES / 1024 / 1024) . 'MB limit', 422);
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']);
        if (!in_array($mime, self::ALLOWED_DOC_MIME, true)) {
            // Same plain-language message as UploadController; the raw MIME
            // meant nothing to the partner uploading it.
            throw new ApiException("This file type isn't supported. Please upload a JPEG, PNG, WEBP or PDF.", 422);
        }

        $extMap = ['image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
        $ext = $extMap[$mime] ?? 'jpg';

        $dir = Uploads::dir($folder);
        if (!is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        $filename = date('Ymd') . '-' . Str::randomToken(8) . '.' . $ext;
        $destination = "$dir/$filename";

        if (!move_uploaded_file($file['tmp_name'], $destination)) {
            throw new ApiException('Failed to store uploaded file', 500);
        }

        return Uploads::url($folder, $filename);
    }

    private function setRefreshCookie(string $token, int $ttl): void
    {
        $secure = str_starts_with((string) Env::get('APP_URL', ''), 'https');
        setcookie('refresh_token', $token, [
            'expires' => time() + $ttl,
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax',
            'secure' => $secure,
        ]);
    }

    private function clearRefreshCookie(): void
    {
        setcookie('refresh_token', '', [
            'expires' => time() - 3600,
            'path' => '/',
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    /** A single partner's profile, with every service area (primary first). */
    private function mapWithAreas(array $row): array
    {
        return $this->mapRow($row) + ['serviceAreas' => $this->serviceAreas->listForAgent((int) $row['id'])];
    }

    private function mapRow(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            // Channel partners are businesses first — show the registered
            // agency/company name wherever a display name is needed, falling
            // back to the account holder's personal name only if no agency
            // name was set. `contactName` keeps the raw personal name
            // available for anything that specifically needs the individual.
            'name' => $row['agency_name'] ?: $row['name'],
            'contactName' => $row['name'],
            'agency' => $row['agency_name'],
            'city' => $row['city_name'] ?? null,
            'district' => $row['district_name'] ?? null,
            'specialization' => $row['specialization'],
            'listings' => (int) $row['listings_count'],
            'rating' => (float) $row['rating'],
            'phone' => $row['phone'],
            'email' => $row['email'],
            'avatar' => $row['avatar'],
            'bio' => $row['bio'],
            'verified' => (bool) $row['verified'],
            'documents' => isset($row['documents']) ? (json_decode((string) $row['documents'], true) ?: []) : [],
        ];
    }
}
