<?php

declare(strict_types=1);

class Validator
{
    public static function validate(array $rules, array $data): array
    {
        $errors = [];

        foreach ($rules as $field => $ruleSet) {
            $valueExists = array_key_exists($field, $data);
            $value = $valueExists ? $data[$field] : null;
            $fieldRules = explode('|', (string) $ruleSet);

            foreach ($fieldRules as $rule) {
                $rule = trim($rule);
                if ($rule === '') {
                    continue;
                }

                [$ruleName, $ruleParam] = array_pad(explode(':', $rule, 2), 2, null);
                $ruleName = trim($ruleName);

                if ($ruleName !== 'required' && !self::checkRequired($value, $valueExists)) {
                    continue;
                }

                $isValid = true;
                $errorMessage = '';

                switch ($ruleName) {
                    case 'required':
                        $isValid = self::checkRequired($value, $valueExists);
                        $errorMessage = "The {$field} field is required.";
                        break;

                    case 'email':
                        $isValid = self::checkEmail($value);
                        $errorMessage = "The {$field} field must be a valid email address.";
                        break;

                    case 'numeric':
                        $isValid = self::checkNumeric($value);
                        $errorMessage = "The {$field} field must be numeric.";
                        break;

                    case 'minLength':
                        $min = (int) $ruleParam;
                        $isValid = self::checkMinLength($value, $min);
                        $errorMessage = "The {$field} field must be at least {$min} characters.";
                        break;

                    case 'maxLength':
                        $max = (int) $ruleParam;
                        $isValid = self::checkMaxLength($value, $max);
                        $errorMessage = "The {$field} field must not exceed {$max} characters.";
                        break;

                    case 'inArray':
                        $allowed = $ruleParam ?? '';
                        $isValid = self::checkInArray($value, $allowed);
                        $errorMessage = "The {$field} field contains an invalid value.";
                        break;
                }

                if (!$isValid) {
                    $errors[$field] = $errorMessage;
                    break;
                }
            }
        }

        return $errors;
    }

    private static function checkRequired($value, bool $valueExists = true): bool
    {
        if (!$valueExists) {
            return false;
        }

        if ($value === null) {
            return false;
        }

        if (is_string($value) && trim($value) === '') {
            return false;
        }

        return true;
    }

    private static function checkEmail($value): bool
    {
        return filter_var((string) $value, FILTER_VALIDATE_EMAIL) !== false;
    }

    private static function checkNumeric($value): bool
    {
        return is_numeric($value);
    }

    private static function checkMinLength($value, int $min): bool
    {
        return mb_strlen((string) $value) >= $min;
    }

    private static function checkMaxLength($value, int $max): bool
    {
        return mb_strlen((string) $value) <= $max;
    }

    private static function checkInArray($value, string $allowed): bool
    {
        $allowedValues = array_map('trim', explode(',', $allowed));
        return in_array((string) $value, $allowedValues, true);
    }
}