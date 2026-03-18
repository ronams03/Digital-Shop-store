<?php

declare(strict_types=1);

if (!function_exists('paypalEnv')) {
    function paypalEnv(string $key, string $default): string
    {
        $value = getenv($key);
        if ($value === false) {
            return $default;
        }

        $value = trim((string) $value);
        return $value === '' ? $default : $value;
    }
}

if (!defined('PAYPAL_CLIENT_ID')) {
    define('PAYPAL_CLIENT_ID', paypalEnv(
        'PAYPAL_CLIENT_ID',
        'AVB0kXqPZQBprw9nys9wlhU10018XfIpbrv607xvb2yvGk5u4bDfOXp5q105uwCaYAkeo9xVVW-lOWyM'
    ));
}

if (!defined('PAYPAL_SECRET')) {
    define('PAYPAL_SECRET', paypalEnv(
        'PAYPAL_SECRET',
        'EMt_knF_fLfBVNL53e5MUo0NcU3oKa2SQR8Frzm7Cfx9VmrLnM_qcTZO_r4IrH0Uzm-tJsQXkb8aULLw'
    ));
}

if (!defined('PAYPAL_API_BASE')) {
    define('PAYPAL_API_BASE', paypalEnv('PAYPAL_API_BASE', 'https://api-m.sandbox.paypal.com'));
}

function getPayPalAccessToken(): ?string
{
    $ch = curl_init(PAYPAL_API_BASE . '/v1/oauth2/token');

    if ($ch === false) {
        return null;
    }

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => 'grant_type=client_credentials',
        CURLOPT_HTTPHEADER => [
            'Accept: application/json',
            'Accept-Language: en_US',
            'Content-Type: application/x-www-form-urlencoded',
        ],
        CURLOPT_USERPWD => PAYPAL_CLIENT_ID . ':' . PAYPAL_SECRET,
        CURLOPT_TIMEOUT => 20,
    ]);

    $response = curl_exec($ch);

    if ($response === false) {
        curl_close($ch);
        return null;
    }

    $statusCode = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);

    if ($statusCode < 200 || $statusCode >= 300) {
        return null;
    }

    $decoded = json_decode($response, true);
    if (!is_array($decoded) || empty($decoded['access_token'])) {
        return null;
    }

    return (string) $decoded['access_token'];
}
