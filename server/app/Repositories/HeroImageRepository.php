<?php

namespace App\Repositories;

class HeroImageRepository extends BaseRepository
{
    protected string $table = 'hero_images';

    /** Active images for the public hero slider, in display order. */
    public function activeOrdered(): array
    {
        return $this->db()
            ->query('SELECT id, image_url, sort_order FROM hero_images WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
            ->fetchAll();
    }

    public function allOrdered(): array
    {
        return $this->db()
            ->query('SELECT * FROM hero_images ORDER BY sort_order ASC, id ASC')
            ->fetchAll();
    }
}
