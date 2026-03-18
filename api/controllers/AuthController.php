<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../helpers/Response.php';
require_once __DIR__ . '/../helpers/Validator.php';

class AuthController
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getInstance()->getConnection();
    }

    public function login(array $data): void
    {
        $errors = Validator::validate([
            'username' => 'required',
            'password' => 'required',
        ], $data);

        if ($errors !== []) {
            Response::error('Validation failed', 422, $errors);
        }

        $stmt = $this->db->prepare('SELECT * FROM admin_users WHERE username = :username LIMIT 1');
        $stmt->execute(['username' => (string) $data['username']]);
        $user = $stmt->fetch();

        if ($user === false || !password_verify((string) $data['password'], (string) $user['password'])) {
            Response::error('Invalid credentials', 401);
        }

        $this->startSession();
        session_regenerate_id(true);

        $_SESSION['admin_id'] = $user['id'];
        $_SESSION['admin_username'] = $user['username'];

        $token = session_id();

        Response::success([
            'token' => $token,
            'username' => $user['username'],
        ]);
    }

    public function verify(): void
    {
        $this->bootstrapSessionFromBearerToken();
        $this->startSession();

        if (!isset($_SESSION['admin_id'])) {
            Response::error('Unauthorized', 401);
        }

        Response::success([
            'valid' => true,
            'username' => $_SESSION['admin_username'] ?? null,
        ]);
    }

    public function logout(): void
    {
        $this->bootstrapSessionFromBearerToken();
        $this->startSession();

        $_SESSION = [];

        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }

        session_destroy();
        Response::success(null, 'Logged out');
    }

    private function bootstrapSessionFromBearerToken(): void
    {
        if (session_status() !== PHP_SESSION_NONE) {
            return;
        }

        $header = $this->getAuthorizationHeader();
        if ($header !== null && preg_match('/Bearer\s+(.*)$/i', $header, $matches) === 1) {
            $token = trim($matches[1]);
            if ($token !== '') {
                session_id($token);
            }
        }
    }

    private function startSession(): void
    {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
    }

    private function getAuthorizationHeader(): ?string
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