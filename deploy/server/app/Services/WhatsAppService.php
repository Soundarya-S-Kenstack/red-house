<?php

namespace App\Services;

use App\Core\Env;

/**
 * WhatsApp helper.
 *
 * Two responsibilities:
 *   - send real messages through the Bulky Watzup gateway — every new
 *     listing goes to its poster, the office numbers and matching partners
 *     (notifyListingPublished), and every hero-search lead goes to nearby
 *     partners, the office numbers and super admins (notifySearchLead), and
 *   - build `wa.me` deep-links.
 */
class WhatsAppService
{
    private ?BulkyWatzupClient $client = null;

    private function client(): BulkyWatzupClient
    {
        return $this->client ??= new BulkyWatzupClient();
    }

    /** Public URL for a listing, used in the share message. */
    public function listingUrl(string $kind, string $slug): string
    {
        // Must match the SPA's detail routes (router.jsx: product/:slug,
        // service/:slug). The plural paths are the catalogue pages, so every
        // product/service link sent over WhatsApp landed on "Page not found".
        $path = match ($kind) {
            'product' => '/product/',
            'service' => '/service/',
            default => '/property/',
        };
        return $this->siteUrl($path . $slug);
    }

    private function siteUrl(string $path): string
    {
        $base = rtrim((string) Env::get('APP_PUBLIC_URL', ''), '/');
        if ($base === '') {
            $base = rtrim((string) Env::get('APP_URL', 'https://redhouse.co.in'), '/');
            $base = preg_replace('#/server/public$#', '', $base) ?: 'https://redhouse.co.in';
        }
        return $base . $path;
    }

    /**
     * Tell a partner what a Super Admin decided about their short.
     * $outcome: published | restored | rejected | removed. Sent after the
     * response; a failed send never undoes the decision.
     */
    public function notifyShortReviewed(array $short, string $outcome, ?string $remarks): void
    {
        $phone = (string) ($short['agent']['phone'] ?? '');
        if ($phone === '') {
            return;
        }
        $title = trim((string) ($short['title'] ?: $short['caption'] ?: 'Your short'));
        $lines = match ($outcome) {
            'published' => ['✅ *Your video is approved*', $title, '', 'It is now live on Red House:', $this->siteUrl('/shorts/' . $short['id'])],
            'restored' => ['✅ *Your video is back on Red House*', $title, '', $this->siteUrl('/shorts/' . $short['id'])],
            'rejected' => ['❌ *Your video is not approved*', $title, '', "*Remarks:* $remarks", '', 'You can correct the details and send it again, or post a new video:', $this->siteUrl('/agent/shorts')],
            'removed' => ['⚠️ *Your video is removed from Red House*', $title, '', "*Remarks:* $remarks", '', $this->siteUrl('/agent/shorts')],
        };
        \App\Core\Deferred::run(fn () => $this->client()->sendText($phone, implode("\n", $lines), ['purpose' => 'short_review']));
    }

    /**
     * Send a freshly published listing to the poster's own WhatsApp number as
     * a ready-to-forward post: the listing's photos with its full details
     * (price, location, overview, amenities, description, page link) as the
     * caption, in Tamil. The post is forwarded to clients as is.
     * A short confirmation goes first. Failures are swallowed: a
     * notification problem must never fail the listing that triggered it.
     *
     * @return array{sent:bool, reason?:string, httpCode?:int, response?:string}
     */
    public function sendListingShareLink(string $phone, string $kind, array $listing): array
    {
        if (trim($phone) === '') {
            return ['sent' => false, 'reason' => 'no_phone'];
        }

        $label = ucfirst($kind);
        $title = (string) ($listing['title'] ?? $listing['businessName'] ?? $label);
        $meta = [
            'purpose' => 'listing_share',
            'listingKind' => $kind,
            'listingId' => $listing['id'] ?? null,
        ];

        $intro = ["✅ *Your {$label} is live on Red House*", $title];
        if (!empty($listing['expiresAt'])) {
            $intro[] = 'Active until ' . date('d M Y', strtotime((string) $listing['expiresAt']));
        }
        $intro[] = '';
        $intro[] = 'Forward the post below to share it with your clients.';
        $this->client()->sendText($phone, implode("\n", $intro), $meta);

        return $this->sendListingPost($phone, $listing, $meta);
    }

