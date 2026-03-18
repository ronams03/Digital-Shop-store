<?php

declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

require_once __DIR__ . '/../config/constants.php';
require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/helpers/Response.php';
require_once __DIR__ . '/helpers/Validator.php';
require_once __DIR__ . '/helpers/FileUploader.php';
require_once __DIR__ . '/middleware/AuthMiddleware.php';

setCorsHeaders();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$route = isset($_GET['route']) ? trim((string) $_GET['route'], '/') : '';
$segments = $route === '' ? [] : explode('/', $route);
$body = json_decode(file_get_contents('php://input') ?: '[]', true);
if (!is_array($body)) {
    $body = [];
}

$resource = $segments[0] ?? '';
$param1 = $segments[1] ?? null;
$param2 = $segments[2] ?? null;
$requireAdmin = static function (): void {
    AuthMiddleware::check();
};

switch ($resource) {
    case 'products':
        require_once __DIR__ . '/controllers/ProductController.php';
        $controller = new ProductController();

        if ($method !== 'GET') {
            $requireAdmin();
        }

        if ($method === 'GET' && $param1 === null) {
            $controller->index();
        } elseif ($method === 'GET' && $param1 !== null) {
            $controller->show($param1);
        } elseif ($method === 'POST' && $param1 === null) {
            $controller->store($body);
        } elseif ($method === 'PUT' && $param1 !== null) {
            $controller->update($param1, $body);
        } elseif ($method === 'DELETE' && $param1 !== null) {
            $controller->destroy($param1);
        } else {
            Response::error('Method not allowed', 405);
        }
        break;

    case 'orders':
        require_once __DIR__ . '/controllers/OrderController.php';
        $controller = new OrderController();

        if ($method === 'GET' || $method === 'PUT') {
            $requireAdmin();
        }

        if ($method === 'GET' && $param1 === null) {
            $controller->index();
        } elseif ($method === 'GET' && $param1 !== null) {
            $controller->show($param1);
        } elseif ($method === 'POST' && $param1 === null) {
            $controller->store($body);
        } elseif ($method === 'PUT' && $param1 !== null) {
            $controller->updateStatus($param1, $body);
        } else {
            Response::error('Method not allowed', 405);
        }
        break;

    case 'analytics':
        $requireAdmin();
        require_once __DIR__ . '/controllers/AnalyticsController.php';
        (new AnalyticsController())->index();
        break;

    case 'settings':
        require_once __DIR__ . '/controllers/SettingsController.php';
        $controller = new SettingsController();

        if ($method === 'PUT') {
            $requireAdmin();
        }

        if ($method === 'GET') {
            $controller->get();
        } elseif ($method === 'PUT') {
            $controller->update($body);
        } else {
            Response::error('Method not allowed', 405);
        }
        break;

    case 'upload':
        $requireAdmin();
        require_once __DIR__ . '/controllers/UploadController.php';
        if ($method === 'POST') {
            (new UploadController())->upload();
        }

        Response::error('Method not allowed', 405);
        break;

    case 'paypal':
        require_once __DIR__ . '/controllers/PayPalController.php';
        $controller = new PayPalController();

        if ($param1 === 'config' && $method === 'GET') {
            $controller->getConfig();
        } elseif ($param1 === 'create' && $method === 'POST') {
            $controller->createOrder($body);
        } elseif ($param1 === 'capture' && $method === 'POST') {
            $controller->captureOrder($body);
        } elseif ($param1 === 'event' && $method === 'POST') {
            $controller->recordClientEvent($body);
        } else {
            Response::error('Not found', 404);
        }
        break;

    case 'transactions':
        $requireAdmin();
        require_once __DIR__ . '/controllers/TransactionController.php';
        $controller = new TransactionController();

        if ($method === 'GET' && $param1 === null) {
            $controller->index();
        } elseif ($method === 'GET' && $param1 !== null) {
            $controller->show($param1);
        } else {
            Response::error('Method not allowed', 405);
        }
        break;

    case 'auth':
        require_once __DIR__ . '/controllers/AuthController.php';
        $controller = new AuthController();

        if ($param1 === 'login' && $method === 'POST') {
            $controller->login($body);
        } elseif ($param1 === 'verify' && $method === 'GET') {
            $controller->verify();
        } elseif ($param1 === 'logout' && $method === 'POST') {
            $controller->logout();
        } else {
            Response::error('Not found', 404);
        }
        break;

    default:
        Response::error('Endpoint not found', 404);
}
