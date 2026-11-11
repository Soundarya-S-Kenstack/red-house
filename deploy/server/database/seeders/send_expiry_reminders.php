<?php

/**
 * Notifies channel partners 5 days before a listing expires.
 *
 *   php database/seeders/send_expiry_reminders.php [--days=5] [--dry-run]
 *
 * Intended to run once a day from Task Scheduler / cron:
 *   schtasks /create /tn "RedHouse expiry reminders" /tr
 *     "C:\xampp\php\php.exe C:\xampp\htdocs\cholanproperties\server\database\seeders\send_expiry_reminders.php"
 *     /sc daily /st 09:00
 *
 * Catches every active listing expiring within the next `--days` days, not
 * only those exactly `--days` out, so a missed run (server down, task not
 * fired) still reminds on the next one.
 *
 * Idempotent: whatsapp_messages is checked for a *successfully sent*
 * 'expiry_reminder' for the same listing within this expiry window, so
 * re-running sends nothing twice — while a failed send (gateway down,
 * WhatsApp disconnected) is retried on the next run, and a renewed listing
 * gets a fresh reminder before its new expiry date.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/bootstrap.php';

use App\Core\Database;
use App\Services\WhatsAppService;

$args = [];
foreach (array_slice($argv, 1) as $arg) {
    if (preg_match('/^--([a-z-]+)(?:=(.*))?$/', $arg, $m)) {
        $args[$m[1]] = $m[2] ?? true;
    }
}
$days = isset($args['days']) ? (int) $args['days'] : 5;
$dryRun = !empty($args['dry-run']);

$pdo = Database::connection();
$whatsapp = new WhatsAppService();

/*
 * Each listing type stores its poster differently. `agents` has no phone of
 * its own — it links to a user — so the number is resolved by joining the
 * agent's user row first, then the listing creator as a fallback.
 */
$sources = [
    'property' => "SELECT p.id, p.slug, p.title, p.expires_at,
                          COALESCE(au.phone, u.phone) AS phone
                     FROM properties p
                     LEFT JOIN users u ON u.id = p.created_by
                     LEFT JOIN agents a ON a.id = p.agent_id
                     LEFT JOIN users au ON au.id = a.user_id
                    WHERE p.status = 'active' AND p.deleted_at IS NULL",
    'project'  => "SELECT p.id, p.slug, p.title, p.expires_at,
                          COALESCE(p.contact_phone, au.phone, u.phone) AS phone
                     FROM projects p
                     LEFT JOIN users u ON u.id = p.created_by
                     LEFT JOIN agents a ON a.id = p.agent_id
                     LEFT JOIN users au ON au.id = a.user_id
                    WHERE p.status = 'active' AND p.deleted_at IS NULL",
    'product'  => "SELECT p.id, p.slug, p.title, p.expires_at,
                          COALESCE(au.phone, u.phone) AS phone
                     FROM products p
                     LEFT JOIN users u ON u.id = p.created_by
                     LEFT JOIN agents a ON a.id = p.agent_id
                     LEFT JOIN users au ON au.id = a.user_id
                    WHERE p.status = 'active' AND p.deleted_at IS NULL",
    'service'  => "SELECT s.id, s.slug, s.business_name AS title, s.expires_at,
                          COALESCE(s.contact_phone, au.phone, u.phone) AS phone
                     FROM services s
                     LEFT JOIN users u ON u.id = s.created_by
                     LEFT JOIN agents a ON a.id = s.agent_id
                     LEFT JOIN users au ON au.id = a.user_id
                    WHERE s.status = 'active' AND s.deleted_at IS NULL",
];

$alreadySent = $pdo->prepare(
    "SELECT COUNT(*) FROM whatsapp_messages
      WHERE purpose = 'expiry_reminder' AND status = 'sent'
        AND listing_kind = :k AND listing_id = :i
        AND created_at >= DATE_SUB(:exp, INTERVAL :win DAY)"
);

$totals = ['found' => 0, 'sent' => 0, 'skipped' => 0, 'failed' => 0];

echo "== Expiry reminders ({$days} days ahead)" . ($dryRun ? ' [DRY RUN]' : '') . " ==\n";

foreach ($sources as $kind => $sql) {
    // Everything still live that expires on or before the reminder day.
    // DATE() keeps the far edge a whole-day window regardless of run time.
    $sql .= " AND p.expires_at IS NOT NULL
              AND p.expires_at > NOW()
              AND DATE(p.expires_at) <= DATE(DATE_ADD(NOW(), INTERVAL {$days} DAY))";
    // The service query aliases its table as `s`, not `p`.
    if ($kind === 'service') {
        $sql = str_replace(' AND p.expires_at', ' AND s.expires_at', $sql);
        $sql = str_replace('DATE(p.expires_at)', 'DATE(s.expires_at)', $sql);
        $sql = str_replace('AND p.expires_at > NOW()', 'AND s.expires_at > NOW()', $sql);
    }

    $rows = $pdo->query($sql)->fetchAll();
    foreach ($rows as $row) {
        $totals['found']++;
        $label = "{$kind} #{$row['id']} ({$row['title']})";

        if (empty($row['phone'])) {
            echo "  SKIP  {$label} — no phone on file\n";
            $totals['skipped']++;
            continue;
        }

        $alreadySent->execute([
            'k' => $kind,
            'i' => $row['id'],
            'exp' => $row['expires_at'],
            'win' => $days + 1,
        ]);
        if ((int) $alreadySent->fetchColumn() > 0) {
            echo "  SKIP  {$label} — reminder already sent\n";
            $totals['skipped']++;
            continue;
        }

        if ($dryRun) {
            echo "  WOULD SEND  {$label} -> {$row['phone']}\n";
            continue;
        }

        // Days actually left, so a catch-up run doesn't claim "5 days" for a
        // listing that expires tomorrow.
        $left = max(1, (int) ceil((strtotime((string) $row['expires_at']) - time()) / 86400));
        $res = $whatsapp->sendExpiryReminder((string) $row['phone'], $kind, $row, $left);
        if (!empty($res['sent'])) {
            echo "  SENT  {$label} -> {$row['phone']}\n";
            $totals['sent']++;
        } else {
            echo "  FAIL  {$label} — " . ($res['reason'] ?? 'unknown') . "\n";
            $totals['failed']++;
        }
    }
}

printf(
    "\nFound %d · sent %d · skipped %d · failed %d\n",
    $totals['found'], $totals['sent'], $totals['skipped'], $totals['failed']
);
