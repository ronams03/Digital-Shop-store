Build the complete backend for a digital products e-commerce system called "DevoShop".
Tech: PHP (API only), MySQL, Apache (.htaccess rewrites).
Every file must be complete — no placeholders, no "...", no TODO comments.

═══════════════════════════════════════════════════════
 PROJECT ROOT STRUCTURE (create every file listed below)
═══════════════════════════════════════════════════════

devoshop/
├── .htaccess
├── config/
│   ├── database.php
│   ├── paypal.php
│   ├── constants.php
│   └── cors.php
├── api/
│   ├── index.php                 # Master router
│   ├── helpers/
│   │   ├── Response.php
│   │   ├── Validator.php
│   │   └── FileUploader.php
│   ├── models/
│   │   ├── Product.php
│   │   ├── Order.php
│   │   ├── OrderItem.php
│   │   └── Setting.php
│   ├── controllers/
│   │   ├── ProductController.php
│   │   ├── OrderController.php
│   │   ├── AnalyticsController.php
│   │   ├── SettingsController.php
│   │   ├── UploadController.php
│   │   ├── PayPalController.php
│   │   └── AuthController.php
│   └── middleware/
│       └── AuthMiddleware.php
├── database/
│   ├── schema.sql
│   └── seed.sql
└── uploads/
    └── .gitkeep

═══════════════════════════════════════
 FILE 1: .htaccess
═══════════════════════════════════════

Create an Apache .htaccess at the project root with:
- RewriteEngine On
- Route any request starting with /api/ to api/index.php passing
  the rest of the URI as a query param ?route=...
  Example: /api/products/abc123 → api/index.php?route=products/abc123
- If the request is a real file or directory, serve it normally.
- Handle OPTIONS preflight by returning 200 immediately.

═══════════════════════════════════════
 FILE 2: config/database.php
═══════════════════════════════════════

Singleton Database class.
- Private constructor creates a PDO connection to MySQL.
  Host: localhost, DB name: devoshop, User: root, Password: (empty string).
  Options: ERRMODE_EXCEPTION, FETCH_ASSOC, EMULATE_PREPARES false, charset utf8mb4.
- Static getInstance() returns the single instance.
- getConnection() returns the PDO object.
- On connection failure: set http response code 500, echo JSON error, die.

═══════════════════════════════════════
 FILE 3: config/constants.php
═══════════════════════════════════════

define these constants:
  BASE_PATH          → __DIR__ . '/..'
  UPLOAD_DIR         → BASE_PATH . '/uploads'
  UPLOAD_URL         → '/uploads'
  ALLOWED_EXTENSIONS → ['jpg','jpeg','png','gif','webp','svg']
  MAX_FILE_SIZE      → 5 * 1024 * 1024  (5MB)
  CURRENCY           → 'USD'
  ITEMS_PER_PAGE     → 20

═══════════════════════════════════════
 FILE 4: config/paypal.php
═══════════════════════════════════════

define:
  PAYPAL_CLIENT_ID → 'sb-test-client-id'
  PAYPAL_SECRET    → 'sb-test-secret'
  PAYPAL_API_BASE  → 'https://api-m.sandbox.paypal.com'

function getPayPalAccessToken():
  Use cURL to POST to PAYPAL_API_BASE/v1/oauth2/token
  with grant_type=client_credentials, using USERPWD for basic auth.
  Return the access_token string from the JSON response.
  On failure return null.

═══════════════════════════════════════
 FILE 5: config/cors.php
═══════════════════════════════════════

function setCorsHeaders():
  Set headers: Access-Control-Allow-Origin *, Allow-Methods GET/POST/PUT/DELETE/OPTIONS,
  Allow-Headers Content-Type/Authorization, Content-Type application/json.
  If REQUEST_METHOD is OPTIONS: http_response_code(200) and exit.

═══════════════════════════════════════
 FILE 6: api/helpers/Response.php
═══════════════════════════════════════

Class Response with static methods:
  json($data, $code=200): set http_response_code, set Content-Type header,
    echo json_encode, exit.
  success($data, $message='Success', $code=200): call json with
    {success:true, message:$message, data:$data}
  error($message, $code=400, $errors=[]): call json with
    {success:false, message:$message, errors:$errors}
  paginated($data, $total, $page, $perPage): call json with
    {success:true, data:$data, meta:{total, page, per_page, total_pages}}

