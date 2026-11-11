<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Env;
use App\Core\Logger;
use App\Helpers\Jwt;
use App\Helpers\Str;
use App\Repositories\ActivityLogRepository;
use App\Repositories\AgentRepository;
use App\Repositories\LoginHistoryRepository;
use App\Repositories\PasswordResetRepository;
use App\Repositories\PermissionRepository;
use App\Repositories\RefreshTokenRepository;
use App\Repositories\UserRepository;

class AuthService
{
    private UserRepository $users;
    private RefreshTokenRepository $refreshTokens;
    private LoginHistoryRepository $loginHistory;
    private ActivityLogRepository $activityLog;
    private PasswordResetRepository $passwordResets;

    public function __construct()
    {
        $this->users = new UserRepository();
        $this->refreshTokens = new RefreshTokenRepository();
        $this->loginHistory = new LoginHistoryRepository();
        $this->activityLog = new ActivityLogRepository();
        $this->passwordResets = new PasswordResetRepository();
    }

    private const ROLE_USER = 3;

    public function register(string $name, ?string $email, ?string $phone, string $password, string $ip, string $userAgent): array
    {
        if (!$email && !$phone) {
            throw new ApiException('Either email or phone is required', 422);
        }
        if ($email && $this->users->findByEmail($email)) {
            throw new ApiException('An account with this email already exists', 409);
        }
        if ($phone && $this->users->findByPhone($phone)) {
            throw new ApiException('An account with this phone already exists', 409);
        }

        $userId = $this->users->insert([
            'uuid' => Str::uuid4(),
            'role_id' => self::ROLE_USER,
            'name' => $name,
            'email' => $email,
            'phone' => $phone,
            'password_hash' => password_hash($password, PASSWORD_BCRYPT),
            'status' => 'active',
        ]);

        $this->activityLog->log($userId, 'register', 'user', $userId, [], $ip);
        Logger::auth("Registered user #$userId ($email/$phone)");

        $user = $this->users->find($userId);
        return $this->issueTokens($user, $ip, $userAgent);
    }

    public function loginWithPassword(string $identifier, string $password, string $ip, string $userAgent): array
    {
        $user = str_contains($identifier, '@')
            ? $this->users->findByEmail($identifier)
            : $this->users->findByPhone($identifier);

        if (!$user || !password_verify($password, $user['password_hash'])) {
            $this->loginHistory->record($user['id'] ?? null, $identifier, $ip, $userAgent, 'failed');
            throw new ApiException('Invalid credentials', 401);
        }
        if ($user['status'] !== 'active') {
            throw new ApiException('Account is ' . $user['status'], 403);
        }

        $this->loginHistory->record($user['id'], $identifier, $ip, $userAgent, 'success');
        return $this->issueTokens($user, $ip, $userAgent);
    }

    /**
     * Called after OtpService::verify() has already confirmed the code.
     * Finds the user by phone, or creates a lightweight account if this is
     * their first OTP login (no password set — password_hash is a random
     * value since the column is NOT NULL; this account can only be
     * authenticated via OTP unless the user later sets a password).
     */
    public function loginOrRegisterWithPhone(string $phone, string $ip, string $userAgent): array
    {
        $user = $this->users->findByPhone($phone);
        if (!$user) {
            $userId = $this->users->insert([
                'uuid' => Str::uuid4(),
                'role_id' => self::ROLE_USER,
                'name' => 'User ' . substr($phone, -4),
                'phone' => $phone,
                'password_hash' => password_hash(Str::randomToken(16), PASSWORD_BCRYPT),
                'status' => 'active',
                'phone_verified_at' => date('Y-m-d H:i:s'),
            ]);
            $this->activityLog->log($userId, 'register_via_otp', 'user', $userId, [], $ip);
            $user = $this->users->find($userId);
        } elseif (!$user['phone_verified_at']) {
            $this->users->update($user['id'], ['phone_verified_at' => date('Y-m-d H:i:s')]);
        }

        if ($user['status'] !== 'active') {
            throw new ApiException('Account is ' . $user['status'], 403);
        }

        $this->loginHistory->record($user['id'], $phone, $ip, $userAgent, 'success');
        return $this->issueTokens($user, $ip, $userAgent);
    }

