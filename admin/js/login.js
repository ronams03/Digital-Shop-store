(() => {
    "use strict";

    const TOKEN_KEY = "devoshop_admin_token";
    const USERNAME_KEY = "devoshop_admin_username";
    const sessionStore = window.sessionStorage;
    const apiMeta = document.querySelector('meta[name="api-base"]');
    const apiBase = new URL(apiMeta?.content || "../api/", window.location.href);

    const refs = {
        loginForm: document.getElementById("loginForm"),
        loginUsername: document.getElementById("loginUsername"),
        loginPassword: document.getElementById("loginPassword"),
        loginMessage: document.getElementById("loginMessage"),
    };

    bootstrap();
    bindEvents();

    async function bootstrap() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USERNAME_KEY);

        const incomingMessage = new URLSearchParams(window.location.search).get("message");
        if (incomingMessage) {
            setFeedback(incomingMessage, "error");
        }

        const token = sessionStore.getItem(TOKEN_KEY);
        if (!token) {
            return;
        }

        try {
            await request("auth/verify", {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            window.location.replace(new URL("./dashboard/", window.location.href).toString());
        } catch (error) {
            clearSession();
        }
    }

    function bindEvents() {
        if (!refs.loginForm) {
            return;
        }

        refs.loginForm.addEventListener("submit", handleLogin);
    }

    async function handleLogin(event) {
        event.preventDefault();
        setFeedback("Signing in...", "");

        const username = refs.loginUsername.value.trim();
        const password = refs.loginPassword.value;

        if (username.length < 1 || password.length < 1) {
            setFeedback("Username and password are required.", "error");
            return;
        }

        try {
            const payload = await request("auth/login", {
                method: "POST",
                body: JSON.stringify({ username, password }),
            });

            const token = payload?.data?.token || "";
            const resolvedUsername = payload?.data?.username || username;
            if (!token) {
                throw new Error("Authentication token was not returned.");
            }

            sessionStore.setItem(TOKEN_KEY, token);
            sessionStore.setItem(USERNAME_KEY, resolvedUsername);
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USERNAME_KEY);
            refs.loginPassword.value = "";
            window.location.replace(new URL("./dashboard/", window.location.href).toString());
        } catch (error) {
            setFeedback(error.message || "Unable to sign in.", "error");
        }
    }

    async function request(path, options = {}) {
        const config = { method: "GET", ...options };
        const headers = new Headers(config.headers || {});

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

        if (!response.ok || payload?.success === false) {
            throw new Error(payload?.message || `Request failed with status ${response.status}.`);
        }

        return payload;
    }

    function apiUrl(path) {
        return new URL(String(path).replace(/^\/+/, ""), apiBase).toString();
    }

    function clearSession() {
        sessionStore.removeItem(TOKEN_KEY);
        sessionStore.removeItem(USERNAME_KEY);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USERNAME_KEY);
    }

    function showSwalFeedback(message, type) {
        if (!message || !window.Swal || typeof window.Swal.fire !== "function") {
            return;
        }

        const icon = type === "error"
            ? "error"
            : type === "success"
                ? "success"
                : "info";

        window.Swal.fire({
            toast: true,
            position: "top-end",
            icon,
            title: message,
            showConfirmButton: false,
            timer: type === "error" ? 3400 : 2200,
            timerProgressBar: true,
        });
    }

    function setFeedback(message, type) {
        if (!refs.loginMessage) {
            showSwalFeedback(message, type);
            return;
        }

        refs.loginMessage.textContent = message;
        refs.loginMessage.classList.remove("is-error", "is-success");

        if (type === "error") {
            refs.loginMessage.classList.add("is-error");
        }

        if (type === "success") {
            refs.loginMessage.classList.add("is-success");
        }

        showSwalFeedback(message, type);
    }
})();
