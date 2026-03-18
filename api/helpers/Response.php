<?php

declare(strict_types=1);

class Response
{
    public static function json($data, int $code = 200): void
    {
        http_response_code($code);
        if (!headers_sent()) {
            header('Content-Type: application/json');
        }

        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function success($data, string $message = 'Success', int $code = 200): void
    {
        self::json([
            'success' => true,
            'message' => $message,
            'data' => $data,
        ], $code);
    }

    public static function error(string $message, int $code = 400, array $errors = []): void
    {
        self::json([
            'success' => false,
            'message' => $message,
            'errors' => $errors,
        ], $code);
    }

    public static function paginated(array $data, int $total, int $page, int $perPage): void
    {
        $totalPages = $perPage > 0 ? (int) ceil($total / $perPage) : 0;

        self::json([
            'success' => true,
            'data' => $data,
            'meta' => [
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
                'total_pages' => $totalPages,
            ],
        ]);
    }
}