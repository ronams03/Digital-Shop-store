<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/constants.php';
require_once __DIR__ . '/../../config/paypal.php';
require_once __DIR__ . '/../models/Order.php';
require_once __DIR__ . '/../models/TransactionEvent.php';
require_once __DIR__ . '/../helpers/Response.php';
require_once __DIR__ . '/../helpers/Validator.php';

class PayPalController
{
    private Order $orderModel;
    private TransactionEvent $transactionEventModel;
    private const CLIENT_EVENT_TYPES = [
        'PAYPAL_CLIENT_VALIDATION',
        'PAYPAL_CLIENT_CANCEL',
        'PAYPAL_CLIENT_ERROR',
    ];

    public function __construct()
    {
        $this->orderModel = new Order();
        $this->transactionEventModel = new TransactionEvent();
    }

    public function getConfig(): void
    {
        $clientId = trim((string) PAYPAL_CLIENT_ID);
        $secret = trim((string) PAYPAL_SECRET);
        $environment = str_contains(strtolower((string) PAYPAL_API_BASE), 'sandbox') ? 'sandbox' : 'live';

        Response::success([
            'configured' => $clientId !== '' && $secret !== '',
            'client_id' => $clientId,
            'currency' => CURRENCY,
            'environment' => $environment,
        ]);
    }