    public function refresh(string $refreshToken, string $ip, string $userAgent): array
    {
        $hash = hash('sha256', $refreshToken);
        $stored = $this->refreshTokens->findValidByHash($hash);
        if (!$stored) {
            throw new ApiException('Invalid or expired refresh token', 401);
        }

        $user = $this->users->find($stored['user_id']);
        if (!$user || $user['status'] !== 'active') {
            throw new ApiException('Account is not active', 403);
        }

        // Rotate: revoke old, issue new
        $this->refreshTokens->revoke($stored['id']);
        return $this->issueTokens($user, $ip, $userAgent);
    }

    public function logout(string $refreshToken): void
    {
        $hash = hash('sha256', $refreshToken);
        $stored = $this->refreshTokens->findValidByHash($hash);
        if ($stored) {
            $this->refreshTokens->revoke($stored['id']);
        }
    }

    public function logoutAllDevices(int $userId): void
    {
        $this->refreshTokens->revokeAllForUser($userId);
    }

    public function me(int $userId): array
    {
        $user = $this->users->find($userId);
        if (!$user) {
            throw new ApiException('User not found', 404);
        }
        return $this->sanitizeUser($user);
    }

    public function updateProfile(int $userId, array $data): array
    {
        $user = $this->users->find($userId);
        if (!$user) {
            throw new ApiException('User not found', 404);
        }
        $update = [];
        foreach (['name', 'email', 'phone'] as $col) {
            if (array_key_exists($col, $data) && $data[$col] !== '') $update[$col] = $data[$col];
        }
        if ($update === []) {
            throw new ApiException('Nothing to update', 422);
        }
        // Guard against email/phone collisions with other users.
        if (isset($update['email']) && $update['email'] !== ($user['email'] ?? null)) {
            $other = $this->users->findByEmail($update['email']);
            if ($other && (int) $other['id'] !== $userId) {
                throw new ApiException('Email already in use', 409);
            }
        }
        if (isset($update['phone']) && $update['phone'] !== ($user['phone'] ?? null)) {
            $other = $this->users->findByPhone($update['phone']);
            if ($other && (int) $other['id'] !== $userId) {
                throw new ApiException('Phone already in use', 409);
            }
        }
        $this->users->update($userId, $update);
        $this->activityLog->log($userId, 'profile_update');
        return $this->me($userId);
    }

    public function changePassword(int $userId, string $new): void
    {
        $user = $this->users->find($userId);
        if (!$user) {
            throw new ApiException('User not found', 404);
        }
        $this->users->update($userId, [
            'password_hash' => password_hash($new, PASSWORD_BCRYPT),
        ]);
        $this->refreshTokens->revokeAllForUser($userId);
        $this->activityLog->log($userId, 'password_change');
    }

    /**
     * Forgot Password — step 1: issue a reset token for the given
     * email/phone. No real email/SMS gateway is wired up (see OtpService),
     * so the token is logged and — only when APP_DEBUG=true — echoed back
     * in the response so the flow is testable end to end.
     */
    public function requestPasswordReset(string $identifier): array
    {
        $user = str_contains($identifier, '@')
            ? $this->users->findByEmail($identifier)
            : $this->users->findByPhone($identifier);

        // Always return the same shape whether or not the account exists,
        // so this endpoint can't be used to enumerate registered accounts.
        if (!$user) {
            return ['sent' => true, 'debug_token' => null];
        }

        $tokenPlain = Str::randomToken(32);
        $this->passwordResets->insert([
            'user_id' => $user['id'],
            'token_hash' => hash('sha256', $tokenPlain),
            'expires_at' => date('Y-m-d H:i:s', time() + 1800),
        ]);

        Logger::auth("Password reset token for {$identifier}: {$tokenPlain} (expires in 30 min)");

        $debug = filter_var(Env::get('APP_DEBUG', 'false'), FILTER_VALIDATE_BOOLEAN);
        return ['sent' => true, 'debug_token' => $debug ? $tokenPlain : null];
    }

