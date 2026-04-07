// ─────────────────────────────────────────────
//  Venda Flow — server.js
//  Banco de dados local em JSON
// ─────────────────────────────────────────────

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = 8080;
const DB_PATH = path.join(__dirname, 'data', 'db.json');

// ── Middlewares ──
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // serve os arquivos HTML/CSS/JS

// ── Banco de dados JSON ──
function readDB() {
  if (!fs.existsSync(DB_PATH)) return { users: [], stores: {}, sales: {}, clients: {} };
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}
function writeDB(data) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// ══════════════════════════════════════════
//  AUTH — Registro e Login
// ══════════════════════════════════════════

// POST /api/auth/register
app.post('/api/auth/register', (req, res) => {
  const { nome, email, password, method } = req.body;
  if (!nome || !email) return res.status(400).json({ error: 'Nome e email são obrigatórios' });

  const db = readDB();
  const existing = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'E-mail já cadastrado' });

  const hash = password ? bcrypt.hashSync(password, 10) : null;
  const user = {
    id: uuidv4(),
    nome,
    email: email.toLowerCase(),
    password: hash,
    avatar: nome.charAt(0).toUpperCase(),
    method: method || 'email',
    criadoEm: new Date().toISOString()
  };
  db.users.push(user);
  writeDB(db);

  const { password: _, ...safeUser } = user;
  res.json({ user: safeUser });
});

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) return res.status(401).json({ error: 'E-mail não encontrado' });

  if (user.method === 'email') {
    if (!password || !bcrypt.compareSync(password, user.password))
      return res.status(401).json({ error: 'Senha incorreta' });
  }

  const { password: _, ...safeUser } = user;
  res.json({ user: safeUser });
});

// POST /api/auth/google — login/registro via Google (sem senha)
app.post('/api/auth/google', (req, res) => {
  const { nome, email } = req.body;
  if (!nome || !email) return res.status(400).json({ error: 'Nome e email são obrigatórios' });

  const db = readDB();
  let user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) {
    user = { id: uuidv4(), nome, email: email.toLowerCase(), password: null, avatar: nome.charAt(0).toUpperCase(), method: 'google', criadoEm: new Date().toISOString() };
    db.users.push(user);
    writeDB(db);
  }
  const { password: _, ...safeUser } = user;
  res.json({ user: safeUser });
});

// ══════════════════════════════════════════
//  STORE — Configuração da Loja
// ══════════════════════════════════════════

app.get('/api/store/:userId', (req, res) => {
  const db = readDB();
  res.json(db.stores[req.params.userId] || null);
});

app.post('/api/store/:userId', (req, res) => {
  const db = readDB();
  db.stores[req.params.userId] = { ...req.body, atualizadoEm: new Date().toISOString() };
  writeDB(db);
  res.json(db.stores[req.params.userId]);
});

// ══════════════════════════════════════════
//  SALES — Vendas
// ══════════════════════════════════════════

app.get('/api/sales/:userId', (req, res) => {
  const db = readDB();
  res.json(db.sales[req.params.userId] || []);
});

app.post('/api/sales/:userId', (req, res) => {
  const db = readDB();
  if (!db.sales[req.params.userId]) db.sales[req.params.userId] = [];
  const sale = { ...req.body, id: req.body.id || uuidv4() };
  db.sales[req.params.userId].push(sale);
  writeDB(db);
  res.json(sale);
});

app.put('/api/sales/:userId/:saleId', (req, res) => {
  const db = readDB();
  const sales = db.sales[req.params.userId] || [];
  const idx = sales.findIndex(s => s.id === req.params.saleId);
  if (idx < 0) return res.status(404).json({ error: 'Venda não encontrada' });
  sales[idx] = { ...sales[idx], ...req.body };
  db.sales[req.params.userId] = sales;
  writeDB(db);
  res.json(sales[idx]);
});

app.delete('/api/sales/:userId/:saleId', (req, res) => {
  const db = readDB();
  if (db.sales[req.params.userId]) {
    db.sales[req.params.userId] = db.sales[req.params.userId].filter(s => s.id !== req.params.saleId);
    writeDB(db);
  }
  res.json({ ok: true });
});

// ══════════════════════════════════════════
//  CLIENTS — Clientes
// ══════════════════════════════════════════

app.get('/api/clients/:userId', (req, res) => {
  const db = readDB();
  res.json(db.clients[req.params.userId] || []);
});

app.post('/api/clients/:userId', (req, res) => {
  const db = readDB();
  if (!db.clients[req.params.userId]) db.clients[req.params.userId] = [];
  const client = { ...req.body, id: req.body.id || uuidv4() };
  // avoid duplicates by email/name
  const exists = db.clients[req.params.userId].find(c => c.nome.toLowerCase() === client.nome.toLowerCase());
  if (exists) return res.json(exists);
  db.clients[req.params.userId].push(client);
  writeDB(db);
  res.json(client);
});

app.delete('/api/clients/:userId/:clientId', (req, res) => {
  const db = readDB();
  if (db.clients[req.params.userId]) {
    db.clients[req.params.userId] = db.clients[req.params.userId].filter(c => c.id !== req.params.clientId);
    writeDB(db);
  }
  res.json({ ok: true });
});

// ══════════════════════════════════════════
//  BULK SYNC — Sincroniza tudo de uma vez
// ══════════════════════════════════════════

app.post('/api/sync/:userId', (req, res) => {
  const db = readDB();
  const { sales, clients, store } = req.body;
  if (sales) db.sales[req.params.userId] = sales;
  if (clients) db.clients[req.params.userId] = clients;
  if (store) db.stores[req.params.userId] = store;
  writeDB(db);
  res.json({ ok: true });
});

app.get('/api/sync/:userId', (req, res) => {
  const db = readDB();
  res.json({
    sales: db.sales[req.params.userId] || [],
    clients: db.clients[req.params.userId] || [],
    store: db.stores[req.params.userId] || null
  });
});

// ── Rota para apagar tudo do usuário ──
app.delete('/api/user/:userId', (req, res) => {
  const db = readDB();
  delete db.sales[req.params.userId];
  delete db.clients[req.params.userId];
  delete db.stores[req.params.userId];
  writeDB(db);
  res.json({ ok: true });
});

// ── Catch-all — serve index.html para SPAs ──
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) res.sendFile(path.join(__dirname, 'index.html'));
  else res.status(404).json({ error: 'Rota não encontrada' });
});

// ── Start ──
app.listen(PORT, '0.0.0.0', () => {
  // Get local IP
  const nets = os.networkInterfaces();
  let localIP = 'localhost';
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) { localIP = net.address; break; }
    }
  }

  console.log('\n══════════════════════════════════════════');
  console.log('  🚀 VENDA FLOW — Servidor iniciado!');
  console.log('══════════════════════════════════════════');
  console.log(`\n  💻 Este computador:  http://localhost:${PORT}`);
  console.log(`  📱 Celular/Tablet:   http://${localIP}:${PORT}`);
  console.log('\n  ✅ Banco de dados ativo — dados sincronizados!');
  console.log('  📂 Dados salvos em: data/db.json');
  console.log('\n  Para fechar: Ctrl+C');
  console.log('══════════════════════════════════════════\n');
});
