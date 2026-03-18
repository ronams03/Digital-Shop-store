<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';

class TransactionEvent
{
    private PDO $db;
    private string $table = 'transaction_events';

    public function __construct()
    {
        $this->db = Database::getInstance()->getConnection();
        $this->ensureTableExists();
    }

    public function getAll(int $limit = 50, ?string $outcome = null): array
    {
        $limit = max(1, min(200, $limit));
        $sql = "SELECT * FROM {$this->table}";
        $params = [];

        $normalizedOutcome = $this->normalizeOutcome($outcome);
        if ($normalizedOutcome !== null) {
            $sql .= ' WHERE outcome = :outcome';
            $params['outcome'] = $normalizedOutcome;
        }

        $sql .= ' ORDER BY created_at DESC LIMIT :limit';
        $stmt = $this->db->prepare($sql);
        foreach ($params as $key => $value) {
            $stmt->bindValue(':' . $key, $value, PDO::PARAM_STR);
        }
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll();
        return array_map(fn(array $row): array => $this->mapRow($row), $rows);
    }

    public function getById(string $id): ?array
    {
        $stmt = $this->db->prepare("SELECT * FROM {$this->table} WHERE id = :id LIMIT 1");
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        if ($row === false) {
            return null;
        }

        return $this->mapRow($row);
    }

    public function create(array $eventData): ?array
    {
        $id = $this->generateUUID();
        $outcome = $this->normalizeOutcome((string) ($eventData['outcome'] ?? 'FAILED')) ?? 'FAILED';
        $details = isset($eventData['details']) && is_array($eventData['details']) ? $eventData['details'] : [];
        $encodedDetails = json_encode($details, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encodedDetails === false) {
            $encodedDetails = '{}';
        }

        $stmt = $this->db->prepare(
            "INSERT INTO {$this->table}
                (id, event_type, outcome, summary, customer_name, customer_email, order_id, paypal_order_id, total, details_json)
             VALUES
                (:id, :event_type, :outcome, :summary, :customer_name, :customer_email, :order_id, :paypal_order_id, :total, :details_json)"
        );

        $stmt->execute([
            'id' => $id,
            'event_type' => trim((string) ($eventData['event_type'] ?? 'PAYMENT_EVENT')) ?: 'PAYMENT_EVENT',
            'outcome' => $outcome,
            'summary' => trim((string) ($eventData['summary'] ?? 'Transaction activity')) ?: 'Transaction activity',
            'customer_name' => !empty($eventData['customer_name']) ? trim((string) $eventData['customer_name']) : null,
            'customer_email' => !empty($eventData['customer_email']) ? trim((string) $eventData['customer_email']) : null,
            'order_id' => !empty($eventData['order_id']) ? trim((string) $eventData['order_id']) : null,
            'paypal_order_id' => !empty($eventData['paypal_order_id']) ? trim((string) $eventData['paypal_order_id']) : null,
            'total' => array_key_exists('total', $eventData) && $eventData['total'] !== null ? (float) $eventData['total'] : null,
            'details_json' => $encodedDetails,
        ]);

        return $this->getById($id);
    }

    private function mapRow(array $row): array
    {
        $details = [];
        if (!empty($row['details_json']) && is_string($row['details_json'])) {
            $decoded = json_decode($row['details_json'], true);
            if (is_array($decoded)) {
                $details = $decoded;
            }
        }

        unset($row['details_json']);
        $row['details'] = $details;

        return $row;
    }

    private function normalizeOutcome(?string $outcome): ?string
    {
        if ($outcome === null || trim($outcome) === '') {
            return null;
        }

        $normalized = strtoupper(trim($outcome));
        if ($normalized === 'SUCCESS') {
            return 'SUCCESS';
        }
        if ($normalized === 'FAILED') {
            return 'FAILED';
        }
        if ($normalized === 'CANCELLED') {
            return 'FAILED';
        }

        return null;
    }

    private function ensureTableExists(): void
    {
        $sql = "
            CREATE TABLE IF NOT EXISTS {$this->table} (
                id CHAR(36) PRIMARY KEY,
                event_type VARCHAR(80) NOT NULL,
                outcome VARCHAR(20) NOT NULL,
                summary VARCHAR(500) NOT NULL,
                customer_name VARCHAR(255) DEFAULT NULL,
                customer_email VARCHAR(255) DEFAULT NULL,
                order_id CHAR(36) DEFAULT NULL,
                paypal_order_id VARCHAR(255) DEFAULT NULL,
                total DECIMAL(10,2) DEFAULT NULL,
                details_json LONGTEXT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_event_outcome (outcome),
                INDEX idx_event_type (event_type),
                INDEX idx_event_created (created_at),
                INDEX idx_event_order (order_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ";

        $this->db->exec($sql);
    }

    private function generateUUID(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}

