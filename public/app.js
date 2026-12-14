let authToken = localStorage.getItem('bt_token') || null;
let currentUser = JSON.parse(localStorage.getItem('bt_user') || 'null');
let appData = { transactions: [], limits: [], goals: [], badges: [] };
let pieChartInstance = null;
// Sayfa açıldığında varsayılan tarihleri ayarla ve oturumu kontrol et
window.addEventListener('DOMContentLoaded', () => {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');

  document.getElementById('tx-date').value = `${yyyy}-${mm}-${dd}`;
  document.getElementById('filter-month').value = `${yyyy}-${mm}`;

  if (authToken && currentUser) {
    showApp();
    loadData();
  }
});

// ================= YARDIMCI FONKSİYONLAR =================

let currentCurrency = localStorage.getItem('bt_currency') || '₺';
let isPrivacyMode = localStorage.getItem('bt_privacy') === 'true';

function formatMoney(num) {
  if (isPrivacyMode) {
    return `**** ${currentCurrency}`;
  }
  return Number(num).toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ` ${currentCurrency}`;
}

function showMessage(elementId, text) {
  const el = document.getElementById(elementId);
  el.textContent = text;
  el.classList.remove('hidden');
}

function hideMessage(elementId) {
  document.getElementById(elementId).classList.add('hidden');
}

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) headers['authorization'] = authToken;

  const res = await fetch(url, { ...options, headers });
  const data = await res.json();

  if (res.status === 401 && url !== '/api/login') {
    forceLogout();
    throw new Error('Oturum süresi doldu, lütfen tekrar giriş yapın.');
  }
  if (!res.ok) {
    throw new Error(data.error || 'Bir hata oluştu.');
  }
  return data;
}

// ================= GİRİŞ / KAYIT / ÇIKIŞ =================

function switchAuthTab(tab) {
  hideMessage('auth-error');
  hideMessage('auth-success');
  const isLogin = tab === 'login';

  document.getElementById('tab-login').classList.toggle('active', isLogin);
  document.getElementById('tab-register').classList.toggle('active', !isLogin);
  document.getElementById('login-form').classList.toggle('hidden', !isLogin);
  document.getElementById('register-form').classList.toggle('hidden', isLogin);
}

async function handleRegister(e) {
  e.preventDefault();
  hideMessage('auth-error');
  hideMessage('auth-success');

  const name = document.getElementById('reg-name').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;

  try {
    const res = await apiFetch('/api/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password })
    });
    document.getElementById('register-form').reset();
    switchAuthTab('login');
    showMessage('auth-success', res.message);
  } catch (err) {
    showMessage('auth-error', err.message);
  }
}

async function handleLogin(e) {
  e.preventDefault();
  hideMessage('auth-error');
  hideMessage('auth-success');

  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  try {
    const res = await apiFetch('/api/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    authToken = res.token;
    currentUser = res.user;
    localStorage.setItem('bt_token', authToken);
    localStorage.setItem('bt_user', JSON.stringify(currentUser));
    document.getElementById('login-form').reset();
    showApp();
    await loadData();
  } catch (err) {
    showMessage('auth-error', err.message);
  }
}

async function handleLogout() {
  try {
    await apiFetch('/api/logout', { method: 'POST' });
  } catch (_) {}
  forceLogout();
}

function forceLogout() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('bt_token');
  localStorage.removeItem('bt_user');
  document.getElementById('app-section').classList.add('hidden');
  document.getElementById('auth-section').classList.remove('hidden');
}

function showApp() {
  document.getElementById('auth-section').classList.add('hidden');
  document.getElementById('app-section').classList.remove('hidden');
  document.getElementById('user-greeting').textContent = `Hoş geldin, ${currentUser.name}`;
}

// ================= VERİ YÜKLEME VE EKRAN GÜNCELLEME =================

async function loadData() {
  try {
    appData = await apiFetch('/api/data');
    renderDashboard();
  } catch (err) {
    console.error(err.message);
  }
}