    /**
     * Send the listing post itself: each photo, the first carrying the full
     * details (listingPostText) as its caption. When the gateway can't fetch
     * the first photo (e.g. a local upload URL) the details still go out as
     * plain text.
     *
     * @return array{sent:bool, photos:int, reason?:string, httpCode?:int, response?:string}
     */
    public function sendListingPost(string $phone, array $listing, array $meta, int $maxImages = self::MAX_SHARE_IMAGES): array
    {
        $url = !empty($listing['slug']) ? $this->listingUrl((string) ($meta['listingKind'] ?? 'property'), (string) $listing['slug']) : null;
        $post = $this->listingPostText($listing, $url);
        $title = (string) ($listing['title'] ?? $listing['businessName'] ?? '');

        $images = array_slice($this->shareableImageUrls($listing['images'] ?? []), 0, max(1, $maxImages));
        $first = $images ? $this->client()->sendImage($phone, $post, array_shift($images), $meta) : null;
        if (!$first || !$first['sent']) {
            return $this->client()->sendText($phone, $post, $meta) + ['photos' => 0];
        }
        $photos = 1;
        foreach ($images as $image) {
            $photos += $this->client()->sendImage($phone, $title, $image, $meta)['sent'] ? 1 : 0;
        }
        return $first + ['photos' => $photos];
    }

