const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DB_PATH = path.join(__dirname, 'data', 'db.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Oturumları bellekte tutan basit yapı (token -> userId)
const sessions = new Map();

// --- DOSYA TABANLI VERİTABANI FONKSİYONLARI ---
function readDB() {
  if (!fs.existsSync(DB_PATH)) {
    const initialData = { users: [], transactions: [], limits: [], goals: [] };
    fs.writeFileSync(DB_PATH, JSON.stringify(initialData, null, 2));
    return initialData;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// --- VERİ DOĞRULAMA (Negatif/0 olamaz, en fazla 2 ondalık basamak) ---
function isValidAmount(amount) {
  const num = Number(amount);
  if (isNaN(num) || num <= 0) return false;
  return /^\d+(\.\d{1,2})?$/.test(String(amount));
}

// --- OTURUM KONTROL ARA YAZILIMI (MIDDLEWARE) ---
function requireAuth(req, res, next) {
  const token = req.headers['authorization'];
  if (!token || !sessions.has(token)) {
    return res.status(401).json({ error: 'Lütfen önce giriş yapın.' });
  }
  req.userId = sessions.get(token);
  next();
}

// --- ROZET HESAPLAMA FONKSİYONU ---
function calculateBadges(userTx, userLimits, userGoals) {
  const badges = [];
  if (userTx.length >= 1) {
    badges.push({ title: 'İlk Adım', desc: 'İlk gelir veya gider kaydını ekledin!' });
  }
  if (userTx.length >= 10) {
    badges.push({ title: 'Düzenli Takipçi', desc: '10 veya daha fazla işlem kaydettin!' });
  }
  if (userLimits.length >= 1) {
    badges.push({ title: 'Planlı Bütçe', desc: 'Kategori için bütçe limiti belirledin!' });
  }
  if (userGoals.some(g => g.savedAmount >= g.targetAmount)) {
    badges.push({ title: 'Tasarruf Ustası', desc: 'Bir tasarruf hedefine ulaştın!' });
  }
  return badges;
}

// ================= KULLANICI İŞLEMLERİ =================

app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 4) {
    return res.status(400).json({ error: 'Ad, e-posta ve en az 4 karakterli şifre zorunludur.' });
  }

  const db = readDB();
  if (db.users.find(u => u.email === email.toLowerCase())) {
    return res.status(400).json({ error: 'Bu e-posta adresi zaten kayıtlı.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: email.toLowerCase().trim(),
    passwordHash
  };

  db.users.push(newUser);
  writeDB(db);
  res.json({ message: 'Kayıt başarılı! Giriş yapabilirsiniz.' });
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.email === (email || '').toLowerCase());

  if (!user || !(await bcrypt.compare(password || '', user.passwordHash))) {
    return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, user.id);
  res.json({ token, user: { name: user.name, email: user.email } });
});

app.post('/api/logout', requireAuth, (req, res) => {
  sessions.delete(req.headers['authorization']);
  res.json({ message: 'Çıkış yapıldı.' });
});

// ================= TÜM KULLANICI VERİLERİNİ GETİR =================

app.get('/api/data', requireAuth, (req, res) => {
  const db = readDB();
  const transactions = db.transactions
    .filter(t => t.userId === req.userId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const limits = db.limits.filter(l => l.userId === req.userId);
  const goals = db.goals.filter(g => g.userId === req.userId);
  const badges = calculateBadges(transactions, limits, goals);

  res.json({ transactions, limits, goals, badges });
});

// ================= GELİR / GİDER İŞLEMLERİ =================

app.post('/api/transactions', requireAuth, (req, res) => {
  const { type, amount, category, date, description } = req.body;
  if (!['gelir', 'gider'].includes(type)) {
    return res.status(400).json({ error: 'İşlem türü gelir veya gider olmalıdır.' });
  }
  if (!isValidAmount(amount)) {
    return res.status(400).json({ error: 'Tutar pozitif olmalı ve en fazla 2 ondalık basamak içermelidir.' });
  }
  if (!category || !date) {
    return res.status(400).json({ error: 'Kategori ve tarih alanları zorunludur.' });
  }

  const db = readDB();
  const newTx = {
    id: crypto.randomUUID(),
    userId: req.userId,
    type,
    amount: Number(amount),
    category,
    date,
    description: (description || '').trim()
  };

  db.transactions.push(newTx);
  writeDB(db);
  res.json(newTx);
});

app.put('/api/transactions/:id', requireAuth, (req, res) => {
  const { type, amount, category, date, description } = req.body;
  if (!isValidAmount(amount)) {
    return res.status(400).json({ error: 'Tutar pozitif olmalı ve en fazla 2 ondalık basamak içermelidir.' });
  }

  const db = readDB();
  const tx = db.transactions.find(t => t.id === req.params.id && t.userId === req.userId);
  if (!tx) return res.status(404).json({ error: 'Kayıt bulunamadı.' });

  tx.type = type;
  tx.amount = Number(amount);
  tx.category = category;
  tx.date = date;
  tx.description = (description || '').trim();

  writeDB(db);
  res.json(tx);
});

app.delete('/api/transactions/:id', requireAuth, (req, res) => {
  const db = readDB();
  const index = db.transactions.findIndex(t => t.id === req.params.id && t.userId === req.userId);
  if (index === -1) return res.status(404).json({ error: 'Kayıt bulunamadı.' });

  db.transactions.splice(index, 1);
  writeDB(db);
  res.json({ message: 'Kayıt silindi.' });
});

// ================= BÜTÇE LİMİTLERİ =================

app.post('/api/limits', requireAuth, (req, res) => {
  const { category, amount } = req.body;
  if (!category || !isValidAmount(amount)) {
    return res.status(400).json({ error: 'Geçerli bir kategori ve pozitif limit tutarı girin.' });
  }

  const db = readDB();
  const existing = db.limits.find(l => l.userId === req.userId && l.category === category);
  if (existing) {
    existing.amount = Number(amount);
  } else {
    db.limits.push({ id: crypto.randomUUID(), userId: req.userId, category, amount: Number(amount) });
  }

  writeDB(db);
  res.json({ message: 'Bütçe limiti kaydedildi.' });
});

// ================= TASARRUF HEDEFLERİ =================

app.post('/api/goals', requireAuth, (req, res) => {
  const { title, targetAmount } = req.body;
  if (!title || !isValidAmount(targetAmount)) {
    return res.status(400).json({ error: 'Hedef adı ve pozitif hedef tutarı zorunludur.' });
  }

  const db = readDB();
  const newGoal = {
    id: crypto.randomUUID(),
    userId: req.userId,
    title: title.trim(),
    targetAmount: Number(targetAmount),
    savedAmount: 0
  };

  db.goals.push(newGoal);
  writeDB(db);
  res.json(newGoal);
});

app.post('/api/goals/:id/add', requireAuth, (req, res) => {
  const { amount } = req.body;
  if (!isValidAmount(amount)) {
    return res.status(400).json({ error: 'Geçerli bir birikim tutarı girin.' });
  }

  const db = readDB();
  const goal = db.goals.find(g => g.id === req.params.id && g.userId === req.userId);
  if (!goal) return res.status(404).json({ error: 'Hedef bulunamadı.' });

  goal.savedAmount = Number((goal.savedAmount + Number(amount)).toFixed(2));
  writeDB(db);
  res.json(goal);
});

app.delete('/api/goals/:id', requireAuth, (req, res) => {
  const db = readDB();
  const index = db.goals.findIndex(g => g.id === req.params.id && g.userId === req.userId);
  if (index === -1) return res.status(404).json({ error: 'Hedef bulunamadı.' });

  db.goals.splice(index, 1);
  writeDB(db);
  res.json({ message: 'Hedef silindi.' });
});

app.listen(PORT, () => {
  console.log(`Budget Tracker sunucusu http://localhost:${PORT} adresinde çalışıyor!`);
});