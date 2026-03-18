<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';

class Setting
{
    private PDO $db;
    private string $table = 'settings';

    public function __construct()
    {
        $this->db = Database::getInstance()->getConnection();
    }

    public function get(): array
    {
        $stmt = $this->db->prepare("SELECT * FROM {$this->table} WHERE id = :id LIMIT 1");
        $stmt->execute(['id' => 'store']);
        $setting = $stmt->fetch();

        if ($setting !== false) {
            return $setting;
        }

        $insert = $this->db->prepare(
            "INSERT INTO {$this->table} (id, store_name, tagline, currency, logo_url)
             VALUES (:id, :store_name, :tagline, :currency, :logo_url)"
        );
        $insert->execute([
            'id' => 'store',
            'store_name' => 'DevoShop',
            'tagline' => 'Premium Digital Products',
            'currency' => 'USD',
            'logo_url' => '/assets/images/logo.svg',
        ]);

        $stmt->execute(['id' => 'store']);
        $created = $stmt->fetch();

        return $created !== false ? $created : [];
    }

    public function update(array $data): array
    {
        $allowedFields = ['store_name', 'tagline', 'currency', 'logo_url'];
        $setClauses = [];
        $params = ['id' => 'store'];

        foreach ($allowedFields as $field) {
            if (!array_key_exists($field, $data)) {
                continue;
            }

            $setClauses[] = "{$field} = :{$field}";
            $params[$field] = is_string($data[$field]) ? trim($data[$field]) : $data[$field];
        }

        if ($setClauses === []) {
            return $this->get();
        }

        $sql = "UPDATE {$this->table} SET " . implode(', ', $setClauses) . ' WHERE id = :id';
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return $this->get();
    }
}