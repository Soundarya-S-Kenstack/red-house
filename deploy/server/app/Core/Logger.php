<?php

namespace App\Core;

class Logger
{
    private static function path(string $channel): string
    {
        $dir = dirname(__DIR__, 2) . '/storage/logs';
        if (!is_dir($dir)) {
            mkdir($dir, 0777, true);
        }
        return $dir . '/' . $channel . '-' . date('Y-m-d') . '.log';
    }

    private static function write(string $channel, string $level, string $message): void
    {
        $line = sprintf('[%s] %s: %s%s', date('Y-m-d H:i:s'), $level, $message, PHP_EOL);
        file_put_contents(self::path($channel), $line, FILE_APPEND | LOCK_EX);
    }

    public static function error(string $message): void
    {
        self::write('error', 'ERROR', $message);
    }

    public static function info(string $message): void
    {
        self::write('app', 'INFO', $message);
    }

    public static function api(string $message): void
    {
        self::write('api', 'INFO', $message);
    }

    public static function auth(string $message): void
    {
        self::write('auth', 'INFO', $message);
    }
}
