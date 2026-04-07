// ─────────────────────────────────────────────
//  Venda Flow — dashboard.js
// ─────────────────────────────────────────────

// ── Auth check ──
const user = JSON.parse(localStorage.getItem('vf_user') || 'null');
const store = JSON.parse(localStorage.getItem('vf_store') || 'null');
if (!user || !store) { location.href = 'index.html'; }

// ── State ──
let currentSection = 'overview';
let currentPeriod = 'hoje';
let customDate = null; // YYYY-MM-DD string
let currentTipo = 'normal';
let selectedVendaId = null;
let charts = {};

// ── Init UI labels ──
document.getElementById('sb-store-name').textContent = store.nome;
document.getElementById('user-name').textContent = user.nome;
document.getElementById('user-avatar').textContent = (user.avatar || user.nome.charAt(0)).toUpperCase();

// ── Data helpers (servidor + localStorage como cache) ──
const SALES_KEY = 'vf_sales_' + user.id;
const CLIENTS_KEY = 'vf_clients_' + user.id;
['vf_sales','vf_clients'].forEach(k => { if(localStorage.getItem(k)) localStorage.removeItem(k); });

function getSales() { return JSON.parse(localStorage.getItem(SALES_KEY) || '[]'); }
function saveSales(s) { localStorage.setItem(SALES_KEY, JSON.stringify(s)); }
function getClients() { return JSON.parse(localStorage.getItem(CLIENTS_KEY) || '[]'); }
function saveClients(c) { localStorage.setItem(CLIENTS_KEY, JSON.stringify(c)); }

// Sincroniza do servidor para o cache local
async function syncFromServer() {
  try {
    const data = await SyncAPI.pull(user.id);
    if (data.sales) saveSales(data.sales);
    if (data.clients) saveClients(data.clients);
    if (data.store) {
      localStorage.setItem('vf_store', JSON.stringify(data.store));
      document.getElementById('sb-store-name').textContent = data.store.nome;
    }
  } catch(e) { console.warn('Servidor offline, usando dados locais'); }
}

// Salva no servidor de forma assíncrona (não bloqueia a UI)
function serverSaveSales(sales) { SyncAPI.push(user.id, sales, null, null).catch(()=>{}); }
function serverSaveClients(clients) { SyncAPI.push(user.id, null, clients, null).catch(()=>{}); }
function genId() { return '_' + Math.random().toString(36).slice(2, 11); }
function fmt(v) { return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); }
function fmtDate(d) { return new Date(d).toLocaleDateString('pt-BR'); }
function fmtDateTime(d) { return new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); }

function filterByPeriod(sales, period) {
  const now = new Date();
  return sales.filter(s => {
    const d = new Date(s.data);
    if (period === 'hoje') return d.toDateString() === now.toDateString();
    if (period === 'semana') {
      const start = new Date(now); start.setDate(now.getDate() - now.getDay());
      start.setHours(0,0,0,0);
      return d >= start && d <= now;
    }
    if (period === 'mes') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    if (period === 'custom' && customDate) {
      const sel = new Date(customDate + 'T00:00:00');
      return d.toDateString() === sel.toDateString();
    }
    return true;
  });
}

// generate demo data ONLY when explicitly requested
function seedData() {
  const clients = ['Ana Silva','Bruno Costa','Carla Mendes','Diego Rocha','Eva Santos',
    'Felipe Lima','Gabi Torres','Hugo Nunes','Isa Ferreira','João Alves'];
  const produtos = ['Camiseta','Calça Jeans','Tênis','Vestido','Bolsa','Perfume','Sapato','Relógio'];
  const pagamentos = ['PIX','Dinheiro','Cartão Crédito','Cartão Débito'];
  const tipos = ['normal','normal','normal','normal','fiado','agendado'];
  const sales = [];
  const now = new Date();
  for (let i = 89; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const cnt = Math.floor(Math.random() * 6) + 1;
    for (let j = 0; j < cnt; j++) {
      const tipo = tipos[Math.floor(Math.random() * tipos.length)];
      const valor = Math.round((Math.random() * 450 + 30) * 100) / 100;
      sales.push({
        id: genId(), data: d.toISOString(),
        clienteNome: clients[Math.floor(Math.random() * clients.length)],
        produto: produtos[Math.floor(Math.random() * produtos.length)],
        valor, tipo,
        status: tipo === 'agendado' ? 'agendado' : (tipo === 'fiado' && Math.random() > 0.4 ? 'pendente' : 'pago'),
        pagamento: pagamentos[Math.floor(Math.random() * pagamentos.length)],
        obs: '', vencimento: tipo === 'fiado' ? new Date(d.getTime() + 7*86400000).toISOString() : null,
        agendamento: tipo === 'agendado' ? new Date(d.getTime() + 2*86400000).toISOString() : null,
      });
    }
  }
  saveSales(sales);
  const cls = clients.map(n => ({ id: genId(), nome: n, telefone: '', criadoEm: new Date().toISOString() }));
  saveClients(cls);
  toast('🎉 Dados de demonstração carregados!', 'ok');
  renderOverview();
}