function renderDashboard() {
  const selectedMonth = document.getElementById('filter-month').value;
  const selectedCategory = document.getElementById('filter-category').value;
  const searchQuery = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();

  // Seçilen aya göre işlemler (özet, limit ve grafik için)
  const monthTx = appData.transactions.filter(tx => {
    return !selectedMonth || tx.date.startsWith(selectedMonth);
  });

  // Tablo için ay, kategori ve arama filtresi
  const tableTx = monthTx.filter(tx => {
    const matchCategory = selectedCategory === 'ALL' || tx.category === selectedCategory;
    const matchSearch = !searchQuery ||
      (tx.description || '').toLowerCase().includes(searchQuery) ||
      tx.category.toLowerCase().includes(searchQuery);
    return matchCategory && matchSearch;
  });

  window.currentTableTx = tableTx;

  renderSummary(monthTx);
  renderTransactionsTable(tableTx);
  renderLimitsAndAlerts(monthTx);
  renderCategoryChart(monthTx);
  renderGoals();
  renderBadges();
  renderSmartAnalytics(monthTx);
  renderMonthlyBarChart();
  render503020(monthTx);
}

function renderSummary(transactions) {
  let income = 0;
  let expense = 0;

  transactions.forEach(tx => {
    if (tx.type === 'gelir') income += tx.amount;
    else expense += tx.amount;
  });

  document.getElementById('total-income').textContent = formatMoney(income);
  document.getElementById('total-expense').textContent = formatMoney(expense);
  document.getElementById('total-balance').textContent = formatMoney(income - expense);
}

function renderTransactionsTable(transactions) {
  const tbody = document.getElementById('tx-list');
  if (transactions.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#6b7280;">Bu filtreye uygun kayıt bulunamadı.</td></tr>';
    return;
  }

  tbody.innerHTML = transactions.map(tx => `
    <tr>
      <td>${tx.date}</td>
      <td><span class="tag ${tx.type}">${tx.type === 'gelir' ? 'Gelir' : 'Gider'}</span></td>
      <td>${tx.category}</td>
      <td>${tx.description || '-'}</td>
      <td style="font-weight:600;color:${tx.type === 'gelir' ? '#16a34a' : '#dc2626'}">
        ${tx.type === 'gelir' ? '+' : '-'}${formatMoney(tx.amount)}
      </td>
      <td>
        <button class="btn secondary small" onclick="editTransaction('${tx.id}')">Düzenle</button>
        <button class="btn danger small" onclick="deleteTransaction('${tx.id}')">Sil</button>
      </td>
    </tr>
  `).join('');
}

function renderLimitsAndAlerts(monthTx) {
  const alertsEl = document.getElementById('limit-alerts');
  const listEl = document.getElementById('limits-list');

  // Kategori bazlı aylık gider toplamları
  const expenseByCat = {};
  monthTx.filter(t => t.type === 'gider').forEach(t => {
    expenseByCat[t.category] = (expenseByCat[t.category] || 0) + t.amount;
  });

  if (appData.limits.length === 0) {
    alertsEl.innerHTML = '';
    listEl.innerHTML = '<p style="color:#6b7280;font-size:0.9rem;">Henüz bütçe limiti belirlenmedi.</p>';
    return;
  }

  let alertsHtml = '';
  let listHtml = '';

  appData.limits.forEach(limit => {
    const spent = expenseByCat[limit.category] || 0;
    const percent = Math.round((spent / limit.amount) * 100);
    const barWidth = Math.min(percent, 100);
    let fillClass = '';

    if (spent > limit.amount) {
      fillClass = 'danger';
      const exceeded = spent - limit.amount;
      alertsHtml += `<div class="alert error"><strong>Limit Aşıldı (${limit.category}):</strong> Bütçe limitinizi <strong>${formatMoney(exceeded)}</strong> aştınız!</div>`;
    } else if (percent >= 80) {
      fillClass = 'warn';
      alertsHtml += `<div class="alert warning"><strong>Limit Uyarısı (${limit.category}):</strong> Bütçe limitinizin %${percent}'ine ulaştınız.</div>`;
    }

    listHtml += `
      <div>
        <div class="progress-item-header">
          <span>${limit.category}</span>
          <span>${formatMoney(spent)} / ${formatMoney(limit.amount)} (%${percent})</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill ${fillClass}" style="width:${barWidth}%"></div>
        </div>
      </div>
    `;
  });

  alertsEl.innerHTML = alertsHtml;
  listEl.innerHTML = listHtml;
}

