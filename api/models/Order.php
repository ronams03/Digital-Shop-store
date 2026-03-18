<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';

class Order
{
    private PDO $db;
    private string $table = 'orders';

    public function __construct()
    {
        $this->db = Database::getInstance()->getConnection();
    }

    public function getAll(array $filters = []): array
    {
        $sql = "
            SELECT o.*, COUNT(oi.id) AS item_count
            FROM {$this->table} o
            LEFT JOIN order_items oi ON oi.order_id = o.id
            WHERE 1=1
        ";

        $params = [];
        if (isset($filters['status']) && $filters['status'] !== '' && $filters['status'] !== 'all') {
            $sql .= ' AND o.status = :status';
            $params['status'] = (string) $filters['status'];
        }

        $sql .= ' GROUP BY o.id ORDER BY o.created_at DESC';

        $stmt = $this->db->prepare($sql);
        foreach ($params as $key => $value) {
            $stmt->bindValue(':' . $key, $value, PDO::PARAM_STR);
        }
        $stmt->execute();

        return $stmt->fetchAll();
    }

    public function getById(string $id): ?array
    {
        $stmt = $this->db->prepare("SELECT * FROM {$this->table} WHERE id = :id LIMIT 1");
        $stmt->execute(['id' => $id]);
        $order = $stmt->fetch();

        if ($order === false) {
            return null;
        }

        $itemsStmt = $this->db->prepare(
            'SELECT oi.*, p.title, p.image_url, p.category, p.file_url
             FROM order_items oi
             JOIN products p ON p.id = oi.product_id
             WHERE oi.order_id = :id'
        );
        $itemsStmt->execute(['id' => $id]);
        $order['items'] = $itemsStmt->fetchAll();

        return $order;
    }

    public function create(array $orderData, array $items): ?array
    {
        $orderId = $this->generateUUID();

        try {
            $this->db->beginTransaction();

            $orderStmt = $this->db->prepare(
                "INSERT INTO {$this->table} (id, customer_name, customer_email, paypal_order_id, status, total)
                 VALUES (:id, :customer_name, :customer_email, :paypal_order_id, :status, :total)"
            );

            $orderStmt->execute([
                'id' => $orderId,
                'customer_name' => trim((string) ($orderData['customer_name'] ?? '')),
                'customer_email' => trim((string) ($orderData['customer_email'] ?? '')),
                'paypal_order_id' => !empty($orderData['paypal_order_id']) ? (string) $orderData['paypal_order_id'] : null,
                'status' => (string) ($orderData['status'] ?? 'PAID'),
                'total' => (float) ($orderData['total'] ?? 0),
            ]);

            $itemStmt = $this->db->prepare(
                'INSERT INTO order_items (id, order_id, product_id, quantity, price)
                 VALUES (:id, :order_id, :product_id, :quantity, :price)'
            );

            foreach ($items as $item) {
                if (empty($item['product_id'])) {
                    throw new InvalidArgumentException('Each order item must include product_id.');
                }

                $itemStmt->execute([
                    'id' => $this->generateUUID(),
                    'order_id' => $orderId,
                    'product_id' => (string) $item['product_id'],
                    'quantity' => isset($item['quantity']) ? max(1, (int) $item['quantity']) : 1,
                    'price' => (float) ($item['price'] ?? 0),
                ]);
            }

            $this->db->commit();

            return $this->getById($orderId);
        } catch (Throwable $exception) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $exception;
        }
    }

    public function updateStatus(string $id, string $status): ?array
    {
        $allowedStatuses = ['PENDING', 'PAID', 'DELIVERED', 'REFUNDED'];
        if (!in_array($status, $allowedStatuses, true)) {
            return null;
        }

        $stmt = $this->db->prepare("UPDATE {$this->table} SET status = :status WHERE id = :id");
        $stmt->execute([
            'status' => $status,
            'id' => $id,
        ]);

        return $this->getById($id);
    }

    public function count(?string $status = null): int
    {
        $sql = "SELECT COUNT(*) AS total FROM {$this->table}";
        $params = [];

        if ($status !== null) {
            $sql .= ' WHERE status = :status';
            $params['status'] = $status;
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();

        return (int) ($row['total'] ?? 0);
    }

    public function totalRevenue(string $status = 'PAID'): float
    {
        $stmt = $this->db->prepare("SELECT COALESCE(SUM(total), 0) AS amount FROM {$this->table} WHERE status = :status");
        $stmt->execute(['status' => $status]);
        $row = $stmt->fetch();

        return (float) ($row['amount'] ?? 0);
    }

    public function revenueByDay(int $days = 30): array
    {
        $days = max(1, $days);
        $since = (new DateTimeImmutable())->sub(new DateInterval('P' . $days . 'D'))->format('Y-m-d H:i:s');

        $stmt = $this->db->prepare(
            "SELECT DATE(created_at) AS date, SUM(total) AS amount
             FROM {$this->table}
             WHERE status = 'PAID' AND created_at >= :since
             GROUP BY DATE(created_at)
             ORDER BY date ASC"
        );
        $stmt->execute(['since' => $since]);

        return $stmt->fetchAll();
    }

    public function recentOrders(int $limit = 5): array
    {
        $limit = max(1, $limit);
        $stmt = $this->db->prepare("SELECT * FROM {$this->table} ORDER BY created_at DESC LIMIT :limit");
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();

        return $stmt->fetchAll();
    }

    public function topProducts(int $limit = 5): array
    {
        $limit = max(1, $limit);

        $stmt = $this->db->prepare(
            'SELECT p.id, p.title, p.image_url, p.price,
                    COUNT(oi.id) AS sold_count,
                    SUM(oi.price * oi.quantity) AS revenue
             FROM products p
             JOIN order_items oi ON oi.product_id = p.id
             JOIN orders o ON o.id = oi.order_id AND o.status = :paid_status
             GROUP BY p.id
             ORDER BY sold_count DESC
             LIMIT :limit'
        );

        $stmt->bindValue(':paid_status', 'PAID', PDO::PARAM_STR);
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();

        return $stmt->fetchAll();
    }

    public function ordersByStatus(): array
    {
        $stmt = $this->db->query("SELECT status, COUNT(*) AS count FROM {$this->table} GROUP BY status");
        $rows = $stmt->fetchAll();

        $result = [
            'PENDING' => 0,
            'PAID' => 0,
            'DELIVERED' => 0,
            'REFUNDED' => 0,
        ];

        foreach ($rows as $row) {
            $status = (string) $row['status'];
            $result[$status] = (int) $row['count'];
        }

        return $result;
    }

    private function generateUUID(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