// ── Navigation ──
const sectionTitles = {
  'overview': 'Visão Geral', 'nova-venda': 'Nova Venda',
  'historico': 'Histórico de Vendas', 'clientes': 'Clientes',
  'fiado': 'Controle de Fiado', 'agendamentos': 'Agendamentos', 'config': 'Configurações'
};

function nav(section) {
  currentSection = section;
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.section').forEach(el => el.classList.remove('active'));
  const navEl = document.getElementById('nav-' + section);
  if (navEl) navEl.classList.add('active');
  document.getElementById('section-' + section).classList.add('active');
  document.getElementById('topbar-title').textContent = sectionTitles[section] || '';
  // show/hide period tabs
  document.querySelector('.period-tabs').style.display = section === 'overview' ? 'flex' : 'none';
  renderSection(section);
}

function setPeriod(p, el) {
  currentPeriod = p;
  document.querySelectorAll('.period-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const datePicker = document.getElementById('custom-date');
  if (p === 'custom') {
    datePicker.style.display = 'block';
    // Set today as default if not already set
    if (!customDate) {
      customDate = new Date().toISOString().slice(0,10);
      datePicker.value = customDate;
    }
    const label = customDate ? new Date(customDate + 'T00:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}) : 'Escolha a data';
    document.getElementById('chart-line-sub').textContent = 'Dia: ' + label;
  } else {
    datePicker.style.display = 'none';
    const subMap = { hoje: 'Por hora', semana: 'Por dia', mes: 'Últimos 30 dias' };
    document.getElementById('chart-line-sub').textContent = subMap[p] || '';
  }
  if (currentSection === 'overview') renderOverview();
}

function onCustomDateChange(val) {
  customDate = val;
  const label = new Date(val + 'T00:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
  document.getElementById('chart-line-sub').textContent = 'Dia: ' + label;
  currentPeriod = 'custom';
  if (currentSection === 'overview') renderOverview();
}

function renderSection(s) {
  if (s === 'overview') renderOverview();
  else if (s === 'historico') renderHistorico();
  else if (s === 'clientes') renderClientes();
  else if (s === 'fiado') renderFiado();
  else if (s === 'agendamentos') renderAgendamentos();
  else if (s === 'config') loadConfig();
}

// ── Overview ──
function renderOverview() {
  const all = getSales();

  // Empty state for new accounts
  if (all.length === 0) {
    document.getElementById('cards-container').innerHTML = '';
    ['chartLine','chartDoughnut','chartBar','chartWeek'].forEach(id => {
      const canvas = document.getElementById(id);
      if (canvas) { destroyChart(id.replace('chart','').toLowerCase()); canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height); }
    });
    document.getElementById('ranking-container').innerHTML = '';
    document.getElementById('recent-tbody').innerHTML = '';
    document.getElementById('cards-container').innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:60px 20px;">
        <div style="font-size:60px;margin-bottom:16px">🚀</div>
        <h2 style="font-size:22px;font-weight:700;margin-bottom:10px">Bem-vindo à ${store.nome}!</h2>
        <p style="color:var(--muted);font-size:15px;margin-bottom:28px;max-width:400px;margin-left:auto;margin-right:auto;">Sua conta está pronta. Comece registrando sua primeira venda ou carregue dados de demonstração para explorar o sistema.</p>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="nav('nova-venda')">➕ Registrar Primeira Venda</button>
          <button class="btn btn-secondary" onclick="if(confirm('Carregar dados de demonstração? Isso adicionará vendas fictícias para você explorar o sistema.'))seedData()">📊 Ver Demonstração</button>
        </div>
      </div>`;
    // Clear chart area
    document.querySelector('.charts-grid').style.display = 'none';
    document.querySelector('.charts-grid2').style.display = 'none';
    document.querySelectorAll('.table-card').forEach(t => t.style.display = 'none');
    return;
  }
  // Restore visibility
  document.querySelector('.charts-grid').style.display = '';
  document.querySelector('.charts-grid2').style.display = '';
  document.querySelectorAll('.table-card').forEach(t => t.style.display = '');

  const filtered = filterByPeriod(all, currentPeriod);
  const paid = filtered.filter(s => s.status === 'pago' || s.status === 'agendado' && false);
  const totalVal = paid.reduce((a, b) => a + b.valor, 0);
  const pendentes = all.filter(s => s.status === 'pendente');
  const totalPend = pendentes.reduce((a, b) => a + b.valor, 0);
  const metaProgress = Math.min(100, Math.round((filterByPeriod(all, 'mes').filter(s=>s.status==='pago').reduce((a,b)=>a+b.valor,0) / store.meta) * 100));

  // cards
  const cardsData = [
    { icon: '💰', label: currentPeriod === 'hoje' ? 'Vendas Hoje' : currentPeriod === 'semana' ? 'Vendas Semana' : currentPeriod === 'custom' && customDate ? 'Vendas em ' + new Date(customDate+'T00:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}) : 'Vendas Mês', value: fmt(totalVal), sub: paid.length + ' vendas pagas', color: '#7c3aed' },
    { icon: '📈', label: 'Ticket Médio', value: paid.length ? fmt(totalVal / paid.length) : 'R$ 0', sub: 'Por venda', color: '#06d6a0' },
    { icon: '⏳', label: 'A Receber (Fiado)', value: fmt(totalPend), sub: pendentes.length + ' pendências', color: '#f59e0b' },
    { icon: '🎯', label: 'Meta Mensal', value: metaProgress + '%', sub: fmt(store.meta) + ' / meta', color: '#f72585', progress: metaProgress },
    { icon: '🛒', label: 'Total Transações', value: filtered.length, sub: 'No período', color: '#4361ee' },
    { icon: '👑', label: 'Maior Venda', value: filtered.length ? fmt(Math.max(...filtered.map(s => s.valor))) : 'R$ 0', sub: 'No período', color: '#ff6b35' },
  ];
  const cc = document.getElementById('cards-container');
  cc.innerHTML = cardsData.map(c => `
    <div class="card" style="--card-color:${c.color}">
      <div class="card-icon" style="background:${c.color}22;font-size:20px;">${c.icon}</div>
      <div class="card-label">${c.label}</div>
      <div class="card-value">${c.value}</div>
      <div class="card-sub">${c.sub}</div>
      ${c.progress !== undefined ? `<div class="progress-wrap"><div class="progress-bar-line"><div class="progress-fill" style="width:${c.progress}%"></div></div></div>` : ''}
    </div>`).join('');

  // ranking
  const clientMap = {};
  const weekSales = filterByPeriod(all, 'semana').filter(s => s.status === 'pago');
  weekSales.forEach(s => {
    if (!clientMap[s.clienteNome]) clientMap[s.clienteNome] = { total: 0, qtd: 0 };
    clientMap[s.clienteNome].total += s.valor;
    clientMap[s.clienteNome].qtd++;
  });
  const ranked = Object.entries(clientMap).sort((a, b) => b[1].total - a[1].total).slice(0, 5);
  const colors = ['#ffd700','#c0c0c0','#cd7f32','#7c3aed','#06d6a0'];
  document.getElementById('ranking-container').innerHTML = ranked.length ? ranked.map(([nome, d], i) => `
    <div class="rank-item">
      <div class="rank-pos" style="background:${colors[i]}22;color:${colors[i]}">${i + 1}</div>
      <div class="rank-avatar">${nome.charAt(0)}</div>
      <div class="rank-info"><div class="rank-name">${nome}</div><div class="rank-detail">${d.qtd} compra(s)</div></div>
      <div class="rank-value">${fmt(d.total)}</div>
    </div>`).join('') : '<div class="empty-state" style="padding:30px"><div class="e-icon">📊</div><p>Sem dados esta semana</p></div>';

  // recent
  const recent = [...all].sort((a, b) => new Date(b.data) - new Date(a.data)).slice(0, 8);
  document.getElementById('recent-tbody').innerHTML = recent.map(s => `
    <tr>
      <td>${s.clienteNome}</td>
      <td style="font-weight:600;color:var(--secondary)">${fmt(s.valor)}</td>
      <td>${badgeStatus(s.status)}</td>
    </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--muted);padding:20px">Nenhuma venda</td></tr>';

  // update fiado badge
  const fb = all.filter(s => s.status === 'pendente').length;
  const badge = document.getElementById('fiado-badge');
  badge.textContent = fb; badge.style.display = fb > 0 ? 'inline-flex' : 'none';
  const ab = all.filter(s => s.status === 'agendado').length;
  const abadge = document.getElementById('agenda-badge');
  abadge.textContent = ab; abadge.style.display = ab > 0 ? 'inline-flex' : 'none';

  renderCharts(all, filtered);
}

function badgeStatus(s) {
  const map = { pago: ['badge-success','✅ Pago'], pendente: ['badge-warn','⏳ Pendente'], agendado: ['badge-info','📅 Agendado'] };
  const [cls, lbl] = map[s] || ['badge-info', s];
  return `<span class="badge ${cls}">${lbl}</span>`;
}

function badgeTipo(t) {
  const map = { normal: ['badge-success','💵 Normal'], fiado: ['badge-warn','🤝 Fiado'], agendado: ['badge-info','📅 Agendado'] };
  const [cls, lbl] = map[t] || ['badge-info', t];
  return `<span class="badge ${cls}">${lbl}</span>`;
}

// ── Charts ──
const chartDefaults = {
  color: 'rgba(240,240,255,0.7)',
  grid: 'rgba(255,255,255,0.05)',
  plugins: { legend: { display: false }, tooltip: { backgroundColor: 'rgba(13,13,30,0.95)', titleColor: '#f0f0ff', bodyColor: 'rgba(240,240,255,0.7)', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 } },
};

function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

function renderCharts(all, filtered) {
  const pago = all.filter(s => s.status === 'pago');

  // Line chart
  destroyChart('line');
  let lineLabels = [], lineData = [];
  if (currentPeriod === 'hoje') {
    lineLabels = Array.from({length:24},(_,i)=>`${i}h`);
    lineData = Array(24).fill(0);
    filtered.filter(s=>s.status==='pago').forEach(s=>{lineData[new Date(s.data).getHours()]+=s.valor;});
  } else if (currentPeriod === 'semana') {
    const days = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
    lineLabels = days; lineData = Array(7).fill(0);
    filtered.filter(s=>s.status==='pago').forEach(s=>{lineData[new Date(s.data).getDay()]+=s.valor;});
  } else {
    for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate()-i); lineLabels.push(d.getDate()+'/'+d.toLocaleString('pt-BR',{month:'short'})); lineData.push(0); }
    pago.forEach(s => { const d = new Date(s.data); const diffD = Math.floor((new Date()-d)/86400000); if(diffD<30){lineData[29-diffD]+=s.valor;} });
  }
  charts['line'] = new Chart(document.getElementById('chartLine'), {
    type:'line', data:{labels:lineLabels,datasets:[{
      data:lineData, borderColor:'#7c3aed', backgroundColor:'rgba(124,58,237,0.12)',
      fill:true, tension:.4, pointRadius:3, pointBackgroundColor:'#9f67ff'
    }]},
    options:{responsive:true,maintainAspectRatio:false,plugins:chartDefaults.plugins,scales:{
      x:{ticks:{color:chartDefaults.color,font:{size:10}},grid:{color:chartDefaults.grid}},
      y:{ticks:{color:chartDefaults.color,font:{size:10},callback:v=>'R$'+Math.round(v)},grid:{color:chartDefaults.grid}}
    }}
  });

  // Doughnut - payment methods
  destroyChart('doughnut');
  const payMap = {};
  pago.forEach(s => { payMap[s.pagamento] = (payMap[s.pagamento]||0) + 1; });
  const payKeys = Object.keys(payMap);
  const dColors = ['#7c3aed','#06d6a0','#f72585','#f59e0b','#4361ee'];
  charts['doughnut'] = new Chart(document.getElementById('chartDoughnut'), {
    type:'doughnut', data:{labels:payKeys,datasets:[{data:payKeys.map(k=>payMap[k]),backgroundColor:dColors,borderWidth:0,hoverOffset:6}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{...chartDefaults.plugins,legend:{display:true,position:'bottom',labels:{color:chartDefaults.color,boxWidth:12,padding:14,font:{size:12}}}},cutout:'65%'}
  });

  // Bar - day of week
  destroyChart('bar');
  const dowData = Array(7).fill(0);
  pago.forEach(s => { dowData[new Date(s.data).getDay()] += s.valor; });
  charts['bar'] = new Chart(document.getElementById('chartBar'), {
    type:'bar', data:{labels:['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],datasets:[{
      data:dowData, backgroundColor:['rgba(124,58,237,.7)','rgba(6,214,160,.7)','rgba(247,37,133,.7)','rgba(67,97,238,.7)','rgba(245,158,11,.7)','rgba(124,58,237,.7)','rgba(6,214,160,.7)'],
      borderRadius:6, borderSkipped:false
    }]},
    options:{responsive:true,maintainAspectRatio:false,plugins:chartDefaults.plugins,scales:{
      x:{ticks:{color:chartDefaults.color},grid:{display:false}},
      y:{ticks:{color:chartDefaults.color,callback:v=>'R$'+Math.round(v)},grid:{color:chartDefaults.grid}}
    }}
  });

  // Weekly comparison
  destroyChart('week');
  const weeklyData = [0,0,0,0];
  const now = new Date();
  pago.forEach(s => {
    const d = new Date(s.data);
    const weeks = Math.floor((now - d) / (7*86400000));
    if (weeks < 4) weeklyData[3-weeks] += s.valor;
  });
  charts['week'] = new Chart(document.getElementById('chartWeek'), {
    type:'bar', data:{labels:['Sem -3','Sem -2','Sem -1','Esta sem'],datasets:[{
      data:weeklyData, backgroundColor:'rgba(6,214,160,0.7)', borderRadius:6, borderSkipped:false
    }]},
    options:{responsive:true,maintainAspectRatio:false,plugins:chartDefaults.plugins,scales:{
      x:{ticks:{color:chartDefaults.color},grid:{display:false}},
      y:{ticks:{color:chartDefaults.color,callback:v=>'R$'+Math.round(v)},grid:{color:chartDefaults.grid}}
    }}
  });
}