    /** Forgot Password — step 2: consume the token and set a new password. */
    public function resetPassword(string $token, string $newPassword): void
    {
        $hash = hash('sha256', $token);
        $reset = $this->passwordResets->findValidByHash($hash);
        if (!$reset) {
            throw new ApiException('Invalid or expired reset link', 400);
        }

        $this->users->update((int) $reset['user_id'], [
            'password_hash' => password_hash($newPassword, PASSWORD_BCRYPT),
        ]);
        $this->passwordResets->markUsed((int) $reset['id']);
        $this->refreshTokens->revokeAllForUser((int) $reset['user_id']);
        $this->activityLog->log((int) $reset['user_id'], 'password_reset');
    }

    /**
     * Mobile Number Verification — called by AuthController after
     * OtpService::verify() has confirmed the code for purpose
     * "mobile_verify". Updates the phone number if the user was verifying a
     * new one, and stamps phone_verified_at.
     */
    public function markPhoneVerified(int $userId, string $phone): array
    {
        $existing = $this->users->findByPhone($phone);
        if ($existing && (int) $existing['id'] !== $userId) {
            throw new ApiException('This phone number is already linked to another account', 409);
        }
        $this->users->update($userId, [
            'phone' => $phone,
            'phone_verified_at' => date('Y-m-d H:i:s'),
        ]);
        return $this->sanitizeUser($this->users->find($userId));
    }

    /**
     * Re-issues access/refresh tokens for a user whose role or profile just
     * changed (e.g. after Agent Registration), so the new JWT carries the
     * updated role claim without requiring a fresh login.
     */
    public function reissueTokens(int $userId, string $ip, string $userAgent): array
    {
        $user = $this->users->find($userId);
        if (!$user) {
            throw new ApiException('User not found', 404);
        }
        return $this->issueTokens($user, $ip, $userAgent);
    }

    private function issueTokens(array $user, string $ip, string $userAgent): array
    {
        $accessTtl = (int) Env::get('JWT_ACCESS_TTL', 900);
        $refreshTtl = (int) Env::get('JWT_REFRESH_TTL', 1209600);
        $roleSlug = $this->roleSlug((int) $user['role_id']);

        $accessToken = Jwt::encode([
            'sub' => $user['id'],
            'role' => $roleSlug,
            'type' => 'access',
            'iss' => Env::get('JWT_ISSUER', 'cholanproperties'),
            'iat' => time(),
            'exp' => time() + $accessTtl,
        ]);

        $refreshPlain = Str::randomToken(40);
        $this->refreshTokens->insert([
            'user_id' => $user['id'],
            'token_hash' => hash('sha256', $refreshPlain),
            'user_agent' => substr($userAgent, 0, 255),
            'ip_address' => $ip,
            'expires_at' => date('Y-m-d H:i:s', time() + $refreshTtl),
        ]);

        return [
            'user' => $this->sanitizeUser($user),
            'access_token' => $accessToken,
            'access_token_expires_in' => $accessTtl,
            'refresh_token' => $refreshPlain,
            'refresh_token_ttl' => $refreshTtl,
        ];
    }

    private function roleSlug(int $roleId): string
    {
        return match ($roleId) {
            1 => 'super_admin',
            2 => 'agent',
            default => 'user',
        };
    }

    private function sanitizeUser(array $user): array
    {
        $roleId = (int) $user['role_id'];
        return [
            'id' => (int) $user['id'],
            'uuid' => $user['uuid'],
            'name' => $user['name'],
            'email' => $user['email'],
            'phone' => $user['phone'],
            'avatar' => $user['avatar'],
            'role' => $this->roleSlug($roleId),
            'permissions' => (new PermissionRepository())->slugsForRole($roleId),
            'status' => $user['status'],
            'phoneVerifiedAt' => $user['phone_verified_at'],
            'createdAt' => $user['created_at'],
            // Holding the agent *role* is not the same as having an agent
            // *profile*: a partner who closed their account (or was migrated)
            // keeps role_id=2 while their agents row is soft-deleted. Without
            // this flag the UI let them into the dashboard, where every action
            // failed with "You are not registered as an agent".
            'hasAgentProfile' => $roleId === 2
                ? (new AgentRepository())->findByUserId((int) $user['id']) !== null
                : false,
        ];
    }
}
