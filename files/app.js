/* ===== STATE ===== */
let transactions = JSON.parse(localStorage.getItem('spendly_tx') || '[]');
let currentType   = 'expense';
let editingId     = null;
let pendingDeleteId = null;
let activeFilter  = 'all';

const CATEGORY_ICONS = {
  food:          '🍜',
  travel:        '✈️',
  shopping:      '🛍️',
  health:        '💊',
  entertainment: '🎬',
  salary:        '💼',
  other:         '📦',
};

/* ===== INIT ===== */
document.addEventListener('DOMContentLoaded', () => {
  // Set today's date as default
  document.getElementById('tx-date').valueAsDate = new Date();
  render();
});

/* ===== TYPE TOGGLE ===== */
function setType(type) {
  currentType = type;
  document.getElementById('btn-expense').classList.toggle('active', type === 'expense');
  document.getElementById('btn-income').classList.toggle('active', type === 'income');
}

/* ===== FILTER ===== */
function setFilter(cat, el) {
  activeFilter = cat;
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderList();
}

/* ===== SUBMIT ===== */
function submitTransaction() {
  const desc     = document.getElementById('tx-desc').value.trim();
  const amount   = parseFloat(document.getElementById('tx-amount').value);
  const category = document.getElementById('tx-category').value;
  const date     = document.getElementById('tx-date').value;

  if (!desc)           { showToast('⚠️ Please add a description.'); return; }
  if (!amount || amount <= 0) { showToast('⚠️ Enter a valid amount.'); return; }
  if (!date)           { showToast('⚠️ Pick a date.'); return; }

  if (editingId) {
    // UPDATE
    const idx = transactions.findIndex(t => t.id === editingId);
    if (idx > -1) {
      transactions[idx] = { ...transactions[idx], desc, amount, type: currentType, category, date };
      showToast('✏️ Transaction updated!');
    }
    cancelEdit();
  } else {
    // CREATE
    const tx = {
      id: Date.now().toString(),
      desc, amount, type: currentType, category, date,
      createdAt: Date.now(),
    };
    transactions.unshift(tx);
    showToast(currentType === 'income' ? '💰 Income added!' : '💸 Expense added!');
    resetForm();
  }

  save();
  render();
}

/* ===== EDIT ===== */
function editTx(id) {
  const tx = transactions.find(t => t.id === id);
  if (!tx) return;

  editingId = id;
  document.getElementById('tx-desc').value       = tx.desc;
  document.getElementById('tx-amount').value     = tx.amount;
  document.getElementById('tx-category').value   = tx.category;
  document.getElementById('tx-date').value       = tx.date;
  setType(tx.type);

  document.getElementById('form-title').textContent  = 'Edit Transaction';
  document.getElementById('submit-btn').textContent  = 'Save Changes';
  document.getElementById('cancel-btn').style.display = '';

  document.querySelector('.form-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelEdit() {
  editingId = null;
  resetForm();
  document.getElementById('form-title').textContent  = 'Add Transaction';
  document.getElementById('submit-btn').textContent  = 'Add Transaction';
  document.getElementById('cancel-btn').style.display = 'none';
}

/* ===== DELETE ===== */
function deleteTx(id) {
  pendingDeleteId = id;
  document.getElementById('modal-overlay').classList.add('open');
}

function confirmDelete() {
  if (!pendingDeleteId) return;
  const item = document.querySelector(`[data-id="${pendingDeleteId}"]`);
  if (item) {
    item.classList.add('removing');
    setTimeout(() => {
      transactions = transactions.filter(t => t.id !== pendingDeleteId);
      pendingDeleteId = null;
      save();
      render();
    }, 300);
  } else {
    transactions = transactions.filter(t => t.id !== pendingDeleteId);
    pendingDeleteId = null;
    save();
    render();
  }
  closeModal();
  showToast('🗑️ Transaction deleted.');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
}

// Close modal on overlay click
document.getElementById('modal-overlay').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

/* ===== RENDER ===== */
function render() {
  renderSummary();
  renderList();
}

function renderSummary() {
  const income  = transactions.filter(t => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const expense = transactions.filter(t => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const balance = income - expense;

  animateNumber('balance',       balance,  true);
  animateNumber('total-income',  income,   false);
  animateNumber('total-expense', expense,  false);
}

function animateNumber(id, target, signed) {
  const el = document.getElementById(id);
  const start = parseFloat(el.dataset.val || '0');
  el.dataset.val = target;
  const diff = target - start;
  const steps = 20;
  let step = 0;
  const timer = setInterval(() => {
    step++;
    const val = start + diff * easeOut(step / steps);
    el.textContent = fmt(val);
    if (step >= steps) { el.textContent = fmt(target); clearInterval(timer); }
  }, 18);
}

function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

function fmt(n) {
  return '₹' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderList() {
  const container = document.getElementById('tx-list');
  const emptyState = document.getElementById('empty-state');

  const filtered = activeFilter === 'all'
    ? transactions
    : transactions.filter(t => t.category === activeFilter);

  if (filtered.length === 0) {
    container.innerHTML = '';
    container.appendChild(emptyState);
    emptyState.style.display = '';
    return;
  }

  emptyState.style.display = 'none';

  // Group by date
  const groups = {};
  filtered.forEach(tx => {
    const label = formatDateLabel(tx.date);
    if (!groups[label]) groups[label] = [];
    groups[label].push(tx);
  });

  let html = '';
  Object.entries(groups).forEach(([label, txs]) => {
    html += `<div class="date-group-label">${label}</div>`;
    txs.forEach((tx, i) => {
      const icon = CATEGORY_ICONS[tx.category] || '📦';
      const sign = tx.type === 'income' ? '+' : '-';
      const amountStr = sign + '₹' + tx.amount.toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2});
      html += `
        <div class="tx-item" data-id="${tx.id}" style="animation-delay:${i * 0.04}s">
          <div class="tx-icon ${tx.category}">${icon}</div>
          <div class="tx-body">
            <div class="tx-desc">${escapeHtml(tx.desc)}</div>
            <div class="tx-meta">${tx.category} · ${formatDate(tx.date)}</div>
          </div>
          <div class="tx-right">
            <span class="tx-amount ${tx.type}">${amountStr}</span>
            <div class="tx-actions">
              <button class="action-btn edit" onclick="editTx('${tx.id}')" title="Edit">✎</button>
              <button class="action-btn delete" onclick="deleteTx('${tx.id}')" title="Delete">✕</button>
            </div>
          </div>
        </div>`;
    });
  });

  container.innerHTML = html;
  container.prepend(emptyState);
}

/* ===== HELPERS ===== */
function resetForm() {
  document.getElementById('tx-desc').value   = '';
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-date').valueAsDate = new Date();
  document.getElementById('tx-category').value = 'food';
  setType('expense');
}

function save() {
  localStorage.setItem('spendly_tx', JSON.stringify(transactions));
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${parseInt(day)} ${months[parseInt(m)-1]} ${y}`;
}

function formatDateLabel(d) {
  if (!d) return 'Unknown';
  const today = new Date(); today.setHours(0,0,0,0);
  const date  = new Date(d); date.setHours(0,0,0,0);
  const diff  = Math.round((today - date) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return formatDate(d);
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2800);
}

/* ===== INJECT DATE GROUP LABEL STYLES ===== */
const style = document.createElement('style');
style.textContent = `
  .date-group-label {
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--muted);
    padding: 10px 4px 4px;
    font-family: var(--font-head);
  }
  .date-group-label:first-child { padding-top: 0; }
`;
document.head.appendChild(style);
