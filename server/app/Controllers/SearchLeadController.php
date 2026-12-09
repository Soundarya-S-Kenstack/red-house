<?php

namespace App\Controllers;

use App\Core\Request;
use App\Repositories\EnquiryRepository;
use App\Repositories\SearchLeadRepository;
use App\Repositories\UserRepository;
use App\Services\WhatsAppService;
use App\Validators\Validator;

/**
 * Search Leads — captures phone numbers submitted from the locality search
 * modal and fans it out by WhatsApp to every channel partner who has posted
 * the same kind of listing in the searched town (or district): Sell reaches
 * sale posts and projects; Rent, Wanted, JV, PG, Projects, Services and
 * Products each reach their own kind (SEARCH_TYPES). Matched by id, never
 * by name. The office numbers and super admins get every lead.
 * No SMS is sent.
 *
 *  POST /api/search-leads              — public: capture phone + locality
 *  GET  /api/admin/search-leads        — admin: recent leads
 */
class SearchLeadController
{
    private SearchLeadRepository $repo;
    private EnquiryRepository $enquiries;

    public function __construct()
    {
        $this->repo = new SearchLeadRepository();
        $this->enquiries = new EnquiryRepository();
    }

    public function store(Request $request): array
    {
        $input = $request->all();
        $data = (new Validator())->validate($input, [
            'phone' => 'required|phone',
        ]);

        $searchType = (string) ($input['searchType'] ?? '');
        $lookingFor = $this->lookingFor($searchType, $input['category'] ?? null);
        $place = $input['searchQuery'] ?? $input['q'] ?? null;

        $lead = [
            'phone'          => $data['phone'],
            'name'           => $this->buyerName($request, $input['name'] ?? null),
            'locality'       => $input['locality'] ?? null,
            'city'           => $input['city'] ?? null,
            'district'       => $input['district'] ?? null,
            // "Buy · Apartment — Anna Nagar": what and where, so the admin
            // list and the partner alerts both say what the buyer wants.
            'search_query'   => mb_substr(implode(' — ', array_filter([$lookingFor, $place])), 0, 255) ?: null,
            'sent_to_agents' => 0,
            'agents_notified'=> 0,
            'ip'             => $request->ip(),
            'user_agent'     => $request->userAgent(),
        ];
        $id = $this->repo->insert($lead);
        $lead['looking_for'] = $lookingFor;

        // The hero picker sends ids; older cached bundles send names only,
        // which resolveLocation scopes to their parent before matching.
        $loc = $this->repo->resolveLocation(
            [
                'district_id' => $input['districtId'] ?? null,
                'city_id'     => $input['cityId'] ?? null,
                'area_id'     => $input['areaId'] ?? null,
            ],
            $lead
        );
        $kinds = self::SEARCH_TYPES[$searchType][0] ?? self::SELL_KINDS;
        $agents = $this->repo->nearbyAgents($loc, $kinds);

        // WhatsApp goes to the partners plus the office numbers and super
        // admins, so admin hears about every lead even when no partner
        // matched. Sending is deferred until after the response.
        $whatsappQueued = (new WhatsAppService())->notifySearchLead($agents, $lead);

        $enquiryCount = 0;
        if ($agents) {
            // Write one enquiry row per matched agent so the lead surfaces in
            // that partner's "Leads / Enquiries" page. Attach it to the agent's
            // sample listing (sample_listing_id comes from the repo match).
            $enquiryCount = $this->recordEnquiriesForAgents($agents, $lead);

            $this->repo->update($id, [
                'sent_to_agents'  => 1,
                'agents_notified' => count($agents),
            ]);
        }

        return [
            'leadId'          => $id,
            'agentsMatched'   => count($agents),
            'listingKinds'    => $kinds,
            'enquiriesLogged' => $enquiryCount,
            'whatsappQueued'  => $whatsappQueued,
        ];
    }

    /** A Sell search (and an unknown tab) reaches sale posts and projects. */
    private const SELL_KINDS = ['sell', 'project'];