function renderCategoryChart(monthTx) {
  const chartEl = document.getElementById('category-chart');
  const canvas = document.getElementById('expense-pie-chart');
  const expenses = monthTx.filter(t => t.type === 'gider');
  const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);

  if (pieChartInstance) {
    pieChartInstance.destroy();
    pieChartInstance = null;
  }

  if (totalExpense === 0) {
    canvas.classList.add('hidden');
    chartEl.innerHTML = '<p style="color:#6b7280;font-size:0.9rem;">Seçili dönem için gider kaydı bulunmuyor.</p>';
    return;
  }

  canvas.classList.remove('hidden');

  const byCategory = {};
  expenses.forEach(t => {
    byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
  });

  const sorted = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const labels = sorted.map(([cat]) => cat);
  const values = sorted.map(([, amount]) => amount);
  const colors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];

  pieChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: colors.slice(0, labels.length),
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });

  chartEl.innerHTML = sorted.map(([cat, amount]) => {
    const percent = ((amount / totalExpense) * 100).toFixed(1);
    return `
      <div>
        <div class="progress-item-header">
          <span>${cat}</span>
          <span>${formatMoney(amount)} (%${percent})</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" style="width:${percent}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderGoals() {
  const listEl = document.getElementById('goals-list');
  if (appData.goals.length === 0) {
    listEl.innerHTML = '<p style="color:#6b7280;font-size:0.9rem;">Henüz tasarruf hedefi eklenmedi.</p>';
    return;
  }

  listEl.innerHTML = appData.goals.map(goal => {
    const percent = Math.min(Math.round((goal.savedAmount / goal.targetAmount) * 100), 100);
    const done = goal.savedAmount >= goal.targetAmount;
    return `
      <div>
        <div class="progress-item-header">
          <span>${goal.title} ${done ? '🏆' : ''}</span>
          <span>${formatMoney(goal.savedAmount)} / ${formatMoney(goal.targetAmount)} (%${percent})</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill ${done ? 'success' : ''}" style="width:${percent}%"></div>
        </div>
        <div class="goal-actions">
          <input type="number" id="goal-add-${goal.id}" step="0.01" min="0.01" placeholder="Birikim ekle (₺)" style="max-width:160px;padding:6px;">
          <button class="btn primary small" onclick="addToGoal('${goal.id}')">Ekle</button>
          <button class="btn danger small" onclick="deleteGoal('${goal.id}')">Sil</button>
        </div>
      </div>
    `;
  }).join('');
}

function renderBadges() {
  const listEl = document.getElementById('badges-list');
  if (appData.badges.length === 0) {
    listEl.innerHTML = '<p style="color:#6b7280;font-size:0.9rem;">İlk işleminizi ekleyerek rozet kazanmaya başlayın!</p>';
    return;
  }

  listEl.innerHTML = appData.badges.map(b => `
    <div class="badge-card">
      <strong>🏅 ${b.title}</strong>
      <small>${b.desc}</small>
    </div>
  `).join('');
}

// ================= FORM İŞLEMLERİ (CRUD) =================

async function handleTransactionSubmit(e) {
  e.preventDefault();
  hideMessage('tx-error');

  const id = document.getElementById('tx-id').value;
  const payload = {
    type: document.getElementById('tx-type').value,
    amount: document.getElementById('tx-amount').value,
    category: document.getElementById('tx-category').value,
    date: document.getElementById('tx-date').value,
    description: document.getElementById('tx-desc').value
  };

  try {
    if (id) {
      await apiFetch(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/transactions', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetTxForm();
    await loadData();
  } catch (err) {
    showMessage('tx-error', err.message);
  }
}

function editTransaction(id) {
  const tx = appData.transactions.find(t => t.id === id);
  if (!tx) return;

  document.getElementById('tx-id').value = tx.id;
  document.getElementById('tx-type').value = tx.type;
  document.getElementById('tx-amount').value = tx.amount;
  document.getElementById('tx-category').value = tx.category;
  document.getElementById('tx-date').value = tx.date;
  document.getElementById('tx-desc').value = tx.description;

  document.getElementById('tx-form-title').textContent = 'İşlemi Düzenle';
  document.getElementById('tx-submit-btn').textContent = 'Güncelle';
  document.getElementById('tx-cancel-btn').classList.remove('hidden');
}

function resetTxForm() {
  document.getElementById('tx-id').value = '';
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-desc').value = '';
  document.getElementById('tx-form-title').textContent = 'Yeni İşlem Ekle';
  document.getElementById('tx-submit-btn').textContent = 'Kaydet';
  document.getElementById('tx-cancel-btn').classList.add('hidden');
  hideMessage('tx-error');
}

async function deleteTransaction(id) {
  if (!confirm('Bu işlemi silmek istediğinize emin misiniz?')) return;
  try {
    await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
    await loadData();
  } catch (err) {
    alert(err.message);
  }
}

async function handleLimitSubmit(e) {
  e.preventDefault();
  const category = document.getElementById('limit-category').value;
  const amount = document.getElementById('limit-amount').value;

  try {
    await apiFetch('/api/limits', {
      method: 'POST',
      body: JSON.stringify({ category, amount })
    });
    document.getElementById('limit-amount').value = '';
    await loadData();
  } catch (err) {
    alert(err.message);
  }
}

async function handleGoalSubmit(e) {
  e.preventDefault();
  const title = document.getElementById('goal-title').value;
  const targetAmount = document.getElementById('goal-target').value;

  try {
    await apiFetch('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ title, targetAmount })
    });
    document.getElementById('goal-title').value = '';
    document.getElementById('goal-target').value = '';
    await loadData();
  } catch (err) {
    alert(err.message);
  }
}

async function addToGoal(id) {
  const input = document.getElementById(`goal-add-${id}`);
  const amount = input.value;
  if (!amount) return;

  try {
    await apiFetch(`/api/goals/${id}/add`, {
      method: 'POST',
      body: JSON.stringify({ amount })
    });
    await loadData();
  } catch (err) {
    alert(err.message);
  }
}

async function deleteGoal(id) {
  if (!confirm('Bu tasarruf hedefini silmek istediğinize emin misiniz?')) return;
  try {
    await apiFetch(`/api/goals/${id}`, { method: 'DELETE' });
    await loadData();
  } catch (err) {
    alert(err.message);
  }
  }
  function exportCSV() {
  const list = window.currentTableTx || [];
  if (list.length === 0) {
    alert('Dışa aktarılacak işlem bulunamadı.');
    return;
  }

  const headers = ['Tarih', 'Tür', 'Kategori', 'Açıklama', 'Tutar (TL)'];
  const rows = list.map(tx => [
    tx.date,
    tx.type === 'gelir' ? 'Gelir' : 'Gider',
    tx.category,
    `"${(tx.description || '').replace(/"/g, '""')}"`,
    String(tx.amount).replace('.', ',')
  ]);

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  const month = document.getElementById('filter-month').value || 'tum-islemler';
  a.href = url;
  a.download = `butce-raporu-${month}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 100);
}
// ================= KARANLIK MOD =================

function applyTheme(isDark) {
  document.body.classList.toggle('dark', isDark);
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.textContent = isDark ? '☀️ Aydınlık Mod' : '🌙 Karanlık Mod';
  }
}

function toggleTheme() {
  const isDark = !document.body.classList.contains('dark');
  localStorage.setItem('bt_theme', isDark ? 'dark' : 'light');
  applyTheme(isDark);
}

// Sayfa açıldığında kayıtlı temayı uygula
if (localStorage.getItem('bt_theme') === 'dark') {
  applyTheme(true);
}
// ================= ÇOKLU DİL DESTEĞİ (TR / EN) =================

let currentLang = localStorage.getItem('bt_lang') || 'tr';

const translations = {
  tr: {
    greeting: 'Hoş geldin',
    logout: 'Çıkış Yap',
    dark: '🌙 Karanlık Mod',
    light: '☀️ Aydınlık Mod',
    income: 'Toplam Gelir',
    expense: 'Toplam Gider',
    balance: 'Kalan Bakiye',
    addTx: 'Yeni İşlem Ekle',
    save: 'Kaydet',
    cancel: 'İptal',
    exportCsv: 'Excel (CSV) İndir',
    searchPlaceholder: 'Açıklama ara...',
    allCategories: 'Tüm Kategoriler',
    cards: [
      'Yeni İşlem Ekle',
      'İşlem Geçmişi',
      'Kategori Bütçe Limitleri',
      'Kategori Bazlı Harcama Dağılımı',
      'Tasarruf Hedefleri',
      'Kazanılan Rozetler'
    ],
    tableHeaders: ['Tarih', 'Tür', 'Kategori', 'Açıklama', 'Tutar', 'İşlem'],
    txLabels: ['İşlem Türü', 'Tutar', 'Kategori', 'Tarih', 'Açıklama (İsteğe bağlı)']
  },
  en: {
    greeting: 'Welcome',
    logout: 'Logout',
    dark: '🌙 Dark Mode',
    light: '☀️ Light Mode',
    income: 'Total Income',
    expense: 'Total Expense',
    balance: 'Remaining Balance',
    addTx: 'Add New Transaction',
    save: 'Save',
    cancel: 'Cancel',
    exportCsv: 'Export CSV',
    searchPlaceholder: 'Search description...',
    allCategories: 'All Categories',
    cards: [
      'Add New Transaction',
      'Transaction History',
      'Category Budget Limits',
      'Spending by Category',
      'Savings Goals',
      'Earned Badges'
    ],
    tableHeaders: ['Date', 'Type', 'Category', 'Description', 'Amount', 'Action'],
    txLabels: ['Transaction Type', 'Amount', 'Category', 'Date', 'Description (Optional)']
  }
};

function applyLanguage() {
  const t = translations[currentLang];

  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) langBtn.textContent = currentLang === 'tr' ? '🌐 EN' : '🌐 TR';

  if (currentUser) {
    document.getElementById('user-greeting').textContent = `${t.greeting}, ${currentUser.name}`;
  }

  const isDark = document.body.classList.contains('dark');
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.textContent = isDark ? t.light : t.dark;

  const logoutBtn = document.querySelector('button[onclick="handleLogout()"]');
  if (logoutBtn) logoutBtn.textContent = t.logout;

  const csvBtn = document.querySelector('button[onclick="exportCSV()"]');
  if (csvBtn) csvBtn.textContent = t.exportCsv;

  const searchInput = document.getElementById('filter-search');
  if (searchInput) searchInput.placeholder = t.searchPlaceholder;

  const allCatOpt = document.querySelector('#filter-category option[value="ALL"]');
  if (allCatOpt) allCatOpt.textContent = t.allCategories;

  const incSpan = document.querySelector('.summary-card.income span');
  const expSpan = document.querySelector('.summary-card.expense span');
  const balSpan = document.querySelector('.summary-card.balance span');
  if (incSpan) incSpan.textContent = t.income;
  if (expSpan) expSpan.textContent = t.expense;
  if (balSpan) balSpan.textContent = t.balance;

  document.querySelectorAll('.card h3').forEach((el, i) => {
    if (t.cards[i]) el.textContent = t.cards[i];
  });

  document.querySelectorAll('table thead th').forEach((el, i) => {
    if (t.tableHeaders[i]) el.textContent = t.tableHeaders[i];
  });

  document.querySelectorAll('#tx-form label').forEach((el, i) => {
    if (t.txLabels[i]) el.textContent = t.txLabels[i];
  });

  const submitBtn = document.getElementById('tx-submit-btn');
  if (submitBtn && !document.getElementById('tx-id').value) submitBtn.textContent = t.save;

  const cancelBtn = document.getElementById('tx-cancel-btn');
  if (cancelBtn) cancelBtn.textContent = t.cancel;
}

function toggleLanguage() {
  currentLang = currentLang === 'tr' ? 'en' : 'tr';
  localStorage.setItem('bt_lang', currentLang);
  applyLanguage();
}

window.addEventListener('DOMContentLoaded', () => {
  applyLanguage();
});
// ================= PARA BİRİMİ VE GİZLİLİK MODU =================

function changeCurrency(symbol) {
  currentCurrency = symbol;
  localStorage.setItem('bt_currency', symbol);
  renderDashboard();
}

function togglePrivacy() {
  isPrivacyMode = !isPrivacyMode;
  localStorage.setItem('bt_privacy', isPrivacyMode);
  updatePrivacyButton();
  renderDashboard();
}

function updatePrivacyButton() {
  const btn = document.getElementById('privacy-toggle');
  if (btn) btn.textContent = isPrivacyMode ? '🙈' : '👁️';
}

window.addEventListener('DOMContentLoaded', () => {
  const sel = document.getElementById('currency-select');
  if (sel) sel.value = currentCurrency;
  updatePrivacyButton();
});
// ================= AKILLI ANALİZ, SAĞLIK SKORU VE 6 AYLIK GRAFİK =================

let barChartInstance = null;

function renderSmartAnalytics(monthTx) {
  const scoreBox = document.getElementById('health-score-box');
  const insightsEl = document.getElementById('smart-insights');
  if (!scoreBox || !insightsEl) return;

  let income = 0;
  let expense = 0;
  const expByCat = {};

  monthTx.forEach(t => {
    if (t.type === 'gelir') income += t.amount;
    else {
      expense += t.amount;
      expByCat[t.category] = (expByCat[t.category] || 0) + t.amount;
    }
  });

  if (income === 0 && expense === 0) {
    scoreBox.innerHTML = '<p style="color:#6b7280;font-size:0.9rem;">Analiz için bu aya ait işlem ekleyin.</p>';
    insightsEl.innerHTML = '';
    return;
  }

  // 1. Finansal Sağlık Skoru (0 - 100)
  const savingsRate = income > 0 ? ((income - expense) / income) * 100 : -100;
  let score = 50;
  if (income > 0) {
    if (savingsRate >= 30) score = 95;
    else if (savingsRate >= 20) score = 85;
    else if (savingsRate >= 10) score = 70;
    else if (savingsRate >= 0) score = 55;
    else score = 25;
  } else {
    score = 20;
  }

  // Limit aşımı varsa puan düşür
  appData.limits.forEach(l => {
    if ((expByCat[l.category] || 0) > l.amount) score -= 10;
  });
  score = Math.max(0, Math.min(100, Math.round(score)));

  const scoreColor = score >= 75 ? '#16a34a' : score >= 50 ? '#f59e0b' : '#dc2626';
  const scoreLabel = score >= 75 ? 'Harika' : score >= 50 ? 'Orta' : 'Dikkat';

  scoreBox.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
      <strong>Finansal Sağlık Skoru</strong>
      <span style="font-weight:700; color:${scoreColor}; font-size:1.1rem;">${score} / 100 (${scoreLabel})</span>
    </div>
    <div class="progress-bar">
      <div class="progress-fill" style="width:${score}%; background:${scoreColor};"></div>
    </div>
  `;

  // 2. Akıllı Özet ve Ay Sonu Tahmini
  const insights = [];
  if (income > 0) {
    const rateText = savingsRate >= 0
      ? `Bu ay gelirinin <strong>%${savingsRate.toFixed(1)}</strong>'ini tasarruf ettin.`
      : `Bu ay giderlerin gelirini <strong>${formatMoney(expense - income)}</strong> aştı.`;
    insights.push(`💡 ${rateText}`);
  }

  const topCat = Object.entries(expByCat).sort((a, b) => b[1] - a[1])[0];
  if (topCat) {
    insights.push(`📌 En yüksek harcama: <strong>${topCat[0]}</strong> (${formatMoney(topCat[1])})`);
  }

  // Ay Sonu Tahmini (Harcama Hızı)
  const today = new Date();
  const dayOfMonth = Math.max(1, today.getDate());
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const dailyAvg = expense / dayOfMonth;
  const projectedExpense = dailyAvg * daysInMonth;
  const projectedBalance = income - projectedExpense;

  insights.push(`📈 Mevcut hızla ay sonu tahmini gider: <strong>${formatMoney(projectedExpense)}</strong> (Tahmini bakiye: <strong>${formatMoney(projectedBalance)}</strong>)`);

  insightsEl.innerHTML = insights.map(i => `<div class="alert" style="margin:0; background:rgba(37,99,235,0.08); border-left:3px solid #2563eb;">${i}</div>`).join('');
}