    /**
     * The listing as a forwardable WhatsApp post, in Tamil: labels, master
     * values (location, type, facing, furnishing, amenities, units) and
     * amounts. Title, description and address are the poster's own text and
     * go out as typed. `*text*` is WhatsApp bold.
     */
    public function listingPostText(array $l, ?string $url = null): string
    {
        $isProject = ($l['listingType'] ?? null) === 'project' || isset($l['builder']);
        $lines = ['*' . ($l['title'] ?? $l['businessName'] ?? '') . '*'];

        $purpose = match ($l['listingType'] ?? null) {
            'rent' => ($l['rentOrLease'] ?? null) === 'lease' ? 'குத்தகை' : 'வாடகை',
            'wanted' => 'தேவை',
            'project' => 'திட்டம்',
            'jv' => 'கூட்டு முயற்சி (JV)',
            null => null,
            default => 'விற்பனை',
        };
        $category = !empty($l['subcategory'])
            ? ($l['subcategoryTa'] ?? $l['subcategory'])
            : ($l['categoryTa'] ?? self::CATEGORY_TA[$l['category'] ?? ''] ?? $l['category'] ?? null);
        $tags = array_filter([$isProject ? 'திட்டம்' : $purpose, $l['typeTa'] ?? $l['type'] ?? null, $category]);
        if ($tags) {
            $lines[] = implode(' · ', array_unique($tags));
        }
        if (!empty($l['builder'])) {
            $lines[] = 'கட்டுநர்: ' . $l['builder'];
        }

        $price = $this->postPrice($l);
        if ($price !== null) {
            $lines[] = '';
            $lines[] = $price;
        }
        // District HQ cities share the district's name, which printed
        // "Madurai, Madurai" — keep each place name once.
        if (!empty($l['preferredLocations']) && count($l['preferredLocations']) > 1) {
            // Wanted post across several cities: one "locality, city, district"
            // entry per preferred location.
            $place = implode(' · ', array_map(
                fn ($loc) => implode(', ', array_unique(array_filter([$loc['locality'] ?? null, $loc['city'] ?? null, $loc['district'] ?? null]))),
                $l['preferredLocations']
            ));
            $lines[] = '*இடங்கள்:* ' . $place;
        } else {
            $localities = !empty($l['localities']) && count($l['localities']) > 1
                ? $l['localities']
                : [$l['localityTa'] ?? $l['locality'] ?? null];
            $place = implode(', ', array_unique(array_filter([
                ...$localities, $l['cityTa'] ?? $l['city'] ?? null, $l['districtTa'] ?? $l['district'] ?? null,
            ])));
            if ($place !== '') {
                $lines[] = '*இடம்:* ' . $place;
            }
        }
        if (!empty($l['address'])) {
            $lines[] = (string) $l['address'];
        }

        $unitCode = (string) ($l['areaUnit'] ?? 'sqft');
        $unit = $this->masterTa('area_units', 'code', 'name_ta', [$unitCode])[0] ?? $unitCode;
        $area = isset($l['areaMin'])
            ? number_format((float) $l['areaMin'])
                . (!empty($l['areaMax']) && $l['areaMax'] != $l['areaMin'] ? ' – ' . number_format((float) $l['areaMax']) : '')
                . " {$unit}"
            : null;
        $perSqft = !empty($l['pricePerSqft']) ? $this->inr((int) $l['pricePerSqft']) : null;
        $facing = !empty($l['facing'])
            ? implode(', ', $this->masterTa('property_facing', 'name', 'name_ta', array_map('trim', explode(',', (string) $l['facing']))))
            : null;
        $status = !empty($l['possessionStatus']) ? (self::POSSESSION_TA[$l['possessionStatus']] ?? $l['possessionStatus']) : null;
        $facts = $isProject
            ? [
                'அளவுகள்' => $area,
                'விலை / சதுர அடி' => $perSqft,
                'மொத்த நிலப்பரப்பு' => !empty($l['totalLandArea']) ? "{$l['totalLandArea']} {$unit}" : null,
                'மொத்த யூனிட்கள்' => $l['totalUnits'] ?? null,
                'கிடைக்கும் யூனிட்கள்' => $l['availableUnits'] ?? null,
                'ஒப்படைப்பு' => $status,
                'RERA' => $l['rera'] ?? null,
            ]
            : [
                'பரப்பளவு' => $area,
                'அளவு (நீளம் × அகலம்)' => !empty($l['plotLength']) && !empty($l['plotWidth']) ? "{$l['plotLength']} × {$l['plotWidth']} அடி" : null,
                'விலை / சதுர அடி' => $perSqft,
                'திசை' => $facing,
                'ஃபர்னிஷிங்' => !empty($l['furnishing']) ? (self::FURNISHING_TA[$l['furnishing']] ?? $l['furnishing']) : null,
                'தளம்' => $l['floor'] ?? null,
                'கட்டிட வயது' => !empty($l['propertyAge'])
                    ? str_replace('-', ' - ', (string) $l['propertyAge']) . ' ஆண்டு'
                    : (!empty($l['ageYears']) ? "{$l['ageYears']} ஆண்டு" : null),
                'நிலை' => $status,
                'பொருள் நிலை' => $l['condition'] ?? null,
                'அனுபவம்' => !empty($l['yearsExperience']) ? "{$l['yearsExperience']} ஆண்டு" : null,
                'RERA' => $l['rera'] ?? null,
            ];
        if (!empty($l['jv']) && is_array($l['jv'])) {
            $jv = $l['jv'];
            $facts = [
                'பரப்பளவு' => !empty($jv['landArea'])
                    ? rtrim(rtrim(number_format((float) $jv['landArea'], 2, '.', ','), '0'), '.') . " {$unit}"
                    : $area,
                'சொத்து வகை' => self::JV_TA['land'][$jv['landType'] ?? ''] ?? null,
                'திட்ட வகை' => implode(', ', array_map(fn ($v) => self::JV_TA['project'][$v] ?? $v, (array) ($jv['projectTypes'] ?? []))),
                'சாலை அகலம்' => !empty($jv['roadWidth'])
                    ? rtrim(rtrim(number_format((float) $jv['roadWidth'], 2, '.', ''), '0'), '.') . ' ' . (($jv['roadWidthUnit'] ?? 'ft') === 'm' ? 'மீட்டர்' : 'அடி')
                    : null,
                'அடையாளம்' => $jv['landmark'] ?? null,
            ];
        }
        $facts = array_filter($facts, static fn ($v) => $v !== null && $v !== '');
        if ($facts) {
            $lines[] = '';
            $lines[] = $isProject ? '*திட்ட விவரங்கள்*' : '*விவரங்கள்*';
            foreach ($facts as $k => $v) {
                $lines[] = "• {$k}: {$v}";
            }
        }

        $amenities = $this->masterTa('amenities', 'code', 'COALESCE(label_ta, label)', $l['amenities'] ?? [], false);
        if ($amenities) {
            $lines[] = '';
            $lines[] = '*வசதிகள்*';
            $lines[] = implode(', ', $amenities);
        }
        if (trim((string) ($l['description'] ?? '')) !== '') {
            $lines[] = '';
            $lines[] = '*விளக்கம்*';
            $lines[] = trim((string) $l['description']);
        }
        if ($url) {
            $lines[] = '';
            $lines[] = $url;
        }
        $phone = preg_replace('/\D+/', '', (string) ($l['contactPhone'] ?? $l['whatsappPhone'] ?? $l['ownerPhone'] ?? ''));
        if (strlen($phone) >= 10) {
            $lines[] = '';
            $lines[] = '*தொடர்புக்கு:* +91' . substr($phone, -10);
        }
        if (!empty($l['publicId'])) {
            $lines[] = 'ஐடி: ' . $l['publicId'];
        }

        // WhatsApp captions cap at 1024 characters; a very long description
        // is trimmed so the photo still goes out with its details.
        $text = implode("\n", $lines);
        return mb_strlen($text) > 1024 ? rtrim(mb_substr($text, 0, 1020)) . '…' : $text;
    }

