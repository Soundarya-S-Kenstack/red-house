<?php

namespace App\Validators;

use App\Core\ApiException;

/**
 * Minimal rule-based validator. Rules are pipe-separated strings, e.g.
 * "required|email" or "required|numeric|min:1".
 */
class Validator
{
    /**
     * Phone fields a listing payload may carry (dot = nested key). The
     * WhatsApp share link is sent to these, and buyers call them, so none may
     * be saved unless it is a real 10-digit Indian mobile.
     */
    public const LISTING_PHONE_FIELDS = [
        'agent.phone' => 'Contact phone',
        'contactPhone' => 'Contact number',
        'whatsappPhone' => 'WhatsApp number',
    ];

    /**
     * Rejects the request when any listed phone field is present but not a
     * valid mobile. Formatting noise (+91, spaces, dashes) is tolerated; the
     * digits must still be a 10-digit number starting 6-9. The field-rule
     * syntax above can't reach nested keys like agent.phone, which is how an
     * invalid number got published before.
     *
     * Returns $data with every valid phone rewritten to its bare 10 digits, so
     * "+91 73057 68642" is stored the same way as "7305768642".
     *
     * @param array<string,string> $fields path => human label
     */
    public static function assertPhones(array $data, array $fields = self::LISTING_PHONE_FIELDS): array
    {
        $errors = [];
        foreach ($fields as $path => $label) {
            $value = $data;
            foreach (explode('.', $path) as $key) {
                $value = is_array($value) && array_key_exists($key, $value) ? $value[$key] : null;
            }
            if ($value === null || (is_string($value) && trim($value) === '')) {
                continue;
            }
            $digits = preg_replace('/\D+/', '', (string) $value) ?? '';
            if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
                $digits = substr($digits, 2);
            } elseif (strlen($digits) === 11 && str_starts_with($digits, '0')) {
                $digits = substr($digits, 1); // trunk-prefixed "09876543210"
            }
            if (!preg_match('/^[6-9]\d{9}$/', $digits)) {
                $errors[$path] = ["$label must be a valid 10-digit Indian mobile number"];
                continue;
            }
            $ref = &$data;
            foreach (explode('.', $path) as $key) {
                $ref = &$ref[$key];
            }
            $ref = $digits;
            unset($ref);
        }
        if ($errors) {
            throw new ApiException('Validation failed', 422, $errors);
        }
        return $data;
    }

    private array $errors = [];

    /** Field name => human label, e.g. ['businessName' => 'Business name']. */
    private array $labels = [];

    /**
     * @param array $labels Optional human-readable field names used in error
     *                      messages. Without them the raw key leaks to the UI
     *                      ("businessName is required"), which reads as a bug
     *                      to the person filling in the form.
     */
    public function validate(array $data, array $rules, array $labels = []): array
    {
        $this->labels = $labels;

        foreach ($rules as $field => $ruleString) {
            $rulesArr = explode('|', $ruleString);
            $value = $data[$field] ?? null;

            foreach ($rulesArr as $rule) {
                [$name, $param] = str_contains($rule, ':') ? explode(':', $rule, 2) : [$rule, null];
                $this->applyRule($field, $value, $name, $param);
            }
        }

        if (!empty($this->errors)) {
            throw new ApiException('Validation failed', 422, $this->errors);
        }

        return $data;
    }

    private function applyRule(string $field, mixed $value, string $rule, ?string $param): void
    {
        switch ($rule) {
            case 'required':
                if ($value === null || $value === '') {
                    $this->addError($field, "$field is required");
                }
                break;
            case 'email':
                if ($value !== null && $value !== '' && !filter_var($value, FILTER_VALIDATE_EMAIL)) {
                    $this->addError($field, "$field must be a valid email");
                }
                break;
            case 'numeric':
                if ($value !== null && $value !== '' && !is_numeric($value)) {
                    $this->addError($field, "$field must be numeric");
                }
                break;
            case 'min':
                if ($value !== null && $value !== '' && is_numeric($value) && (float) $value < (float) $param) {
                    $this->addError($field, "$field must be at least $param");
                }
                if ($value !== null && is_string($value) && !is_numeric($value) && mb_strlen($value) < (int) $param) {
                    $this->addError($field, "$field must be at least $param characters");
                }
                break;
            case 'max':
                if ($value !== null && is_string($value) && mb_strlen($value) > (int) $param) {
                    $this->addError($field, "$field must not exceed $param characters");
                }
                break;
            case 'phone':
                if ($value !== null && $value !== '' && !preg_match('/^[6-9]\d{9}$/', (string) $value)) {
                    $this->addError($field, "$field must be a valid 10-digit Indian mobile number");
                }
                break;
            case 'in':
                $allowed = explode(',', (string) $param);
                if ($value !== null && $value !== '' && !in_array($value, $allowed, true)) {
                    $this->addError($field, "$field must be one of: " . implode(', ', $allowed));
                }
                break;
        }
    }

    private function addError(string $field, string $message): void
    {
        // Rule messages are built with the raw field name; swap in the friendly
        // label (when one was supplied) at the point of recording, so each rule
        // above stays a one-liner.
        $label = $this->labels[$field] ?? null;
        if ($label !== null && str_starts_with($message, $field)) {
            $message = $label . substr($message, strlen($field));
        }
        $this->errors[$field][] = $message;
    }
}
