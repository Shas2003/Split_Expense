/* SplitEase — Auth Page Logic */

const $ = (s) => document.querySelector(s);

const dom = {
    authTabs: $('#authTabs'),
    loginForm: $('#loginForm'),
    registerForm: $('#registerForm'),
    loginEmail: $('#loginEmail'),
    loginPassword: $('#loginPassword'),
    loginBtn: $('#loginBtn'),
    loginError: $('#loginError'),
    regName: $('#regName'),
    regEmail: $('#regEmail'),
    regPassword: $('#regPassword'),
    regConfirm: $('#regConfirm'),
    registerBtn: $('#registerBtn'),
    registerError: $('#registerError'),
};

// Tab switching
dom.authTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.auth-tab');
    if (!tab) return;
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    if (tab.dataset.tab === 'login') dom.loginForm.classList.add('active');
    else dom.registerForm.classList.add('active');
});

// Login
dom.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.loginError.classList.add('hidden');
    setLoading(dom.loginBtn, true);

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: dom.loginEmail.value.trim(),
                password: dom.loginPassword.value,
            }),
        });
        const data = await res.json();
        if (!res.ok) {
            showError(dom.loginError, data.error || 'Login failed');
            return;
        }
        window.location.href = '/';
    } catch (err) {
        showError(dom.loginError, 'Connection error. Is the server running?');
    } finally {
        setLoading(dom.loginBtn, false);
    }
});

// Register
dom.registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.registerError.classList.add('hidden');

    if (dom.regPassword.value !== dom.regConfirm.value) {
        showError(dom.registerError, 'Passwords do not match');
        return;
    }

    setLoading(dom.registerBtn, true);

    try {
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: dom.regName.value.trim(),
                email: dom.regEmail.value.trim(),
                password: dom.regPassword.value,
            }),
        });
        const data = await res.json();
        if (!res.ok) {
            showError(dom.registerError, data.error || 'Registration failed');
            return;
        }
        window.location.href = '/';
    } catch (err) {
        showError(dom.registerError, 'Connection error. Is the server running?');
    } finally {
        setLoading(dom.registerBtn, false);
    }
});

function setLoading(btn, loading) {
    btn.disabled = loading;
    btn.querySelector('.btn-text').classList.toggle('hidden', loading);
    btn.querySelector('.btn-loader').classList.toggle('hidden', !loading);
}

function showError(el, msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
}