═══════════════════════════════════════
 FILE 7: api/helpers/Validator.php
═══════════════════════════════════════

Class Validator with static methods:
  validate($rules, $data): $rules is an associative array like
    ['title'=>'required|maxLength:255', 'price'=>'required|numeric', 'email'=>'required|email']
    Parse each rule string by splitting on |, then call the individual
    check methods. Return an associative array of field=>errorMessage for
    all failures. Return empty array if all pass.

  Individual check methods (all static, private):
    checkRequired($value): fails if null, empty string, or not set
    checkEmail($value): fails if not valid email (filter_var)
    checkNumeric($value): fails if not numeric
    checkMinLength($value, $min): fails if strlen < min
    checkMaxLength($value, $max): fails if strlen > max
    checkInArray($value, $allowed): fails if not in comma-separated list

═══════════════════════════════════════
 FILE 8: api/helpers/FileUploader.php
═══════════════════════════════════════

Class FileUploader with static methods:
  upload($fileArray):
    - $fileArray is $_FILES['image'] (or similar)
    - Validate: file exists, no upload errors, size <= MAX_FILE_SIZE,
      extension in ALLOWED_EXTENSIONS.
    - Generate unique filename: time() . '_' . random 8-char hex . '.' . extension
    - Ensure UPLOAD_DIR exists (mkdir recursive if not)
    - move_uploaded_file to UPLOAD_DIR/filename
    - Return ['success'=>true, 'url'=>UPLOAD_URL.'/'.filename, 'filename'=>filename]
    - On any failure return ['success'=>false, 'error'=>'description']

  delete($filename):
    - Build full path, check file_exists, unlink.
    - Return true/false.

═══════════════════════════════════════
 FILE 9: api/models/Product.php
═══════════════════════════════════════

Require config/database.php.

Class Product:
  Private $db (PDO from Database singleton), $table = 'products'.

  Constructor: get PDO from Database::getInstance()->getConnection().

  getAll($filters = []): SELECT * with optional WHERE clauses:
    - if $filters['search'] is non-empty: AND (title LIKE %search% OR description LIKE %search%)
    - if $filters['category'] exists and !== 'all': AND category = :category
    - if $filters['featured'] is set: AND featured = :featured
    ORDER BY featured DESC, created_at DESC.
    All using prepared statements with named parameters.
    Return fetchAll().

  getById($id): SELECT * WHERE id = :id. Return fetch() or null.

  create($data): Generate UUID with PHP (sprintf with random_bytes or
    use a helper generating 36-char UUID v4).
    INSERT INTO products (id, title, description, price, image_url, file_url, category, featured)
    VALUES (:id, :title, :description, :price, :image_url, :file_url, :category, :featured).
    Default image_url to '/assets/images/placeholder.svg' if not provided.
    Default file_url to '' if not provided.
    Default category to 'general' if not provided.
    Default featured to 0 if not provided.
    Return the created product (call getById with the new id).

  update($id, $data): Build a dynamic UPDATE query — only update fields that
    exist in $data. Allowed fields: title, description, price, image_url,
    file_url, category, featured. Use prepared statement. Return getById($id).

  delete($id): DELETE WHERE id = :id. Return true.

  count(): SELECT COUNT(*). Return integer.

  getCategories(): SELECT DISTINCT category FROM products ORDER BY category.
    Return array of category strings.

  Helper: generateUUID() — return a UUID v4 string
    (use sprintf with random_bytes(16), setting version and variant bits).

═══════════════════════════════════════
 FILE 10: api/models/Order.php
═══════════════════════════════════════

Require config/database.php.

