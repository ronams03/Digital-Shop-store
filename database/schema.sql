CREATE DATABASE IF NOT EXISTS devoshop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE devoshop;

DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS transaction_events;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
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

CREATE TABLE categories (
    id          CHAR(36) PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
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

CREATE TABLE transaction_events (
    id              CHAR(36) PRIMARY KEY,
    event_type      VARCHAR(80) NOT NULL,
    outcome         VARCHAR(20) NOT NULL,
    summary         VARCHAR(500) NOT NULL,
    customer_name   VARCHAR(255) DEFAULT NULL,
    customer_email  VARCHAR(255) DEFAULT NULL,
    order_id        CHAR(36) DEFAULT NULL,
    paypal_order_id VARCHAR(255) DEFAULT NULL,
    total           DECIMAL(10,2) DEFAULT NULL,
    details_json    LONGTEXT NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_event_outcome (outcome),
    INDEX idx_event_type (event_type),
    INDEX idx_event_created (created_at),
    INDEX idx_event_order (order_id)
);

CREATE TABLE order_items (
    id          CHAR(36) PRIMARY KEY,
    order_id    CHAR(36) NOT NULL,
    product_id  CHAR(36) NOT NULL,
    quantity    INT DEFAULT 1,
    price       DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE settings (
    id          VARCHAR(50) PRIMARY KEY DEFAULT 'store',
    store_name  VARCHAR(255) DEFAULT 'DevoShop',
    tagline     VARCHAR(500) DEFAULT 'Premium Digital Products',
    currency    VARCHAR(10) DEFAULT 'USD',
    logo_url    VARCHAR(500) DEFAULT '/assets/images/logo.svg',
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE admin_users (
    id          CHAR(36) PRIMARY KEY,
    username    VARCHAR(100) UNIQUE NOT NULL,
    password    VARCHAR(255) NOT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO categories (id, name) VALUES (UUID(), 'general');

INSERT INTO settings (id) VALUES ('store');

INSERT INTO admin_users (id, username, password) VALUES (
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    'kristinedais14@gmail.com',
    '$2y$10$gzI.zQMnAGOluJNUszYNtOt8WfJJySdjWjmqCA4m8Wwvex1Ye.N7i'
);
-- password is: admin123
