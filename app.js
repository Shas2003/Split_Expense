/* ============================================
   SplitEase — Group Expense Splitter Logic
   (MongoDB-backed via Flask API)
   ============================================ */

// ---- State ----
const state = {
    people: [],  // { id, name, amount }
    expenses: [],
    currentModalId: null,
    user: null,
};

const avatarColors = [
    '#6c5ce7', '#00cec9', '#e17055', '#fdcb6e', '#00b894',
    '#e84393', '#0984e3', '#d63031', '#a29bfe', '#55efc4',
];

// ---- DOM ----
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const dom = {
    tabNav: $('#tabNav'),
    expenseTitle: $('#expenseTitle'),
    expenseDate: $('#expenseDate'),
    personNameInput: $('#personNameInput'),
    personAmountInput: $('#personAmountInput'),
    addPersonBtn: $('#addPersonBtn'),
    peopleList: $('#peopleList'),
    emptyPeople: $('#emptyPeople'),
    statTotal: $('#statTotal'),
    statPeople: $('#statPeople'),
    statEach: $('#statEach'),
    settlementsSection: $('#settlementsSection'),
    settlementsList: $('#settlementsList'),
    breakdownSection: $('#breakdownSection'),
    breakdownList: $('#breakdownList'),
    saveBtn: $('#saveBtn'),
    resetBtn: $('#resetBtn'),
    historyList: $('#historyList'),
    emptyHistory: $('#emptyHistory'),
    clearHistoryBtn: $('#clearHistoryBtn'),
    toastContainer: $('#toastContainer'),
    modal: $('#detailModal'),
    modalTitle: $('#modalTitle'),
    modalBody: $('#modalBody'),
    closeModalBtn: $('#closeModalBtn'),
    modalCloseBtn: $('#modalCloseBtn'),
    modalDeleteBtn: $('#modalDeleteBtn'),
    userAvatar: $('#userAvatar'),
    userName: $('#userName'),
    logoutBtn: $('#logoutBtn'),
};

// ---- Init ----
async function init() {
    dom.expenseDate.value = new Date().toISOString().split('T')[0];
    bindEvents();

    // Load user info
    try {
        const res = await fetch('/api/me');
        if (!res.ok) { window.location.href = '/'; return; }
        state.user = await res.json();
        dom.userName.textContent = state.user.name;
        dom.userAvatar.textContent = getInitials(state.user.name);
    } catch (e) {
        window.location.href = '/';
        return;
    }

    // Load expenses from DB
    await loadExpenses();
    updateLiveSummary();
}

// ---- Events ----
function bindEvents() {
    // Tab switching
    dom.tabNav.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        $$('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        $$('.tab-panel').forEach(p => p.classList.remove('active'));
        $(`#panel${capitalize(btn.dataset.tab.replace('-', ''))}`).classList.add('active');
    });

    // Add person
    dom.addPersonBtn.addEventListener('click', addPerson);
    dom.personNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { dom.personAmountInput.focus(); } });
    dom.personAmountInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addPerson(); });

    // Save & Reset
    dom.saveBtn.addEventListener('click', saveExpense);
    dom.resetBtn.addEventListener('click', resetForm);

    // History
    dom.clearHistoryBtn.addEventListener('click', clearAllExpenses);

    // Modal
    dom.closeModalBtn.addEventListener('click', closeModal);
    dom.modalCloseBtn.addEventListener('click', closeModal);
    dom.modalDeleteBtn.addEventListener('click', deleteFromModal);
    dom.modal.addEventListener('click', (e) => { if (e.target === dom.modal) closeModal(); });

    // Logout
    dom.logoutBtn.addEventListener('click', logout);
}

