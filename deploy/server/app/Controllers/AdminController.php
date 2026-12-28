<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Request;
use App\Services\AdminService;
use App\Services\BulkyWatzupClient;
use App\Services\DirectoryAccess;
use App\Services\WhatsAppService;
use App\Validators\Validator;

/**
 * Super Admin panel API. All routes are gated by AuthMiddleware::required()
 * plus PermissionMiddleware (see routes/api.php) — the fine-grained permission
 * required is noted per method.
 */
class AdminController
{
    private AdminService $service;

    public function __construct()
    {
        $this->service = new AdminService();
    }

    /** GET /api/admin/dashboard — analytics.view */
    public function dashboard(Request $request): array
    {
        return $this->service->dashboard();
    }

    /** GET /api/admin/listings?kind=&listingType=&status=&page=&limit= — listings.view */
    public function listings(Request $request): array
    {
        $q = $request->allQuery();
        return $this->service->listings(
            $q['kind'] ?? null,
            $q['status'] ?? null,
            max(1, (int) ($q['page'] ?? 1)),
            (int) ($q['limit'] ?? 20),
            $q['listingType'] ?? null
        );
    }

    /** POST /api/admin/listings/{kind}/{id}/approve — listings.approve */
    public function approve(Request $request): array
    {
        return $this->service->approve(
            (string) $request->param('kind'),
            (int) $request->param('id'),
            (int) $request->userId,
            $request->ip()
        );
    }

    /** POST /api/admin/listings/{kind}/{id}/reject — listings.approve */
    public function reject(Request $request): array
    {
        $reason = $request->input('reason');
        return $this->service->reject(
            (string) $request->param('kind'),
            (int) $request->param('id'),
            is_string($reason) ? mb_substr($reason, 0, 255) : null,
            (int) $request->userId,
            $request->ip()
        );
    }

    /** POST /api/admin/listings/{kind}/{id}/feature — listings.feature */
    public function feature(Request $request): array
    {
        $featured = filter_var($request->input('featured', true), FILTER_VALIDATE_BOOLEAN);
        return $this->service->setFeatured(
            (string) $request->param('kind'),
            (int) $request->param('id'),
            $featured,
            (int) $request->userId,
            $request->ip()
        );
    }

    /** DELETE /api/admin/listings/{kind}/{id} — listings.delete */
    public function deleteListing(Request $request): array
    {
        return $this->service->deleteListing(
            (string) $request->param('kind'),
            (int) $request->param('id'),
            (int) $request->userId,
            $request->ip()
        );
    }

    /** GET /api/admin/users?search=&status=&page=&limit= — users.view */
    public function users(Request $request): array
    {
        $q = $request->allQuery();
        return $this->service->users(
            $q['search'] ?? null,
            $q['status'] ?? null,
            max(1, (int) ($q['page'] ?? 1)),
            (int) ($q['limit'] ?? 20)
        );
    }