// ── Nova Venda ──
function setTipo(tipo) {
  currentTipo = tipo;
  ['normal','fiado','agendado'].forEach(t => {
    document.getElementById('tt-'+t).classList.toggle('sel', t === tipo);
  });
  document.getElementById('wrap-vencimento').style.display = tipo === 'fiado' ? 'block' : 'none';
  document.getElementById('wrap-agendamento').style.display = tipo === 'agendado' ? 'block' : 'none';
}

function populateClientDatalist() {
  const list = document.getElementById('clientes-list');
  list.innerHTML = getClients().map(c => `<option value="${c.nome}">`).join('');
}

function salvarVenda() {
  const valor = parseFloat(document.getElementById('venda-valor').value);
  const cliente = document.getElementById('venda-cliente').value.trim();
  if (!valor || valor <= 0) { toast('⚠️ Informe o valor da venda', 'err'); return; }
  if (!cliente) { toast('⚠️ Informe o nome do cliente', 'err'); return; }

  const venda = {
    id: genId(),
    data: new Date().toISOString(),
    clienteNome: cliente,
    produto: document.getElementById('venda-produto').value.trim(),
    valor,
    tipo: currentTipo,
    status: currentTipo === 'agendado' ? 'agendado' : (currentTipo === 'fiado' ? 'pendente' : 'pago'),
    pagamento: document.getElementById('venda-pagamento').value,
    obs: document.getElementById('venda-obs').value.trim(),
    vencimento: currentTipo === 'fiado' ? document.getElementById('venda-vencimento').value || null : null,
    agendamento: currentTipo === 'agendado' ? document.getElementById('venda-agendamento').value || null : null,
  };

  const sales = getSales();
  sales.push(venda);
  saveSales(sales);
  serverSaveSales(sales);

  // auto-add client
  const clients = getClients();
  if (!clients.find(c => c.nome.toLowerCase() === cliente.toLowerCase())) {
    clients.push({ id: genId(), nome: cliente, telefone: '', criadoEm: new Date().toISOString() });
    saveClients(clients);
    serverSaveClients(clients);
  }

  toast('✅ Venda registrada com sucesso!', 'ok');
  limparVenda();
  setTimeout(() => nav('historico'), 800);
}

