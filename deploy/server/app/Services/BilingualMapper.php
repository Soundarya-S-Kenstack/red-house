<?php

namespace App\Services;

/**
 * Shared serialization helper for master-data values that carry an English
 * name and a Tamil one.
 *
 * Every list/detail endpoint returns master values as plain English strings
 * (`"district": "Namakkal"`), which the public pages render directly. Rather
 * than change those keys — every existing filter, card and detail view reads
 * them, and the search filters match on the English string — the Tamil is
 * added alongside under a `*Ta` key:
 *
 *     'district'   => 'Namakkal',
 *     'districtTa' => 'நாமக்கல்',
 *
 * The client's `pairOf()` helper joins the two back together for display. A
 * row with no translation yields null, which the client renders as the
 * English value alone.
 */
trait BilingualMapper
{
    /**
     * The Tamil counterpart of a joined master column, or null.
     *
     * Normalises empty strings to null so the client only has to test for a
     * falsy value, and never renders a stray separator for a row whose
     * name_ta column exists but was never filled in.
     */
    protected function ta(array $row, string $key): ?string
    {
        $value = $row[$key] ?? null;
        if (!is_string($value)) {
            return null;
        }
        $value = trim($value);
        return $value === '' ? null : $value;
    }
}
