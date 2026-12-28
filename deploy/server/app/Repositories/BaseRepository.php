<?php

namespace App\Repositories;

use App\Core\Database;
use PDO;

abstract class BaseRepository
{
    protected string $table;
    protected string $primaryKey = 'id';
    protected bool $softDeletes = false;

    /** @var array<string,bool> */
    private static array $columnCache = [];

    /**
     * Whether this table has a column yet — lets a write skip a column a
     * not-yet-migrated DB lacks instead of 500ing the whole post.
     */
    public function hasColumn(string $column): bool
    {
        $key = $this->table . '.' . $column;
        if (!array_key_exists($key, self::$columnCache)) {
            $stmt = $this->db()->prepare(
                'SELECT COUNT(*) FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
            );
            $stmt->execute(['t' => $this->table, 'c' => $column]);
            self::$columnCache[$key] = (int) $stmt->fetchColumn() > 0;
        }
        return self::$columnCache[$key];
    }

    protected function db(): PDO
    {
        return Database::connection();
    }

    public function find(int|string $id): ?array
    {
        $sql = "SELECT * FROM {$this->table} WHERE {$this->primaryKey} = :id";
        if ($this->softDeletes) {
            $sql .= ' AND deleted_at IS NULL';
        }
        $stmt = $this->db()->prepare($sql);
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findBy(string $column, mixed $value): ?array
    {
        $sql = "SELECT * FROM {$this->table} WHERE {$column} = :value";
        if ($this->softDeletes) {
            $sql .= ' AND deleted_at IS NULL';
        }
        $stmt = $this->db()->prepare($sql);
        $stmt->execute(['value' => $value]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /**
     * True when any row — soft-deleted ones included — holds this value.
     * Use for unique-index columns (e.g. slug): a soft-deleted row still
     * occupies the index, so findBy() would report the value as free and
     * the INSERT would fail with a duplicate key.
     */
    public function existsAnyBy(string $column, mixed $value): bool
    {
        $stmt = $this->db()->prepare("SELECT 1 FROM {$this->table} WHERE {$column} = :value LIMIT 1");
        $stmt->execute(['value' => $value]);
        return (bool) $stmt->fetchColumn();
    }

    public function all(): array
    {
        $sql = "SELECT * FROM {$this->table}";
        if ($this->softDeletes) {
            $sql .= ' WHERE deleted_at IS NULL';
        }
        return $this->db()->query($sql)->fetchAll();
    }

    public function insert(array $data): int
    {
        $columns = array_keys($data);
        $placeholders = array_map(fn($c) => ":$c", $columns);
        $sql = "INSERT INTO {$this->table} (" . implode(', ', $columns) . ') VALUES (' . implode(', ', $placeholders) . ')';
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($data);
        return (int) $this->db()->lastInsertId();
    }

    public function update(int|string $id, array $data): bool
    {
        $set = implode(', ', array_map(fn($c) => "$c = :$c", array_keys($data)));
        $sql = "UPDATE {$this->table} SET {$set} WHERE {$this->primaryKey} = :__id";
        $stmt = $this->db()->prepare($sql);
        return $stmt->execute(array_merge($data, ['__id' => $id]));
    }

    public function delete(int|string $id): bool
    {
        if ($this->softDeletes) {
            return $this->update($id, ['deleted_at' => date('Y-m-d H:i:s')]);
        }
        $stmt = $this->db()->prepare("DELETE FROM {$this->table} WHERE {$this->primaryKey} = :id");
        return $stmt->execute(['id' => $id]);
    }

    public function count(string $where = '1=1', array $params = []): int
    {
        $sql = "SELECT COUNT(*) AS c FROM {$this->table} WHERE {$where}";
        if ($this->softDeletes) {
            $sql .= ' AND deleted_at IS NULL';
        }
        $stmt = $this->db()->prepare($sql);
        $stmt->execute($params);
        return (int) $stmt->fetch()['c'];
    }
}
