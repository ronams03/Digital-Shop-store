<?php

declare(strict_types=1);

require_once __DIR__ . '/../models/Product.php';
require_once __DIR__ . '/../helpers/Response.php';
require_once __DIR__ . '/../helpers/Validator.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';

class ProductController
{
    private Product $model;

    public function __construct()
    {
        $this->model = new Product();
    }

    public function index(): void
    {
        $filters = [
            'search' => $_GET['search'] ?? null,
            'category' => $_GET['category'] ?? null,
        ];

        if (isset($_GET['featured'])) {
            $filters['featured'] = (int) $_GET['featured'];
        }

        $products = $this->model->getAll($filters);
        if (!AuthMiddleware::isAuthenticated()) {
            $products = array_map(fn(array $product): array => $this->sanitizeForPublic($product), $products);
        }

        Response::success($products);
    }

    public function show(string $id): void
    {
        $product = $this->model->getById($id);
        if ($product === null) {
            Response::error('Not found', 404);
        }

        if (!AuthMiddleware::isAuthenticated()) {
            $product = $this->sanitizeForPublic($product);
        }

        Response::success($product);
    }

    public function store(array $data): void
    {
        $errors = Validator::validate([
            'title' => 'required|maxLength:255',
            'description' => 'required',
            'price' => 'required|numeric',
            'file_url' => 'required',
        ], $data);

        if ($errors !== []) {
            Response::error('Validation failed', 422, $errors);
        }

        $product = $this->model->create($data);
        Response::success($product, 'Product created', 201);
    }

    public function update(string $id, array $data): void
    {
        $existing = $this->model->getById($id);
        if ($existing === null) {
            Response::error('Not found', 404);
        }

        $product = $this->model->update($id, $data);
        Response::success($product, 'Product updated');
    }

    public function destroy(string $id): void
    {
        $existing = $this->model->getById($id);
        if ($existing === null) {
            Response::error('Not found', 404);
        }

        $this->model->delete($id);
        Response::success(null, 'Product deleted');
    }

    private function sanitizeForPublic(array $product): array
    {
        $product['unlock_ready'] = !empty($product['file_url']);
        unset($product['file_url']);
        return $product;
    }
}
