<?php

declare(strict_types=1);

require_once __DIR__ . '/../models/Setting.php';
require_once __DIR__ . '/../helpers/Response.php';

class SettingsController
{
    private Setting $model;

    public function __construct()
    {
        $this->model = new Setting();
    }

    public function get(): void
    {
        Response::success($this->model->get());
    }

    public function update(array $data): void
    {
        $settings = $this->model->update($data);
        Response::success($settings, 'Settings updated');
    }
}