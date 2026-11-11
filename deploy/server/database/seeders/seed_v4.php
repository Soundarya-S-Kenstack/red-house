<?php

/**
 * Seeds sms_gateway_config with a placeholder Ping4SMS row. Overwrite
 * api_key/sender_id/template_id from the Ping4SMS dashboard before use.
 *
 *   php database/seeders/seed_v4.php
 *
 * Idempotent: UPSERT on (provider, is_active).
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Core\Env;

$pdo = Database::connection();

echo "== Cholan Properties SMS gateway seeder (v4) ==\n";

$row = [
    'provider'    => 'ping4sms',
    'api_key'     => (string) Env::get('PING4SMS_API_KEY', 'REPLACE_WITH_KEY'),
    'sender_id'   => (string) Env::get('PING4SMS_SENDER_ID', 'CHOLAN'),
    'route'       => (string) Env::get('PING4SMS_ROUTE', '4'),
    'template_id' => (string) Env::get('PING4SMS_TEMPLATE_ID', 'REPLACE_WITH_DLT_ID'),
    'base_url'    => (string) Env::get('PING4SMS_BASE_URL', 'https://site.ping4sms.com/api/smsapi'),
    'is_active'   => 1,
];

$sql = 'INSERT INTO sms_gateway_config
        (provider, api_key, sender_id, route, template_id, base_url, is_active)
        VALUES (:provider, :api_key, :sender_id, :route, :template_id, :base_url, :is_active)
        ON DUPLICATE KEY UPDATE
          api_key     = VALUES(api_key),
          sender_id   = VALUES(sender_id),
          route       = VALUES(route),
          template_id = VALUES(template_id),
          base_url    = VALUES(base_url)';

$stmt = $pdo->prepare($sql);
$stmt->execute($row);

echo "Seeded sms_gateway_config for provider=ping4sms.\n";
echo "  sender_id   = {$row['sender_id']}\n";
echo "  route       = {$row['route']}\n";
echo "  template_id = {$row['template_id']}\n";
echo "Remember to update api_key and template_id via SQL or admin UI.\n";