    /** Joint Venture vocabularies (mirror client/src/lib/jv.js). */
    private const JV_TA = [
        'project' => ['apartment' => 'அடுக்குமாடி', 'layout' => 'மனைப்பிரிவு', 'commercial' => 'வணிகம்', 'villa' => 'வில்லா', 'others' => 'மற்றவை'],
        'land' => ['agriculture' => 'விவசாய நிலம்', 'residential' => 'குடியிருப்பு', 'commercial' => 'வணிகம்', 'industrial' => 'தொழில்துறை', 'others' => 'மற்றவை'],
    ];

    /** "கட்டிடப் பங்கு 60:40 · லாபப் பங்கு · பேசித் தீர்க்கலாம்" — landowner : developer. */
    private function jvTermsTa(array $jv): string
    {
        $ratio = static fn ($pct) => $pct ? ' ' . rtrim(rtrim(number_format((float) $pct, 2, '.', ''), '0'), '.') . ':' . rtrim(rtrim(number_format(100 - (float) $pct, 2, '.', ''), '0'), '.') : '';
        $parts = [];
        foreach ((array) ($jv['terms'] ?? []) as $t) {
            $parts[] = match ($t) {
                'builtup_share' => 'கட்டிடப் பங்கு' . $ratio($jv['ownerBuiltupShare'] ?? null),
                'profit_share' => 'லாபப் பங்கு' . $ratio($jv['ownerProfitShare'] ?? null),
                'negotiable' => 'பேசித் தீர்க்கலாம்',
                default => null,
            };
        }
        return implode(' · ', array_filter($parts));
    }

    /** Property categories are a stored enum with no master table. */
    private const CATEGORY_TA = ['residential' => 'குடியிருப்பு', 'commercial' => 'வணிகம்', 'plot' => 'மனை'];

    /** Furnishing has no master table either (mirrors FURNISHING_TA in client/src/lib/bilingual.js). */
    private const FURNISHING_TA = [
        'Unfurnished' => 'மரச்சாமான்கள் இல்லாதது',
        'Semi-Furnished' => 'பகுதி மரச்சாமான்கள்',
        'Fully-Furnished' => 'முழு மரச்சாமான்கள்',
    ];

    private const PRICE_UNIT_TA = [
        'per_sqft' => 'சதுர அடி', 'per_sqm' => 'சதுர மீட்டர்', 'per_cent' => 'சென்ட்',
        'per_acre' => 'ஏக்கர்', 'per_ground' => 'கிரவுண்ட்',
    ];
    private const POSSESSION_TA = [
        'Ready to Move' => 'உடனடி குடியேற்றம்',
        'Under Construction' => 'கட்டுமானத்தில் உள்ளது',
        'New Launch' => 'புதிய அறிமுகம்',
        'Upcoming' => 'விரைவில் வருகிறது',
    ];

