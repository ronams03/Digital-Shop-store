<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';

class OrderItem
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getInstance()->getConnection();
    }

    public function getByOrderId(string $orderId): array
    {
        $stmt = $this->db->prepare(
            'SELECT oi.*, p.title, p.image_url, p.category, p.file_url
             FROM order_items oi
             LEFT JOIN products p ON p.id = oi.product_id
             WHERE oi.order_id = :order_id'
        );
        $stmt->execute(['order_id' => $orderId]);

        return $stmt->fetchAll();
    }
}
