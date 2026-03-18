<?php

declare(strict_types=1);

header('Content-Type: text/plain; charset=UTF-8');

function robotsBaseUrl(): string
{
    $https = $_SERVER['HTTPS'] ?? '';
    $isSecure = ($https !== '' && strtolower((string) $https) !== 'off') || (string) ($_SERVER['SERVER_PORT'] ?? '') === '443';
    $scheme = $isSecure ? 'https' : 'http';
    $host = trim((string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $scriptName = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? '/robots.php'));
    $basePath = dirname($scriptName);
    $basePath = $basePath === '/' ? '' : rtrim($basePath, '/');

    return $scheme . '://' . $host . $basePath;
}

$baseUrl = rtrim(robotsBaseUrl(), '/');
$prefix = (string) (parse_url($baseUrl, PHP_URL_PATH) ?? '');
$prefix = $prefix === '/' ? '' : rtrim($prefix, '/');
$sitePath = $prefix === '' ? '/' : $prefix . '/';
$adminPath = $prefix === '' ? '/admin/' : $prefix . '/admin/';
$apiPath = $prefix === '' ? '/api/' : $prefix . '/api/';

echo "User-agent: *\n";
echo "Allow: {$sitePath}\n";
echo "Disallow: {$adminPath}\n";
echo "Disallow: {$apiPath}\n";
echo "Sitemap: {$baseUrl}/sitemap.xml\n";