    /** The listing's headline price line, or null when it has none. */
    private function postPrice(array $l): ?string
    {
        $range = function ($min, $max): ?string {
            if ($min === null && $max === null) {
                return null;
            }
            if ($min === null || $max === null || $min === $max) {
                return $this->inr((int) ($min ?? $max));
            }
            return $this->inr((int) $min) . ' – ' . $this->inr((int) $max);
        };
        $type = $l['listingType'] ?? null;
        if ($type === 'jv') {
            return !empty($l['jv']) ? '*JV விதிமுறைகள்:* ' . $this->jvTermsTa($l['jv']) : null;
        }
        if ($type === 'wanted') {
            $v = $range($l['budgetMin'] ?? null, $l['budgetMax'] ?? null);
            return $v ? "*பட்ஜெட்:* {$v}" : null;
        }
        if ($type === 'rent') {
            if (($l['rentOrLease'] ?? null) === 'lease') {
                return !empty($l['leaseDeposit']) ? '*குத்தகை முன்பணம்:* ' . $this->inr((int) $l['leaseDeposit']) : null;
            }
            return !empty($l['monthlyRent']) ? '*மாத வாடகை:* ' . $this->inr((int) $l['monthlyRent']) : null;
        }
        if (!empty($l['price'])) { // product
            $v = $this->inr((int) (!empty($l['discountPrice']) ? $l['discountPrice'] : $l['price']));
            $unit = $l['unitTa'] ?? $l['unit'] ?? null;
            return '*விலை:* ' . $v . ($unit ? " / {$unit}" : '');
        }
        // A layout's price is the unit price the poster entered, never a range
        // worked out from its sites (same as formatListingPrice on the site).
        if ($type === 'project' && empty($l['towers']) && !empty($l['unitPrice'])) {
            $per = self::PRICE_UNIT_TA[$l['priceUnit'] ?? ''] ?? 'யூனிட்';
            return '*யூனிட் விலை:* ' . $this->inr((int) $l['unitPrice']) . " / {$per}";
        }
        $v = $range($l['priceMin'] ?? null, $l['priceMax'] ?? null);
        return $v ? "*சிறந்த விலை:* {$v}" : null;
    }

    /** "₹ 45 லட்சம்", "₹ 1.2 கோடி": formatINR() on the site, in Tamil. */
    private function inr(int $n): string
    {
        $fmt = static fn (float $v, int $dp) => rtrim(rtrim(number_format($v, $dp, '.', ''), '0'), '.');
        return match (true) {
            $n >= 10000000 => '₹ ' . $fmt($n / 10000000, 2) . ' கோடி',
            $n >= 100000 => '₹ ' . $fmt($n / 100000, 2) . ' லட்சம்',
            $n >= 1000 => '₹ ' . $fmt($n / 1000, 1) . ' ஆயிரம்',
            default => '₹ ' . $n,
        };
    }

    /**
     * Tamil names for master values, in the given order. A value with no
     * Tamil (or a failed lookup) falls back to the English value; with
     * $keepMissing false, values not in the table are dropped instead.
     *
     * @param array<int, mixed> $values
     * @return array<int, string>
     */
    private function masterTa(string $table, string $keyCol, string $taExpr, array $values, bool $keepMissing = true): array
    {
        $values = array_values(array_filter($values, static fn ($v) => is_string($v) && $v !== ''));
        if (!$values) {
            return [];
        }
        try {
            $in = implode(',', array_fill(0, count($values), '?'));
            $stmt = \App\Core\Database::connection()->prepare("SELECT {$keyCol}, {$taExpr} FROM {$table} WHERE {$keyCol} IN ($in)");
            $stmt->execute($values);
            $map = $stmt->fetchAll(\PDO::FETCH_KEY_PAIR);
        } catch (\Throwable $e) {
            $map = [];
        }
        $out = [];
        foreach ($values as $v) {
            $ta = trim((string) ($map[$v] ?? ''));
            if ($ta !== '') {
                $out[] = $ta;
            } elseif ($keepMissing) {
                $out[] = $v;
            }
        }
        return $out;
    }

    /** Photos sent per share — enough to show the listing without flooding the chat. */
    private const MAX_SHARE_IMAGES = 5;