    public function createOrder(array $data): void
    {
        $errors = Validator::validate([
            'total' => 'required|numeric',
        ], $data);

        if ($errors !== []) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CREATE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Create order validation failed',
                'total' => isset($data['total']) ? (float) $data['total'] : null,
                'details' => [
                    'validation_errors' => $errors,
                ],
            ]);
            Response::error('Validation failed', 422, $errors);
        }

        $token = getPayPalAccessToken();
        if ($token === null) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CREATE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Unable to authenticate with PayPal',
                'total' => (float) $data['total'],
                'details' => [
                    'reason' => 'paypal_auth_failed',
                ],
            ]);
            Response::error('Unable to authenticate with PayPal', 500);
        }

        $payload = [
            'intent' => 'CAPTURE',
            'purchase_units' => [
                [
                    'amount' => [
                        'currency_code' => CURRENCY,
                        'value' => number_format((float) $data['total'], 2, '.', ''),
                    ],
                ],
            ],
        ];

        [$response, $statusCode, $curlError] = $this->sendPayPalRequest(
            'POST',
            PAYPAL_API_BASE . '/v2/checkout/orders',
            $token,
            $payload
        );

        if ($curlError !== null || $statusCode < 200 || $statusCode >= 300 || empty($response['id'])) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CREATE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Failed to create PayPal order',
                'total' => (float) $data['total'],
                'details' => [
                    'http_status' => $statusCode,
                    'curl_error' => $curlError,
                    'paypal_response' => $this->sanitizePayPalResponse($response),
                ],
            ]);
            Response::error('Failed to create PayPal order', 500, [
                'paypal_response' => $this->sanitizePayPalResponse($response),
                'curl_error' => $curlError,
            ]);
        }

        $this->logTransactionEvent([
            'event_type' => 'PAYPAL_CREATE_ORDER',
            'outcome' => 'SUCCESS',
            'summary' => 'PayPal order created',
            'paypal_order_id' => (string) $response['id'],
            'total' => (float) $data['total'],
            'details' => [
                'http_status' => $statusCode,
                'paypal_status' => (string) ($response['status'] ?? ''),
            ],
        ]);

        Response::success([
            'paypal_order_id' => $response['id'],
        ], 'PayPal order created');
    }

    public function captureOrder(array $data): void
    {
        $requestedCustomerName = trim((string) ($data['customer_name'] ?? ''));
        $requestedCustomerEmail = trim((string) ($data['customer_email'] ?? ''));

        $errors = Validator::validate([
            'order_id' => 'required',
        ], $data);

        if ($requestedCustomerEmail !== '' && filter_var($requestedCustomerEmail, FILTER_VALIDATE_EMAIL) === false) {
            $errors['customer_email'] = 'The customer_email field must be a valid email address.';
        }

        if ($errors !== []) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Capture validation failed',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $requestedCustomerName,
                'customer_email' => $requestedCustomerEmail,
                'details' => [
                    'validation_errors' => $errors,
                ],
            ]);
            Response::error('Validation failed', 422, $errors);
        }

        if (!isset($data['items']) || !is_array($data['items']) || $data['items'] === []) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Capture validation failed: missing items',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $requestedCustomerName,
                'customer_email' => $requestedCustomerEmail,
                'details' => [
                    'reason' => 'missing_items',
                ],
            ]);
            Response::error('Validation failed', 422, ['items' => 'The items field must be a non-empty array.']);
        }

        $token = getPayPalAccessToken();
        if ($token === null) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Unable to authenticate with PayPal',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $requestedCustomerName,
                'customer_email' => $requestedCustomerEmail,
                'details' => [
                    'reason' => 'paypal_auth_failed',
                ],
            ]);
            Response::error('Unable to authenticate with PayPal', 500);
        }

        [$response, $statusCode, $curlError] = $this->sendPayPalRequest(
            'POST',
            PAYPAL_API_BASE . '/v2/checkout/orders/' . rawurlencode((string) $data['order_id']) . '/capture',
            $token
        );

        if ($curlError !== null || $statusCode < 200 || $statusCode >= 300) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Failed to capture PayPal order',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $requestedCustomerName,
                'customer_email' => $requestedCustomerEmail,
                'details' => [
                    'http_status' => $statusCode,
                    'curl_error' => $curlError,
                    'paypal_response' => $this->sanitizePayPalResponse($response),
                ],
            ]);
            Response::error('Failed to capture PayPal order', 500, [
                'paypal_response' => $this->sanitizePayPalResponse($response),
                'curl_error' => $curlError,
            ]);
        }

        if (($response['status'] ?? null) !== 'COMPLETED') {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Payment not completed',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $requestedCustomerName,
                'customer_email' => $requestedCustomerEmail,
                'details' => [
                    'http_status' => $statusCode,
                    'paypal_response' => $this->sanitizePayPalResponse($response),
                ],
            ]);
            Response::error('Payment not completed', 400, ['paypal_response' => $this->sanitizePayPalResponse($response)]);
        }

        $payerDetails = $this->extractPayerDetails($response);
        $customerName = $payerDetails['name'] !== '' ? $payerDetails['name'] : $requestedCustomerName;
        $customerEmail = $payerDetails['email'] !== '' ? $payerDetails['email'] : $requestedCustomerEmail;

        if ($customerName === '') {
            $customerName = 'PayPal Customer';
        }

        if ($customerEmail === '' || filter_var($customerEmail, FILTER_VALIDATE_EMAIL) === false) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Capture failed: missing payer email',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'details' => [
                    'reason' => 'missing_payer_email',
                    'paypal_response' => $this->sanitizePayPalResponse($response),
                ],
            ]);
            Response::error('Unable to determine payer email from PayPal capture.', 422, [
                'customer_email' => 'Payer email is missing from PayPal capture response.',
            ]);
        }

        $items = [];
        $total = 0.0;

        foreach ($data['items'] as $item) {
            if (!is_array($item) || empty($item['product_id'])) {
                $this->logTransactionEvent([
                    'event_type' => 'PAYPAL_CAPTURE_ORDER',
                    'outcome' => 'FAILED',
                    'summary' => 'Capture validation failed: invalid line item',
                    'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                    'customer_name' => $customerName,
                    'customer_email' => $customerEmail,
                    'details' => [
                        'reason' => 'invalid_item_product_id',
                    ],
                ]);
                Response::error('Validation failed', 422, ['items' => 'Each item must include product_id.']);
            }

            $quantity = isset($item['quantity']) ? max(1, (int) $item['quantity']) : 1;
            $price = (float) ($item['price'] ?? 0);
            $total += $quantity * $price;

            $items[] = [
                'product_id' => (string) $item['product_id'],
                'quantity' => $quantity,
                'price' => $price,
            ];
        }

        try {
            $order = $this->orderModel->create([
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'paypal_order_id' => (string) $data['order_id'],
                'total' => $total,
                'status' => 'PAID',
            ], $items);

            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'SUCCESS',
                'summary' => 'Payment captured',
                'order_id' => (string) ($order['id'] ?? ''),
                'paypal_order_id' => (string) $data['order_id'],
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'total' => $total,
                'details' => [
                    'item_count' => count($items),
                    'items' => array_map(static function (array $item): array {
                        return [
                            'product_id' => (string) ($item['product_id'] ?? ''),
                            'quantity' => (int) ($item['quantity'] ?? 1),
                            'price' => (float) ($item['price'] ?? 0),
                        ];
                    }, $items),
                    'paypal_status' => (string) ($response['status'] ?? ''),
                ],
            ]);

            Response::success($order, 'Payment captured');
        } catch (Throwable $exception) {
            $this->logTransactionEvent([
                'event_type' => 'PAYPAL_CAPTURE_ORDER',
                'outcome' => 'FAILED',
                'summary' => 'Failed to save captured payment',
                'paypal_order_id' => (string) ($data['order_id'] ?? ''),
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'total' => $total,
                'details' => [
                    'error' => $exception->getMessage(),
                ],
            ]);
            Response::error('Failed to save captured payment', 500, ['error' => $exception->getMessage()]);
        }
    }

    public function recordClientEvent(array $data): void
    {
        $eventType = strtoupper(trim((string) ($data['event_type'] ?? '')));
        if (!in_array($eventType, self::CLIENT_EVENT_TYPES, true)) {
            Response::error('Validation failed', 422, ['event_type' => 'Unsupported event type.']);
        }

        $outcome = strtoupper(trim((string) ($data['outcome'] ?? 'FAILED')));
        if ($outcome !== 'FAILED' && $outcome !== 'SUCCESS') {
            Response::error('Validation failed', 422, ['outcome' => 'Outcome must be SUCCESS or FAILED.']);
        }

        $summary = trim((string) ($data['summary'] ?? ''));
        if ($summary === '') {
            Response::error('Validation failed', 422, ['summary' => 'Summary is required.']);
        }

        $details = isset($data['details']) && is_array($data['details']) ? $data['details'] : [];
        $this->logTransactionEvent([
            'event_type' => $eventType,
            'outcome' => $outcome,
            'summary' => $summary,
            'customer_name' => (string) ($data['customer_name'] ?? ''),
            'customer_email' => (string) ($data['customer_email'] ?? ''),
            'paypal_order_id' => (string) ($data['paypal_order_id'] ?? ''),
            'total' => isset($data['total']) ? (float) $data['total'] : null,
            'details' => $this->sanitizeClientEventDetails($details),
        ]);

        Response::success(['logged' => true], 'Transaction event logged', 201);
    }

    private function logTransactionEvent(array $eventData): void
    {
        try {
            $this->transactionEventModel->create($eventData);
        } catch (Throwable $exception) {
        }
    }

    private function extractPayerDetails(array $response): array
    {
        $payer = isset($response['payer']) && is_array($response['payer']) ? $response['payer'] : [];
        $email = isset($payer['email_address']) ? trim((string) $payer['email_address']) : '';

        $name = '';
        if (isset($payer['name']) && is_array($payer['name'])) {
            $givenName = isset($payer['name']['given_name']) ? trim((string) $payer['name']['given_name']) : '';
            $surname = isset($payer['name']['surname']) ? trim((string) $payer['name']['surname']) : '';
            $alternateFullName = isset($payer['name']['alternate_full_name']) ? trim((string) $payer['name']['alternate_full_name']) : '';
            $name = trim($givenName . ' ' . $surname);
            if ($name === '') {
                $name = $alternateFullName;
            }
        }

        return [
            'name' => $name,
            'email' => $email,
        ];
    }

    private function sanitizePayPalResponse(array $response): array
    {
        $sanitized = [];
        $allowedTopLevelKeys = ['id', 'status', 'intent', 'create_time', 'update_time', 'name', 'message', 'debug_id'];

        foreach ($allowedTopLevelKeys as $key) {
            if (array_key_exists($key, $response)) {
                $sanitized[$key] = $response[$key];
            }
        }

        if (isset($response['details']) && is_array($response['details'])) {
            $sanitized['details'] = array_map(static function ($detail): array {
                if (!is_array($detail)) {
                    return [];
                }
                return [
                    'issue' => isset($detail['issue']) ? (string) $detail['issue'] : '',
                    'description' => isset($detail['description']) ? (string) $detail['description'] : '',
                    'field' => isset($detail['field']) ? (string) $detail['field'] : '',
                ];
            }, $response['details']);
        }

        return $sanitized;
    }

    private function sanitizeClientEventDetails(array $details): array
    {
        $filtered = [];
        foreach ($details as $key => $value) {
            $normalizedKey = strtolower((string) $key);
            if (
                str_contains($normalizedKey, 'card')
                || str_contains($normalizedKey, 'payment_source')
                || str_contains($normalizedKey, 'cvv')
                || str_contains($normalizedKey, 'security_code')
                || str_contains($normalizedKey, 'expiry')
                || str_contains($normalizedKey, 'number')
                || str_contains($normalizedKey, 'vault')
            ) {
                continue;
            }

            if (is_array($value)) {
                $filtered[$key] = $this->sanitizeClientEventDetails($value);
                continue;
            }

            if (is_string($value)) {
                $filtered[$key] = substr($value, 0, 1000);
                continue;
            }

            if (is_int($value) || is_float($value) || is_bool($value) || $value === null) {
                $filtered[$key] = $value;
            }
        }

        return $filtered;
    }

    private function sendPayPalRequest(string $method, string $url, string $token, ?array $payload = null): array
    {
        $ch = curl_init($url);
        if ($ch === false) {
            return [[], 0, 'Unable to initialize cURL'];
        }

        $options = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $token,
                'Content-Type: application/json',
            ],
            CURLOPT_TIMEOUT => 30,
        ];

        if ($payload !== null) {
            $options[CURLOPT_POSTFIELDS] = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }

        curl_setopt_array($ch, $options);

        $raw = curl_exec($ch);
        $curlError = $raw === false ? curl_error($ch) : null;
        $statusCode = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        $decoded = is_string($raw) ? json_decode($raw, true) : [];
        if (!is_array($decoded)) {
            $decoded = [];
        }

        return [$decoded, $statusCode, $curlError];
    }
}
