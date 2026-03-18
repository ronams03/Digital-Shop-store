<?php

declare(strict_types=1);

require_once __DIR__ . '/api/models/Product.php';

header('Content-Type: application/xml; charset=UTF-8');

function sitemapBaseUrl(): string
{
    $https = $_SERVER['HTTPS'] ?? '';
    $isSecure = ($https !== '' && strtolower((string) $https) !== 'off') || (string) ($_SERVER['SERVER_PORT'] ?? '') === '443';
    $scheme = $isSecure ? 'https' : 'http';
    $host = trim((string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $scriptName = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? '/sitemap.php'));
    $basePath = dirname($scriptName);
    $basePath = $basePath === '/' ? '' : rtrim($basePath, '/');

    return $scheme . '://' . $host . $basePath;
}

function formatIsoDate($value): string
{
    $timestamp = is_numeric($value) ? (int) $value : strtotime((string) $value);
    if ($timestamp === false || $timestamp <= 0) {
        $timestamp = time();
    }

    return gmdate('Y-m-d', $timestamp);
}

function xmlEscape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_XML1, 'UTF-8');
}

$baseUrl = rtrim(sitemapBaseUrl(), '/');
$urls = [];

$indexPath = __DIR__ . '/index.html';
$urls[] = [
    'loc' => $baseUrl . '/',
    'lastmod' => formatIsoDate(is_file($indexPath) ? filemtime($indexPath) : time()),
    'changefreq' => 'daily',
    'priority' => '1.0',
];

try {
    $productModel = new Product();
    $products = $productModel->getAll();

    foreach ($products as $product) {
        if (!is_array($product)) {
            continue;
        }

        $productId = trim((string) ($product['id'] ?? ''));
        if ($productId === '') {
            continue;
        }

        $urls[] = [
            'loc' => $baseUrl . '/?product=' . rawurlencode($productId),
            'lastmod' => formatIsoDate($product['updated_at'] ?? $product['created_at'] ?? time()),
            'changefreq' => 'weekly',
            'priority' => '0.8',
        ];
    }
} catch (Throwable $exception) {
}

echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
echo "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
foreach ($urls as $entry) {
    echo "  <url>\n";
    echo '    <loc>' . xmlEscape((string) $entry['loc']) . "</loc>\n";
    echo '    <lastmod>' . xmlEscape((string) $entry['lastmod']) . "</lastmod>\n";
    echo '    <changefreq>' . xmlEscape((string) $entry['changefreq']) . "</changefreq>\n";
    echo '    <priority>' . xmlEscape((string) $entry['priority']) . "</priority>\n";
    echo "  </url>\n";
}
echo "</urlset>\n";
