(() => {
    "use strict";

    const TOKEN_KEY = "devoshop_admin_token";
    const USERNAME_KEY = "devoshop_admin_username";
    const SECTION_KEY = "devoshop_admin_section";
    const CATEGORY_STORAGE_KEY = "devoshop_admin_categories_v1";
    const CATEGORY_ARCHIVE_STORAGE_KEY = "devoshop_admin_category_archive_v1";
    const VALID_SECTIONS = ["dashboard", "products", "categories", "orders", "settings"];
    const sessionStore = window.sessionStorage;
    const apiMeta = document.querySelector('meta[name="api-base"]');
    const apiBase = new URL(apiMeta?.content || "../../api/", window.location.href);
    const appRootPath = apiBase.pathname.replace(/\/api\/?$/, "");
    const sectionFromUrl = new URL(window.location.href).searchParams.get("section");
    const savedSection = sessionStore.getItem(SECTION_KEY);
    const normalizedUrlSection = VALID_SECTIONS.includes(String(sectionFromUrl)) ? String(sectionFromUrl) : "";
    const normalizedSavedSection = VALID_SECTIONS.includes(String(savedSection)) ? String(savedSection) : "";

    const state = {
        token: sessionStore.getItem(TOKEN_KEY) || "",
        username: sessionStore.getItem(USERNAME_KEY) || "",
        activeSection: normalizedUrlSection || normalizedSavedSection || "dashboard",
        analytics: null,
        products: [],
        filteredProducts: [],
        customCategories: loadCustomCategories(),
        categoryArchive: loadCategoryArchive(),
        orders: [],
        activityLogs: [],
        selectedOrder: null,
        selectedProductId: null,
        settings: {
            store_name: "DevoShop",
            tagline: "Premium Digital Products",
            currency: "USD",
            logo_url: "/assets/images/logo.svg",
        },
    };

    let currencyFormatter = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
    });

    const refs = {
        navLinks: Array.from(document.querySelectorAll(".nav-link")),
        viewTitle: document.getElementById("viewTitle"),
        adminUsername: document.getElementById("adminUsername"),
        adminMessage: document.getElementById("adminMessage"),
        refreshButton: document.getElementById("refreshButton"),
        sidebarRefreshButton: document.getElementById("sidebarRefreshButton"),
        logoutButton: document.getElementById("logoutButton"),
        metricsGrid: document.getElementById("metricsGrid"),
        revenueChart: document.getElementById("revenueChart"),
        topProductsList: document.getElementById("topProductsList"),
        recentOrdersList: document.getElementById("recentOrdersList"),
        productSearchInput: document.getElementById("productSearchInput"),
        newProductButton: document.getElementById("newProductButton"),
        productsTable: document.getElementById("productsTable"),
        categoriesTable: document.getElementById("categoriesTable"),
        addCategoryButton: document.getElementById("addCategoryButton"),
        openCategoryArchiveButton: document.getElementById("openCategoryArchiveButton"),
        productModal: document.getElementById("productModal"),
        productModalBackdrop: document.getElementById("productModalBackdrop"),
        closeProductModalButton: document.getElementById("closeProductModalButton"),
        productForm: document.getElementById("productForm"),
        productFormTitle: document.getElementById("productFormTitle"),
        productId: document.getElementById("productId"),
        productTitle: document.getElementById("productTitle"),
        productCategory: document.getElementById("productCategory"),
        productPrice: document.getElementById("productPrice"),
        productImageUrl: document.getElementById("productImageUrl"),
        productImageFile: document.getElementById("productImageFile"),
        productFileUrl: document.getElementById("productFileUrl"),
        productFileUrlDisplay: document.getElementById("productFileUrlDisplay"),
        productSourceFile: document.getElementById("productSourceFile"),
        productDescription: document.getElementById("productDescription"),
        productImagePreview: document.getElementById("productImagePreview"),
        resetProductButton: document.getElementById("resetProductButton"),
        deleteProductButton: document.getElementById("deleteProductButton"),
        productFormMessage: document.getElementById("productFormMessage"),
        orderFilterSelect: document.getElementById("orderFilterSelect"),
        reloadOrdersButton: document.getElementById("reloadOrdersButton"),
        ordersTable: document.getElementById("ordersTable"),
        orderDetail: document.getElementById("orderDetail"),
        settingsForm: document.getElementById("settingsForm"),
        settingsStoreName: document.getElementById("settingsStoreName"),
        settingsTagline: document.getElementById("settingsTagline"),
        settingsCurrency: document.getElementById("settingsCurrency"),
        settingsLogoUrl: document.getElementById("settingsLogoUrl"),
        settingsLogoFile: document.getElementById("settingsLogoFile"),
        uploadLogoButton: document.getElementById("uploadLogoButton"),
        settingsFormMessage: document.getElementById("settingsFormMessage"),
        settingsPreview: document.getElementById("settingsPreview"),
        settingsActivityLogs: document.getElementById("settingsActivityLogs"),
        sections: Array.from(document.querySelectorAll(".admin-section")),
    };
    const SECTION_TRANSITION = {
        openDuration: 430,
        closeDuration: 260,
        openEasing: "cubic-bezier(0.16, 1, 0.3, 1)",
        closeEasing: "cubic-bezier(0.7, 0, 0.84, 0)",
    };
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const runningSectionAnimations = new WeakMap();
    let sectionTransitionVersion = 0;

    bindEvents();
    bootstrap();

    async function bootstrap() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USERNAME_KEY);
        syncCurrencyFormatter();
        switchSection(state.activeSection);

        if (!state.token) {
            redirectToLogin("Please sign in first.");
            return;
        }

        try {
            const payload = await request("auth/verify");
            state.username = payload?.data?.username || state.username;
            persistSession();
            if (refs.adminUsername) {
                refs.adminUsername.textContent = state.username || "admin";
            }
            await loadAdminData();
        } catch (error) {
            clearSession();
            redirectToLogin("Session expired. Sign in again.");
        }
    }

    function bindEvents() {
        refs.logoutButton.addEventListener("click", handleLogout);
        if (refs.refreshButton) {
            refs.refreshButton.addEventListener("click", () => loadAdminData(true));
        }
        if (refs.sidebarRefreshButton) {
            refs.sidebarRefreshButton.addEventListener("click", () => {
                window.location.reload();
            });
        }

        refs.navLinks.forEach((link) => {
            link.addEventListener("click", () => {
                switchSection(link.dataset.section || "dashboard");
            });
        });

        refs.productSearchInput.addEventListener("input", applyProductFilter);
        refs.newProductButton.addEventListener("click", () => {
            switchSection("products");
            populateProductForm(null);
            openProductModal();
            refs.productTitle.focus();
        });
        refs.resetProductButton.addEventListener("click", () => populateProductForm(null));
        refs.closeProductModalButton.addEventListener("click", closeProductModal);
        refs.productModalBackdrop.addEventListener("click", closeProductModal);
        refs.productForm.addEventListener("submit", handleProductSave);
        refs.deleteProductButton.addEventListener("click", handleProductDelete);
        refs.productImageFile.addEventListener("change", handleProductImageUpload);
        refs.productSourceFile.addEventListener("change", handleProductSourceUpload);
        refs.productsTable.addEventListener("click", handleProductsTableClick);
        if (refs.categoriesTable) {
            refs.categoriesTable.addEventListener("click", handleCategoriesTableClick);
        }
        if (refs.addCategoryButton) {
            refs.addCategoryButton.addEventListener("click", () => {
                void handleAddCategory();
            });
        }
        if (refs.openCategoryArchiveButton) {
            refs.openCategoryArchiveButton.addEventListener("click", () => {
                void openCategoryArchiveStorage();
            });
        }

        refs.orderFilterSelect.addEventListener("change", () => loadOrders(refs.orderFilterSelect.value, true));
        refs.reloadOrdersButton.addEventListener("click", () => loadOrders(refs.orderFilterSelect.value, true));
        refs.ordersTable.addEventListener("click", handleOrdersTableClick);
        refs.orderDetail.addEventListener("click", handleOrderDetailClick);

        refs.settingsForm.addEventListener("submit", handleSettingsSave);
        refs.settingsForm.addEventListener("input", renderSettingsPreviewFromForm);
        refs.uploadLogoButton.addEventListener("click", handleLogoUpload);
        if (refs.settingsActivityLogs) {
            refs.settingsActivityLogs.addEventListener("click", handleActivityLogsClick);
        }

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                closeProductModal();
            }
        });
    }

    async function handleLogout() {
        try {
            await request("auth/logout", { method: "POST" });
        } catch (error) {
        }

        clearSession();
        redirectToLogin("Signed out.");
    }

    async function loadAdminData(showMessage = false) {
        if (showMessage) {
            setFeedback(refs.adminMessage, "Refreshing admin data...", "");
        }

        try {
            await loadSettings();
            await Promise.all([
                loadAnalytics(),
                loadProducts(),
                loadOrders(refs.orderFilterSelect.value || "all"),
                loadActivityLogs(),
            ]);

            if (showMessage) {
                setFeedback(refs.adminMessage, "Admin data refreshed.", "success");
            }
        } catch (error) {
            setFeedback(refs.adminMessage, error.message || "Failed to load admin data.", "error");
        }
    }

    async function loadAnalytics() {
        const payload = await request("analytics");
        state.analytics = payload?.data || null;
        renderDashboard();
    }

    async function loadProducts() {
        const payload = await request("products");
        state.products = Array.isArray(payload?.data) ? payload.data : [];
        applyProductFilter();
        renderCategoriesTable();
        renderProductCategoryOptions();

        if (state.selectedProductId) {
            const selectedProduct = state.products.find((product) => product.id === state.selectedProductId) || null;
            populateProductForm(selectedProduct);
        }
    }

    async function loadOrders(status = "all", showMessage = false) {
        const query = status && status !== "all" ? `orders?status=${encodeURIComponent(status)}` : "orders";
        const payload = await request(query);
        state.orders = Array.isArray(payload?.data) ? payload.data : [];
        renderOrdersTable();

        if (state.selectedOrder && !state.orders.some((order) => order.id === state.selectedOrder.id)) {
            state.selectedOrder = null;
            renderOrderDetail();
        }

        if (showMessage) {
            setFeedback(refs.adminMessage, "Orders updated.", "success");
        }
    }

    async function loadSettings() {
        const payload = await request("settings");
        state.settings = {
            ...state.settings,
            ...(payload?.data || {}),
        };
        syncCurrencyFormatter();
        renderSettingsForm();
        renderSettingsPreviewFromForm();
    }

    async function loadActivityLogs() {
        if (!refs.settingsActivityLogs) {
            return;
        }

        try {
            const payload = await request("transactions?limit=80");
            state.activityLogs = Array.isArray(payload?.data) ? payload.data : [];
        } catch (error) {
            state.activityLogs = [];
        }

        renderSettingsActivityLogs();
    }

    function renderDashboard() {
        if (!state.analytics) {
            refs.metricsGrid.innerHTML = '<div class="metric-card"><span>Status</span><strong>No data</strong><p>Analytics will appear after the first refresh.</p></div>';
            refs.revenueChart.innerHTML = '<p class="chart-empty">Revenue data is not available yet.</p>';
            refs.topProductsList.innerHTML = '<p class="chart-empty">No top products yet.</p>';
            refs.recentOrdersList.innerHTML = '<p class="chart-empty">No recent orders yet.</p>';
            return;
        }

        refs.metricsGrid.innerHTML = [
            renderMetricCard("Total Revenue", formatCurrency(toNumber(state.analytics.total_revenue)), "Paid revenue processed through the store."),
            renderMetricCard("Total Orders", formatInteger(state.analytics.total_orders), "All tracked orders across current statuses."),
            renderMetricCard("Total Products", formatInteger(state.analytics.total_products), "Digital catalog entries currently available."),
            renderMetricCard("Conversion Rate", `${toNumber(state.analytics.conversion_rate).toFixed(2)}%`, "Paid orders divided by total orders."),
        ].join("");

        refs.revenueChart.innerHTML = createRevenueChartMarkup(Array.isArray(state.analytics.revenue_by_day) ? state.analytics.revenue_by_day : []);
        refs.topProductsList.innerHTML = renderTopProducts(state.analytics.top_products || []);
        refs.recentOrdersList.innerHTML = renderRecentOrders(state.analytics.recent_orders || []);
    }

    function renderMetricCard(label, value, description) {
        return `
            <article class="metric-card">
                <span>${escapeHtml(label)}</span>
                <strong>${escapeHtml(value)}</strong>
                <p>${escapeHtml(description)}</p>
            </article>
        `;
    }

    function createRevenueChartMarkup(series) {
        if (!Array.isArray(series) || series.length === 0) {
            return '<p class="chart-empty">No paid revenue has been recorded in the last 30 days.</p>';
        }

        const points = series.map((item) => ({
            label: formatShortDate(item.date),
            value: toNumber(item.amount),
        }));
        const width = 760;
        const height = 260;
        const paddingX = 30;
        const paddingTop = 24;
        const paddingBottom = 36;
        const maxValue = Math.max(...points.map((point) => point.value), 1);
        const stepX = points.length > 1 ? (width - (paddingX * 2)) / (points.length - 1) : 0;
        const coordinates = points.map((point, index) => {
            const x = paddingX + (stepX * index);
            const y = paddingTop + ((height - paddingTop - paddingBottom) * (1 - (point.value / maxValue)));
            return { ...point, x, y };
        });
        const polyline = coordinates.map((point) => `${point.x},${point.y}`).join(" ");
        const area = [
            `M ${coordinates[0].x} ${height - paddingBottom}`,
            ...coordinates.map((point) => `L ${point.x} ${point.y}`),
            `L ${coordinates[coordinates.length - 1].x} ${height - paddingBottom}`,
            "Z",
        ].join(" ");
        const labels = coordinates.filter((_, index) => {
            if (coordinates.length <= 5) {
                return true;
            }
            const step = Math.ceil(coordinates.length / 5);
            return index === 0 || index === coordinates.length - 1 || index % step === 0;
        }).map((point) => `<text x="${point.x}" y="${height - 10}" text-anchor="middle" class="chart-label">${escapeHtml(point.label)}</text>`).join("");

        return `
            <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-label="Revenue chart">
                <defs>
                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="rgba(122, 224, 214, 0.35)"></stop>
                        <stop offset="100%" stop-color="rgba(122, 224, 214, 0)"></stop>
                    </linearGradient>
                </defs>
                <line x1="${paddingX}" y1="${height - paddingBottom}" x2="${width - paddingX}" y2="${height - paddingBottom}" stroke="rgba(255,255,255,0.12)"></line>
                <path d="${area}" class="chart-area"></path>
                <polyline points="${polyline}" class="chart-line"></polyline>
                ${coordinates.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="4.5" fill="#7ae0d6"></circle>`).join("")}
                ${labels}
            </svg>
        `;
    }

    function renderStatusBreakdown(statusMap) {
        const statuses = ["PENDING", "PAID", "DELIVERED", "REFUNDED"];
        const total = statuses.reduce((sum, status) => sum + toNumber(statusMap[status]), 0);

        return statuses.map((status) => {
            const count = toNumber(statusMap[status]);
            const percent = total > 0 ? (count / total) * 100 : 0;
            return `
                <article class="status-item">
                    <div class="status-row">
                        <strong>${escapeHtml(status)}</strong>
                        <span class="pill ${escapeHtml(statusClass(status))}">${formatInteger(count)}</span>
                    </div>
                    <div class="status-bar"><span style="width: ${percent.toFixed(2)}%"></span></div>
                </article>
            `;
        }).join("");
    }

    function renderTopProducts(products) {
        if (!Array.isArray(products) || products.length === 0) {
            return '<p class="chart-empty">No paid product performance yet.</p>';
        }

        return products.map((product) => `
            <article class="list-item">
                <img src="${escapeHtml(resolveMediaUrl(product.image_url || "/assets/images/placeholder.svg"))}" alt="${escapeHtml(product.title || "Product")}">
                <div>
                    <h4>${escapeHtml(product.title || "Untitled Product")}</h4>
                    <p>${escapeHtml(formatInteger(product.sold_count || 0))} sold</p>
                </div>
                <strong>${escapeHtml(formatCurrency(toNumber(product.revenue)))}</strong>
            </article>
        `).join("");
    }

    function renderRecentOrders(orders) {
        if (!Array.isArray(orders) || orders.length === 0) {
            return '<p class="chart-empty">No recent orders to show.</p>';
        }

        return orders.map((order) => `
            <article class="list-item">
                <img src="${escapeHtml(resolveMediaUrl(state.settings.logo_url || "/assets/images/logo.svg"))}" alt="Store logo">
                <div>
                    <h4>${escapeHtml(order.customer_name || "Unknown customer")}</h4>
                    <p>${escapeHtml(shortId(order.id))} / ${escapeHtml(formatDateTime(order.created_at))}</p>
                </div>
                <strong>${escapeHtml(formatCurrency(toNumber(order.total)))}</strong>
            </article>
        `).join("");
    }

    function applyProductFilter() {
        const query = refs.productSearchInput.value.trim().toLowerCase();
        state.filteredProducts = state.products.filter((product) => {
            if (query === "") {
                return true;
            }

            const haystack = [
                product.title,
                product.category,
                product.description,
            ].join(" ").toLowerCase();

            return haystack.includes(query);
        });
        renderProductsTable();
    }

    function renderProductsTable() {
        if (!state.filteredProducts.length) {
            refs.productsTable.innerHTML = '<p class="empty-copy">No products match the current filters.</p>';
            return;
        }

        const rows = state.filteredProducts.map((product) => {
            const isSelected = product.id === state.selectedProductId;
            return `
                <tr data-product-id="${escapeHtml(product.id)}" class="${isSelected ? "is-selected" : ""}">
                    <td>
                        <span class="table-primary">${escapeHtml(product.title || "Untitled Product")}</span>
                        <span class="table-secondary">${escapeHtml(trimText(product.description || "No description provided.", 74))}</span>
                    </td>
                    <td>${escapeHtml(product.category || "general")}</td>
                    <td>${escapeHtml(formatCurrency(toNumber(product.price)))}</td>
                    <td>${product.file_url ? '<span class="pill status-paid">ZIP Ready</span>' : '<span class="table-secondary">Missing ZIP</span>'}</td>
                    <td>${product.featured ? '<span class="pill is-featured">Featured</span>' : '<span class="table-secondary">Standard</span>'}</td>
                    <td><span class="table-secondary">${escapeHtml(formatDateTime(product.updated_at || product.created_at))}</span></td>
                    <td><span class="table-secondary">${escapeHtml(shortId(product.id))}</span></td>
                </tr>
            `;
        }).join("");

        refs.productsTable.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Product Title / Details</th>
                        <th>Category</th>
                        <th>Price</th>
                        <th>Source ZIP</th>
                        <th>Featured</th>
                        <th>Updated</th>
                        <th>Product ID</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    function renderCategoriesTable() {
        if (!refs.categoriesTable) {
            return;
        }

        const categoryMap = new Map();
        state.products.forEach((product) => {
            const category = normalizeCategoryName(product.category || "general");
            const existing = categoryMap.get(category);
            if (existing) {
                existing.count += 1;
                existing.updatedAt = existing.updatedAt > String(product.updated_at || product.created_at || "") ? existing.updatedAt : String(product.updated_at || product.created_at || "");
            } else {
                categoryMap.set(category, {
                    name: category,
                    count: 1,
                    updatedAt: String(product.updated_at || product.created_at || ""),
                    isCustomOnly: false,
                });
            }
        });

        state.customCategories.forEach((item) => {
            const name = normalizeCategoryName(item.name);
            if (!name || categoryMap.has(name)) {
                return;
            }

            categoryMap.set(name, {
                name,
                count: 0,
                updatedAt: String(item.updatedAt || ""),
                isCustomOnly: true,
            });
        });

        if (categoryMap.size === 0) {
            refs.categoriesTable.innerHTML = '<p class="empty-copy">No categories are available yet. Use + Add Category to create one.</p>';
            return;
        }

        const categories = Array.from(categoryMap.values()).sort((a, b) => {
            if (a.name === "general") {
                return -1;
            }
            if (b.name === "general") {
                return 1;
            }
            return a.name.localeCompare(b.name);
        });

        const rows = categories.map((item) => {
            const categoryName = escapeHtml(item.name);
            const encodedCategory = escapeHtml(encodeURIComponent(item.name));
            const usageLabel = `${formatInteger(item.count)} product${item.count === 1 ? "" : "s"}`;
            const lastUpdate = item.updatedAt ? escapeHtml(formatDateTime(item.updatedAt)) : "Not assigned yet";
            const isDefaultCategory = item.name === "general";
            const customBadge = item.isCustomOnly ? '<span class="pill status-pending">Custom</span>' : "";
            const actionButtons = [
                `<button type="button" class="icon-action-btn" data-action="view-category" data-category="${encodedCategory}" title="View"><span class="action-icon" aria-hidden="true">&#128065;</span><span class="sr-only">View</span></button>`,
                `<button type="button" class="icon-action-btn" data-action="edit-category" data-category="${encodedCategory}" title="Edit" ${isDefaultCategory ? "disabled" : ""}><span class="action-icon" aria-hidden="true">&#9998;</span><span class="sr-only">Edit</span></button>`,
                `<button type="button" class="icon-action-btn danger" data-action="archive-category" data-category="${encodedCategory}" title="Archive" ${isDefaultCategory ? "disabled" : ""}><span class="action-icon" aria-hidden="true">&#128230;</span><span class="sr-only">Archive</span></button>`,
            ].join("");

            return `
                <tr>
                    <td>
                        <span class="table-primary">${categoryName}</span>
                        <span class="table-secondary">Used by ${escapeHtml(usageLabel)}</span>
                        ${customBadge}
                    </td>
                    <td><span class="table-secondary">${lastUpdate}</span></td>
                    <td>
                        <div class="table-actions">
                            ${actionButtons}
                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        refs.categoriesTable.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Category</th>
                        <th>Last Updated</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    function getSortedCategoryNames() {
        const names = getAllCategoryNames();
        names.add("general");

        return Array.from(names).sort((a, b) => {
            if (a === "general") {
                return -1;
            }
            if (b === "general") {
                return 1;
            }
            return a.localeCompare(b);
        });
    }

    function renderProductCategoryOptions(selectedCategory = null) {
        if (!refs.productCategory) {
            return;
        }

        const normalizedSelected = normalizeCategoryName(selectedCategory ?? refs.productCategory.value ?? "general") || "general";
        const categories = getSortedCategoryNames();

        if (!categories.includes(normalizedSelected)) {
            categories.push(normalizedSelected);
            categories.sort((a, b) => {
                if (a === "general") {
                    return -1;
                }
                if (b === "general") {
                    return 1;
                }
                return a.localeCompare(b);
            });
        }

        refs.productCategory.innerHTML = categories
            .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
            .join("");
        refs.productCategory.value = categories.includes(normalizedSelected) ? normalizedSelected : "general";
    }

    function handleCategoriesTableClick(event) {
        const actionButton = event.target.closest("button[data-action]");
        if (!actionButton) {
            return;
        }

        const action = actionButton.dataset.action || "";
        const encodedCategory = actionButton.dataset.category || "";
        let categoryName = "";
        try {
            categoryName = decodeURIComponent(encodedCategory);
        } catch (error) {
            return;
        }

        if (!categoryName) {
            return;
        }

        if (action === "rename-category") {
            void renameCategory(categoryName);
            return;
        }

        if (action === "delete-category") {
            void archiveCategory(categoryName);
            return;
        }

        if (action === "view-category") {
            viewCategory(categoryName);
            return;
        }

        if (action === "edit-category") {
            void renameCategory(categoryName);
            return;
        }

        if (action === "archive-category") {
            void archiveCategory(categoryName);
        }
    }

    async function handleAddCategory() {
        const input = await askTextInput("Add Category", "Enter a new category name:", "");
        if (input === null) {
            return;
        }

        const categoryName = normalizeCategoryName(input);
        if (!categoryName) {
            setFeedback(refs.adminMessage, "Category name cannot be empty.", "error");
            return;
        }

        if (getAllCategoryNames().has(categoryName)) {
            setFeedback(refs.adminMessage, "Category already exists.", "error");
            return;
        }

        addCustomCategory(categoryName);
        renderCategoriesTable();
        renderProductCategoryOptions(categoryName);
        setFeedback(refs.adminMessage, `Category "${categoryName}" added.`, "success");
    }

    async function renameCategory(currentCategory) {
        const input = await askTextInput("Rename Category", `Rename "${currentCategory}" to:`, currentCategory);
        if (input === null) {
            return;
        }

        const nextCategory = normalizeCategoryName(input);
        if (nextCategory === "" || nextCategory === currentCategory) {
            return;
        }

        const categoryNames = getAllCategoryNames();
        categoryNames.delete(currentCategory);
        if (categoryNames.has(nextCategory)) {
            setFeedback(refs.adminMessage, "Category already exists.", "error");
            return;
        }

        await bulkUpdateCategory(currentCategory, nextCategory, "Category renamed successfully.");
    }

    function viewCategory(categoryName) {
        const normalized = normalizeCategoryName(categoryName);
        const summary = getCategorySummary(normalized);
        const previewList = summary.productTitles.length
            ? summary.productTitles.map((title) => `<li>${escapeHtml(title)}</li>`).join("")
            : '<li class="table-secondary">No products in this category.</li>';
        const extraCount = summary.totalProducts > summary.productTitles.length
            ? `<p class="table-secondary" style="margin:8px 0 0;">+${escapeHtml(formatInteger(summary.totalProducts - summary.productTitles.length))} more products</p>`
            : "";
        const html = `
            <div style="text-align:left;">
                <p style="margin:0 0 8px;"><strong>Category:</strong> ${escapeHtml(normalized)}</p>
                <p style="margin:0 0 8px;"><strong>Used by:</strong> ${escapeHtml(formatInteger(summary.totalProducts))} product${summary.totalProducts === 1 ? "" : "s"}</p>
                <p style="margin:0 0 10px;"><strong>Last updated:</strong> ${escapeHtml(summary.lastUpdatedLabel)}</p>
                <ul style="margin:0; padding-left:18px;">${previewList}</ul>
                ${extraCount}
            </div>
        `;

        if (!window.Swal || typeof window.Swal.fire !== "function") {
            setFeedback(refs.adminMessage, `Category "${normalized}" has ${summary.totalProducts} products.`, "");
            return;
        }

        void window.Swal.fire({
            title: `Category: ${normalized}`,
            html,
            icon: "info",
            confirmButtonText: "Close",
        });
    }

    async function archiveCategory(categoryName) {
        if (categoryName === "general") {
            return;
        }

        const confirmed = await askConfirmation(
            "Archive Category?",
            `Archive "${categoryName}"? Products in this category will be moved to "general".`,
            "Archive"
        );
        if (!confirmed) {
            return;
        }

        const summary = getCategorySummary(categoryName);
        const result = await bulkUpdateCategory(categoryName, "general", `Category "${categoryName}" archived. Products moved to general.`);
        if (!result || result.status === "failed" || result.status === "empty") {
            return;
        }

        addCategoryArchiveEntry({
            name: categoryName,
            archivedAt: new Date().toISOString(),
            movedProducts: result.succeeded,
            totalProducts: summary.totalProducts,
            status: result.status,
        });
    }

    async function openCategoryArchiveStorage() {
        const entries = Array.isArray(state.categoryArchive) ? state.categoryArchive : [];
        if (entries.length === 0) {
            setFeedback(refs.adminMessage, "Archive storage is empty.", "");
            return;
        }

        if (!window.Swal || typeof window.Swal.fire !== "function") {
            setFeedback(refs.adminMessage, `Archive storage has ${entries.length} record(s).`, "");
            return;
        }

        const rows = entries.map((entry) => {
            const name = escapeHtml(normalizeCategoryName(entry.name || ""));
            const archivedAt = entry.archivedAt ? escapeHtml(formatDateTime(entry.archivedAt)) : "Unknown";
            const moved = toInteger(entry.movedProducts);
            const total = toInteger(entry.totalProducts);
            let outcome = `Moved ${formatInteger(moved)} product${moved === 1 ? "" : "s"}`;
            if (String(entry.status || "") === "partial") {
                outcome = `Partial update (${formatInteger(moved)} of ${formatInteger(total)})`;
            } else if (String(entry.status || "") === "custom-only") {
                outcome = "Custom-only category";
            }

            return `
                <tr>
                    <td><span class="table-primary">${name}</span></td>
                    <td><span class="table-secondary">${archivedAt}</span></td>
                    <td><span class="table-secondary">${escapeHtml(outcome)}</span></td>
                </tr>
            `;
        }).join("");

        const result = await window.Swal.fire({
            title: "Category Archive Storage",
            width: 820,
            html: `
                <div style="max-height: 360px; overflow: auto; text-align: left;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Category</th>
                                <th>Archived At</th>
                                <th>Result</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: "Close",
            cancelButtonText: "Clear Storage",
            reverseButtons: true,
        });

        if (result.dismiss !== window.Swal.DismissReason.cancel) {
            return;
        }

        const shouldClear = await askConfirmation(
            "Clear Archive Storage?",
            "This will permanently remove archived category history from this browser.",
            "Clear"
        );
        if (!shouldClear) {
            return;
        }

        state.categoryArchive = [];
        saveCategoryArchive();
        setFeedback(refs.adminMessage, "Archive storage cleared.", "success");
    }

    function getCategorySummary(categoryName) {
        const normalized = normalizeCategoryName(categoryName);
        const products = state.products.filter((product) => normalizeCategoryName(product.category || "general") === normalized);
        const customEntry = state.customCategories.find((item) => normalizeCategoryName(item.name) === normalized) || null;
        const productTitles = [];
        const seenTitles = new Set();
        let latestDate = "";

        products.forEach((product) => {
            const title = String(product.title || "Untitled Product").trim() || "Untitled Product";
            if (!seenTitles.has(title)) {
                seenTitles.add(title);
                productTitles.push(title);
            }

            const current = String(product.updated_at || product.created_at || "");
            if (current && current > latestDate) {
                latestDate = current;
            }
        });

        const customUpdatedAt = customEntry ? String(customEntry.updatedAt || "") : "";
        if (customUpdatedAt && customUpdatedAt > latestDate) {
            latestDate = customUpdatedAt;
        }

        return {
            name: normalized,
            totalProducts: products.length,
            productTitles: productTitles.slice(0, 8),
            lastUpdatedLabel: latestDate ? formatDateTime(latestDate) : "Not assigned yet",
        };
    }

    async function bulkUpdateCategory(fromCategory, toCategory, successMessage) {
        const targets = state.products.filter((product) => normalizeCategoryName(product.category || "general") === fromCategory);

        if (targets.length === 0) {
            if (hasCustomCategory(fromCategory)) {
                removeCustomCategory(fromCategory);
                if (toCategory !== "general") {
                    addCustomCategory(toCategory);
                }
                renderCategoriesTable();
                renderProductCategoryOptions(toCategory);
                setFeedback(refs.adminMessage, successMessage, "success");
                return {
                    status: "custom-only",
                    succeeded: 0,
                    total: 0,
                };
            }

            setFeedback(refs.adminMessage, "No products found for this category.", "error");
            return {
                status: "empty",
                succeeded: 0,
                total: 0,
            };
        }

        setFeedback(refs.adminMessage, `Updating ${targets.length} products...`, "");

        const results = await Promise.allSettled(targets.map((product) => request(`products/${product.id}`, {
            method: "PUT",
            body: JSON.stringify({ category: toCategory }),
        })));

        const succeeded = results.filter((result) => result.status === "fulfilled").length;
        await Promise.all([
            loadProducts(),
            loadAnalytics(),
        ]);

        if (succeeded === 0) {
            setFeedback(refs.adminMessage, "Unable to update category. Please try again.", "error");
            return {
                status: "failed",
                succeeded,
                total: targets.length,
            };
        }

        if (hasCustomCategory(fromCategory)) {
            removeCustomCategory(fromCategory);
        }

        if (succeeded < targets.length) {
            setFeedback(refs.adminMessage, `Updated ${succeeded} of ${targets.length} products. Some updates failed.`, "error");
            return {
                status: "partial",
                succeeded,
                total: targets.length,
            };
        }

        setFeedback(refs.adminMessage, successMessage, "success");
        return {
            status: "success",
            succeeded,
            total: targets.length,
        };
    }

    function handleProductsTableClick(event) {
        const row = event.target.closest("tr[data-product-id]");
        if (!row) {
            return;
        }

        const product = state.products.find((item) => item.id === row.dataset.productId) || null;
        populateProductForm(product);
        openProductModal();
        switchSection("products");
    }

    function populateProductForm(product) {
        state.selectedProductId = product?.id || null;
        refs.productForm.reset();
        refs.productId.value = product?.id || "";
        refs.productTitle.value = product?.title || "";
        const categoryValue = normalizeCategoryName(String(product?.category || "general")) || "general";
        renderProductCategoryOptions(categoryValue);
        refs.productCategory.value = categoryValue;
        refs.productPrice.value = product ? String(toInteger(product.price)) : "";
        refs.productImageUrl.value = product?.image_url || "";
        refs.productFileUrl.value = product?.file_url || "";
        refs.productFileUrlDisplay.value = product?.file_url || "";
        refs.productDescription.value = product?.description || "";
        refs.productFormTitle.textContent = product ? "Edit Product" : "Create Product";
        refs.deleteProductButton.disabled = !product;
        updateProductPreview();
        renderProductsTable();
        setFeedback(refs.productFormMessage, "", "");
    }

    function openProductModal() {
        refs.productModalBackdrop.hidden = false;
        refs.productModal.classList.add("open");
        refs.productModal.setAttribute("aria-hidden", "false");
        document.body.classList.add("no-scroll");
    }

    function closeProductModal() {
        refs.productModalBackdrop.hidden = true;
        refs.productModal.classList.remove("open");
        refs.productModal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("no-scroll");
    }

    function updateProductPreview() {
        const url = refs.productImageUrl.value.trim() || "/assets/images/placeholder.svg";
        refs.productImagePreview.src = resolveMediaUrl(url);
    }

    async function handleProductSave(event) {
        event.preventDefault();
        setFeedback(refs.productFormMessage, "Saving product...", "");

        const rawPrice = refs.productPrice.value.trim();
        if (!/^\d+$/.test(rawPrice)) {
            setFeedback(refs.productFormMessage, "Price must be a whole number (integer).", "error");
            return;
        }

        const sourceFileUrl = refs.productFileUrl.value.trim();
        if (sourceFileUrl === "") {
            setFeedback(refs.productFormMessage, "Upload a source ZIP file before saving.", "error");
            return;
        }

        const payload = {
            title: refs.productTitle.value.trim(),
            category: refs.productCategory.value.trim() || "general",
            price: toInteger(rawPrice),
            image_url: refs.productImageUrl.value.trim(),
            file_url: sourceFileUrl,
            description: refs.productDescription.value.trim(),
        };

        try {
            const isEditing = Boolean(refs.productId.value);
            const path = isEditing ? `products/${refs.productId.value}` : "products";
            const method = isEditing ? "PUT" : "POST";
            const response = await request(path, {
                method,
                body: JSON.stringify(payload),
            });

            state.selectedProductId = response?.data?.id || refs.productId.value || null;
            await Promise.all([loadProducts(), loadAnalytics()]);
            setFeedback(refs.productFormMessage, isEditing ? "Product updated." : "Product created.", "success");
            showSwalFeedback("Catalog synced.", "success", 1500);
            closeProductModal();
        } catch (error) {
            setFeedback(refs.productFormMessage, error.message || "Unable to save the product.", "error");
        }
    }

    async function handleProductDelete() {
        const productId = refs.productId.value;
        if (!productId) {
            return;
        }

        const confirmed = await askConfirmation(
            "Delete Product?",
            "Delete this product from the catalog?",
            "Delete"
        );
        if (!confirmed) {
            return;
        }

        setFeedback(refs.productFormMessage, "Deleting product...", "");

        try {
            await request(`products/${productId}`, { method: "DELETE" });
            populateProductForm(null);
            await Promise.all([loadProducts(), loadAnalytics()]);
            setFeedback(refs.productFormMessage, "Product deleted.", "success");
            setFeedback(refs.adminMessage, "Product removed from the catalog.", "success");
            closeProductModal();
        } catch (error) {
            setFeedback(refs.productFormMessage, error.message || "Unable to delete the product.", "error");
        }
    }

    async function handleProductImageUpload() {
        const file = refs.productImageFile.files?.[0];
        if (!file) {
            return;
        }

        setFeedback(refs.productFormMessage, "Uploading image...", "");

        try {
            const uploadedUrl = await uploadAsset(file);
            refs.productImageUrl.value = uploadedUrl;
            refs.productImageFile.value = "";
            updateProductPreview();
            setFeedback(refs.productFormMessage, "Image uploaded and linked to the product.", "success");
        } catch (error) {
            setFeedback(refs.productFormMessage, error.message || "Image upload failed.", "error");
        }
    }

    async function handleProductSourceUpload() {
        const file = refs.productSourceFile.files?.[0];
        if (!file) {
            return;
        }

        setFeedback(refs.productFormMessage, "Uploading source ZIP...", "");

        try {
            const uploadedUrl = await uploadAsset(file, "file");
            refs.productFileUrl.value = uploadedUrl;
            refs.productFileUrlDisplay.value = uploadedUrl;
            refs.productSourceFile.value = "";
            setFeedback(refs.productFormMessage, "Source ZIP uploaded and linked to the product.", "success");
        } catch (error) {
            setFeedback(refs.productFormMessage, error.message || "Source ZIP upload failed.", "error");
        }
    }

    function renderOrdersTable() {
        if (!state.orders.length) {
            refs.ordersTable.innerHTML = '<p class="empty-copy">No orders were found for the selected filter.</p>';
            return;
        }

        const rows = state.orders.map((order) => {
            const isSelected = state.selectedOrder?.id === order.id;
            return `
                <tr data-order-id="${escapeHtml(order.id)}" class="${isSelected ? "is-selected" : ""}">
                    <td>
                        <span class="table-primary">${escapeHtml(order.customer_name || "Unknown customer")}</span>
                        <span class="table-secondary">${escapeHtml(order.customer_email || "No email")}</span>
                    </td>
                    <td>${escapeHtml(formatCurrency(toNumber(order.total)))}</td>
                    <td><span class="pill ${escapeHtml(statusClass(order.status))}">${escapeHtml(order.status || "PENDING")}</span></td>
                    <td><span class="table-secondary">${escapeHtml(formatDateTime(order.created_at))}</span></td>
                </tr>
            `;
        }).join("");

        refs.ordersTable.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Customer</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th>Created</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    function handleOrdersTableClick(event) {
        const row = event.target.closest("tr[data-order-id]");
        if (!row) {
            return;
        }

        selectOrder(row.dataset.orderId);
    }

    async function selectOrder(orderId) {
        try {
            const payload = await request(`orders/${orderId}`);
            state.selectedOrder = payload?.data || null;
            renderOrdersTable();
            renderOrderDetail();
            switchSection("orders");
        } catch (error) {
            setFeedback(refs.adminMessage, error.message || "Unable to load order details.", "error");
        }
    }

    function renderOrderDetail() {
        if (!state.selectedOrder) {
            refs.orderDetail.innerHTML = '<p class="empty-copy">Select an order to inspect its items and update fulfillment status.</p>';
            return;
        }

        const items = Array.isArray(state.selectedOrder.items) ? state.selectedOrder.items : [];
        const itemMarkup = items.length ? items.map((item) => `
            <article class="item-chip">
                <strong>${escapeHtml(item.title || "Untitled Product")}</strong>
                <span>${escapeHtml(item.category || "general")} / Qty ${escapeHtml(formatInteger(item.quantity || 1))}</span>
                <span>${escapeHtml(formatCurrency(toNumber(item.price) * toNumber(item.quantity || 1)))}</span>
            </article>
        `).join("") : '<p class="empty-copy">No order items were returned for this order.</p>';

        refs.orderDetail.innerHTML = `
            <div class="order-meta-grid">
                <article class="order-meta-card">
                    <span>Order ID</span>
                    <strong>${escapeHtml(shortId(state.selectedOrder.id))}</strong>
                </article>
                <article class="order-meta-card">
                    <span>Total</span>
                    <strong>${escapeHtml(formatCurrency(toNumber(state.selectedOrder.total)))}</strong>
                </article>
                <article class="order-meta-card">
                    <span>Customer</span>
                    <strong>${escapeHtml(state.selectedOrder.customer_name || "Unknown customer")}</strong>
                </article>
                <article class="order-meta-card">
                    <span>Email</span>
                    <strong>${escapeHtml(state.selectedOrder.customer_email || "No email")}</strong>
                </article>
                <article class="order-meta-card">
                    <span>PayPal Order</span>
                    <strong>${escapeHtml(state.selectedOrder.paypal_order_id || "Not set")}</strong>
                </article>
                <article class="order-meta-card">
                    <span>Created</span>
                    <strong>${escapeHtml(formatDateTime(state.selectedOrder.created_at))}</strong>
                </article>
            </div>

            <div class="order-actions">
                <select id="orderStatusSelect" class="compact-input">
                    ${["PENDING", "PAID", "DELIVERED", "REFUNDED"].map((status) => {
                        const selected = status === state.selectedOrder.status ? "selected" : "";
                        return `<option value="${status}" ${selected}>${status}</option>`;
                    }).join("")}
                </select>
                <button type="button" class="primary-btn" data-action="save-order-status">Save Status</button>
            </div>

            <div class="list-stack">${itemMarkup}</div>
        `;
    }

    function handleOrderDetailClick(event) {
        const button = event.target.closest('[data-action="save-order-status"]');
        if (!button) {
            return;
        }

        saveOrderStatus();
    }

    async function saveOrderStatus() {
        if (!state.selectedOrder) {
            return;
        }

        const statusSelect = document.getElementById("orderStatusSelect");
        const nextStatus = statusSelect?.value || "PENDING";

        try {
            const response = await request(`orders/${state.selectedOrder.id}`, {
                method: "PUT",
                body: JSON.stringify({ status: nextStatus }),
            });

            state.selectedOrder = response?.data || state.selectedOrder;
            await Promise.all([
                loadOrders(refs.orderFilterSelect.value || "all"),
                loadAnalytics(),
                loadActivityLogs(),
            ]);
            renderOrderDetail();
            setFeedback(refs.adminMessage, "Order status updated.", "success");
        } catch (error) {
            setFeedback(refs.adminMessage, error.message || "Unable to update order status.", "error");
        }
    }

    function renderSettingsForm() {
        refs.settingsStoreName.value = state.settings.store_name || "";
        refs.settingsTagline.value = state.settings.tagline || "";
        refs.settingsCurrency.value = state.settings.currency || "USD";
        refs.settingsLogoUrl.value = state.settings.logo_url || "";
    }

    function renderSettingsPreviewFromForm() {
        const preview = {
            store_name: refs.settingsStoreName.value.trim() || "DevoShop",
            tagline: refs.settingsTagline.value.trim() || "Premium Digital Products",
            currency: refs.settingsCurrency.value.trim().toUpperCase() || "USD",
            logo_url: refs.settingsLogoUrl.value.trim() || "/assets/images/logo.svg",
        };

        refs.settingsPreview.innerHTML = `
            <img src="${escapeHtml(resolveMediaUrl(preview.logo_url))}" alt="${escapeHtml(preview.store_name)} logo">
            <div class="settings-preview-copy">
                <h3>${escapeHtml(preview.store_name)}</h3>
                <p>${escapeHtml(preview.tagline)}</p>
                <strong>Currency: ${escapeHtml(preview.currency)}</strong>
            </div>
        `;
    }

    async function handleSettingsSave(event) {
        event.preventDefault();
        setFeedback(refs.settingsFormMessage, "Saving settings...", "");

        const payload = {
            store_name: refs.settingsStoreName.value.trim(),
            tagline: refs.settingsTagline.value.trim(),
            currency: refs.settingsCurrency.value.trim().toUpperCase() || "USD",
            logo_url: refs.settingsLogoUrl.value.trim(),
        };

        try {
            const response = await request("settings", {
                method: "PUT",
                body: JSON.stringify(payload),
            });

            state.settings = {
                ...state.settings,
                ...(response?.data || payload),
            };

            syncCurrencyFormatter();
            renderSettingsForm();
            renderSettingsPreviewFromForm();
            setFeedback(refs.settingsFormMessage, "Settings updated.", "success");
            setFeedback(refs.adminMessage, "Store settings synced.", "success");
        } catch (error) {
            setFeedback(refs.settingsFormMessage, error.message || "Unable to save settings.", "error");
        }
    }

    async function handleLogoUpload() {
        const file = refs.settingsLogoFile.files?.[0];
        if (!file) {
            setFeedback(refs.settingsFormMessage, "Choose a logo file first.", "error");
            return;
        }

        setFeedback(refs.settingsFormMessage, "Uploading logo...", "");

        try {
            const uploadedUrl = await uploadAsset(file);
            refs.settingsLogoUrl.value = uploadedUrl;
            refs.settingsLogoFile.value = "";
            renderSettingsPreviewFromForm();
            setFeedback(refs.settingsFormMessage, "Logo uploaded and linked to settings.", "success");
        } catch (error) {
            setFeedback(refs.settingsFormMessage, error.message || "Logo upload failed.", "error");
        }
    }

    function renderSettingsActivityLogs() {
        if (!refs.settingsActivityLogs) {
            return;
        }

        if (!Array.isArray(state.activityLogs) || state.activityLogs.length === 0) {
            refs.settingsActivityLogs.innerHTML = '<p class="empty-copy">No transaction activity has been recorded yet.</p>';
            return;
        }

        refs.settingsActivityLogs.innerHTML = state.activityLogs.slice(0, 50).map((eventItem) => {
            const eventId = escapeHtml(String(eventItem.id || ""));
            const summaryText = String(eventItem.summary || eventItem.event_type || "Transaction event");
            const summary = escapeHtml(summaryText);
            const eventType = escapeHtml(String(eventItem.event_type || "PAYMENT_EVENT").replace(/_/g, " "));
            const buyerName = escapeHtml(String(eventItem.customer_name || "Unknown buyer"));
            const buyerEmail = escapeHtml(String(eventItem.customer_email || "No email"));
            const createdAt = escapeHtml(formatDateTime(eventItem.created_at));
            const outcomeRaw = String(eventItem.outcome || "FAILED").toUpperCase();
            const outcome = escapeHtml(outcomeRaw === "SUCCESS" ? "SUCCESS" : "FAILED");
            const totalLabel = eventItem.total !== null && eventItem.total !== undefined
                ? escapeHtml(formatCurrency(toNumber(eventItem.total)))
                : "N/A";
            const orderReference = eventItem.order_id
                ? escapeHtml(shortId(eventItem.order_id))
                : eventItem.paypal_order_id
                    ? escapeHtml(shortId(eventItem.paypal_order_id))
                    : "No ref";
            const statusClassName = escapeHtml(transactionOutcomeClass(outcomeRaw));

            return `
                <details class="activity-log-item" data-event-id="${eventId}">
                    <summary>
                        <div class="activity-log-meta">
                            <strong>${summary}</strong>
                            <span>${buyerName} / ${buyerEmail}</span>
                            <span>${eventType} / ${createdAt}</span>
                        </div>
                        <div class="activity-log-tags">
                            <span class="pill ${statusClassName}">${outcome}</span>
                            <span class="activity-log-total">${totalLabel}</span>
                            <span class="activity-log-count">${orderReference}</span>
                        </div>
                    </summary>
                    <div class="activity-log-detail">
                        <p class="empty-copy">Click to load full transaction details.</p>
                    </div>
                </details>
            `;
        }).join("");
    }

    function handleActivityLogsClick(event) {
        const summary = event.target.closest("summary");
        if (!summary) {
            return;
        }

        const details = summary.parentElement;
        if (!(details instanceof HTMLElement) || !details.classList.contains("activity-log-item")) {
            return;
        }

        window.setTimeout(() => {
            if (!details.open) {
                return;
            }

            const eventId = String(details.dataset.eventId || "");
            if (!eventId || details.dataset.loaded === "true" || details.dataset.loading === "true") {
                return;
            }

            void loadActivityLogDetail(eventId, details);
        }, 0);
    }

    async function loadActivityLogDetail(eventId, detailsElement) {
        const detailContainer = detailsElement.querySelector(".activity-log-detail");
        if (!detailContainer) {
            return;
        }

        detailsElement.dataset.loading = "true";
        detailContainer.innerHTML = '<p class="empty-copy">Loading transaction details...</p>';

        try {
            const payload = await request(`transactions/${eventId}`);
            const activity = payload?.data || null;
            if (!activity) {
                throw new Error("Transaction details are unavailable.");
            }

            const eventCode = escapeHtml(String(activity.id || eventId));
            const eventType = escapeHtml(String(activity.event_type || "PAYMENT_EVENT").replace(/_/g, " "));
            const outcomeRaw = String(activity.outcome || "FAILED").toUpperCase();
            const outcome = escapeHtml(outcomeRaw === "SUCCESS" ? "SUCCESS" : "FAILED");
            const summary = escapeHtml(String(activity.summary || "Transaction event"));
            const buyerName = escapeHtml(String(activity.customer_name || "Unknown buyer"));
            const buyerEmail = escapeHtml(String(activity.customer_email || "No email"));
            const createdAt = escapeHtml(formatDateTime(activity.created_at));
            const orderCode = escapeHtml(String(activity.order_id || "Not set"));
            const paypalOrderId = escapeHtml(String(activity.paypal_order_id || "Not set"));
            const total = activity.total !== null && activity.total !== undefined
                ? escapeHtml(formatCurrency(toNumber(activity.total)))
                : "N/A";

            const rawDetails = activity.details && typeof activity.details === "object" ? activity.details : {};
            const details = sanitizeActivityDetails(rawDetails);
            const items = Array.isArray(details.items) ? details.items : [];
            const detailPairs = Object.entries(details).filter(([key]) => key !== "items");
            const detailPairMarkup = detailPairs.map(([key, value]) => {
                const label = escapeHtml(formatActivityDetailLabel(key));
                const content = escapeHtml(formatActivityDetailValue(value));
                return `
                    <article>
                        <span>${label}</span>
                        <strong>${content}</strong>
                    </article>
                `;
            }).join("");

            const itemMarkup = items.length > 0
                ? items.map((item) => {
                    const productId = escapeHtml(String(item.product_id || "unknown"));
                    const quantity = toNumber(item.quantity || 1);
                    const price = escapeHtml(formatCurrency(toNumber(item.price)));
                    const lineTotal = escapeHtml(formatCurrency(toNumber(item.price) * quantity));
                    return `
                        <article class="activity-log-product">
                            <strong>${productId}</strong>
                            <span>Qty ${escapeHtml(formatInteger(quantity))} / Unit ${price}</span>
                            <span>${lineTotal}</span>
                        </article>
                    `;
                }).join("")
                : '<p class="empty-copy">No line items were attached to this transaction.</p>';

            detailContainer.innerHTML = `
                <div class="activity-log-detail-grid">
                    <article>
                        <span>Event ID</span>
                        <strong>${eventCode}</strong>
                    </article>
                    <article>
                        <span>Event Type</span>
                        <strong>${eventType}</strong>
                    </article>
                    <article>
                        <span>Outcome</span>
                        <strong>${outcome}</strong>
                    </article>
                    <article>
                        <span>Summary</span>
                        <strong>${summary}</strong>
                    </article>
                    <article>
                        <span>Total</span>
                        <strong>${total}</strong>
                    </article>
                    <article>
                        <span>Order ID</span>
                        <strong>${orderCode}</strong>
                    </article>
                    <article>
                        <span>PayPal Order</span>
                        <strong>${paypalOrderId}</strong>
                    </article>
                    <article>
                        <span>Buyer</span>
                        <strong>${buyerName}</strong>
                    </article>
                    <article>
                        <span>Email</span>
                        <strong>${buyerEmail}</strong>
                    </article>
                    <article>
                        <span>PayPal Order</span>
                        <strong>${paypalOrderId}</strong>
                    </article>
                    <article>
                        <span>Created</span>
                        <strong>${createdAt}</strong>
                    </article>
                </div>
                ${detailPairMarkup !== "" ? `<div class="activity-log-detail-grid">${detailPairMarkup}</div>` : ""}
                <div class="activity-log-products">${itemMarkup}</div>
            `;

            detailsElement.dataset.loaded = "true";
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to load transaction details.";
            detailContainer.innerHTML = `<p class="empty-copy">${escapeHtml(message)}</p>`;
        } finally {
            delete detailsElement.dataset.loading;
        }
    }

    async function uploadAsset(file, fieldName = "image") {
        const formData = new FormData();
        formData.append(fieldName, file);
        const payload = await request("upload", {
            method: "POST",
            body: formData,
        });
        return payload?.data?.url || "";
    }

    function cancelSectionAnimation(section) {
        const activeAnimation = runningSectionAnimations.get(section);
        if (!activeAnimation) {
            return;
        }

        activeAnimation.cancel();
        runningSectionAnimations.delete(section);
    }

    function animateSection(section, mode) {
        if (!section || reducedMotionQuery.matches || typeof section.animate !== "function") {
            return Promise.resolve();
        }

        cancelSectionAnimation(section);

        const isOpen = mode === "open";
        const keyframes = isOpen
            ? [
                {
                    opacity: 0,
                    transform: "translateY(-16px) scaleY(0.92) rotateX(-2.2deg)",
                    filter: "blur(4px)",
                    clipPath: "inset(0% 0% 96% 0% round 20px)",
                },
                {
                    opacity: 1,
                    transform: "translateY(-3px) scaleY(0.985) rotateX(-0.4deg)",
                    filter: "blur(1px)",
                    clipPath: "inset(0% 0% 24% 0% round 20px)",
                    offset: 0.58,
                },
                {
                    opacity: 1,
                    transform: "translateY(0) scaleY(1) rotateX(0deg)",
                    filter: "blur(0)",
                    clipPath: "inset(0% 0% 0% 0% round 20px)",
                },
            ]
            : [
                {
                    opacity: 1,
                    transform: "translateY(0) scaleY(1) rotateX(0deg)",
                    filter: "blur(0)",
                    clipPath: "inset(0% 0% 0% 0% round 20px)",
                },
                {
                    opacity: 0.92,
                    transform: "translateY(-5px) scaleY(0.98) rotateX(0.8deg)",
                    filter: "blur(1.2px)",
                    clipPath: "inset(0% 0% 36% 0% round 20px)",
                    offset: 0.45,
                },
                {
                    opacity: 0,
                    transform: "translateY(-11px) scaleY(0.94) rotateX(1.7deg)",
                    filter: "blur(3.4px)",
                    clipPath: "inset(0% 0% 100% 0% round 20px)",
                },
            ];

        const animation = section.animate(keyframes, {
            duration: isOpen ? SECTION_TRANSITION.openDuration : SECTION_TRANSITION.closeDuration,
            easing: isOpen ? SECTION_TRANSITION.openEasing : SECTION_TRANSITION.closeEasing,
            fill: "none",
        });

        runningSectionAnimations.set(section, animation);

        return animation.finished
            .catch(() => {
            })
            .finally(() => {
                if (runningSectionAnimations.get(section) === animation) {
                    runningSectionAnimations.delete(section);
                }
            });
    }

    function switchSection(sectionName) {
        const nextSection = VALID_SECTIONS.includes(String(sectionName)) ? String(sectionName) : "dashboard";
        state.activeSection = nextSection;
        sessionStore.setItem(SECTION_KEY, nextSection);
        const currentUrl = new URL(window.location.href);

        if (currentUrl.searchParams.get("section") !== nextSection) {
            currentUrl.searchParams.set("section", nextSection);
            window.history.replaceState(null, "", currentUrl.toString());
        }

        refs.navLinks.forEach((link) => {
            link.classList.toggle("is-active", link.dataset.section === nextSection);
        });

        const titles = {
            dashboard: "Dashboard",
            products: "Products",
            categories: "Categories",
            orders: "Orders",
            settings: "Settings",
        };

        if (refs.viewTitle) {
            refs.viewTitle.textContent = titles[nextSection] || "Admin";
        }

        const nextSectionElement = refs.sections.find((section) => section.id === `section-${nextSection}`) || null;
        if (!nextSectionElement) {
            return;
        }

        const currentSectionElement = refs.sections.find((section) => section.classList.contains("is-active")) || null;

        if (currentSectionElement === nextSectionElement) {
            return;
        }

        const transitionVersion = ++sectionTransitionVersion;

        if (reducedMotionQuery.matches) {
            refs.sections.forEach((section) => {
                cancelSectionAnimation(section);
                section.classList.toggle("is-active", section === nextSectionElement);
            });
            return;
        }

        if (!currentSectionElement) {
            refs.sections.forEach((section) => {
                cancelSectionAnimation(section);
                section.classList.toggle("is-active", section === nextSectionElement);
            });
            void animateSection(nextSectionElement, "open");
            return;
        }

        void animateSection(currentSectionElement, "close").then(() => {
            if (transitionVersion !== sectionTransitionVersion) {
                return;
            }

            refs.sections.forEach((section) => {
                section.classList.toggle("is-active", section === nextSectionElement);
            });

            void animateSection(nextSectionElement, "open");
        });
    }

    async function request(path, options = {}) {
        const config = { method: "GET", ...options };
        const headers = new Headers(config.headers || {});

        if (state.token) {
            headers.set("Authorization", `Bearer ${state.token}`);
        }

        if (!(config.body instanceof FormData)) {
            headers.set("Content-Type", "application/json");
        }

        config.headers = headers;

        const response = await fetch(apiUrl(path), config);
        let payload = null;

        try {
            payload = await response.json();
        } catch (error) {
            throw new Error("The server returned an invalid response.");
        }

        if (response.status === 401 && !String(path).startsWith("auth/login")) {
            clearSession();
            redirectToLogin("Admin session expired. Sign in again.");
            throw new Error("Unauthorized");
        }

        if (!response.ok || payload?.success === false) {
            throw new Error(payload?.message || `Request failed with status ${response.status}.`);
        }

        return payload;
    }

    function apiUrl(path) {
        return new URL(String(path).replace(/^\/+/, ""), apiBase).toString();
    }

    function persistSession() {
        sessionStore.setItem(TOKEN_KEY, state.token);
        sessionStore.setItem(USERNAME_KEY, state.username);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USERNAME_KEY);
    }

    function clearSession() {
        state.token = "";
        state.username = "";
        state.selectedOrder = null;
        state.selectedProductId = null;
        sessionStore.removeItem(TOKEN_KEY);
        sessionStore.removeItem(USERNAME_KEY);
        sessionStore.removeItem(SECTION_KEY);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USERNAME_KEY);
    }

    function redirectToLogin(message) {
        const url = new URL("../index.html", window.location.href);
        if (message) {
            url.searchParams.set("message", message);
        }
        window.location.replace(url.toString());
    }

    function showSwalFeedback(message, type, durationMs = null) {
        if (!message || !window.Swal || typeof window.Swal.fire !== "function") {
            return;
        }

        const icon = type === "error"
            ? "error"
            : type === "success"
                ? "success"
                : "info";

        const defaultTimer = type === "error" ? 3600 : 2200;
        const timer = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : defaultTimer;

        window.Swal.fire({
            toast: true,
            position: "top-end",
            icon,
            title: message,
            showConfirmButton: false,
            timer,
            timerProgressBar: true,
        });
    }

    async function askTextInput(title, label, initialValue) {
        if (!window.Swal || typeof window.Swal.fire !== "function") {
            const fallback = window.prompt(label, initialValue);
            return fallback === null ? null : String(fallback);
        }

        const result = await window.Swal.fire({
            title,
            input: "text",
            inputLabel: label,
            inputValue: initialValue,
            showCancelButton: true,
            confirmButtonText: "Save",
            cancelButtonText: "Cancel",
            inputAttributes: {
                autocapitalize: "off",
                autocomplete: "off",
            },
        });

        if (!result.isConfirmed) {
            return null;
        }

        return String(result.value ?? "");
    }

    async function askConfirmation(title, text, confirmButtonText = "Confirm") {
        if (!window.Swal || typeof window.Swal.fire !== "function") {
            return window.confirm(text);
        }

        const result = await window.Swal.fire({
            title,
            text,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText,
            cancelButtonText: "Cancel",
            reverseButtons: true,
        });

        return Boolean(result.isConfirmed);
    }

    function setFeedback(element, message, type) {
        if (!element) {
            showSwalFeedback(message, type);
            return;
        }

        element.textContent = message;
        element.classList.remove("is-error", "is-success");
        if (element === refs.adminMessage) {
            element.hidden = message === "";
        }

        if (type === "error") {
            element.classList.add("is-error");
        }

        if (type === "success") {
            element.classList.add("is-success");
        }

        showSwalFeedback(message, type);
    }

    function syncCurrencyFormatter() {
        const currency = (state.settings.currency || "USD").toUpperCase();

        try {
            currencyFormatter = new Intl.NumberFormat("en-US", {
                style: "currency",
                currency,
            });
        } catch (error) {
            currencyFormatter = new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: "USD",
            });
        }
    }

    function formatCurrency(value) {
        return currencyFormatter.format(toNumber(value));
    }

    function formatInteger(value) {
        return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(toNumber(value));
    }

    function formatDateTime(value) {
        if (!value) {
            return "Unknown";
        }

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    }

    function formatShortDate(value) {
        if (!value) {
            return "";
        }

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
        });
    }

    function toNumber(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number : 0;
    }

    function toInteger(value) {
        const number = Number.parseInt(String(value), 10);
        return Number.isFinite(number) ? Math.max(0, number) : 0;
    }

    function shortId(value) {
        const text = String(value || "");
        return text.length > 12 ? `${text.slice(0, 8)}...` : text;
    }

    function trimText(value, limit) {
        const normalized = String(value || "").replace(/\s+/g, " ").trim();
        if (normalized.length <= limit) {
            return normalized;
        }
        return `${normalized.slice(0, limit).trimEnd()}...`;
    }

    function normalizeCategoryName(value) {
        return String(value || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
    }

    function getAllCategoryNames() {
        const names = new Set();
        state.products.forEach((product) => {
            names.add(normalizeCategoryName(product.category || "general"));
        });
        state.customCategories.forEach((item) => {
            names.add(normalizeCategoryName(item.name));
        });
        return names;
    }

    function hasCustomCategory(name) {
        const normalized = normalizeCategoryName(name);
        return state.customCategories.some((item) => normalizeCategoryName(item.name) === normalized);
    }

    function addCustomCategory(name) {
        const normalized = normalizeCategoryName(name);
        if (!normalized || normalized === "general" || hasCustomCategory(normalized)) {
            return;
        }

        state.customCategories.push({
            name: normalized,
            updatedAt: new Date().toISOString(),
        });
        saveCustomCategories();
    }

    function removeCustomCategory(name) {
        const normalized = normalizeCategoryName(name);
        const next = state.customCategories.filter((item) => normalizeCategoryName(item.name) !== normalized);
        if (next.length === state.customCategories.length) {
            return;
        }

        state.customCategories = next;
        saveCustomCategories();
    }

    function loadCustomCategories() {
        try {
            const raw = localStorage.getItem(CATEGORY_STORAGE_KEY);
            if (!raw) {
                return [];
            }

            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return [];
            }

            const unique = new Map();
            parsed.forEach((entry) => {
                const name = normalizeCategoryName(entry?.name || "");
                if (!name || name === "general" || unique.has(name)) {
                    return;
                }
                unique.set(name, {
                    name,
                    updatedAt: String(entry?.updatedAt || ""),
                });
            });

            return Array.from(unique.values());
        } catch (error) {
            return [];
        }
    }

    function saveCustomCategories() {
        try {
            localStorage.setItem(CATEGORY_STORAGE_KEY, JSON.stringify(state.customCategories));
        } catch (error) {
        }
    }

    function addCategoryArchiveEntry(entry) {
        const name = normalizeCategoryName(entry?.name || "");
        if (!name || name === "general") {
            return;
        }

        const archivedAt = String(entry?.archivedAt || new Date().toISOString());
        const status = String(entry?.status || "success");
        const record = {
            name,
            archivedAt,
            movedProducts: Math.max(0, toInteger(entry?.movedProducts)),
            totalProducts: Math.max(0, toInteger(entry?.totalProducts)),
            status,
        };

        state.categoryArchive = [record, ...state.categoryArchive].slice(0, 120);
        saveCategoryArchive();
    }

    function loadCategoryArchive() {
        try {
            const raw = localStorage.getItem(CATEGORY_ARCHIVE_STORAGE_KEY);
            if (!raw) {
                return [];
            }

            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return [];
            }

            const records = parsed.map((entry) => {
                const name = normalizeCategoryName(entry?.name || "");
                if (!name || name === "general") {
                    return null;
                }
                return {
                    name,
                    archivedAt: String(entry?.archivedAt || ""),
                    movedProducts: Math.max(0, toInteger(entry?.movedProducts)),
                    totalProducts: Math.max(0, toInteger(entry?.totalProducts)),
                    status: String(entry?.status || "success"),
                };
            }).filter(Boolean);

            return records.slice(0, 120);
        } catch (error) {
            return [];
        }
    }

    function saveCategoryArchive() {
        try {
            localStorage.setItem(CATEGORY_ARCHIVE_STORAGE_KEY, JSON.stringify(state.categoryArchive));
        } catch (error) {
        }
    }

    function statusClass(status) {
        const normalized = String(status || "").toLowerCase();
        if (normalized === "paid") {
            return "status-paid";
        }
        if (normalized === "delivered") {
            return "status-delivered";
        }
        if (normalized === "refunded") {
            return "status-refunded";
        }
        return "status-pending";
    }

    function transactionOutcomeClass(outcome) {
        const normalized = String(outcome || "").toLowerCase();
        if (normalized === "success") {
            return "status-paid";
        }
        return "status-refunded";
    }

    function sanitizeActivityDetails(details) {
        const sensitiveHints = ["payment_source", "card", "cards", "cvv", "security_code", "expiry", "number", "vault"];
        const output = {};

        Object.entries(details).forEach(([key, value]) => {
            const normalizedKey = String(key || "").toLowerCase();
            if (sensitiveHints.some((hint) => normalizedKey.includes(hint))) {
                return;
            }
            output[key] = value;
        });

        return output;
    }

    function formatActivityDetailLabel(value) {
        return String(value || "")
            .replace(/_/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .replace(/\b\w/g, (match) => match.toUpperCase()) || "Detail";
    }

    function formatActivityDetailValue(value) {
        if (value === null || value === undefined) {
            return "N/A";
        }

        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
            return String(value);
        }

        try {
            return JSON.stringify(value);
        } catch (error) {
            return String(value);
        }
    }

    function resolveMediaUrl(path) {
        const safePath = String(path || "").trim();

        if (!safePath) {
            return withAppRoot("/assets/images/placeholder.svg");
        }
        if (/^https?:\/\//i.test(safePath)) {
            return safePath;
        }
        if (safePath.startsWith("//")) {
            return `${window.location.protocol}${safePath}`;
        }
        if (safePath.startsWith("/")) {
            return withAppRoot(safePath);
        }
        return new URL(safePath, window.location.href).toString();
    }

    function withAppRoot(path) {
        if (!appRootPath) {
            return path;
        }
        return `${appRootPath}${path}`;
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }
})();
