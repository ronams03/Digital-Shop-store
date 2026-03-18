<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/constants.php';

class FileUploader
{
    public static function upload(array $fileArray, array $options = []): array
    {
        $allowedExtensions = isset($options['allowed_extensions']) && is_array($options['allowed_extensions'])
            ? array_values(array_unique(array_map(static fn($item): string => strtolower(trim((string) $item)), $options['allowed_extensions'])))
            : ALLOWED_EXTENSIONS;
        $maxFileSize = isset($options['max_file_size']) ? (int) $options['max_file_size'] : MAX_FILE_SIZE;

        if (empty($fileArray) || empty($fileArray['name']) || !isset($fileArray['error'])) {
            return ['success' => false, 'error' => 'No file uploaded.'];
        }

        if ((int) $fileArray['error'] !== UPLOAD_ERR_OK) {
            return ['success' => false, 'error' => 'File upload error code: ' . (int) $fileArray['error'] . '.'];
        }

        if (!isset($fileArray['size']) || (int) $fileArray['size'] > $maxFileSize) {
            $maxMb = max(1, (int) ceil($maxFileSize / (1024 * 1024)));
            return ['success' => false, 'error' => "File exceeds the {$maxMb}MB size limit."];
        }

        $extension = strtolower(pathinfo((string) $fileArray['name'], PATHINFO_EXTENSION));
        if ($extension === '' || !in_array($extension, $allowedExtensions, true)) {
            return ['success' => false, 'error' => 'Invalid file extension.'];
        }

        if (!is_dir(UPLOAD_DIR) && !mkdir(UPLOAD_DIR, 0755, true) && !is_dir(UPLOAD_DIR)) {
            return ['success' => false, 'error' => 'Unable to create upload directory.'];
        }

        $filename = time() . '_' . bin2hex(random_bytes(4)) . '.' . $extension;
        $destination = UPLOAD_DIR . DIRECTORY_SEPARATOR . $filename;

        if (!isset($fileArray['tmp_name']) || !move_uploaded_file((string) $fileArray['tmp_name'], $destination)) {
            return ['success' => false, 'error' => 'Failed to save uploaded file.'];
        }

        return [
            'success' => true,
            'url' => UPLOAD_URL . '/' . $filename,
            'filename' => $filename,
        ];
    }

    public static function delete(string $filename): bool
    {
        $safeFilename = basename($filename);
        if ($safeFilename === '') {
            return false;
        }

        $path = UPLOAD_DIR . DIRECTORY_SEPARATOR . $safeFilename;
        if (!file_exists($path)) {
            return false;
        }

        return unlink($path);
    }
}
