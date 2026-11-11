<?php

namespace App\Repositories;

use App\Core\Database;

/**
 * Claims the next value from the single shared `id_counters` ledger and
 * formats it as "A0001", "A0002", ... One counter across properties/projects/
 * products/services, so every public_id is globally unique regardless of
 * listing kind. The number is padded to 4 digits and simply grows past A9999.
 *
 * Race-safe: MySQL/MariaDB serializes concurrent UPDATEs to the same row, so
 * two requests can never read the same value. Gap-free as long as the caller
 * claims the ID inside the same transaction as the listing insert — a failed
 * insert then rolls the counter back too (see the services' create()).
 */
class PublicIdRepository
{
    public const PREFIX = 'A';

    public function next(): string
    {
        $db = Database::connection();
        $db->prepare('UPDATE id_counters SET next_value = LAST_INSERT_ID(next_value + 1) WHERE id = 1')->execute();
        $value = (int) $db->query('SELECT LAST_INSERT_ID()')->fetchColumn();
        return self::format($value);
    }

    public static function format(int $value): string
    {
        return self::PREFIX . str_pad((string) $value, 4, '0', STR_PAD_LEFT);
    }
}