function limparVenda() {
  ['venda-valor','venda-cliente','venda-produto','venda-obs','venda-vencimento','venda-agendamento'].forEach(id => {
    const el = document.getElementById(id); if(el) el.value = '';
  });
  setTipo('normal');
}

// ── Histórico ──
function renderHistorico() {
  let sales = getSales();
  const search = document.getElementById('hist-search').value.toLowerCase();
  const tipo = document.getElementById('hist-tipo').value;
  const status = document.getElementById('hist-status').value;
  const periodo = document.getElementById('hist-periodo').value;

  if (search) sales = sales.filter(s => s.clienteNome.toLowerCase().includes(search));
  if (tipo) sales = sales.filter(s => s.tipo === tipo);
  if (status) sales = sales.filter(s => s.status === status);
  if (periodo !== 'todos') sales = filterByPeriod(sales, periodo);
  sales.sort((a, b) => new Date(b.data) - new Date(a.data));

  document.getElementById('hist-count').textContent = sales.length + ' registros';
  document.getElementById('hist-tbody').innerHTML = sales.length ? sales.map(s => `
    <tr>
      <td style="color:var(--muted);font-size:13px">${fmtDate(s.data)}<br><span style="font-size:11px">${new Date(s.data).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></td>
      <td style="font-weight:600">${s.clienteNome}</td>
      <td style="color:var(--muted);font-size:13px">${s.produto || '—'}</td>
      <td style="font-weight:700;color:var(--secondary)">${fmt(s.valor)}</td>
      <td>${badgeTipo(s.tipo)}</td>
      <td>${badgeStatus(s.status)}</td>
      <td style="font-size:13px;color:var(--muted)">${s.pagamento || '—'}</td>
      <td><button class="btn btn-secondary btn-sm" onclick="openVenda('${s.id}')">👁 Ver</button></td>
    </tr>`).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:30px">Nenhuma venda encontrada</td></tr>';
}

