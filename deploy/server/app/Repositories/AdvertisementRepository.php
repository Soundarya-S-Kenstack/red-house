<?php

namespace App\Repositories;

class AdvertisementRepository extends BaseRepository
{
    protected string $table = 'advertisements';

    /**
     * Attach multiple images to advertisements.
     * Falls back to the existing image_url for old advertisements.
     */
    private function attachImages(array $advertisements): array
    {
        if (empty($advertisements)) {
            return $advertisements;
        }

        $ids = array_values(array_unique(array_map(
            'intval',
            array_column($advertisements, 'id')
        )));

        $placeholders = implode(',', array_fill(0, count($ids), '?'));

        $stmt = $this->db()->prepare("
            SELECT id, advertisement_id, image_path, display_order
            FROM advertisement_images
            WHERE advertisement_id IN ($placeholders)
            ORDER BY display_order ASC, id ASC
        ");

        $stmt->execute($ids);

        $imagesByAdvertisement = [];

        foreach ($stmt->fetchAll() as $image) {
            $advertisementId = (int) $image['advertisement_id'];

            $imagesByAdvertisement[$advertisementId][] = [
                'id' => (int) $image['id'],
                'image_url' => $image['image_path'],
                'display_order' => (int) $image['display_order'],
            ];
        }

        foreach ($advertisements as &$advertisement) {
            $id = (int) $advertisement['id'];

            $images = $imagesByAdvertisement[$id] ?? [];

            // Backward compatibility with existing advertisements.
            if (empty($images) && !empty($advertisement['image_url'])) {
                $images[] = [
                    'id' => null,
                    'image_url' => $advertisement['image_url'],
                    'display_order' => 0,
                ];
            }

            $advertisement['images'] = $images;

            $advertisement['image_urls'] = array_column(
                $images,
                'image_url'
            );

            // Keep the original field for existing frontend components.
            if (empty($advertisement['image_url']) && !empty($images)) {
                $advertisement['image_url'] = $images[0]['image_url'];
            }
        }

        unset($advertisement);

        return $advertisements;
    }

    /**
     * Save multiple images for an advertisement.
     * Replaces the existing image collection.
     */
    public function syncImages(int $advertisementId, array $imageUrls): void
    {
        $imageUrls = array_values(array_unique(array_filter(
            array_map(
                static fn($url) => trim((string) $url),
                $imageUrls
            ),
            static fn($url) => $url !== ''
        )));

        $db = $this->db();

        $db->beginTransaction();

        try {
            $delete = $db->prepare("
                DELETE FROM advertisement_images
                WHERE advertisement_id = :advertisement_id
            ");

            $delete->execute([
                'advertisement_id' => $advertisementId,
            ]);

            $insert = $db->prepare("
                INSERT INTO advertisement_images
                    (advertisement_id, image_path, display_order)
                VALUES
                    (:advertisement_id, :image_path, :display_order)
            ");

            foreach ($imageUrls as $index => $imageUrl) {
                $insert->execute([
                    'advertisement_id' => $advertisementId,
                    'image_path' => $imageUrl,
                    'display_order' => $index,
                ]);
            }

            $db->commit();
        } catch (\Throwable $e) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }

            throw $e;
        }
    }

    /**
     * Active advertisements for a placement.
     */
    public function activeForPlacement(string $placement): array
    {
        $sql = "
            SELECT id, agent_id, placement, title, image_url, content
            FROM advertisements
            WHERE placement = :placement
              AND is_active = 1
              AND (start_date IS NULL OR start_date <= CURDATE())
              AND (end_date IS NULL OR end_date >= CURDATE())
            ORDER BY id DESC
        ";

        $stmt = $this->db()->prepare($sql);
        $stmt->execute(['placement' => $placement]);

        return $this->attachImages($stmt->fetchAll());
    }

    /**
     * All advertisements belonging to one agent.
     */
    public function allForAgent(int $agentId): array
    {
        $stmt = $this->db()->prepare("
            SELECT *
            FROM advertisements
            WHERE agent_id = :agent_id
              AND placement = 'agent_profile'
            ORDER BY id DESC
        ");

        $stmt->execute(['agent_id' => $agentId]);

        return $this->attachImages($stmt->fetchAll());
    }

    /**
     * Find an advertisement belonging to the specified agent.
     */
    public function findForAgent(int $id, int $agentId): ?array
    {
        $stmt = $this->db()->prepare("
            SELECT *
            FROM advertisements
            WHERE id = :id
              AND agent_id = :agent_id
              AND placement = 'agent_profile'
            LIMIT 1
        ");

        $stmt->execute([
            'id' => $id,
            'agent_id' => $agentId,
        ]);

        $advertisement = $stmt->fetch();

        if (!$advertisement) {
            return null;
        }

        $result = $this->attachImages([$advertisement]);

        return $result[0];
    }

    /**
     * Active advertisements displayed on a public agent profile.
     */
    public function activeForAgent(int $agentId): array
    {
        $stmt = $this->db()->prepare("
            SELECT id, agent_id, title, image_url, content,
                   start_date, end_date, is_active
            FROM advertisements
            WHERE agent_id = :agent_id
              AND placement = 'agent_profile'
              AND is_active = 1
              AND (start_date IS NULL OR start_date <= CURDATE())
              AND (end_date IS NULL OR end_date >= CURDATE())
            ORDER BY id DESC
        ");

        $stmt->execute(['agent_id' => $agentId]);

        return $this->attachImages($stmt->fetchAll());
    }

    /**
     * Existing admin advertisement listing.
     */
    public function allNewestFirst(): array
    {
        $advertisements = $this->db()
            ->query('SELECT * FROM advertisements ORDER BY id DESC')
            ->fetchAll();

        return $this->attachImages($advertisements);
    }
}