// ---- Helpers ----
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function fmt(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
function getInitials(name) { return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2); }
function getColor(idx) { return avatarColors[idx % avatarColors.length]; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function escapeHtml(str) { const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }

// ---- API Calls ----
async function loadExpenses() {
    try {
        const res = await fetch('/api/expenses');
        if (res.ok) {
            state.expenses = await res.json();
            renderHistory();
        }
    } catch (e) {
        showToast('Failed to load expenses', 'error');
    }
}

async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/';
}

async function clearAllExpenses() {
    if (!confirm('Clear all expense history?')) return;
    try {
        const res = await fetch('/api/expenses', { method: 'DELETE' });
        if (res.ok) {
            state.expenses = [];
            renderHistory();
            showToast('History cleared', 'info');
        }
    } catch (e) {
        showToast('Failed to clear history', 'error');
    }
}

// ---- Add Person ----
function addPerson() {
    const name = dom.personNameInput.value.trim();
    const amount = parseFloat(dom.personAmountInput.value) || 0;

    if (!name) { showToast('Enter a name', 'error'); dom.personNameInput.focus(); return; }
    if (amount < 0) { showToast('Amount cannot be negative', 'error'); return; }
    if (state.people.find(p => p.name.toLowerCase() === name.toLowerCase())) {
        showToast('Person already added', 'error'); return;
    }

    state.people.push({ id: uid(), name, amount });
    dom.personNameInput.value = '';
    dom.personAmountInput.value = '';
    dom.personNameInput.focus();
    renderPeopleList();
    updateLiveSummary();
}

function removePerson(id) {
    state.people = state.people.filter(p => p.id !== id);
    renderPeopleList();
    updateLiveSummary();
}

function renderPeopleList() {
    if (state.people.length === 0) {
        dom.peopleList.innerHTML = '';
        dom.peopleList.appendChild(dom.emptyPeople);
        dom.emptyPeople.style.display = '';
        return;
    }
    dom.emptyPeople.style.display = 'none';
    dom.peopleList.innerHTML = state.people.map((p, i) => `
        <div class="person-chip">
            <div class="person-avatar" style="background:${getColor(i)}">${getInitials(p.name)}</div>
            <div class="person-info">
                <div class="person-name">${escapeHtml(p.name)}</div>
                <div class="person-paid">Paid ${fmt(p.amount)}</div>
            </div>
            <button class="person-remove" title="Remove" onclick="removePerson('${p.id}')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        </div>
    `).join('');
}

// ---- Live Summary ----
function updateLiveSummary() {
    const count = state.people.length;
    const total = state.people.reduce((sum, p) => sum + p.amount, 0);
    const each = count > 0 ? total / count : 0;

    dom.statTotal.textContent = fmt(total);
    dom.statPeople.textContent = count;
    dom.statEach.textContent = fmt(each);

    if (count < 2) {
        dom.settlementsSection.style.display = 'none';
        dom.breakdownSection.style.display = 'none';
        return;
    }

    dom.settlementsSection.style.display = '';
    dom.breakdownSection.style.display = '';

    const breakdown = state.people.map(p => ({
        name: p.name, paid: p.amount, share: each, diff: p.amount - each,
    }));

    dom.breakdownList.innerHTML = breakdown.map((b, i) => {
        let badgeClass, badgeText;
        if (Math.abs(b.diff) < 1) { badgeClass = 'exact'; badgeText = 'Settled'; }
        else if (b.diff > 0) { badgeClass = 'overpaid'; badgeText = `Gets back ${fmt(b.diff)}`; }
        else { badgeClass = 'underpaid'; badgeText = `Owes ${fmt(Math.abs(b.diff))}`; }
        return `
            <div class="breakdown-item">
                <div class="person-avatar" style="background:${getColor(i)};width:32px;height:32px;font-size:0.75rem;">${getInitials(b.name)}</div>
                <div class="breakdown-info">
                    <div class="breakdown-name">${escapeHtml(b.name)}</div>
                    <div class="breakdown-detail">Paid ${fmt(b.paid)} · Share ${fmt(b.share)}</div>
                </div>
                <span class="breakdown-badge ${badgeClass}">${badgeText}</span>
            </div>
        `;
    }).join('');

    const settlements = computeSettlements(breakdown);
    if (settlements.length === 0) {
        dom.settlementsList.innerHTML = '<p style="color:var(--accent-success);text-align:center;padding:12px;font-weight:600;">✓ Everyone paid their fair share!</p>';
    } else {
        dom.settlementsList.innerHTML = settlements.map((s, i) => `
            <div class="settlement-item">
                <div class="settlement-flow">
                    <div class="settlement-person">
                        <div class="person-avatar" style="background:${getColor(i)};width:32px;height:32px;font-size:0.72rem;">${getInitials(s.from)}</div>
                        <span class="settlement-person-name">${escapeHtml(s.from)}</span>
                    </div>
                    <div class="settlement-arrow">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                    </div>
                    <div class="settlement-person">
                        <div class="person-avatar" style="background:${getColor(i + 5)};width:32px;height:32px;font-size:0.72rem;">${getInitials(s.to)}</div>
                        <span class="settlement-person-name">${escapeHtml(s.to)}</span>
                    </div>
                </div>
                <div class="settlement-amount">${fmt(s.amount)}</div>
            </div>
        `).join('');
    }
}

