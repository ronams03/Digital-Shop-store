<?php

declare(strict_types=1);

require_once __DIR__ . '/../models/Order.php';
require_once __DIR__ . '/../helpers/Response.php';
require_once __DIR__ . '/../helpers/Validator.php';

class OrderController
{
    private Order $model;

    public function __construct()
    {
        $this->model = new Order();
    }

    public function index(): void
    {
        $filters = [
            'status' => $_GET['status'] ?? null,
        ];

        $orders = $this->model->getAll($filters);
        Response::success($orders);
    }

    public function show(string $id): void
    {
        $order = $this->model->getById($id);
        if ($order === null) {
            Response::error('Not found', 404);
        }

        Response::success($order);
    }

    public function store(array $data): void
    {
        $errors = Validator::validate([
            'customer_name' => 'required',
            'customer_email' => 'required|email',
            'total' => 'required|numeric',
        ], $data);

        if ($errors !== []) {
            Response::error('Validation failed', 422, $errors);
        }

        if (!isset($data['items']) || !is_array($data['items']) || $data['items'] === []) {
            Response::error('Validation failed', 422, ['items' => 'The items field must be a non-empty array.']);
        }

        try {
            $order = $this->model->create($data, $data['items']);
            Response::success($order, 'Order created', 201);
        } catch (Throwable $exception) {
            Response::error('Failed to create order', 500, ['error' => $exception->getMessage()]);
        }
    }

    public function updateStatus(string $id, array $data): void
    {
        $errors = Validator::validate([
            'status' => 'required|inArray:PENDING,PAID,DELIVERED,REFUNDED',
        ], $data);

        if ($errors !== []) {
            Response::error('Validation failed', 422, $errors);
        }

        $order = $this->model->updateStatus($id, (string) $data['status']);
        if ($order === null) {
            Response::error('Not found', 404);
        }

        Response::success($order, 'Order status updated');
    }
}