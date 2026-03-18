<?php

declare(strict_types=1);

require_once __DIR__ . '/../helpers/FileUploader.php';
require_once __DIR__ . '/../helpers/Response.php';

class UploadController
{
    public function __construct()
    {
    }

    public function upload(): void
    {
        $uploadField = '';
        $options = [];

        if (isset($_FILES['image'])) {
            $uploadField = 'image';
            $options = [
                'allowed_extensions' => ALLOWED_IMAGE_EXTENSIONS,
                'max_file_size' => MAX_IMAGE_FILE_SIZE,
            ];
        } elseif (isset($_FILES['file'])) {
            $uploadField = 'file';
            $options = [
                'allowed_extensions' => ALLOWED_DIGITAL_EXTENSIONS,
                'max_file_size' => MAX_DIGITAL_FILE_SIZE,
            ];
        } else {
            Response::error('No upload file provided', 400);
        }

        $result = FileUploader::upload($_FILES[$uploadField], $options);
        if (($result['success'] ?? false) === true) {
            Response::success([
                'url' => $result['url'],
                'filename' => $result['filename'],
            ], 'File uploaded');
        }

        Response::error((string) ($result['error'] ?? 'Upload failed'), 400);
    }
}