function computeSettlements(breakdown) {
    const creditors = breakdown.filter(b => b.diff > 1).map(b => ({ name: b.name, amount: b.diff }));
    const debtors = breakdown.filter(b => b.diff < -1).map(b => ({ name: b.name, amount: Math.abs(b.diff) }));
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);
    const transactions = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
        const amt = Math.min(debtors[i].amount, creditors[j].amount);
        if (amt > 1) transactions.push({ from: debtors[i].name, to: creditors[j].name, amount: amt });
        debtors[i].amount -= amt;
        creditors[j].amount -= amt;
        if (debtors[i].amount < 1) i++;
        if (creditors[j].amount < 1) j++;
    }
    return transactions;
}

// ---- Save Expense (to MongoDB via API) ----
async function saveExpense() {
    const title = dom.expenseTitle.value.trim();
    if (!title) { showToast('Enter a title', 'error'); return; }
    if (state.people.length < 2) { showToast('Add at least 2 people', 'error'); return; }

    const total = state.people.reduce((s, p) => s + p.amount, 0);
    if (total <= 0) { showToast('Total must be greater than 0', 'error'); return; }

    dom.saveBtn.disabled = true;
    try {
        const res = await fetch('/api/expenses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title,
                date: dom.expenseDate.value,
                people: state.people.map(p => ({ name: p.name, amount: p.amount })),
            }),
        });
        if (!res.ok) {
            const err = await res.json();
            showToast(err.error || 'Failed to save', 'error');
            return;
        }
        await loadExpenses();
        showToast('Expense saved!', 'success');
        resetForm();

        // Switch to history
        $$('.tab-btn').forEach(b => b.classList.remove('active'));
        $('#tabHistory').classList.add('active');
        $$('.tab-panel').forEach(p => p.classList.remove('active'));
        $('#panelHistory').classList.add('active');
    } catch (e) {
        showToast('Connection error', 'error');
    } finally {
        dom.saveBtn.disabled = false;
    }
}

function resetForm() {
    dom.expenseTitle.value = '';
    dom.expenseDate.value = new Date().toISOString().split('T')[0];
    dom.personNameInput.value = '';
    dom.personAmountInput.value = '';
    state.people = [];
    renderPeopleList();
    updateLiveSummary();
}

