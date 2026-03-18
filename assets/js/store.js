(() => {
    'use strict';

    const STORAGE_KEY = 'devoshop_cart_v1';
    const ADMIN_LONG_PRESS_MS = 850;
    const apiMeta = document.querySelector('meta[name="api-base"]');
    const apiBase = new URL(apiMeta?.content || './api/', window.location.href);
    const appRootPath = new URL('./', window.location.href).pathname.replace(/\/$/, '');

    const state = {
        products: [],
        filteredProducts: [],
        cart: loadCart(),
        settings: {
            store_name: 'DevoShop',
            tagline: 'Premium Digital Products',
            currency: 'USD',
        },
        activeProductId: null,
        checkoutAvailable: true,
        paypal: {
            configured: false,
            sdkReady: false,
            environment: 'sandbox',
            currency: 'USD',
        },
    };

    let currencyFormatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
    });
    let lastTransactionAlertAt = 0;
    let lastTransactionAlertKey = '';
    let paypalSdkLoadPromise = null;

    const refs = {
        brandLogo: document.getElementById('brandLogo'),
        storeName: document.getElementById('storeName'),
        storeTagline: document.getElementById('storeTagline'),
        storeNotice: document.getElementById('storeNotice'),
        searchInput: document.getElementById('searchInput'),
        categorySelect: document.getElementById('categorySelect'),
        productGrid: document.getElementById('productGrid'),
        cartButton: document.getElementById('cartButton'),
        cartCount: document.getElementById('cartCount'),
        cartDrawer: document.getElementById('cartDrawer'),
        closeCartButton: document.getElementById('closeCartButton'),
        cartBackdrop: document.getElementById('cartBackdrop'),
        cartItems: document.getElementById('cartItems'),
        cartItemsCount: document.getElementById('cartItemsCount'),
        cartTotal: document.getElementById('cartTotal'),
        customerName: document.getElementById('customerName'),
        customerEmail: document.getElementById('customerEmail'),
        paymentMethodLabel: document.getElementById('paymentMethodLabel'),
        paypalButtonContainer: document.getElementById('paypalButtonContainer'),
        checkoutMessage: document.getElementById('checkoutMessage'),
        productModal: document.getElementById('productModal'),
        modalBackdrop: document.getElementById('modalBackdrop'),
        closeModalButton: document.getElementById('closeModalButton'),
        modalImage: document.getElementById('modalImage'),
        modalCategory: document.getElementById('modalCategory'),
        modalTitle: document.getElementById('modalTitle'),
        modalPrice: document.getElementById('modalPrice'),
        modalDescription: document.getElementById('modalDescription'),
        modalAddToCartButton: document.getElementById('modalAddToCartButton'),
    };

    bindEvents();
    init();

    async function init() {
        await Promise.all([fetchSettings(), fetchProducts()]);
        await loadPayPalSdk();
        applyFilters();
        renderCart();
        openProductFromQueryParam();
    }

    function bindEvents() {
        bindAdminLongPressShortcut();

        refs.searchInput.addEventListener('input', applyFilters);
        refs.categorySelect.addEventListener('change', applyFilters);

        refs.productGrid.addEventListener('click', (event) => {
            const target = event.target;
            const addButton = target.closest('[data-action="add-to-cart"]');
            const openButton = target.closest('[data-action="view-product"]');

            if (addButton) {
                addToCart(addButton.dataset.id || '');
                return;
            }

            if (openButton) {
                openProductModal(openButton.dataset.id || '');
            }
        });

        refs.productGrid.addEventListener('keydown', (event) => {
            const target = event.target;
            if ((event.key === 'Enter' || event.key === ' ') && target.matches('[data-action="view-product"]')) {
                event.preventDefault();
                openProductModal(target.dataset.id || '');
            }
        });

        refs.cartItems.addEventListener('click', (event) => {
            const target = event.target;

            const remove = target.closest('[data-action="remove-item"]');
            if (remove) {
                removeFromCart(remove.dataset.id || '');
            }
        });

        refs.cartButton.addEventListener('click', openCart);
        refs.closeCartButton.addEventListener('click', closeCart);
        refs.cartBackdrop.addEventListener('click', closeCart);

        refs.closeModalButton.addEventListener('click', closeProductModal);
        refs.modalBackdrop.addEventListener('click', closeProductModal);

        refs.modalAddToCartButton.addEventListener('click', () => {
            if (state.activeProductId) {
                addToCart(state.activeProductId);
            }
        });

        refs.customerName.addEventListener('input', clearCheckoutMessage);
        refs.customerEmail.addEventListener('input', clearCheckoutMessage);

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                closeProductModal();
                closeCart();
            }
        });
    }

    function bindAdminLongPressShortcut() {
        if (!refs.brandLogo) {
            return;
        }

        let pressTimer = 0;
        let redirectTriggered = false;

        const clearPressTimer = () => {
            if (pressTimer !== 0) {
                window.clearTimeout(pressTimer);
                pressTimer = 0;
            }
        };

        const startPress = (event) => {
            if ('button' in event && event.button !== 0) {
                return;
            }

            clearPressTimer();
            redirectTriggered = false;
            pressTimer = window.setTimeout(() => {
                redirectTriggered = true;
                window.location.assign(withAppRoot('/admin/'));
            }, ADMIN_LONG_PRESS_MS);
        };

        const cancelPress = () => {
            clearPressTimer();
        };

        refs.brandLogo.addEventListener('mousedown', startPress);
        refs.brandLogo.addEventListener('mouseup', cancelPress);
        refs.brandLogo.addEventListener('mouseleave', cancelPress);
        refs.brandLogo.addEventListener('touchstart', startPress, { passive: true });
        refs.brandLogo.addEventListener('touchend', cancelPress);
        refs.brandLogo.addEventListener('touchcancel', cancelPress);
        refs.brandLogo.addEventListener('dragstart', (event) => event.preventDefault());
        refs.brandLogo.addEventListener('contextmenu', (event) => {
            if (redirectTriggered) {
                event.preventDefault();
            }
        });
    }

    async function fetchSettings() {
        try {
            const payload = await request('settings');
            if (payload.data && typeof payload.data === 'object') {
                state.settings = { ...state.settings, ...payload.data };
            }
        } catch (error) {
            state.checkoutAvailable = false;
            console.warn(error.message);
        }

        refs.storeName.textContent = state.settings.store_name || 'DevoShop';
        refs.storeTagline.textContent = state.settings.tagline || 'Premium Digital Products';
        syncCurrencyFormatter();
    }

    async function fetchProducts() {
        try {
            const payload = await request('products');
            state.products = Array.isArray(payload.data) ? payload.data : [];
            state.checkoutAvailable = state.checkoutAvailable && state.products.length > 0;
            populateCategorySelect();

            if (state.products.length === 0) {
                showStoreNotice('No products are available right now.');
                return;
            }

            hideStoreNotice();
        } catch (error) {
            state.products = [];
            state.checkoutAvailable = false;
            populateCategorySelect();
            showStoreNotice('The product catalog is temporarily unavailable.');
            console.warn(error.message);
        }
    }

    async function loadPayPalSdk() {
        try {
            const payload = await request('paypal/config');
            const config = payload?.data && typeof payload.data === 'object' ? payload.data : {};
            const clientId = String(config.client_id || '').trim();
            const currency = String(config.currency || state.settings.currency || 'USD').toUpperCase();
            const environment = String(config.environment || 'sandbox').toLowerCase();

            state.paypal.currency = currency;
            state.paypal.environment = environment === 'live' ? 'live' : 'sandbox';
            state.paypal.configured = Boolean(config.configured) && clientId !== '';
            state.paypal.sdkReady = false;

            updatePaymentMethodLabel();

            if (!state.paypal.configured) {
                return;
            }

            await injectPayPalSdk(clientId, currency);
            state.paypal.sdkReady = typeof window.paypal !== 'undefined' && typeof window.paypal.Buttons === 'function';
        } catch (error) {
            state.paypal.configured = false;
            state.paypal.sdkReady = false;
            updatePaymentMethodLabel();
            console.warn(error.message);
        }
    }

    function injectPayPalSdk(clientId, currency) {
        if (typeof window.paypal !== 'undefined' && typeof window.paypal.Buttons === 'function') {
            return Promise.resolve();
        }

        if (paypalSdkLoadPromise) {
            return paypalSdkLoadPromise;
        }

        const existingScript = document.getElementById('paypalSdkScript');
        if (existingScript) {
            paypalSdkLoadPromise = new Promise((resolve, reject) => {
                existingScript.addEventListener('load', resolve, { once: true });
                existingScript.addEventListener('error', () => reject(new Error('PayPal SDK failed to load.')), { once: true });
            });
            return paypalSdkLoadPromise;
        }

        paypalSdkLoadPromise = new Promise((resolve, reject) => {
            const params = new URLSearchParams({
                'client-id': clientId,
                currency,
                intent: 'capture',
                'enable-funding': 'paypal',
                'disable-funding': 'card,credit,paylater',
            });

            const script = document.createElement('script');
            script.id = 'paypalSdkScript';
            script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
            script.dataset.sdkIntegrationSource = 'button-factory';
            script.async = true;
            script.addEventListener('load', () => resolve());
            script.addEventListener('error', () => reject(new Error('PayPal SDK failed to load.')));
            document.head.appendChild(script);
        }).catch((error) => {
            paypalSdkLoadPromise = null;
            throw error;
        });

        return paypalSdkLoadPromise;
    }

    function updatePaymentMethodLabel() {
        if (!refs.paymentMethodLabel) {
            return;
        }

        refs.paymentMethodLabel.textContent = state.paypal.environment === 'live'
            ? 'Payment method'
            : 'Payment method (Sandbox)';
    }

    async function request(path, options = {}) {
        const config = { method: 'GET', ...options };
        const headers = new Headers(config.headers || {});

        if (!(config.body instanceof FormData)) {
            headers.set('Content-Type', 'application/json');
        }

        config.headers = headers;

        const response = await fetch(apiUrl(path), config);
        let payload = null;

        try {
            payload = await response.json();
        } catch (error) {
            throw new Error('Invalid API response.');
        }

        if (!response.ok || !payload || payload.success === false) {
            throw new Error(payload?.message || `Request failed (${response.status})`);
        }

        return payload;
    }

    function apiUrl(path) {
        const normalizedPath = String(path).replace(/^\/+/, '');
        return new URL(normalizedPath, apiBase).toString();
    }

    function populateCategorySelect() {
        const selected = refs.categorySelect.value || 'all';
        const categories = new Set();

        state.products.forEach((product) => {
            const category = String(product.category || 'general');
            categories.add(category);
        });

        refs.categorySelect.innerHTML = '<option value="all">All categories</option>';

        [...categories].sort((a, b) => a.localeCompare(b)).forEach((category) => {
            const option = document.createElement('option');
            option.value = category;
            option.textContent = category;
            refs.categorySelect.appendChild(option);
        });

        refs.categorySelect.value = categories.has(selected) ? selected : 'all';
    }

    function applyFilters() {
        const searchTerm = refs.searchInput.value.trim().toLowerCase();
        const activeCategory = refs.categorySelect.value;

        state.filteredProducts = state.products.filter((product) => {
            const title = String(product.title || '').toLowerCase();
            const description = String(product.description || '').toLowerCase();
            const category = String(product.category || 'general');

            const matchesSearch = searchTerm === '' || title.includes(searchTerm) || description.includes(searchTerm);
            const matchesCategory = activeCategory === 'all' || category === activeCategory;

            return matchesSearch && matchesCategory;
        });

        renderProductGrid();
    }

    function renderProductGrid() {
        if (!Array.isArray(state.filteredProducts) || state.filteredProducts.length === 0) {
            refs.productGrid.innerHTML = '<div class="empty-state">No products match your current filters.</div>';
            return;
        }

        const cards = state.filteredProducts.map((product, index) => {
            const id = String(product.id || '');
            const title = escapeHtml(String(product.title || 'Untitled Product'));
            const category = escapeHtml(String(product.category || 'general'));
            const descriptionRaw = String(product.description || 'No description available.');
            const description = escapeHtml(trimDescription(descriptionRaw, 130));
            const price = formatCurrency(Number(product.price || 0));
            const image = resolveMediaUrl(String(product.image_url || '/assets/images/placeholder.svg'));
            const unlockReady = Boolean(product.unlock_ready || product.file_url);
            const ctaLabel = unlockReady ? 'Unlock' : 'Unavailable';
            const ctaAttr = unlockReady ? '' : ' disabled';

            return `
                <article class="product-card" style="--delay: ${index * 42}ms;">
                    <img class="product-thumb" src="${escapeHtml(image)}" alt="${title}" loading="lazy">
                    <div class="product-body">
                        <p class="product-category">${category}</p>
                        <h3 class="product-title">${title}</h3>
                        <p class="product-description" data-action="view-product" data-id="${id}" role="button" tabindex="0">${description}</p>
                        <div class="product-footer">
                            <p class="product-price">${price}</p>
                            <button class="cta" data-action="add-to-cart" data-id="${id}" type="button"${ctaAttr}>${ctaLabel}</button>
                        </div>
                    </div>
                </article>
            `;
        });

        refs.productGrid.innerHTML = cards.join('');
    }

    function openProductModal(productId, options = {}) {
        const product = state.products.find((item) => String(item.id) === String(productId));
        if (!product) {
            return;
        }

        state.activeProductId = String(product.id);

        refs.modalImage.src = resolveMediaUrl(String(product.image_url || '/assets/images/placeholder.svg'));
        refs.modalImage.alt = String(product.title || 'Product image');
        refs.modalCategory.textContent = String(product.category || 'general');
        refs.modalTitle.textContent = String(product.title || 'Untitled Product');
        refs.modalPrice.textContent = formatCurrency(Number(product.price || 0));
        refs.modalDescription.textContent = String(product.description || 'No description available.');
        const unlockReady = Boolean(product.unlock_ready || product.file_url);
        refs.modalAddToCartButton.disabled = !unlockReady;
        refs.modalAddToCartButton.textContent = unlockReady ? 'Unlock' : 'Unavailable';

        refs.modalBackdrop.hidden = false;
        refs.productModal.classList.add('open');
        refs.productModal.setAttribute('aria-hidden', 'false');

        if (options.syncUrl !== false) {
            syncProductUrl(String(product.id));
        }

        syncScrollState();
    }

    function closeProductModal() {
        state.activeProductId = null;
        refs.productModal.classList.remove('open');
        refs.productModal.setAttribute('aria-hidden', 'true');
        refs.modalBackdrop.hidden = true;
        clearProductUrl();
        syncScrollState();
    }

    function openProductFromQueryParam() {
        const url = new URL(window.location.href);
        const productId = url.searchParams.get('product');
        if (!productId) {
            return;
        }

        const exists = state.products.some((item) => String(item.id) === String(productId));
        if (!exists) {
            return;
        }

        openProductModal(productId, { syncUrl: false });
    }

    function syncProductUrl(productId) {
        const url = new URL(window.location.href);
        url.searchParams.set('product', productId);
        window.history.replaceState(null, '', url.toString());
    }

    function clearProductUrl() {
        const url = new URL(window.location.href);
        if (!url.searchParams.has('product')) {
            return;
        }

        url.searchParams.delete('product');
        window.history.replaceState(null, '', url.toString());
    }

    function addToCart(productId) {
        const product = state.products.find((item) => String(item.id) === String(productId));
        if (!product) {
            return;
        }

        if (!Boolean(product.unlock_ready || product.file_url)) {
            setCheckoutMessage('This product is not ready for unlock yet.', 'error');
            return;
        }

        const existing = state.cart.find((item) => item.product_id === String(product.id));
        if (existing) {
            setCheckoutMessage(`${product.title} is already in your unlock list.`, 'info');
        } else {
            state.cart.push({
                product_id: String(product.id),
                title: String(product.title || 'Untitled Product'),
                price: Number(product.price || 0),
                image_url: String(product.image_url || '/assets/images/placeholder.svg'),
                file_url: String(product.file_url || ''),
            });
            setCheckoutMessage(`${product.title} added to unlock list.`, 'success');
        }

        saveCart();
        renderCart();
    }

    function removeFromCart(productId) {
        state.cart = state.cart.filter((cartItem) => cartItem.product_id !== productId);
        saveCart();
        renderCart();
    }

    function renderCart() {
        const itemCount = state.cart.length;
        const total = getCartTotal();
        const shouldResetScroll = state.cart.length <= 1;

        refs.cartCount.textContent = String(itemCount);
        refs.cartItemsCount.textContent = String(itemCount);
        refs.cartTotal.textContent = formatCurrency(total);

        if (state.cart.length === 0) {
            refs.cartItems.innerHTML = '<div class="empty-state">Your unlock list is empty. Add a product to start checkout.</div>';
        } else {
            refs.cartItems.innerHTML = state.cart.map((item) => {
                const id = escapeHtml(item.product_id);
                const title = escapeHtml(item.title);
                const itemPrice = formatCurrency(item.price);
                const image = escapeHtml(resolveMediaUrl(item.image_url));

                return `
                    <article class="cart-item">
                        <img src="${image}" alt="${title}" loading="lazy">
                        <div class="cart-item-body">
                            <h4>${title}</h4>
                            <p>${itemPrice}</p>
                            <div class="cart-item-actions">
                                <button class="remove-btn" data-action="remove-item" data-id="${id}" type="button">Remove</button>
                            </div>
                        </div>
                    </article>
                `;
            }).join('');
        }

        if (shouldResetScroll) {
            refs.cartItems.scrollTop = 0;
        }

        renderPayPalButton();
    }

    function getCartTotal() {
        return state.cart.reduce((sum, item) => sum + item.price, 0);
    }

    function openCart() {
        refs.cartItems.scrollTop = 0;
        refs.cartBackdrop.hidden = false;
        refs.cartDrawer.classList.add('open');
        refs.cartDrawer.setAttribute('aria-hidden', 'false');
        syncScrollState();
    }

    function closeCart() {
        refs.cartBackdrop.hidden = true;
        refs.cartDrawer.classList.remove('open');
        refs.cartDrawer.setAttribute('aria-hidden', 'true');
        syncScrollState();
    }

    function syncScrollState() {
        const cartOpen = refs.cartDrawer.classList.contains('open');
        const modalOpen = refs.productModal.classList.contains('open');
        document.body.classList.toggle('no-scroll', cartOpen || modalOpen);
    }

    function renderPayPalButton() {
        refs.paypalButtonContainer.innerHTML = '';

        if (state.cart.length === 0) {
            refs.paypalButtonContainer.innerHTML = '<p class="checkout-note">Add at least one product to unlock checkout.</p>';
            return;
        }

        if (!state.checkoutAvailable) {
            refs.paypalButtonContainer.innerHTML = '<p class="checkout-note">Checkout is temporarily unavailable while the local database is offline.</p>';
            return;
        }

        if (!state.paypal.configured) {
            refs.paypalButtonContainer.innerHTML = '<p class="checkout-note">PayPal is not configured. Set PAYPAL_CLIENT_ID and PAYPAL_SECRET on the server.</p>';
            return;
        }

        if (!state.paypal.sdkReady || typeof window.paypal === 'undefined' || typeof window.paypal.Buttons !== 'function') {
            refs.paypalButtonContainer.innerHTML = '<p class="checkout-note">PayPal SDK failed to load. Refresh and try again.</p>';
            return;
        }

        window.paypal.Buttons({
            style: {
                layout: 'vertical',
                color: 'gold',
                shape: 'pill',
                label: 'paypal',
                tagline: false,
                height: 44,
            },
            createOrder: async () => {
                try {
                    const payload = await request('paypal/create', {
                        method: 'POST',
                        body: JSON.stringify({ total: getCartTotal() }),
                    });

                    return payload.data.paypal_order_id;
                } catch (error) {
                    setCheckoutMessage(error.message || 'Unable to create payment order.', 'error', { transaction: true });
                    return Promise.reject(error);
                }
            },
            onApprove: async (data) => {
                try {
                    const customer = getCheckoutCustomerFallback();
                    const purchasedItems = state.cart.map((item) => ({ ...item }));

                    const orderPayload = {
                        order_id: data.orderID,
                        customer_name: customer.name,
                        customer_email: customer.email,
                        items: state.cart.map((item) => ({
                            product_id: item.product_id,
                            quantity: 1,
                            price: item.price,
                        })),
                    };

                    const payload = await request('paypal/capture', {
                        method: 'POST',
                        body: JSON.stringify(orderPayload),
                    });

                    const unlockedCount = triggerUnlockDownloads(payload?.data, purchasedItems);
                    const orderId = payload?.data?.id ? ` (${payload.data.id})` : '';
                    const unlockLabel = unlockedCount > 0
                        ? ` Unlock started for ${unlockedCount} file${unlockedCount === 1 ? '' : 's'}.`
                        : '';
                    setCheckoutMessage(`Payment captured successfully${orderId}.${unlockLabel}`, 'success', { transaction: true });

                    state.cart = [];
                    saveCart();
                    renderCart();
                } catch (error) {
                    setCheckoutMessage(error.message || 'Payment capture failed.', 'error', { transaction: true });
                    throw error;
                }
            },
            onCancel: () => {
                setCheckoutMessage('Payment was cancelled before completion.', 'error', { transaction: true });
                void logClientTransactionEvent({
                    event_type: 'PAYPAL_CLIENT_CANCEL',
                    outcome: 'FAILED',
                    summary: 'Customer cancelled PayPal checkout',
                    customer_name: refs.customerName.value.trim(),
                    customer_email: refs.customerEmail.value.trim(),
                    total: getCartTotal(),
                    details: {
                        item_count: state.cart.length,
                    },
                });
            },
            onError: (error) => {
                setCheckoutMessage(error?.message || 'PayPal encountered an error.', 'error', { transaction: true });
                void logClientTransactionEvent({
                    event_type: 'PAYPAL_CLIENT_ERROR',
                    outcome: 'FAILED',
                    summary: 'Client-side PayPal error',
                    customer_name: refs.customerName.value.trim(),
                    customer_email: refs.customerEmail.value.trim(),
                    total: getCartTotal(),
                    details: {
                        message: String(error?.message || 'Unknown PayPal client error'),
                        item_count: state.cart.length,
                    },
                });
            },
        }).render(refs.paypalButtonContainer);
    }

    function getCheckoutCustomerFallback() {
        return {
            name: refs.customerName.value.trim(),
            email: refs.customerEmail.value.trim(),
        };
    }

    function triggerUnlockDownloads(orderData, fallbackItems = []) {
        const orderItems = Array.isArray(orderData?.items) ? orderData.items : [];
        const candidates = orderItems.length > 0 ? orderItems : fallbackItems;
        const seen = new Set();
        const downloads = [];

        candidates.forEach((item, index) => {
            const fileUrl = String(item?.file_url || '').trim();
            if (fileUrl === '' || seen.has(fileUrl)) {
                return;
            }

            seen.add(fileUrl);
            downloads.push({
                url: fileUrl,
                filename: buildUnlockFilename(item, index + 1),
            });
        });

        downloads.forEach((entry, index) => {
            window.setTimeout(() => {
                downloadUnlockedFile(entry.url, entry.filename);
            }, index * 220);
        });

        return downloads.length;
    }

    function buildUnlockFilename(item, fallbackIndex) {
        const title = String(item?.title || '').trim();
        const base = title !== '' ? title : `product-${fallbackIndex}`;
        const sanitized = base
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 90);

        return `${sanitized || `product-${fallbackIndex}`}.zip`;
    }

    function downloadUnlockedFile(fileUrl, filename) {
        const link = document.createElement('a');
        link.href = resolveMediaUrl(fileUrl);
        link.download = filename;
        link.rel = 'noopener';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    function setCheckoutMessage(message, type = 'info', options = {}) {
        refs.checkoutMessage.textContent = message;
        refs.checkoutMessage.classList.remove('success', 'error');

        if (type === 'success') {
            refs.checkoutMessage.classList.add('success');
        }

        if (type === 'error') {
            refs.checkoutMessage.classList.add('error');
        }

        if (options.transaction && (type === 'success' || type === 'error')) {
            showSwalTransactionAlert(message, type);
            return;
        }

        showSwalNotice(message, type);
    }

    function clearCheckoutMessage() {
        refs.checkoutMessage.textContent = '';
        refs.checkoutMessage.classList.remove('success', 'error');
    }

    function showStoreNotice(message) {
        refs.storeNotice.textContent = message;
        refs.storeNotice.hidden = false;
        showSwalNotice(message, 'warning');
    }

    function hideStoreNotice() {
        refs.storeNotice.textContent = '';
        refs.storeNotice.hidden = true;
    }

    function showSwalNotice(message, type = 'info') {
        if (!message || !window.Swal || typeof window.Swal.fire !== 'function') {
            return;
        }

        const icon = type === 'error'
            ? 'error'
            : type === 'success'
                ? 'success'
                : type === 'warning'
                    ? 'warning'
                    : 'info';

        window.Swal.fire({
            toast: true,
            position: 'top-end',
            icon,
            title: message,
            showConfirmButton: false,
            timer: type === 'error' ? 3600 : 2200,
            timerProgressBar: true,
        });
    }

    function showSwalTransactionAlert(message, type = 'success') {
        if (!message || !window.Swal || typeof window.Swal.fire !== 'function') {
            return;
        }

        const now = Date.now();
        const alertKey = `${type}:${message}`;
        if (alertKey === lastTransactionAlertKey && (now - lastTransactionAlertAt) < 1200) {
            return;
        }

        lastTransactionAlertKey = alertKey;
        lastTransactionAlertAt = now;

        window.Swal.fire({
            icon: type === 'error' ? 'error' : 'success',
            title: type === 'error' ? 'Transaction Failed' : 'Transaction Successful',
            text: message,
            confirmButtonText: 'OK',
        });
    }

    async function logClientTransactionEvent(payload) {
        try {
            await request('paypal/event', {
                method: 'POST',
                body: JSON.stringify(payload || {}),
            });
        } catch (error) {
        }
    }

    function formatCurrency(value) {
        return currencyFormatter.format(Number.isFinite(value) ? value : 0);
    }

    function syncCurrencyFormatter() {
        const currency = String(state.settings.currency || 'USD').toUpperCase();

        try {
            currencyFormatter = new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency,
            });
        } catch (error) {
            currencyFormatter = new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
            });
        }
    }

    function trimDescription(text, limit) {
        const normalized = text.replace(/\s+/g, ' ').trim();
        if (normalized.length <= limit) {
            return normalized;
        }

        return `${normalized.slice(0, limit).trimEnd()}...`;
    }

    function resolveMediaUrl(path) {
        const safePath = String(path || '').trim();

        if (safePath === '') {
            return withAppRoot('/assets/images/placeholder.svg');
        }

        if (/^https?:\/\//i.test(safePath)) {
            return safePath;
        }

        if (safePath.startsWith('//')) {
            return `${window.location.protocol}${safePath}`;
        }

        if (safePath.startsWith('/')) {
            return withAppRoot(safePath);
        }

        return new URL(safePath, window.location.href).toString();
    }

    function withAppRoot(path) {
        if (appRootPath === '') {
            return path;
        }

        return `${appRootPath}${path}`;
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function loadCart() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return [];
            }

            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
                return [];
            }

            const seen = new Set();
            return parsed
                .filter((item) => item && item.product_id)
                .map((item) => ({
                    product_id: String(item.product_id),
                    title: String(item.title || 'Untitled Product'),
                    price: Number(item.price || 0),
                    image_url: String(item.image_url || '/assets/images/placeholder.svg'),
                    file_url: String(item.file_url || ''),
                }))
                .filter((item) => {
                    if (seen.has(item.product_id)) {
                        return false;
                    }
                    seen.add(item.product_id);
                    return true;
                });
        } catch (error) {
            return [];
        }
    }

    function saveCart() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cart));
        } catch (error) {
            console.warn('Unable to persist cart.', error);
        }
    }
})();
