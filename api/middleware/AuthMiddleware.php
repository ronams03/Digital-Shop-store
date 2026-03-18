<?php

declare(strict_types=1);

require_once __DIR__ . '/../helpers/Response.php';

class AuthMiddleware
{
    public static function isAuthenticated(): bool
    {
        self::bootstrapSessionFromBearerToken();

        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        return isset($_SESSION['admin_id']);
    }

    public static function check(): bool
    {
        if (!self::isAuthenticated()) {
            Response::error('Unauthorized', 401);
        }

        return true;
    }

    private static function bootstrapSessionFromBearerToken(): void
    {
        if (session_status() !== PHP_SESSION_NONE) {
            return;
        }

        $header = self::getAuthorizationHeader();
        if ($header !== null && preg_match('/Bearer\s+(.*)$/i', $header, $matches) === 1) {
            $token = trim($matches[1]);
            if ($token !== '') {
                session_id($token);
            }
        }
    }

    private static function getAuthorizationHeader(): ?string
    {
        if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
            return (string) $_SERVER['HTTP_AUTHORIZATION'];
        }

        if (function_exists('getallheaders')) {
            $headers = getallheaders();
            foreach ($headers as $key => $value) {
                if (strtolower((string) $key) === 'authorization') {
                    return (string) $value;
                }
            }
        }

        return null;
    }
}