Class Order:
  Private $db, $table = 'orders'.

  getAll($filters = []):
    SELECT o.*, COUNT(oi.id) as item_count
    FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE 1=1
    Optional: AND o.status = :status (if $filters['status'] is set and not 'all')
    GROUP BY o.id
    ORDER BY o.created_at DESC.
    Return fetchAll().

  getById($id):
    Fetch the order row. Then fetch all order_items for this order
    joined with products (SELECT oi.*, p.title, p.image_url, p.category
    FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = :id).
    Attach items array to the order. Return the combined object.

  create($orderData, $items):
    Use a transaction (beginTransaction, commit, rollBack on exception).
    Generate UUID for order.
    INSERT order with: id, customer_name, customer_email, paypal_order_id,
      status (default 'PAID'), total.
    For each item in $items: generate UUID, INSERT into order_items with
      order_id, product_id, quantity, price.
    Return getById(orderId).

  updateStatus($id, $status):
    Validate $status is one of: PENDING, PAID, DELIVERED, REFUNDED.
    UPDATE orders SET status = :status WHERE id = :id.
    Return getById($id).

  count($status = null):
    SELECT COUNT(*) with optional WHERE status = :status.

  totalRevenue($status = 'PAID'):
    SELECT COALESCE(SUM(total), 0) FROM orders WHERE status = :status.
    Return float.

  revenueByDay($days = 30):
    SELECT DATE(created_at) as date, SUM(total) as amount
    FROM orders WHERE status = 'PAID'
    AND created_at >= DATE_SUB(NOW(), INTERVAL :days DAY)
    GROUP BY DATE(created_at) ORDER BY date ASC.
    Return fetchAll().

  recentOrders($limit = 5):
    SELECT * FROM orders ORDER BY created_at DESC LIMIT :limit.
    Return fetchAll().

  topProducts($limit = 5):
    SELECT p.id, p.title, p.image_url, p.price,
      COUNT(oi.id) as sold_count,
      SUM(oi.price * oi.quantity) as revenue
    FROM products p
    JOIN order_items oi ON oi.product_id = p.id
    JOIN orders o ON o.id = oi.order_id AND o.status = 'PAID'
    GROUP BY p.id ORDER BY sold_count DESC LIMIT :limit.
    Return fetchAll().

  ordersByStatus():
    SELECT status, COUNT(*) as count FROM orders GROUP BY status.
    Return as associative array {PENDING:n, PAID:n, ...}.

  Also include generateUUID() same as Product model.

═══════════════════════════════════════
 FILE 11: api/models/OrderItem.php
═══════════════════════════════════════

Simple model if needed. Or the Order model handles items internally.
Create a minimal class with getByOrderId($orderId) method.

═══════════════════════════════════════
 FILE 12: api/models/Setting.php
═══════════════════════════════════════

Class Setting:
  get(): SELECT * FROM settings WHERE id = 'store'.
    If no row found, INSERT default row first (upsert), then return it.
  update($data): UPDATE settings SET store_name, tagline, currency, logo_url
    WHERE id = 'store'. Only update fields present in $data.
    Return get().

═══════════════════════════════════════
 FILE 13: api/controllers/ProductController.php
═══════════════════════════════════════

Require the Product model, Response helper, Validator helper.

Class ProductController:
  Private $model (new Product()).

  index(): Read $_GET params (search, category). Call model->getAll with filters.
    Return Response::success($products).

  show($id): Call model->getById($id). If null return Response::error('Not found',404).
    Return Response::success($product).

  store($data): Validate with rules: title required|maxLength:255,
    description required, price required|numeric.
    If errors: Response::error('Validation failed', 422, $errors).
    Call model->create($data). Response::success($product, 'Product created', 201).

  update($id, $data): Check exists first. model->update($id, $data).
    Response::success($product, 'Product updated').

  destroy($id): Check exists. model->delete($id).
    Response::success(null, 'Product deleted').

═══════════════════════════════════════
 FILE 14: api/controllers/OrderController.php
═══════════════════════════════════════

Class OrderController:
  index(): Read $_GET['status']. model->getAll with filter.
    Response::success($orders).

  show($id): model->getById. 404 if null. Response::success.

  store($data): Validate customer_name required, customer_email required|email,
    total required|numeric. Must have $data['items'] as array.
    model->create($data, $data['items']). Response::success 201.

  updateStatus($id, $data): Validate status required|inArray:PENDING,PAID,DELIVERED,REFUNDED.
    model->updateStatus($id, $data['status']). Response::success.

