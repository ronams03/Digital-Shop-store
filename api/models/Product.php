<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/database.php';

class Product
{
    private PDO $db;
    private string $table = 'products';

    public function __construct()
    {
        $this->db = Database::getInstance()->getConnection();
    }

    public function getAll(array $filters = []): array
    {
        $sql = "SELECT * FROM {$this->table} WHERE 1=1";
        $params = [];

        if (!empty($filters['search'])) {
            $sql .= ' AND (title LIKE :search OR description LIKE :search)';
            $params['search'] = '%' . trim((string) $filters['search']) . '%';
        }

        if (isset($filters['category']) && $filters['category'] !== '' && $filters['category'] !== 'all') {
            $sql .= ' AND category = :category';
            $params['category'] = (string) $filters['category'];
        }

        if (isset($filters['featured'])) {
            $sql .= ' AND featured = :featured';
            $params['featured'] = (int) $filters['featured'];
        }

        $sql .= ' ORDER BY featured DESC, created_at DESC';

        $stmt = $this->db->prepare($sql);
        foreach ($params as $key => $value) {
            $type = is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR;
            $stmt->bindValue(':' . $key, $value, $type);
        }
        $stmt->execute();

        return $stmt->fetchAll();
    }

    public function getById(string $id): ?array
    {
        $stmt = $this->db->prepare("SELECT * FROM {$this->table} WHERE id = :id LIMIT 1");
        $stmt->execute(['id' => $id]);
        $product = $stmt->fetch();

        return $product !== false ? $product : null;
    }

    public function create(array $data): ?array
    {
        $id = $this->generateUUID();

        $stmt = $this->db->prepare(
            "INSERT INTO {$this->table} (id, title, description, price, image_url, file_url, category, featured)
             VALUES (:id, :title, :description, :price, :image_url, :file_url, :category, :featured)"
        );

        $stmt->execute([
            'id' => $id,
            'title' => trim((string) ($data['title'] ?? '')),
            'description' => trim((string) ($data['description'] ?? '')),
            'price' => (float) ($data['price'] ?? 0),
            'image_url' => !empty($data['image_url']) ? (string) $data['image_url'] : '/assets/images/placeholder.svg',
            'file_url' => !empty($data['file_url']) ? (string) $data['file_url'] : '',
            'category' => !empty($data['category']) ? (string) $data['category'] : 'general',
            'featured' => isset($data['featured']) ? (int) (bool) $data['featured'] : 0,
        ]);

        return $this->getById($id);
    }

    public function update(string $id, array $data): ?array
    {
        $allowedFields = ['title', 'description', 'price', 'image_url', 'file_url', 'category', 'featured'];
        $setClauses = [];
        $params = ['id' => $id];

        foreach ($allowedFields as $field) {
            if (!array_key_exists($field, $data)) {
                continue;
            }

            $setClauses[] = "{$field} = :{$field}";

            if ($field === 'featured') {
                $params[$field] = (int) (bool) $data[$field];
            } elseif ($field === 'price') {
                $params[$field] = (float) $data[$field];
            } else {
                $params[$field] = is_string($data[$field]) ? trim($data[$field]) : $data[$field];
            }
        }

        if ($setClauses === []) {
            return $this->getById($id);
        }

        $sql = "UPDATE {$this->table} SET " . implode(', ', $setClauses) . ' WHERE id = :id';
        $stmt = $this->db->prepare($sql);
        foreach ($params as $key => $value) {
            if (is_int($value)) {
                $stmt->bindValue(':' . $key, $value, PDO::PARAM_INT);
            } else {
                $stmt->bindValue(':' . $key, $value);
            }
        }
        $stmt->execute();

        return $this->getById($id);
    }

    public function delete(string $id): bool
    {
        $stmt = $this->db->prepare("DELETE FROM {$this->table} WHERE id = :id");
        $stmt->execute(['id' => $id]);

        return true;
    }

    public function count(): int
    {
        $stmt = $this->db->query("SELECT COUNT(*) AS total FROM {$this->table}");
        $row = $stmt->fetch();

        return (int) ($row['total'] ?? 0);
    }

    public function getCategories(): array
    {
        $stmt = $this->db->query("SELECT DISTINCT category FROM {$this->table} ORDER BY category ASC");
        $rows = $stmt->fetchAll();

        return array_map(
            static fn(array $row): string => (string) $row['category'],
            $rows
        );
    }

    private function generateUUID(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}