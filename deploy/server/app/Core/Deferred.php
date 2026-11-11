<?php

namespace App\Core;

/**
 * Work to run after the HTTP response has been delivered.
 *
 * Response::json() echoes and exits, which runs shutdown functions. The first
 * job registers one; it hands the finished response to the client
 * (litespeed_finish_request on Hostinger's LiteSpeed, fastcgi_finish_request
 * under PHP-FPM) and then runs the queued jobs, so slow side effects such as
 * WhatsApp sends never hold up the request that triggered them. Where neither
 * function exists (Apache mod_php locally) the jobs still run, just before the
 * connection closes.
 */
final class Deferred
{
    /** @var array<int, callable> */
    private static array $jobs = [];

    public static function run(callable $job): void
    {
        if (!self::$jobs) {
            register_shutdown_function([self::class, 'flush']);
        }
        self::$jobs[] = $job;
    }

    public static function flush(): void
    {
        $jobs = self::$jobs;
        self::$jobs = [];
        if (!$jobs) {
            return;
        }

        if (function_exists('litespeed_finish_request')) {
            litespeed_finish_request();
        } elseif (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        }
        ignore_user_abort(true);
        @set_time_limit(300);

        foreach ($jobs as $job) {
            try {
                $job();
            } catch (\Throwable $e) {
                Logger::error('Deferred job failed: ' . $e->getMessage());
            }
        }
    }
}