function renderMonthlyBarChart() {
  const canvas = document.getElementById('monthly-bar-chart');
  if (!canvas) return;

  if (barChartInstance) {
    barChartInstance.destroy();
    barChartInstance = null;
  }

  // Son 6 ayı hesapla
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' });
    months.push({ key, label, income: 0, expense: 0 });
  }

  appData.transactions.forEach(t => {
    const m = months.find(x => t.date.startsWith(x.key));
    if (m) {
      if (t.type === 'gelir') m.income += t.amount;
      else m.expense += t.amount;
    }
  });

  barChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: months.map(m => m.label),
      datasets: [
        { label: 'Gelir', data: months.map(m => m.income), backgroundColor: '#16a34a', borderRadius: 6 },
        { label: 'Gider', data: months.map(m => m.expense), backgroundColor: '#dc2626', borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } }
    }
  });
}
// ================= HIZLI ŞABLONLAR VE 50/30/20 KURALI =================

async function quickAdd(type, amount, category, description) {
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  try {
    await apiFetch('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ type, amount, category, date, description })
    });
    await loadData();
  } catch (err) {
    alert(err.message);
  }
}

function render503020(monthTx) {
  const box = document.getElementById('rule-503020');
  if (!box) return;

  const needsCats = ['Gıda', 'Kira / Fatura', 'Ulaşım', 'Sağlık', 'Eğitim'];
  let income = 0;
  let needs = 0;
  let wants = 0;

  monthTx.forEach(t => {
    if (t.type === 'gelir') income += t.amount;
    else if (needsCats.includes(t.category)) needs += t.amount;
    else wants += t.amount;
  });

  if (income === 0) {
    box.innerHTML = '<small style="color:#6b7280;">50/30/20 analizi için bu aya gelir ekleyin.</small>';
    return;
  }

  const savings = Math.max(0, income - (needs + wants));
  const needsPct = Math.round((needs / income) * 100);
  const wantsPct = Math.round((wants / income) * 100);
  const savingsPct = Math.round((savings / income) * 100);

  box.innerHTML = `
    <strong style="display:block; margin-bottom:8px; font-size:0.92rem;">⚖️ 50 / 30 / 20 Bütçe Kuralı</strong>
    <div style="display:flex; flex-direction:column; gap:6px; font-size:0.85rem;">
      <div>İhtiyaçlar (Hedef %50): <strong>%${needsPct}</strong> (${formatMoney(needs)})</div>
      <div>İstekler (Hedef %30): <strong>%${wantsPct}</strong> (${formatMoney(wants)})</div>
      <div>Tasarruf (Hedef %20): <strong>%${savingsPct}</strong> (${formatMoney(savings)})</div>
    </div>
  `;
}
// ================= ÖZEL KATEGORİLER VE BORÇ / ALACAK TAKİBİ =================