// ---- History ----
function renderHistory() {
    if (state.expenses.length === 0) {
        dom.historyList.innerHTML = '';
        dom.historyList.appendChild(dom.emptyHistory);
        dom.emptyHistory.style.display = '';
        return;
    }
    dom.emptyHistory.style.display = 'none';
    dom.historyList.innerHTML = state.expenses.map(exp => {
        const d = new Date(exp.date);
        const dateStr = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        const perPerson = exp.per_person || (exp.total / exp.people.length);
        return `
            <div class="history-item" onclick="openModal('${exp._id}')">
                <div class="history-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                </div>
                <div class="history-info">
                    <div class="history-title">${escapeHtml(exp.title)}</div>
                    <div class="history-meta">${dateStr} · ${exp.people.length} people</div>
                </div>
                <div>
                    <div class="history-amount">${fmt(exp.total)}</div>
                    <div class="history-sub">${fmt(perPerson)}/person</div>
                </div>
            </div>
        `;
    }).join('');
}

// ---- Modal ----
function openModal(id) {
    const exp = state.expenses.find(e => e._id === id);
    if (!exp) return;
    state.currentModalId = id;
    dom.modalTitle.textContent = exp.title;

    const d = new Date(exp.date);
    const dateStr = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    const each = exp.per_person || (exp.total / exp.people.length);

    const breakdown = exp.people.map(p => ({
        name: p.name, paid: p.amount, share: each, diff: p.amount - each,
    }));
    const settlements = computeSettlements(breakdown);

    dom.modalBody.innerHTML = `
        <div style="display:flex;gap:20px;margin-bottom:16px;">
            <div><div style="color:var(--text-muted);font-size:0.78rem;">Date</div><div style="font-weight:600;">${dateStr}</div></div>
            <div><div style="color:var(--text-muted);font-size:0.78rem;">Total</div><div style="font-weight:700;color:var(--accent-secondary);">${fmt(exp.total)}</div></div>
            <div><div style="color:var(--text-muted);font-size:0.78rem;">Per Person</div><div style="font-weight:700;color:var(--accent-secondary);">${fmt(each)}</div></div>
        </div>
        <div style="font-weight:700;margin-bottom:8px;">Contributions</div>
        ${exp.people.map((p, i) => {
            const diff = p.amount - each;
            let badge;
            if (Math.abs(diff) < 1) badge = '<span class="breakdown-badge exact">Exact</span>';
            else if (diff > 0) badge = `<span class="breakdown-badge overpaid">+${fmt(diff)}</span>`;
            else badge = `<span class="breakdown-badge underpaid">${fmt(diff)}</span>`;
            return `
                <div class="modal-contrib-item">
                    <div class="person-avatar" style="background:${getColor(i)};width:30px;height:30px;font-size:0.7rem;">${getInitials(p.name)}</div>
                    <span class="modal-contrib-name">${escapeHtml(p.name)}</span>
                    <span class="modal-contrib-amount">${fmt(p.amount)}</span>
                    ${badge}
                </div>`;
        }).join('')}
        ${settlements.length > 0 ? `
            <div style="font-weight:700;margin:16px 0 8px;">Settlements Needed</div>
            ${settlements.map(s => `
                <div style="padding:8px 0;color:var(--accent-warning);font-weight:500;font-size:0.9rem;">
                    ${escapeHtml(s.from)} → ${escapeHtml(s.to)}: <strong>${fmt(s.amount)}</strong>
                </div>
            `).join('')}
        ` : '<div style="margin-top:12px;color:var(--accent-success);font-weight:600;">✓ Everyone paid equally!</div>'}
    `;
    dom.modal.classList.add('open');
}

function closeModal() { dom.modal.classList.remove('open'); state.currentModalId = null; }

async function deleteFromModal() {
    if (!state.currentModalId) return;
    if (!confirm('Delete this expense?')) return;
    try {
        const res = await fetch(`/api/expenses/${state.currentModalId}`, { method: 'DELETE' });
        if (res.ok) {
            closeModal();
            await loadExpenses();
            showToast('Expense deleted', 'info');
        }
    } catch (e) {
        showToast('Failed to delete', 'error');
    }
}

// ---- Toast ----
function showToast(msg, type = 'info') {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    dom.toastContainer.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2800);
}

// ---- Start ----
init();