═══════════════════════════════════════
 FILE 15: api/controllers/AnalyticsController.php
═══════════════════════════════════════

Class AnalyticsController:
  Uses Order model and Product model.

  index(): Build and return all analytics in one response:
    {
      total_revenue: Order->totalRevenue('PAID'),
      total_orders: Order->count(),
      total_products: Product->count(),
      conversion_rate: if total_orders > 0 then (Order->count('PAID') / total_orders) * 100 else 0,
      revenue_by_day: Order->revenueByDay(30),
      recent_orders: Order->recentOrders(5),
      top_products: Order->topProducts(5),
      orders_by_status: Order->ordersByStatus()
    }
    Response::success($stats).

═══════════════════════════════════════
 FILE 16: api/controllers/SettingsController.php
═══════════════════════════════════════

Class SettingsController:
  Uses Setting model.
  get(): Response::success(model->get()).
  update($data): model->update($data). Response::success with 'Settings updated'.

═══════════════════════════════════════
 FILE 17: api/controllers/UploadController.php
═══════════════════════════════════════

Class UploadController:
  upload(): Check $_FILES['image'] exists. Call FileUploader::upload($_FILES['image']).
    If success: Response::success with url. If fail: Response::error with message.

═══════════════════════════════════════
 FILE 18: api/controllers/PayPalController.php
═══════════════════════════════════════

Require config/paypal.php and Order model.

Class PayPalController:

  createOrder($data):
    Get access token via getPayPalAccessToken(). If null → error 500.
    cURL POST to PAYPAL_API_BASE/v2/checkout/orders with:
      Authorization: Bearer $token
      Content-Type: application/json
      Body: {
        intent: "CAPTURE",
        purchase_units: [{
          amount: {
            currency_code: CURRENCY constant,
            value: number_format($data['total'], 2, '.', '')
          }
        }]
      }
    Parse response. Return Response::success({paypal_order_id: $response['id']}).
    On cURL error or missing id: Response::error.

  captureOrder($data):
    Get access token. If null → error 500.
    cURL POST to PAYPAL_API_BASE/v2/checkout/orders/{$data['order_id']}/capture
      with Authorization Bearer token and Content-Type application/json.
    Parse response.
    If $response['status'] === 'COMPLETED':
      Build items array from $data['items'] (each with product_id, quantity, price).
      Create order in DB via Order model:
        orderData = {
          customer_name: $data['customer_name'],
          customer_email: $data['customer_email'],
          paypal_order_id: $data['order_id'],
          total: total calculated from items,
          status: 'PAID'
        }
      $order = Order->create($orderData, $items).
      Response::success($order, 'Payment captured').
    Else:
      Response::error('Payment not completed', 400).

═══════════════════════════════════════
 FILE 19: api/controllers/AuthController.php
═══════════════════════════════════════

Class AuthController:
  login($data):
    Validate username and password are present.
    Query: SELECT * FROM admin_users WHERE username = :username.
    If no user or !password_verify($data['password'], $user['password']):
      Response::error('Invalid credentials', 401).
    Start session. Set $_SESSION['admin_id'] = $user['id'],
    $_SESSION['admin_username'] = $user['username'].
    $token = session_id().
    Response::success({token: $token, username: $user['username']}).

  verify():
    Start session (session_start if not started).
    Check for Authorization header with Bearer token.
    If present, use session_id($token) approach OR just check
    $_SESSION['admin_id'] is set.
    Simpler approach: check if 'admin_token' was sent as a header
    and validate it matches a stored session.
    For simplicity: just check $_SESSION['admin_id'] exists.
    If set: Response::success({valid:true, username:$_SESSION['admin_username']}).
    If not: Response::error('Unauthorized', 401).

  logout():
    session_destroy(). Response::success(null, 'Logged out').

═══════════════════════════════════════
 FILE 20: api/middleware/AuthMiddleware.php
═══════════════════════════════════════

Class AuthMiddleware:
  static function check():
    session_start() if not started.
    If $_SESSION['admin_id'] is not set: Response::error('Unauthorized', 401).
    Return true.

═══════════════════════════════════════
 FILE 21: api/index.php — MASTER ROUTER
