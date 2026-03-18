<?php

declare(strict_types=1);

require_once __DIR__ . '/../models/Order.php';
require_once __DIR__ . '/../models/Product.php';
require_once __DIR__ . '/../helpers/Response.php';

class AnalyticsController
{
    private Order $orderModel;
    private Product $productModel;

    public function __construct()
    {
        $this->orderModel = new Order();
        $this->productModel = new Product();
    }

    public function index(): void
    {
        $totalOrders = $this->orderModel->count();
        $paidOrders = $this->orderModel->count('PAID');

        $stats = [
            'total_revenue' => $this->orderModel->totalRevenue('PAID'),
            'total_orders' => $totalOrders,
            'total_products' => $this->productModel->count(),
            'conversion_rate' => $totalOrders > 0 ? round(($paidOrders / $totalOrders) * 100, 2) : 0,
            'revenue_by_day' => $this->orderModel->revenueByDay(30),
            'recent_orders' => $this->orderModel->recentOrders(5),
            'top_products' => $this->orderModel->topProducts(5),
            'orders_by_status' => $this->orderModel->ordersByStatus(),
        ];

        Response::success($stats);
    }
}