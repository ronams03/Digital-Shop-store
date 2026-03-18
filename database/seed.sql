USE devoshop;

INSERT INTO products (id, title, description, price, image_url, category, featured) VALUES
('p0000001-aaaa-bbbb-cccc-dddddddddd01',
 'Nebula UI Kit',
 'A comprehensive UI kit with 200+ components built for modern web applications. Includes buttons, cards, forms, navigation, modals, and data display components. Fully customizable with CSS variables.\n\n- 200+ Components\n- Dark and Light modes\n- Figma source included\n- Free lifetime updates',
 49.00, 'https://picsum.photos/seed/nebula/600/400', 'ui-kit', 1),

('p0000001-aaaa-bbbb-cccc-dddddddddd02',
 'Dark Dashboard Pro',
 'Premium admin dashboard template with glassmorphism design. Features 10+ page layouts, chart integrations, and fully responsive design.\n\n- 10+ Pages\n- Real-time charts\n- Glassmorphism UI\n- Mobile ready',
 39.00, 'https://picsum.photos/seed/dashboard/600/400', 'theme', 1),

('p0000001-aaaa-bbbb-cccc-dddddddddd03',
 '3D Icon Pack Pro',
 'Hand-crafted 3D icons perfect for modern web and mobile apps. 500 icons in SVG and PNG formats at multiple resolutions.\n\n- 500 icons\n- SVG + PNG\n- Multiple sizes\n- Commercial license',
 29.00, 'https://picsum.photos/seed/icons3d/600/400', 'icons', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd04',
 'React Component Library',
 'Production-ready React components with TypeScript support. Includes data tables, forms, charts, and layout primitives.\n\n- 50+ Components\n- TypeScript\n- Storybook docs\n- Tree-shakeable',
 59.00, 'https://picsum.photos/seed/reactlib/600/400', 'code', 1),

('p0000001-aaaa-bbbb-cccc-dddddddddd05',
 'Mobile App UI Kit',
 'Beautiful mobile app screens designed for iOS and Android. Covers e-commerce, social, and fintech use cases.\n\n- 80+ Screens\n- iOS + Android\n- Figma + Sketch\n- Prototype ready',
 45.00, 'https://picsum.photos/seed/mobileui/600/400', 'ui-kit', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd06',
 'Tailwind Starter Kit',
 'Jumpstart your next project with pre-built Tailwind CSS templates. Landing pages, dashboards, and auth flows included.\n\n- 15 Templates\n- Tailwind CSS 3\n- HTML + React\n- Responsive',
 19.00, 'https://picsum.photos/seed/tailwind/600/400', 'code', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd07',
 'Illustration Pack',
 'Modern flat and 3D illustrations for websites and presentations. Customizable colors, SVG format, and scene compositions.\n\n- 100 illustrations\n- Customizable colors\n- SVG format\n- Scene builder',
 35.00, 'https://picsum.photos/seed/illustrate/600/400', 'graphics', 0),

('p0000001-aaaa-bbbb-cccc-dddddddddd08',
 'SaaS Landing Page',
 'High-converting landing page template for SaaS products. A/B tested layouts, testimonial sections, pricing tables.\n\n- 5 Variations\n- A/B tested\n- SEO optimized\n- Conversion focused',
 25.00, 'https://picsum.photos/seed/saas/600/400', 'theme', 1);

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