function openVenda(id) {
  const sales = getSales();
  const s = sales.find(v => v.id === id);
  if (!s) return;
  selectedVendaId = id;
  document.getElementById('mv-title').textContent = 'Venda — ' + s.clienteNome;
  document.getElementById('mv-body').innerHTML = `
    <b>Data:</b> ${fmtDateTime(s.data)}<br>
    <b>Valor:</b> ${fmt(s.valor)}<br>
    <b>Tipo:</b> ${s.tipo}<br>
    <b>Status:</b> ${s.status}<br>
    <b>Pagamento:</b> ${s.pagamento || '—'}<br>
    <b>Produto:</b> ${s.produto || '—'}<br>
    <b>Obs:</b> ${s.obs || '—'}<br>
    ${s.vencimento ? '<b>Vencimento:</b> ' + fmtDate(s.vencimento) + '<br>' : ''}
    ${s.agendamento ? '<b>Agendado para:</b> ' + fmtDateTime(s.agendamento) + '<br>' : ''}
  `;
  document.getElementById('mv-pagar').style.display = s.status === 'pendente' ? 'inline-flex' : 'none';
  openModal('modal-venda');
}

function pagarVenda() {
  const sales = getSales();
  const i = sales.findIndex(s => s.id === selectedVendaId);
  if (i >= 0) { sales[i].status = 'pago'; saveSales(sales); serverSaveSales(sales); }
  closeModal('modal-venda');
  toast('✅ Venda marcada como paga!', 'ok');
  renderSection(currentSection);
}

