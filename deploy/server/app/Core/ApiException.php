<?php

namespace App\Core;

class ApiException extends \RuntimeException
{
    private array $errors;

    public function __construct(string $message, int $statusCode = 400, array $errors = [])
    {
        parent::__construct($message, $statusCode);
        $this->errors = $errors;
    }

    public function errors(): array
    {
        return $this->errors;
    }

    public function statusCode(): int
    {
        return $this->getCode() ?: 400;
    }
}