═══════════════════════════════════════

This is the single entry point for all API requests.

<?php
// ── Bootstrap ──
error_reporting(E_ALL);
ini_set('display_errors', 0);

require_once __DIR__ . '/../config/constants.php';
require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/helpers/Response.php';
require_once __DIR__ . '/helpers/Validator.php';
require_once __DIR__ . '/helpers/FileUploader.php';

setCorsHeaders();

// ── Parse Request ──
$method   = $_SERVER['REQUEST_METHOD'];
$route    = isset($_GET['route']) ? trim($_GET['route'], '/') : '';
$segments = explode('/', $route);
$body     = json_decode(file_get_contents('php://input'), true) ?? [];

$resource = $segments[0] ?? '';
$param1   = $segments[1] ?? null;
$param2   = $segments[2] ?? null;

// ── Route Matching ──
switch ($resource) {

    case 'products':
        require_once __DIR__ . '/controllers/ProductController.php';
        $c = new ProductController();
        if      ($method==='GET'    && !$param1) $c->index();
        elseif  ($method==='GET'    && $param1)  $c->show($param1);
        elseif  ($method==='POST'   && !$param1) $c->store($body);
        elseif  ($method==='PUT'    && $param1)  $c->update($param1, $body);
        elseif  ($method==='DELETE' && $param1)  $c->destroy($param1);
        else    Response::error('Method not allowed', 405);
        break;

    case 'orders':
        require_once __DIR__ . '/controllers/OrderController.php';
        $c = new OrderController();
        if      ($method==='GET'    && !$param1) $c->index();
        elseif  ($method==='GET'    && $param1)  $c->show($param1);
        elseif  ($method==='POST'   && !$param1) $c->store($body);
        elseif  ($method==='PUT'    && $param1)  $c->updateStatus($param1, $body);
        else    Response::error('Method not allowed', 405);
        break;

    case 'analytics':
        require_once __DIR__ . '/controllers/AnalyticsController.php';
        (new AnalyticsController())->index();
        break;

    case 'settings':
        require_once __DIR__ . '/controllers/SettingsController.php';
        $c = new SettingsController();
        if   ($method==='GET') $c->get();
        elseif ($method==='PUT') $c->update($body);
        else Response::error('Method not allowed', 405);
        break;

    case 'upload':
        require_once __DIR__ . '/controllers/UploadController.php';
        if ($method==='POST') (new UploadController())->upload();
        else Response::error('Method not allowed', 405);
        break;

    case 'paypal':
        require_once __DIR__ . '/controllers/PayPalController.php';
        $c = new PayPalController();
        if      ($param1==='create'  && $method==='POST') $c->createOrder($body);
        elseif  ($param1==='capture' && $method==='POST') $c->captureOrder($body);
        else    Response::error('Not found', 404);
        break;

    case 'auth':
        require_once __DIR__ . '/controllers/AuthController.php';
        $c = new AuthController();
        if      ($param1==='login'  && $method==='POST') $c->login($body);
        elseif  ($param1==='verify' && $method==='GET')  $c->verify();
        elseif  ($param1==='logout' && $method==='POST') $c->logout();
        else    Response::error('Not found', 404);
        break;

    default:
        Response::error('Endpoint not found', 404);
}

═══════════════════════════════════════
 FILE 22: database/schema.sql
═══════════════════════════════════════

CREATE DATABASE IF NOT EXISTS devoshop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE devoshop;

DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS admin_users;

CREATE TABLE products (
    id          CHAR(36) PRIMARY KEY,
    title       VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    price       DECIMAL(10,2) NOT NULL,
    image_url   VARCHAR(500) DEFAULT '/assets/images/placeholder.svg',
    file_url    VARCHAR(500) DEFAULT '',
    category    VARCHAR(100) DEFAULT 'general',
    featured    TINYINT(1) DEFAULT 0,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_category (category),
    INDEX idx_featured (featured)
);

