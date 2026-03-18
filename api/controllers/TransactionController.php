<?php

declare(strict_types=1);

require_once __DIR__ . '/../models/TransactionEvent.php';
require_once __DIR__ . '/../helpers/Response.php';

class TransactionController
{
    private TransactionEvent $model;

    public function __construct()
    {
        $this->model = new TransactionEvent();
    }

    public function index(): void
    {
        $limit = isset($_GET['limit']) ? (int) $_GET['limit'] : 50;
        $outcome = isset($_GET['outcome']) ? (string) $_GET['outcome'] : null;
        $events = $this->model->getAll($limit, $outcome);
        Response::success($events);
    }

    public function show(string $id): void
    {
        $event = $this->model->getById($id);
        if ($event === null) {
            Response::error('Not found', 404);
        }

        Response::success($event);
    }
}

