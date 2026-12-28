<?php

namespace App\Services;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Request;
use App\Helpers\Jwt;

/**
 * Password on the Channel Partner Directory (the full partner list).
 *
 * One shared password, set by a Super Admin and stored hashed in `settings`.
 * Entering it returns a signed pass, sent back in the X-Directory-Token
 * header. Until a password is set the directory stays closed to visitors.
 * Single partner profiles (/agents/{id}) are not affected: listing pages and
 * profile QR codes link to them.
 */
class DirectoryAccess
{
    private const SETTING = 'agent_directory_password';
    private const PASS_SECONDS = 12 * 3600;
    private const MAX_ATTEMPTS = 10;
    private const ATTEMPT_WINDOW = 900;

    public function isConfigured(): bool
    {
        return $this->hash() !== '';
    }

    public function setPassword(string $password): void
    {
        Database::connection()->prepare(
            'INSERT INTO settings (`key`, value) VALUES (:k, :v)
             ON DUPLICATE KEY UPDATE value = VALUES(value)'
        )->execute(['k' => self::SETTING, 'v' => password_hash($password, PASSWORD_DEFAULT)]);
    }

    /** @return array{token:string, expiresIn:int} */
    public function unlock(string $password, string $ip): array
    {
        $hash = $this->hash();
        if ($hash === '') {
            throw new ApiException('The directory password has not been set yet. Please contact Red House.', 403);
        }

        $file = $this->attemptsFile($ip);
        $attempts = is_file($file) ? (int) file_get_contents($file) : 0;
        if ($attempts >= self::MAX_ATTEMPTS) {
            throw new ApiException('Too many wrong passwords. Please try again in 15 minutes.', 429);
        }
        if (!password_verify($password, $hash)) {
            file_put_contents($file, (string) ($attempts + 1), LOCK_EX);
            // 403, not 401: the client reads 401 as an expired sign-in.
            throw new ApiException('Wrong password', 403);
        }

        return [
            'token' => Jwt::encode([
                'type' => 'directory',
                'pw' => $this->fingerprint($hash),
                'exp' => time() + self::PASS_SECONDS,
            ]),
            'expiresIn' => self::PASS_SECONDS,
        ];
    }

    /** Super Admins always pass; everyone else needs a valid pass. */
    public function assertAllowed(Request $request): void
    {
        if ($request->userRole === 'super_admin') {
            return;
        }
        $hash = $this->hash();
        $pass = Jwt::decode((string) $request->header('X-Directory-Token', ''));
        // Tied to the current password, so changing it ends every older pass.
        if ($hash === '' || !$pass || ($pass['type'] ?? '') !== 'directory'
            || !hash_equals($this->fingerprint($hash), (string) ($pass['pw'] ?? ''))) {
            throw new ApiException('Enter the password to open the Channel Partner Directory', 403);
        }
    }

    private function hash(): string
    {
        $stmt = Database::connection()->prepare('SELECT value FROM settings WHERE `key` = :k LIMIT 1');
        $stmt->execute(['k' => self::SETTING]);
        return (string) ($stmt->fetchColumn() ?: '');
    }

    private function fingerprint(string $hash): string
    {
        return substr(hash('sha256', $hash), 0, 16);
    }

    private function attemptsFile(string $ip): string
    {
        $dir = dirname(__DIR__, 2) . '/storage/cache/ratelimit';
        if (!is_dir($dir)) {
            @mkdir($dir, 0777, true);
        }
        return $dir . '/directory-' . md5($ip . '|' . floor(time() / self::ATTEMPT_WINDOW)) . '.count';
    }
}