function deletarVenda() {
  if (!confirm('Tem certeza que deseja excluir esta venda?')) return;
  const sales = getSales().filter(s => s.id !== selectedVendaId);
  saveSales(sales);
  serverSaveSales(sales);
  closeModal('modal-venda');
  toast('🗑 Venda excluída!');
  renderSection(currentSection);
}

function exportCSV() {
  const sales = getSales();
  const header = 'Data,Cliente,Produto,Valor,Tipo,Status,Pagamento\n';
  const rows = sales.map(s => `${fmtDate(s.data)},${s.clienteNome},${s.produto||''},${s.valor},${s.tipo},${s.status},${s.pagamento||''}`).join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'vendas_' + new Date().toISOString().slice(0,10) + '.csv'; a.click();
  toast('📥 CSV exportado!', 'ok');
}

// ── Clientes ──
function renderClientes() {
  let clients = getClients();
  const s = document.getElementById('cli-search').value.toLowerCase();
  if (s) clients = clients.filter(c => c.nome.toLowerCase().includes(s));
  const sales = getSales();

  document.getElementById('client-grid').innerHTML = clients.length ? clients.map(c => {
    const cs = sales.filter(s => s.clienteNome.toLowerCase() === c.nome.toLowerCase() && s.status === 'pago');
    const total = cs.reduce((a, b) => a + b.valor, 0);
    const last = cs.sort((a,b) => new Date(b.data)-new Date(a.data))[0];
    return `<div class="client-card" onclick="void(0)">
      <div class="client-avatar">${c.nome.charAt(0)}</div>
      <div class="client-name">${c.nome}</div>
      <div style="font-size:12px;color:var(--muted)">${c.telefone || 'Sem telefone'}</div>
      <div class="client-stats">
        <div class="client-stat"><div class="client-stat-label">Total gasto</div><div class="client-stat-value" style="color:var(--secondary)">${fmt(total)}</div></div>
        <div class="client-stat"><div class="client-stat-label">Compras</div><div class="client-stat-value">${cs.length}</div></div>
        <div class="client-stat" style="grid-column:span 2"><div class="client-stat-label">Última compra</div><div class="client-stat-value" style="font-size:13px">${last ? fmtDate(last.data) : '—'}</div></div>
      </div>
    </div>`;
  }).join('') : '<div class="empty-state"><div class="e-icon">👥</div><h3>Nenhum cliente</h3><p>Clientes aparecem ao registrar vendas</p></div>';
}

