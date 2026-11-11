<?php

namespace App\Core;

use PDO;
use PDOException;

class Database
{
    private static ?PDO $instance = null;

    public static function connection(): PDO
    {
        if (self::$instance === null) {
            $host = Env::get('DB_HOST', '127.0.0.1');
            $port = Env::get('DB_PORT', '3306');
            $db   = Env::get('DB_DATABASE', 'cholan_properties');
            $user = Env::get('DB_USERNAME', 'root');
            $pass = Env::get('DB_PASSWORD', '');

            $dsn = "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4";

            // Shared hosting caps concurrent MySQL connections per user, and the
            // homepage's burst of parallel API calls can briefly exceed it.
            // "Too many connections" (1040) / "max_user_connections" (1203)
            // clear within milliseconds, so wait and retry instead of 500ing.
            $delaysMs = [150, 400, 900];
            for ($attempt = 0; ; $attempt++) {
                try {
                    self::$instance = new PDO($dsn, $user, $pass, [
                        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                        PDO::ATTR_EMULATE_PREPARES => false,
                    ]);
                    break;
                } catch (PDOException $e) {
                    $msg = $e->getMessage();
                    $tooMany = str_contains($msg, '1040') || str_contains($msg, '1203')
                        || stripos($msg, 'too many connections') !== false
                        || stripos($msg, 'max_user_connections') !== false;
                    if ($tooMany && $attempt < count($delaysMs)) {
                        usleep($delaysMs[$attempt] * 1000);
                        continue;
                    }
                    Logger::error('Database connection failed: ' . $msg);
                    throw new PDOException('Database connection failed', (int) $e->getCode());
                }
            }
        }

        return self::$instance;
    }

    /**
     * Run $work atomically. Listing creates use this so a failure part-way
     * (bad plot row, strict-mode column error, ...) leaves no half-saved
     * listing behind and hands its claimed public ID back to the counter.
     * Joins an already-open transaction instead of nesting one.
     */
    public static function transaction(callable $work): mixed
    {
        $db = self::connection();
        if ($db->inTransaction()) {
            return $work();
        }
        $db->beginTransaction();
        try {
            $result = $work();
            $db->commit();
            return $result;
        } catch (\Throwable $e) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            throw $e;
        }
    }
}