let customCategories = JSON.parse(localStorage.getItem('bt_custom_cats') || '[]');
let debts = JSON.parse(localStorage.getItem('bt_debts') || '[]');

function syncCategoryDropdowns() {
  const dropdownIds = ['tx-category', 'filter-category', 'limit-category'];
  dropdownIds.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;

    // Eski özel kategorileri temizle
    select.querySelectorAll('option[data-custom="true"]').forEach(opt => opt.remove());

    // Güncel özel kategorileri ekle
    customCategories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      opt.dataset.custom = 'true';
      select.appendChild(opt);
    });
  });
}

function renderCustomCategories() {
  const list = document.getElementById('custom-categories-list');
  if (!list) return;

  if (customCategories.length === 0) {
    list.innerHTML = '<small style="color:#6b7280;">Henüz özel kategori eklenmedi.</small>';
    return;
  }

  list.innerHTML = customCategories.map(cat => `
    <span style="display:inline-flex; align-items:center; gap:6px; background:#e0e7ff; color:#1e3a8a; padding:5px 10px; border-radius:20px; font-size:0.85rem; font-weight:500;">
      ${cat}
      <button type="button" onclick="deleteCustomCategory('${cat.replace(/'/g, "\\'")}')" style="border:none; background:none; color:#dc2626; cursor:pointer; font-weight:bold;">×</button>
    </span>
  `).join('');
}