function openAddCliente() {
  document.getElementById('mc-nome').value = '';
  document.getElementById('mc-fone').value = '';
  openModal('modal-cliente');
}

function addCliente() {
  const nome = document.getElementById('mc-nome').value.trim();
  if (!nome) { toast('⚠️ Informe o nome do cliente', 'err'); return; }
  const clients = getClients();
  if (clients.find(c => c.nome.toLowerCase() === nome.toLowerCase())) { toast('⚠️ Cliente já cadastrado', 'err'); return; }
  clients.push({ id: genId(), nome, telefone: document.getElementById('mc-fone').value.trim(), criadoEm: new Date().toISOString() });
  saveClients(clients);
  serverSaveClients(clients);
  closeModal('modal-cliente');
  toast('✅ Cliente adicionado!', 'ok');
  renderClientes();
}

// ── Fiado ──
function renderFiado() {
  const pendentes = getSales().filter(s => s.status === 'pendente' && s.tipo === 'fiado');
  const total = pendentes.reduce((a, b) => a + b.valor, 0);
  const now = new Date();
  const vencidos = pendentes.filter(s => s.vencimento && new Date(s.vencimento) < now);
  document.getElementById('fiado-total').textContent = fmt(total);
  document.getElementById('fiado-count').textContent = pendentes.length + ' pendência(s)';
  document.getElementById('fiado-vencidos').textContent = vencidos.length;

  document.getElementById('fiado-list').innerHTML = pendentes.length ? pendentes.sort((a,b)=>new Date(a.vencimento||0)-new Date(b.vencimento||0)).map(s => {
    const venc = s.vencimento ? new Date(s.vencimento) : null;
    const atrasado = venc && venc < now;
    return `<div class="item-card" style="${atrasado?'border-color:rgba(255,71,87,0.4)':''}">
      <div class="item-icon" style="background:${atrasado?'rgba(255,71,87,0.15)':'rgba(245,158,11,0.15)'}">
        ${atrasado ? '⚠️' : '🤝'}
      </div>
      <div class="item-info">
        <div class="item-title">${s.clienteNome}</div>
        <div class="item-sub">${s.produto || 'Sem descrição'} ${venc ? '· Vence: ' + fmtDate(s.vencimento) : ''} ${atrasado ? '<span style="color:var(--danger);font-weight:600"> · VENCIDO</span>' : ''}</div>
      </div>
      <div class="item-value" style="color:var(--warn)">${fmt(s.valor)}</div>
      <div class="item-actions">
        <button class="btn btn-success btn-sm" onclick="pagarFiado('${s.id}')">✅ Pago</button>
        <button class="btn btn-secondary btn-sm" onclick="openVenda('${s.id}')">👁</button>
      </div>
    </div>`;
  }).join('') : '<div class="empty-state"><div class="e-icon">🎉</div><h3>Nenhum fiado pendente</h3><p>Tudo em dia! Sem dívidas pendentes.</p></div>';
}

function pagarFiado(id) {
  const sales = getSales();
  const i = sales.findIndex(s => s.id === id);
  if (i >= 0) { sales[i].status = 'pago'; saveSales(sales); serverSaveSales(sales); }
  toast('✅ Fiado marcado como pago!', 'ok');
  renderFiado();
  renderOverviewBadges();
}

function renderOverviewBadges() {
  const all = getSales();
  const fb = all.filter(s => s.status === 'pendente').length;
  const badge = document.getElementById('fiado-badge');
  badge.textContent = fb; badge.style.display = fb > 0 ? 'inline-flex' : 'none';
  const ab = all.filter(s => s.status === 'agendado').length;
  const abadge = document.getElementById('agenda-badge');
  abadge.textContent = ab; abadge.style.display = ab > 0 ? 'inline-flex' : 'none';
}