    /**
     * Absolute, publicly fetchable URLs for a listing's images. Stored paths
     * are usually absolute upload URLs, but seeded rows may be relative to
     * the API host. Localhost / private-network URLs are dropped: the gateway
     * fetches the file itself and would reject them.
     *
     * @param array<int, string> $paths
     * @return array<int, string>
     */
    private function shareableImageUrls(array $paths): array
    {
        $base = rtrim((string) Env::get('APP_URL', ''), '/');
        $out = [];
        foreach ($paths as $path) {
            $path = trim((string) $path);
            if ($path === '') {
                continue;
            }
            if (!preg_match('#^https?://#i', $path)) {
                if ($base === '') {
                    continue;
                }
                $path = $base . '/' . ltrim($path, '/');
            }
            $host = (string) parse_url($path, PHP_URL_HOST);
            if ($host === '' || $host === 'localhost'
                || (filter_var($host, FILTER_VALIDATE_IP)
                    && !filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE))) {
                continue;
            }
            $out[] = $path;
            if (count($out) >= self::MAX_SHARE_IMAGES) {
                break;
            }
        }
        return $out;
    }

    /**
     * Phone number of the channel partner a listing was assigned to.
     *
     * `agents` itself has no phone column — the number lives on the linked
     * `users` row — so this joins the two. Returns null when the poster is a
     * plain owner with no agent profile, which is the common case and not an
     * error.
     */
    public function assignedAgentPhone(?int $agentId): ?string
    {
        if (!$agentId) {
            return null;
        }
        try {
            $stmt = \App\Core\Database::connection()->prepare(
                'SELECT u.phone FROM agents a
                 JOIN users u ON u.id = a.user_id
                 WHERE a.id = :id AND a.deleted_at IS NULL
                 LIMIT 1'
            );
            $stmt->execute(['id' => $agentId]);
            $phone = $stmt->fetchColumn();
            return $phone ? (string) $phone : null;
        } catch (\Throwable $e) {
            \App\Core\Logger::error('Agent phone lookup failed: ' . $e->getMessage());
            return null;
        }
    }

    /** `settings` key holding the office numbers that get every new listing. */
    public const RECIPIENTS_SETTING = 'whatsapp_listing_recipients';

    /** Upper bound on partners alerted per listing, so one post can't flood the gateway. */
    private const MAX_PARTNER_ALERTS = 50;

    /**
     * WhatsApp a freshly published listing of any kind:
     *   - the poster (assigned channel partner and/or the number typed on the
     *     form) gets "your listing is live" plus the forwardable post;
     *   - the office numbers from Admin → WhatsApp Gateway and every channel
     *     partner serving the listing's district/city get a "new listing"
     *     alert with its link.
     *
     * Each number is messaged once. Sending runs after the response is
     * delivered (Deferred), so publishing never waits on the gateway, and a
     * gateway outage never fails the listing.
     */
    public function notifyListingPublished(string $kind, array $mapped, ?string $formPhone = null): void
    {
        try {
            $posters = $this->uniquePhones([$this->assignedAgentPhone($mapped['agentId'] ?? null), $formPhone]);
            $others = array_values(array_diff(
                $this->uniquePhones([...$this->officeRecipients(), ...$this->partnersServing($mapped)]),
                $posters
            ));
        } catch (\Throwable $e) {
            \App\Core\Logger::error('WhatsApp recipient lookup failed: ' . $e->getMessage());
            return;
        }

        \App\Core\Deferred::run(function () use ($kind, $mapped, $posters, $others) {
            foreach ($posters as $phone) {
                try {
                    $this->sendListingShareLink($phone, $kind, $mapped);
                } catch (\Throwable $e) {
                    \App\Core\Logger::error('WhatsApp share link failed: ' . $e->getMessage());
                }
            }
            foreach ($others as $phone) {
                try {
                    $this->sendNewListingAlert($phone, $kind, $mapped);
                } catch (\Throwable $e) {
                    \App\Core\Logger::error('WhatsApp new-listing alert failed: ' . $e->getMessage());
                }
            }
        });
    }

    /**
     * "New listing" alert for the office and matching partners: a header with
     * the listing's link, then the post with its first photo only — a full
     * five-photo post to every partner would flood their chats.
     */
    public function sendNewListingAlert(string $phone, string $kind, array $listing): array
    {
        $meta = [
            'purpose' => 'listing_broadcast',
            'listingKind' => $kind,
            'listingId' => $listing['id'] ?? null,
        ];
        $label = match (true) {
            ($listing['listingType'] ?? null) === 'wanted' => 'Requirement (Wanted)',
            ($listing['listingType'] ?? null) === 'jv' => 'Joint Venture',
            $kind === 'property' && ($listing['listingType'] ?? null) === 'rent' => 'Rental Property',
            default => ucfirst($kind),
        };
        $intro = ["🆕 *New {$label} posted on Red House*"];
        if (!empty($listing['slug'])) {
            $intro[] = $this->listingUrl($kind, (string) $listing['slug']);
        }
        $this->client()->sendText($phone, implode("\n", $intro), $meta);

        return $this->sendListingPost($phone, $listing, $meta, 1);
    }

    /**
     * Office numbers configured in Admin → WhatsApp Gateway, stored as one
     * comma/newline separated `settings` value.
     *
     * @return array<int, string>
     */
    public function officeRecipients(): array
    {
        try {
            $stmt = \App\Core\Database::connection()->prepare('SELECT value FROM settings WHERE `key` = :k LIMIT 1');
            $stmt->execute(['k' => self::RECIPIENTS_SETTING]);
            $raw = (string) ($stmt->fetchColumn() ?: '');
        } catch (\Throwable $e) {
            \App\Core\Logger::error('WhatsApp office recipients lookup failed: ' . $e->getMessage());
            return [];
        }
        return $this->uniquePhones(preg_split('/[\s,;]+/', $raw) ?: []);
    }

    /**
     * Phones of active channel partners serving any of the listing's
     * locations: registered in or serving that district or city, or already holding an
     * active property there. A Wanted post counts every preferred location;
     * a listing with no location (most products) matches nobody.
     *
     * @return array<int, string>
     */
    public function partnersServing(array $listing): array
    {
        $locations = !empty($listing['preferredLocations'])
            ? $listing['preferredLocations']
            : [['district' => $listing['district'] ?? null, 'city' => $listing['city'] ?? null]];

        $leads = new \App\Repositories\SearchLeadRepository();
        $db = \App\Core\Database::connection();
        // Service areas (schema_v29): a whole-district area, or a town area
        // in that district matching the listing's town.
        $hasAreas = (new \App\Repositories\AgentServiceAreaRepository())->exists();
        $areaMatch = $hasAreas
            ? " OR EXISTS (SELECT 1 FROM agent_service_areas s
                             JOIN districts sd ON sd.id = s.district_id
                             LEFT JOIN cities sc ON sc.id = s.city_id
                            WHERE s.agent_id = a.id AND sd.name = :district2
                              AND (s.city_id IS NULL OR sc.name = :city2))"
            : '';
        $stmt = $db->prepare(
            "SELECT DISTINCT u.phone
               FROM agents a
               JOIN users u ON u.id = a.user_id AND u.deleted_at IS NULL AND u.status = 'active'
               LEFT JOIN districts d ON d.id = a.district_id
               LEFT JOIN cities c ON c.id = a.city_id
              WHERE a.deleted_at IS NULL AND a.suspended = 0
                AND u.phone IS NOT NULL AND u.phone <> ''
                AND (d.name = :district OR c.name = :city$areaMatch)"
        );

        $phones = [];
        foreach ($locations as $loc) {
            $district = trim((string) ($loc['district'] ?? ''));
            $city = trim((string) ($loc['city'] ?? ''));
            if ($district === '' && $city === '') {
                continue;
            }
            $stmt->execute(['district' => $district, 'city' => $city]
                + ($hasAreas ? ['district2' => $district, 'city2' => $city] : []));
            array_push($phones, ...$stmt->fetchAll(\PDO::FETCH_COLUMN));
            foreach ($leads->agentsServingLocality($city ?: null, $district ?: null) as $row) {
                $phones[] = $row['phone'] ?? null;
            }
        }
        return array_slice($this->uniquePhones($phones), 0, self::MAX_PARTNER_ALERTS);
    }

    /**
     * Valid Indian mobiles as bare 10-digit strings, de-duplicated, so
     * "+91 73057 68642" and "7305768642" count as one recipient.
     *
     * @param array<int, mixed> $phones
     * @return array<int, string>
     */
    private function uniquePhones(array $phones): array
    {
        $out = [];
        foreach ($phones as $phone) {
            $digits = preg_replace('/\D+/', '', (string) $phone) ?? '';
            if (strlen($digits) === 11 && str_starts_with($digits, '0')) {
                $digits = substr($digits, 1);
            }
            if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
                $digits = substr($digits, 2);
            }
            if (strlen($digits) === 10 && !in_array($digits, $out, true)) {
                $out[] = $digits;
            }
        }
        return $out;
    }

    /** Remind a channel partner that a listing expires in `$days` days. */
    public function sendExpiryReminder(string $phone, string $kind, array $listing, int $days): array
    {
        $label = ucfirst($kind);
        $title = $listing['title'] ?? $listing['business_name'] ?? 'Your listing';
        $url = !empty($listing['slug']) ? $this->listingUrl($kind, (string) $listing['slug']) : null;

        $lines = [
            "*{$label} expiring in {$days} " . ($days === 1 ? "day" : "days") . "*",
            '',
            $title,
            'Expires on ' . date('d M Y', strtotime((string) ($listing['expires_at'] ?? 'now'))),
            '',
            'Renew it from your dashboard to keep it visible to buyers.',
        ];
        if ($url) {
            $lines[] = $url;
        }

        return $this->client()->sendText($phone, implode("\n", $lines), [
            'purpose' => 'expiry_reminder',
            'listingKind' => $kind,
            'listingId' => $listing['id'] ?? null,
        ]);
    }

    /** Build a wa.me link that pre-fills the outgoing text. */
    public function link(string $phone, string $message): string
    {
        $digits = preg_replace('/\D+/', '', $phone);
        if (strlen($digits) === 10) {
            $digits = '91' . $digits;
        }
        return 'https://wa.me/' . $digits . '?text=' . rawurlencode($message);
    }

    /**
     * WhatsApp a hero-search lead to the matched channel partners (those who
     * posted a matching listing in the searched place), the office numbers
     * from Admin → WhatsApp Gateway and every super admin account.
     * Runs after the response (Deferred) like notifyListingPublished, so the
     * buyer's search never waits on the gateway.
     *
     * @return int number of distinct recipients queued
     */
    public function notifySearchLead(array $agents, array $lead): int
    {
        try {
            $partners = $this->uniquePhones(array_column($agents, 'phone'));
            $office = array_values(array_diff(
                $this->uniquePhones([...$this->officeRecipients(), ...$this->superAdminPhones()]),
                $partners
            ));
        } catch (\Throwable $e) {
            \App\Core\Logger::error('Search lead WhatsApp recipient lookup failed: ' . $e->getMessage());
            return 0;
        }

        $place = implode(', ', array_unique(array_filter([
            $lead['locality'] ?? null, $lead['city'] ?? null, $lead['district'] ?? null,
        ])));
        $lines = ['🔔 *New buyer enquiry on Red House*'];
        if (!empty($lead['looking_for'])) {
            $lines[] = 'Looking for: ' . $lead['looking_for'];
        }
        $lines[] = 'Area: ' . ($place !== '' ? $place : '—');
        if (!empty($lead['name'])) {
            $lines[] = 'Name: ' . $lead['name'];
        }
        $lines[] = 'Phone: ' . ($lead['phone'] ?? '—');
        $partnerBody = implode("\n", [...$lines, '', 'Call the buyer now - they are searching where you have listings.']);
        $officeBody = implode("\n", [...$lines, '', 'Partners notified: ' . count($partners)]);
        $meta = ['purpose' => 'search_lead', 'listingKind' => null, 'listingId' => null];

        \App\Core\Deferred::run(function () use ($partners, $office, $partnerBody, $officeBody, $meta) {
            foreach ($partners as $phone) {
                try {
                    $this->client()->sendText($phone, $partnerBody, $meta);
                } catch (\Throwable $e) {
                    \App\Core\Logger::error('Search lead WhatsApp to partner failed: ' . $e->getMessage());
                }
            }
            foreach ($office as $phone) {
                try {
                    $this->client()->sendText($phone, $officeBody, $meta);
                } catch (\Throwable $e) {
                    \App\Core\Logger::error('Search lead WhatsApp to office failed: ' . $e->getMessage());
                }
            }
        });

        return count($partners) + count($office);
    }

    /**
     * Phones on active super admin accounts (role_id 1).
     *
     * @return array<int, string>
     */
    public function superAdminPhones(): array
    {
        try {
            $stmt = \App\Core\Database::connection()->query(
                "SELECT phone FROM users
                  WHERE role_id = 1 AND deleted_at IS NULL AND status = 'active'
                    AND phone IS NOT NULL AND phone <> ''"
            );
            return $this->uniquePhones($stmt->fetchAll(\PDO::FETCH_COLUMN));
        } catch (\Throwable $e) {
            \App\Core\Logger::error('Super admin phone lookup failed: ' . $e->getMessage());
            return [];
        }
    }
}