function handleCustomCategorySubmit(e) {
  e.preventDefault();
  const input = document.getElementById('custom-cat-name');
  const name = input.value.trim();
  if (!name) return;

  if (customCategories.includes(name)) {
    alert('Bu kategori zaten mevcut.');
    return;
  }

  customCategories.push(name);
  localStorage.setItem('bt_custom_cats', JSON.stringify(customCategories));
  input.value = '';
  syncCategoryDropdowns();
  renderCustomCategories();
}

function deleteCustomCategory(name) {
  customCategories = customCategories.filter(c => c !== name);
  localStorage.setItem('bt_custom_cats', JSON.stringify(customCategories));
  syncCategoryDropdowns();
  renderCustomCategories();
}

// --- Borç / Alacak ---

function renderDebts() {
  const list = document.getElementById('debts-list');
  if (!list) return;

  if (debts.length === 0) {
    list.innerHTML = '<small style="color:#6b7280;">Henüz borç veya alacak kaydı yok.</small>';
    return;
  }

  list.innerHTML = debts.map(d => {
    const isAlacak = d.type === 'alacak';
    const color = isAlacak ? '#16a34a' : '#dc2626';
    const typeLabel = isAlacak ? 'Alacak' : 'Borç';
    const statusStyle = d.paid ? 'text-decoration:line-through; opacity:0.6;' : '';

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border:1px solid #e5e7eb; border-radius:8px; ${statusStyle}">
        <div>
          <strong>${d.person}</strong>
          <span style="font-size:0.8rem; color:${color}; margin-left:6px;">(${typeLabel})</span>
          <div style="font-size:0.9rem; font-weight:600; color:${color};">${formatMoney(d.amount)}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn secondary small" onclick="toggleDebtStatus(${d.id})">
            ${d.paid ? '↩️ Geri Al' : '✅ Ödendi'}
          </button>
          <button type="button" class="btn danger small" onclick="deleteDebt(${d.id})">Sil</button>
        </div>
      </div>
    `;
  }).join('');
}

function handleDebtSubmit(e) {
  e.preventDefault();
  const person = document.getElementById('debt-person').value.trim();
  const type = document.getElementById('debt-type').value;
  const amount = parseFloat(document.getElementById('debt-amount').value);

  if (!person || isNaN(amount) || amount <= 0) return;

  debts.unshift({ id: Date.now(), person, type, amount, paid: false });
  localStorage.setItem('bt_debts', JSON.stringify(debts));

  e.target.reset();
  renderDebts();
}

function toggleDebtStatus(id) {
  const item = debts.find(d => d.id === id);
  if (item) {
    item.paid = !item.paid;
    localStorage.setItem('bt_debts', JSON.stringify(debts));
    renderDebts();
  }
}

function deleteDebt(id) {
  debts = debts.filter(d => d.id !== id);
  localStorage.setItem('bt_debts', JSON.stringify(debts));
  renderDebts();
}

window.addEventListener('DOMContentLoaded', () => {
  syncCategoryDropdowns();
  renderCustomCategories();
  renderDebts();
});