// ── Agendamentos ──
function renderAgendamentos() {
  const agendados = getSales().filter(s => s.status === 'agendado').sort((a,b) => new Date(a.agendamento||a.data)-new Date(b.agendamento||b.data));
  const valor = agendados.reduce((a, b) => a + b.valor, 0);
  document.getElementById('agenda-total').textContent = agendados.length;
  document.getElementById('agenda-valor').textContent = fmt(valor);

  document.getElementById('agenda-list').innerHTML = agendados.length ? agendados.map(s => `
    <div class="item-card">
      <div class="item-icon" style="background:rgba(124,58,237,0.15)">📅</div>
      <div class="item-info">
        <div class="item-title">${s.clienteNome}</div>
        <div class="item-sub">${s.produto || 'Sem descrição'} ${s.agendamento ? '· ' + fmtDateTime(s.agendamento) : ''}</div>
      </div>
      <div class="item-value" style="color:var(--primary-l)">${fmt(s.valor)}</div>
      <div class="item-actions">
        <button class="btn btn-success btn-sm" onclick="confirmarAgenda('${s.id}')">✅ Confirmar</button>
        <button class="btn btn-danger btn-sm" onclick="cancelarAgenda('${s.id}')">❌</button>
      </div>
    </div>`).join('') : '<div class="empty-state"><div class="e-icon">📅</div><h3>Nenhum agendamento</h3><p>Vendas agendadas aparecerão aqui</p></div>';
}

function confirmarAgenda(id) {
  const sales = getSales();
  const i = sales.findIndex(s => s.id === id);
  if (i >= 0) { sales[i].status = 'pago'; saveSales(sales); serverSaveSales(sales); }
  toast('✅ Venda confirmada!', 'ok');
  renderAgendamentos(); renderOverviewBadges();
}

function cancelarAgenda(id) {
  if (!confirm('Cancelar este agendamento?')) return;
  const sales = getSales().filter(s => s.id !== id);
  saveSales(sales);
  serverSaveSales(sales);
  toast('🗑 Agendamento cancelado');
  renderAgendamentos(); renderOverviewBadges();
}

// ── Config ──
function loadConfig() {
  const s = JSON.parse(localStorage.getItem('vf_store') || '{}');
  document.getElementById('cfg-nome').value = s.nome || '';
  document.getElementById('cfg-dono').value = s.dono || '';
  document.getElementById('cfg-tipo').value = s.tipo || '';
  document.getElementById('cfg-local').value = (s.cidade || '') + (s.estado ? '/' + s.estado : '');
  document.getElementById('cfg-meta').value = s.meta || '';
  document.getElementById('cfg-freq').value = s.freq || '';
}

function salvarConfig() {
  const s = JSON.parse(localStorage.getItem('vf_store') || '{}');
  const local = document.getElementById('cfg-local').value.split('/');
  s.nome = document.getElementById('cfg-nome').value.trim();
  s.dono = document.getElementById('cfg-dono').value.trim();
  s.tipo = document.getElementById('cfg-tipo').value.trim();
  s.cidade = local[0]?.trim() || s.cidade;
  s.estado = local[1]?.trim() || s.estado;
  s.meta = parseFloat(document.getElementById('cfg-meta').value) || s.meta;
  s.freq = parseInt(document.getElementById('cfg-freq').value) || s.freq;
  localStorage.setItem('vf_store', JSON.stringify(s));
  StoreAPI.save(user.id, s).catch(()=>{});
  document.getElementById('sb-store-name').textContent = s.nome;
  toast('💾 Configurações salvas!', 'ok');
}

function limparVendas() {
  if (!confirm('Apagar TODAS as vendas? Esta ação é irreversível!')) return;
  saveSales([]); serverSaveSales([]);
  toast('🗑 Todas as vendas foram apagadas'); renderSection(currentSection);
}

function limparTudo() {
  if (!confirm('Resetar o sistema? Todos os dados serão perdidos!')) return;
  SyncAPI.deleteUser(user.id).catch(()=>{});
  [SALES_KEY, CLIENTS_KEY, 'vf_store', 'vf_user', 'vf_sales', 'vf_clients'].forEach(k => localStorage.removeItem(k));
  location.href = 'index.html';
}

function confirmLogout() { if (confirm('Deseja sair da conta?')) logout(); }
function logout() { localStorage.removeItem('vf_user'); location.href = 'index.html'; }

// ── Modal ──
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if(e.target===m) m.classList.remove('open'); }));

// ── Toast ──
function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = 'toast' + (type ? ' ' + type : '');
  t.textContent = msg;
  document.getElementById('toast-container').appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 500); }, 3000);
}

// ── Bootstrap ──
document.addEventListener('DOMContentLoaded', async () => {
  // Sincroniza dados do servidor primeiro
  await syncFromServer();
  populateClientDatalist();
  renderOverview();
  renderOverviewBadges();
  const today = new Date().toISOString().slice(0,10);
  const todayTime = new Date().toISOString().slice(0,16);
  if(document.getElementById('venda-vencimento')) document.getElementById('venda-vencimento').value = today;
  if(document.getElementById('venda-agendamento')) document.getElementById('venda-agendamento').value = todayTime;
});
