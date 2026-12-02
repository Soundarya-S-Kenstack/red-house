<?php
/**
 * E2E fixture helper — run with the XAMPP PHP CLI, prints one JSON object.
 *
 *   php db.php setup              create/revive the e2e accounts, silence WhatsApp
 *   php db.php teardown           park the e2e accounts, clean their data, restore WhatsApp
 *   php db.php seed-otp PHONE CODE  plant a valid login OTP (no SMS is sent)
 *   php db.php enquiries PHONE    enquiries submitted from PHONE (newest first)
 *
 * Why this exists:
 *  - Partner login is OTP-only and /auth/otp/request sends a real SMS, so the
 *    suite intercepts that call in the browser and plants the code here.
 *  - Publishing a listing WhatsApps the poster, office numbers and partners
 *    serving that area *server-side*, which browser interception can't stop.
 *    `setup` switches the gateway config off for the run and `teardown`
 *    switches back exactly the rows it switched off (state file below).
 *  - Between runs the e2e accounts are suspended so they never receive real
 *    lead / listing broadcasts and don't show in public partner lists.
 */

declare(strict_types=1);

require dirname(__DIR__, 3) . '/server/bootstrap.php';

use App\Core\Database;
use App\Core\Env;

const STATE_FILE = __DIR__ . '/../.state/whatsapp-disabled.json';

const E2E = [
    'admin' => [
        'name' => 'E2E Admin',
        'email' => 'e2e.admin@redhouse.test',
        'phone' => null, // super admins with a phone get every lead alert
        'password' => 'E2e-Admin#2026',
        'role_id' => 1,
    ],
    'agent' => [
        'name' => 'E2E Partner',
        'email' => 'e2e.agent@redhouse.test',
        'phone' => '9000022222',
        'password' => 'E2e-Agent#2026',
        'role_id' => 2,
    ],
];
/** Phones that only ever belong to the suite (OTP buyer, enquiry sender). */
const E2E_PHONES = ['9000022222', '9000033333', '9000044444'];

function out(array $data): never
{
    echo json_encode($data, JSON_UNESCAPED_UNICODE), "\n";
    exit(0);
}

function fail(string $msg): never
{
    fwrite(STDERR, $msg . "\n");
    exit(1);
}