    /** PUT /api/admin/users/{id}/status — users.manage */
    public function setUserStatus(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'status' => 'required|in:active,suspended',
        ]);
        return $this->service->setUserStatus(
            (int) $request->param('id'),
            $data['status'],
            (int) $request->userId,
            $request->ip()
        );
    }

    /** GET /api/admin/agents?search=&page=&limit= — agents.view */
    public function agents(Request $request): array
    {
        $q = $request->allQuery();
        return $this->service->agents(
            $q['search'] ?? null,
            max(1, (int) ($q['page'] ?? 1)),
            (int) ($q['limit'] ?? 20)
        );
    }

    /** PUT /api/admin/agents/{id}/flags — agents.manage */
    public function setAgentFlags(Request $request): array
    {
        $verified = $request->input('verified');
        $suspended = $request->input('suspended');
        return $this->service->setAgentFlags(
            (int) $request->param('id'),
            $verified === null ? null : filter_var($verified, FILTER_VALIDATE_BOOLEAN),
            $suspended === null ? null : filter_var($suspended, FILTER_VALIDATE_BOOLEAN),
            (int) $request->userId,
            $request->ip()
        );
    }

    /** GET /api/admin/agents/{id} — agents.view */
    public function getAgent(Request $request): array
    {
        return $this->service->getAgent((int) $request->param('id'));
    }

    /** POST /api/admin/agents — agents.manage */
    public function createAgent(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'name'         => 'required|max:150',
            'email'        => 'max:150',
            'phone'        => 'max:15',
            'agencyName'   => 'max:150',
            'specialization' => 'max:255',
            'bio'          => 'max:2000',
        ]);
        $merged = array_merge($request->all(), $data);
        return $this->service->createAgent($merged, (int) $request->userId, $request->ip());
    }

    /** PUT /api/admin/agents/{id} — agents.manage */
    public function updateAgent(Request $request): array
    {
        return $this->service->updateAgent(
            (int) $request->param('id'),
            $request->all(),
            (int) $request->userId,
            $request->ip()
        );
    }

    /** DELETE /api/admin/agents/{id} — agents.manage */
    public function deleteAgent(Request $request): array
    {
        return $this->service->deleteAgent(
            (int) $request->param('id'),
            (int) $request->userId,
            $request->ip()
        );
    }

    /** GET /api/admin/enquiries?status=&page=&limit= — listings.view */
    public function enquiries(Request $request): array
    {
        $q = $request->allQuery();
        return $this->service->enquiries(
            $q['status'] ?? null,
            max(1, (int) ($q['page'] ?? 1)),
            (int) ($q['limit'] ?? 30)
        );
    }

    /** GET /api/admin/audit-logs?entityType=&page=&limit= — audit.view */
    public function auditLogs(Request $request): array
    {
        $q = $request->allQuery();
        return $this->service->auditTrail(
            $q['entityType'] ?? null,
            max(1, (int) ($q['page'] ?? 1)),
            (int) ($q['limit'] ?? 30)
        );
    }

    /** GET /api/admin/permissions — roles.manage */
    /** GET /api/admin/directory-password — whether one is set, never the password. */
    public function directoryPassword(Request $request): array
    {
        return ['configured' => (new DirectoryAccess())->isConfigured()];
    }

    /** PUT /api/admin/directory-password — body: { password }. */
    public function saveDirectoryPassword(Request $request): array
    {
        $password = (string) $request->input('password', '');
        if (mb_strlen($password) < 6 || strlen($password) > 72) {
            throw new ApiException('Use a password of 6 to 72 characters', 422);
        }
        (new DirectoryAccess())->setPassword($password);
        return ['configured' => true];
    }

    public function permissions(Request $request): array
    {
        return $this->service->permissions();
    }

    /**
     * WhatsApp gateway settings (Bulky Watzup). The API secret is never sent
     * back to the browser in full — only a masked hint — so opening the
     * settings screen cannot leak the credential.
     */
    public function whatsappConfig(Request $request): array
    {
        $row = Database::connection()
            ->query('SELECT * FROM whatsapp_api_config WHERE is_active = 1 ORDER BY id DESC LIMIT 1')
            ->fetch();

        $recipients = (new WhatsAppService())->officeRecipients();
        if (!$row) {
            return ['configured' => false, 'listingRecipients' => $recipients];
        }

        $secret = (string) $row['api_secret'];
        return [
            'listingRecipients' => $recipients,
            'configured' => true,
            'id' => (int) $row['id'],
            'provider' => $row['provider'],
            'baseUrl' => $row['base_url'],
            'accountId' => $row['account_id'],
            'priority' => (int) $row['priority'],
            'isActive' => (bool) $row['is_active'],
            'secretHint' => $secret === '' ? '' : str_repeat('•', 8) . substr($secret, -4),
            'updatedAt' => $row['updated_at'],
        ];
    }

    public function saveWhatsappConfig(Request $request): array
    {
        $data = (new Validator())->validate($request->all(), [
            'accountId' => 'required|max:120',
        ]);

        // Bulky Watzup's accounts table shortens the Unique ID with "…"; an ID
        // copied from that cell was saved once and every send then failed with
        // "WhatsApp account doesn't exist!". Only its copy button gives the
        // full ID, which is a single unbroken token.
        $accountId = trim((string) $request->input('accountId'));
        if (preg_match('/\.\.\.|…|\s/u', $accountId)) {
            throw new ApiException(
                'This Account ID looks shortened. In Bulky Watzup, use the copy button next to the account to copy the full Unique ID.',
                422
            );
        }

        $pdo = Database::connection();
        $existing = $pdo->query('SELECT * FROM whatsapp_api_config WHERE is_active = 1 ORDER BY id DESC LIMIT 1')->fetch();

        // A blank secret means "keep the stored one" — the UI only ever shows a
        // masked hint, so re-submitting the form must not wipe the credential.
        $secret = trim((string) $request->input('apiSecret', ''));
        if ($secret === '' && $existing) {
            $secret = (string) $existing['api_secret'];
        }
        if ($secret === '') {
            throw new ApiException('API secret is required', 422);
        }

        $fields = [
            'provider' => 'bulky_watzup',
            'base_url' => $request->input('baseUrl') ?: 'https://bulky.watzup.in/api/send/whatsapp',
            'api_secret' => $secret,
            'account_id' => $accountId,
            'priority' => (int) ($request->input('priority') ?: 2),
            'is_active' => 1,
            'updated_by' => (int) $request->userId,
        ];

        if ($existing) {
            $sets = implode(', ', array_map(static fn ($c) => "$c = :$c", array_keys($fields)));
            $stmt = $pdo->prepare("UPDATE whatsapp_api_config SET $sets WHERE id = :id");
            $stmt->execute($fields + ['id' => $existing['id']]);
        } else {
            $fields['created_by'] = (int) $request->userId;
            $cols = implode(', ', array_keys($fields));
            $vals = implode(', ', array_map(static fn ($c) => ":$c", array_keys($fields)));
            $pdo->prepare("INSERT INTO whatsapp_api_config ($cols) VALUES ($vals)")->execute($fields);
        }

        return $this->whatsappConfig($request);
    }

    /** Send a test message so the admin can confirm the credentials work. */
    /**
     * PUT /api/admin/whatsapp-recipients — office numbers that receive every
     * newly posted listing. Body: { phones: string | string[] } (comma or
     * newline separated). Stored in `settings`; an empty list turns it off.
     */
    public function saveWhatsappRecipients(Request $request): array
    {
        $input = $request->input('phones', []);
        $tokens = is_array($input) ? $input : (preg_split('/[\s,;]+/', (string) $input) ?: []);
        $tokens = array_values(array_filter(array_map('trim', array_map('strval', $tokens)), 'strlen'));

        $client = new BulkyWatzupClient();
        $invalid = array_values(array_filter($tokens, fn ($t) => $client->normalisePhone($t) === null));
        if ($invalid) {
            throw new ApiException('Not a valid 10-digit mobile: ' . implode(', ', $invalid), 422);
        }
        if (count($tokens) > 20) {
            throw new ApiException('Add at most 20 numbers', 422);
        }

        Database::connection()->prepare(
            'INSERT INTO settings (`key`, value) VALUES (:k, :v)
             ON DUPLICATE KEY UPDATE value = VALUES(value)'
        )->execute(['k' => WhatsAppService::RECIPIENTS_SETTING, 'v' => implode(',', $tokens)]);

        return ['listingRecipients' => (new WhatsAppService())->officeRecipients()];
    }

    public function testWhatsapp(Request $request): array
    {
        $phone = trim((string) $request->input('phone', ''));
        if ($phone === '') {
            throw new ApiException('Phone number is required', 422);
        }

        $res = (new BulkyWatzupClient())->sendText(
            $phone,
            "Red House test message — your WhatsApp gateway is working.",
            ['purpose' => 'test']
        );

        if (empty($res['sent'])) {
            // Surface the gateway's own wording ("WhatsApp account doesn't
            // exist!", "...is disconnected!") — the bare reason code
            // "gateway_rejected" gave the admin nothing to act on.
            $body = json_decode((string) ($res['response'] ?? ''), true);
            $detail = is_array($body) && !empty($body['message'])
                ? (string) $body['message']
                : ($res['reason'] ?? 'unknown');
            if (is_array($body) && stripos($detail, "doesn't exist") !== false) {
                $detail .= ' Check the Account ID — re-linking WhatsApp in Bulky Watzup issues a new one.';
            }
            throw new ApiException('Test failed: ' . $detail, 422);
        }
        return ['sent' => true];
    }
}