CREATE TABLE orders (
    id              CHAR(36) PRIMARY KEY,
    customer_name   VARCHAR(255) NOT NULL,
    customer_email  VARCHAR(255) NOT NULL,
    paypal_order_id VARCHAR(255) UNIQUE,
    status          ENUM('PENDING','PAID','DELIVERED','REFUNDED') DEFAULT 'PENDING',
    total           DECIMAL(10,2) NOT NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX idx_created (created_at)
);

CREATE TABLE order_items (
    id          CHAR(36) PRIMARY KEY,
    order_id    CHAR(36) NOT NULL,
    product_id  CHAR(36) NOT NULL,
    quantity    INT DEFAULT 1,
    price       DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id)   REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE settings (
    id          VARCHAR(50) PRIMARY KEY DEFAULT 'store',
    store_name  VARCHAR(255) DEFAULT 'DevoShop',
    tagline     VARCHAR(500) DEFAULT 'Premium Digital Products',
    currency    VARCHAR(10)  DEFAULT 'USD',
    logo_url    VARCHAR(500) DEFAULT '/assets/images/logo.svg',
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE admin_users (
    id          CHAR(36) PRIMARY KEY,
    username    VARCHAR(100) UNIQUE NOT NULL,
    password    VARCHAR(255) NOT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO settings (id) VALUES ('store');

INSERT INTO admin_users (id, username, password) VALUES (
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'admin',
    '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'
);
-- password is: admin123

═══════════════════════════════════════
 FILE 23: database/seed.sql
═══════════════════════════════════════

USE devoshop;

INSERT INTO products (id, title, description, price, image_url, category, featured) VALUES
('p0000001-aaaa-bbbb-cccc-dddddddddd01',
 'Nebula UI Kit',
 'A comprehensive UI kit with 200+ components built for modern web applications. Includes buttons, cards, forms, navigation, modals, and data display components. Fully customizable with CSS variables.\n\n• 200+ Components\n• Dark and Light modes\n• Figma source included\n• Free lifetime updates',
 49.00, 'https://picsum.photos/seed/nebula/600/400', 'ui-kit', 1),

('p0000001-aaaa-bbbb-cccc-dddddddddd02',
 'Dark Dashboard Pro',
 'Premium admin dashboard template with glassmorphism design. Features 10+ page layouts, chart integrations, and fully responsive design.\n\n• 10+ Pages\n• Real-time charts\n• Glassmorphism UI\n• Mobile ready',
 39.00, 'https://picsum.photos/seed/dashboard/600/400', 'theme', 1),

('p0000001-aaaa-bbbb-cccc-dddddddddd03',
 '3D Icon Pack Pro',
 'Hand-crafted 3D icons perfect for modern web and mobile apps. 500 icons in SVG and PNG formats at multiple resolutions.\n\n• 500 icons\n• SVG + PNG\n• Multiple sizes\n• Commercial license',
 29.00, 'https://picsum.photos/seed/icons3d/600/400', 'icons', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd04',
 'React Component Library',
 'Production-ready React components with TypeScript support. Includes data tables, forms, charts, and layout primitives.\n\n• 50+ Components\n• TypeScript\n• Storybook docs\n• Tree-shakeable',
 59.00, 'https://picsum.photos/seed/reactlib/600/400', 'code', 1),

('p0000001-aaaa-bbbb-cccc-dddddddddd05',
 'Mobile App UI Kit',
 'Beautiful mobile app screens designed for iOS and Android. Covers e-commerce, social, and fintech use cases.\n\n• 80+ Screens\n• iOS + Android\n• Figma + Sketch\n• Prototype ready',
 45.00, 'https://picsum.photos/seed/mobileui/600/400', 'ui-kit', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd06',
 'Tailwind Starter Kit',
 'Jumpstart your next project with pre-built Tailwind CSS templates. Landing pages, dashboards, and auth flows included.\n\n• 15 Templates\n• Tailwind CSS 3\n• HTML + React\n• Responsive',
 19.00, 'https://picsum.photos/seed/tailwind/600/400', 'code', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd07',
 'Illustration Pack',
 'Modern flat and 3D illustrations for websites and presentations. Customizable colors, SVG format, and scene compositions.\n\n• 100 illustrations\n• Customizable colors\n• SVG format\n• Scene builder',
 35.00, 'https://picsum.photos/seed/illustrate/600/400', 'graphics', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd08',
 'SaaS Landing Page',
 'High-converting landing page template for SaaS products. A/B tested layouts, testimonial sections, pricing tables.\n\n• 5 Variations\n• A/B tested\n• SEO optimized\n• Conversion focused',
 25.00, 'https://picsum.photos/seed/saas/600/400', 'theme', 1);

-- Sample orders for dashboard demo data
INSERT INTO orders (id, customer_name, customer_email, paypal_order_id, status, total, created_at) VALUES
('o0000001-aaaa-bbbb-cccc-dddddddddd01', 'John Doe',     'john@example.com',    'PAYPAL-001', 'PAID',      88.00, DATE_SUB(NOW(), INTERVAL 1 DAY)),
('o0000001-aaaa-bbbb-cccc-dddddddddd02', 'Jane Smith',   'jane@example.com',    'PAYPAL-002', 'PAID',      59.00, DATE_SUB(NOW(), INTERVAL 3 DAY)),
('o0000001-aaaa-bbbb-cccc-dddddddddd03', 'Bob Wilson',   'bob@example.com',     'PAYPAL-003', 'DELIVERED', 29.00, DATE_SUB(NOW(), INTERVAL 5 DAY)),
('o0000001-aaaa-bbbb-cccc-dddddddddd04', 'Alice Brown',  'alice@example.com',   'PAYPAL-004', 'PENDING',   45.00, DATE_SUB(NOW(), INTERVAL 7 DAY)),
('o0000001-aaaa-bbbb-cccc-dddddddddd05', 'Charlie Davis','charlie@example.com', 'PAYPAL-005', 'PAID',      68.00, DATE_SUB(NOW(), INTERVAL 2 DAY));

INSERT INTO order_items (id, order_id, product_id, quantity, price) VALUES
('oi000001-aaaa-bbbb-cccc-ddddddddd01', 'o0000001-aaaa-bbbb-cccc-dddddddddd01', 'p0000001-aaaa-bbbb-cccc-dddddddddd01', 1, 49.00),
('oi000001-aaaa-bbbb-cccc-ddddddddd02', 'o0000001-aaaa-bbbb-cccc-dddddddddd01', 'p0000001-aaaa-bbbb-cccc-dddddddddd02', 1, 39.00),
('oi000001-aaaa-bbbb-cccc-ddddddddd03', 'o0000001-aaaa-bbbb-cccc-dddddddddd02', 'p0000001-aaaa-bbbb-cccc-dddddddddd04', 1, 59.00),
('oi000001-aaaa-bbbb-cccc-ddddddddd04', 'o0000001-aaaa-bbbb-cccc-dddddddddd03', 'p0000001-aaaa-bbbb-cccc-dddddddddd03', 1, 29.00),
('oi000001-aaaa-bbbb-cccc-ddddddddd05', 'o0000001-aaaa-bbbb-cccc-dddddddddd04', 'p0000001-aaaa-bbbb-cccc-dddddddddd05', 1, 45.00),
('oi000001-aaaa-bbbb-cccc-ddddddddd06', 'o0000001-aaaa-bbbb-cccc-dddddddddd05', 'p0000001-aaaa-bbbb-cccc-dddddddddd01', 1, 49.00),
('oi000001-aaaa-bbbb-cccc-ddddddddd07', 'o0000001-aaaa-bbbb-cccc-dddddddddd05', 'p0000001-aaaa-bbbb-cccc-dddddddddd06', 1, 19.00);

═══════════════════════════════════════
 FILE 24: uploads/.gitkeep
═══════════════════════════════════════

Empty file. Just create it.

═══════════════════════════════════════

IMPORTANT RULES:
- Every file must be COMPLETE with all methods fully implemented.
- All SQL queries MUST use prepared statements — never concatenate user input.
- All models use the Database singleton.
- All controllers instantiate their model in __construct.
- Use proper HTTP status codes: 200, 201, 400, 401, 404, 405, 422, 500.
- UUIDs are generated in PHP using random_bytes, not MySQL UUID().
- The .htaccess routes /api/* to api/index.php and passes the path as ?route=.
- Generate all files with complete working code, no stubs.