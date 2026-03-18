<?php

declare(strict_types=1);

if (!defined('BASE_PATH')) {
    define('BASE_PATH', __DIR__ . '/..');
}

if (!defined('UPLOAD_DIR')) {
    define('UPLOAD_DIR', BASE_PATH . '/uploads');
}

if (!defined('UPLOAD_URL')) {
    define('UPLOAD_URL', '/uploads');
}

if (!defined('ALLOWED_IMAGE_EXTENSIONS')) {
    define('ALLOWED_IMAGE_EXTENSIONS', ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg']);
}

if (!defined('ALLOWED_DIGITAL_EXTENSIONS')) {
    define('ALLOWED_DIGITAL_EXTENSIONS', ['zip']);
}

if (!defined('ALLOWED_EXTENSIONS')) {
    define('ALLOWED_EXTENSIONS', ALLOWED_IMAGE_EXTENSIONS);
}

if (!defined('MAX_IMAGE_FILE_SIZE')) {
    define('MAX_IMAGE_FILE_SIZE', 5 * 1024 * 1024);
}

if (!defined('MAX_DIGITAL_FILE_SIZE')) {
    define('MAX_DIGITAL_FILE_SIZE', 150 * 1024 * 1024);
}

if (!defined('MAX_FILE_SIZE')) {
    define('MAX_FILE_SIZE', MAX_IMAGE_FILE_SIZE);
}

if (!defined('CURRENCY')) {
    define('CURRENCY', 'USD');
}

if (!defined('ITEMS_PER_PAGE')) {
    define('ITEMS_PER_PAGE', 20);
}
