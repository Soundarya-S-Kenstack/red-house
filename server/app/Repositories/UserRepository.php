<?php

namespace App\Repositories;

class UserRepository extends BaseRepository
{
    protected string $table = 'users';
    protected bool $softDeletes = true;

    public function findByEmail(string $email): ?array
    {
        return $this->findBy('email', $email);
    }

    public function findByPhone(string $phone): ?array
    {
        return $this->findBy('phone', $phone);
    }

    public function findByUuid(string $uuid): ?array
    {
        return $this->findBy('uuid', $uuid);
    }
}