    /**
     * Hero-search tab => [kinds of listing whose posters get the lead (see
     * SearchLeadRepository::LISTING_FILTERS), label]. Each tab reaches the
     * partners who posted that same kind of listing in the searched place.
     */
    private const SEARCH_TYPES = [
        'buy'               => [self::SELL_KINDS, 'Buy'],
        'rent'              => [['rent'], 'Rent'],
        'wanted_buy'        => [['wanted_buy'], 'Wanted (to buy)'],
        'wanted_rent_lease' => [['wanted_rent_lease'], 'Wanted (to rent)'],
        'jv'                => [['jv'], 'Joint venture'],
        'pg'                => [['pg'], 'PG / Hostel'],
        'project'           => [['project'], 'New project'],
        'service'           => [['service'], 'Service'],
        'product'           => [['product'], 'Product'],
    ];

    /** "Buy · Apartment", "Service · Plumbing" — null when nothing was sent. */
    private function lookingFor(string $searchType, ?string $category): ?string
    {
        $label = self::SEARCH_TYPES[$searchType][1] ?? null;
        $category = $category !== null ? trim(mb_substr($category, 0, 80)) : '';
        $parts = array_filter([$label, $category !== '' ? $category : null]);
        return $parts ? implode(' · ', $parts) : null;
    }

    /** Typed name, else the signed-in buyer's account name. */
    private function buyerName(Request $request, ?string $typed): ?string
    {
        $typed = $typed !== null ? trim(mb_substr($typed, 0, 150)) : '';
        if ($typed !== '') return $typed;
        if (empty($request->userId)) return null;
        $user = (new UserRepository())->find((int) $request->userId);
        return $user['name'] ?? null;
    }

    /**
     * Insert an enquiry row per matched agent so the search lead lands in
     * their "Leads / Enquiries" page. Silent on failure — the lead capture
     * itself must not roll back because one FK lookup missed.
     */
    private function recordEnquiriesForAgents(array $agents, array $lead): int
    {
        $areaLabel = $lead['locality'] ?? $lead['city'] ?? $lead['district'] ?? 'your area';
        $wants     = $lead['looking_for'] ?? '';
        $message   = trim(sprintf(
            'New buyer search from Red House. Looking in %s.%s',
            $areaLabel,
            $wants !== '' ? ' Wants: ' . $wants . '.' : ''
        ));

        $count = 0;
        foreach ($agents as $agent) {
            // Enquiries can only point at a property or a project; a partner
            // with neither still gets the SMS and WhatsApp.
            $propertyId = (int) ($agent['sample_listing_id'] ?? 0);
            $projectId  = (int) ($agent['sample_project_id'] ?? 0);
            if ($propertyId <= 0 && $projectId <= 0) continue;
            try {
                $this->enquiries->insert([
                    'listing_type' => $propertyId > 0 ? 'property' : 'project',
                    'listing_id'   => $propertyId > 0 ? $propertyId : $projectId,
                    'user_id'      => null,
                    'name'         => $lead['name'] ?? 'Buyer',
                    'phone'        => $lead['phone'],
                    'email'        => null,
                    'message'      => substr($message, 0, 500),
                    'status'       => 'new',
                ]);
                $count++;
            } catch (\Throwable $e) {
                // ignore — one bad row shouldn't kill the fan-out
            }
        }
        return $count;
    }

    public function adminIndex(Request $request): array
    {
        $limit = (int) ($request->allQuery()['limit'] ?? 100);
        $rows = $this->repo->recent(max(1, min(500, $limit)));
        return ['data' => array_map([$this, 'mapRow'], $rows)];
    }

    private function mapRow(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'phone' => $row['phone'],
            'name' => $row['name'],
            'locality' => $row['locality'],
            'city' => $row['city'],
            'district' => $row['district'],
            'searchQuery' => $row['search_query'],
            'sentToAgents' => (bool) $row['sent_to_agents'],
            'agentsNotified' => (int) $row['agents_notified'],
            'createdAt' => $row['created_at'],
        ];
    }
}