function uuid4(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

// Hard stop: this script writes to the database it boots against.
$host = strtolower((string) Env::get('DB_HOST', ''));
if (!in_array($host, ['localhost', '127.0.0.1', '::1'], true)) {
    fail("Refusing to touch non-local database host '$host'");
}

$db = Database::connection();
$cmd = $argv[1] ?? '';

function e2eUserIds(PDO $db): array
{
    $emails = array_column(E2E, 'email');
    $in = implode(',', array_fill(0, count($emails), '?'));
    $ph = implode(',', array_fill(0, count(E2E_PHONES), '?'));
    $stmt = $db->prepare("SELECT id FROM users WHERE email IN ($in) OR phone IN ($ph)");
    $stmt->execute([...$emails, ...E2E_PHONES]);
    return array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
}

function disableWhatsApp(PDO $db): array
{
    // A leftover state file means a previous run died before teardown; keep
    // its list so those rows are still restored.
    $prev = is_file(STATE_FILE) ? (json_decode((string) file_get_contents(STATE_FILE), true) ?: []) : [];
    $active = array_map('intval', $db->query('SELECT id FROM whatsapp_api_config WHERE is_active = 1')->fetchAll(PDO::FETCH_COLUMN));
    $ids = array_values(array_unique([...$prev, ...$active]));
    if (!is_dir(dirname(STATE_FILE))) {
        mkdir(dirname(STATE_FILE), 0777, true);
    }
    file_put_contents(STATE_FILE, json_encode($ids));
    if ($active) {
        $db->exec('UPDATE whatsapp_api_config SET is_active = 0 WHERE id IN (' . implode(',', $active) . ')');
    }
    if (Env::get('WHATSAPP_API_SECRET', '') !== '' && Env::get('WHATSAPP_ACCOUNT_ID', '') !== '') {
        fail('server/.env has a WhatsApp fallback config; the suite cannot silence it — aborting');
    }
    return $ids;
}

function restoreWhatsApp(PDO $db): array
{
    if (!is_file(STATE_FILE)) {
        return [];
    }
    $ids = array_map('intval', json_decode((string) file_get_contents(STATE_FILE), true) ?: []);
    if ($ids) {
        $db->exec('UPDATE whatsapp_api_config SET is_active = 1 WHERE id IN (' . implode(',', $ids) . ')');
    }
    unlink(STATE_FILE);
    return $ids;
}

switch ($cmd) {
    case 'setup': {
        $waOff = disableWhatsApp($db);
        $district = $db->query("SELECT id FROM districts WHERE name = 'Coimbatore' LIMIT 1")->fetchColumn();
        $city = $db->prepare("SELECT id FROM cities WHERE district_id = ? AND name = 'Coimbatore' LIMIT 1");
        $city->execute([$district]);
        $cityId = $city->fetchColumn() ?: null;

        $accounts = [];
        foreach (E2E as $key => $u) {
            $find = $db->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
            $find->execute([$u['email']]);
            $id = (int) $find->fetchColumn();
            $hash = password_hash($u['password'], PASSWORD_BCRYPT);
            if ($id) {
                $db->prepare("UPDATE users SET name=?, phone=?, password_hash=?, role_id=?, status='active', deleted_at=NULL, phone_verified_at=NOW() WHERE id=?")
                    ->execute([$u['name'], $u['phone'], $hash, $u['role_id'], $id]);
            } else {
                $db->prepare("INSERT INTO users (uuid, role_id, name, email, phone, password_hash, status, email_verified_at, phone_verified_at) VALUES (?,?,?,?,?,?, 'active', NOW(), NOW())")
                    ->execute([uuid4(), $u['role_id'], $u['name'], $u['email'], $u['phone'], $hash]);
                $id = (int) $db->lastInsertId();
            }
            if ($u['role_id'] === 2) {
                // Revive rather than insert: uq_agents_user ignores deleted_at.
                $a = $db->prepare('SELECT id FROM agents WHERE user_id = ?');
                $a->execute([$id]);
                $agentId = (int) $a->fetchColumn();
                if ($agentId) {
                    $db->prepare('UPDATE agents SET agency_name=?, district_id=?, city_id=?, suspended=0, deleted_at=NULL WHERE id=?')
                        ->execute(['E2E Realty', $district, $cityId, $agentId]);
                } else {
                    $db->prepare('INSERT INTO agents (user_id, agency_name, district_id, city_id) VALUES (?,?,?,?)')
                        ->execute([$id, 'E2E Realty', $district, $cityId]);
                    $agentId = (int) $db->lastInsertId();
                }
                $u['agentId'] = $agentId;
            }
            $accounts[$key] = ['id' => $id] + $u;
        }
        out(['ok' => true, 'whatsappDisabled' => $waOff, 'accounts' => $accounts]);
    }

    case 'teardown': {
        $ids = e2eUserIds($db);
        $cleaned = [];
        if ($ids) {
            $in = implode(',', $ids);
            foreach (['properties', 'projects', 'products', 'services'] as $t) {
                $cleaned[$t] = $db->exec("UPDATE $t SET deleted_at = NOW() WHERE user_id IN ($in) AND deleted_at IS NULL");
            }
            $db->exec("UPDATE users SET status = 'suspended' WHERE id IN ($in)");
            $db->exec("UPDATE agents SET suspended = 1 WHERE user_id IN ($in)");
            $db->exec("DELETE FROM refresh_tokens WHERE user_id IN ($in)");
        }
        $ph = "'" . implode("','", E2E_PHONES) . "'";
        $cleaned['enquiries'] = $db->exec("DELETE FROM enquiries WHERE phone IN ($ph)");
        $cleaned['otp_codes'] = $db->exec("DELETE FROM otp_codes WHERE mobile IN ($ph) OR identifier IN ($ph)");
        out(['ok' => true, 'cleaned' => $cleaned, 'whatsappRestored' => restoreWhatsApp($db)]);
    }

    case 'seed-otp': {
        [$phone, $code] = [$argv[2] ?? '', $argv[3] ?? ''];
        if (!in_array($phone, E2E_PHONES, true) || !preg_match('/^\d{6}$/', $code)) {
            fail('seed-otp needs an e2e phone and a 6-digit code');
        }
        $db->prepare("INSERT INTO otp_codes (identifier, mobile, channel, provider, purpose, code_hash, expires_at) VALUES (?,?, 'sms', 'e2e', 'login', ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))")
            ->execute([$phone, $phone, password_hash($code, PASSWORD_BCRYPT)]);
        out(['ok' => true]);
    }

    case 'wa-max': {
        out(['ok' => true, 'max' => (int) $db->query('SELECT COALESCE(MAX(id), 0) FROM whatsapp_messages')->fetchColumn()]);
    }

    case 'enquiries': {
        $stmt = $db->prepare('SELECT id, listing_type, listing_id, name, phone, message, status FROM enquiries WHERE phone = ? ORDER BY id DESC');
        $stmt->execute([$argv[2] ?? '']);
        out(['ok' => true, 'rows' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }

    default:
        fail('usage: db.php setup|teardown|seed-otp PHONE CODE|wa-max|enquiries PHONE');
}
