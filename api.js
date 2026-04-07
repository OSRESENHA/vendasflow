// ─────────────────────────────────────────────
//  Venda Flow — api.js
//  Camada de comunicação com o servidor
// ─────────────────────────────────────────────

const API_BASE = window.location.origin + '/api';

// ── Helper base ──
async function apiCall(method, path, body = null) {
  try {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro desconhecido');
    return data;
  } catch (e) {
    console.warn('[API]', e.message);
    throw e;
  }
}

// ══════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════
const Auth = {
  register: (nome, email, password) =>
    apiCall('POST', '/auth/register', { nome, email, password, method: 'email' }),

  login: (email, password) =>
    apiCall('POST', '/auth/login', { email, password }),

  google: (nome, email) =>
    apiCall('POST', '/auth/google', { nome, email }),
};

// ══════════════════════════════════════════
//  STORE
// ══════════════════════════════════════════
const StoreAPI = {
  get: (userId) => apiCall('GET', `/store/${userId}`),
  save: (userId, data) => apiCall('POST', `/store/${userId}`, data),
};

// ══════════════════════════════════════════
//  SALES
// ══════════════════════════════════════════
const SalesAPI = {
  getAll: (userId) => apiCall('GET', `/sales/${userId}`),
  add: (userId, sale) => apiCall('POST', `/sales/${userId}`, sale),
  update: (userId, saleId, data) => apiCall('PUT', `/sales/${userId}/${saleId}`, data),
  delete: (userId, saleId) => apiCall('DELETE', `/sales/${userId}/${saleId}`),
};

// ══════════════════════════════════════════
//  CLIENTS
// ══════════════════════════════════════════
const ClientsAPI = {
  getAll: (userId) => apiCall('GET', `/clients/${userId}`),
  add: (userId, client) => apiCall('POST', `/clients/${userId}`, client),
  delete: (userId, clientId) => apiCall('DELETE', `/clients/${userId}/${clientId}`),
};

// ══════════════════════════════════════════
//  SYNC COMPLETO
// ══════════════════════════════════════════
const SyncAPI = {
  // Busca tudo do servidor
  pull: (userId) => apiCall('GET', `/sync/${userId}`),
  // Envia tudo para o servidor
  push: (userId, sales, clients, store) =>
    apiCall('POST', `/sync/${userId}`, { sales, clients, store }),
  // Apaga todos os dados do usuário
  deleteUser: (userId) => apiCall('DELETE', `/user/${userId}`),
};
