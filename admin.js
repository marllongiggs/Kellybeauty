/* Kelly Beauty Store — painel administrativo.
   Apenas publishable key no navegador. Nunca inserir service_role/secret.
*/
const SUPABASE_URL = 'https://sucrynkgicciezxyavxz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_eCvv07XLS_RQfY7es_TlTg_vXPeEHYi';
const { createClient } = window.supabase;
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (s) => document.querySelector(s);
const money = (v) => Number(v || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATUS = {
  new:'Novo pedido', awaiting_whatsapp:'Aguardando WhatsApp',
  awaiting_payment:'Aguardando pagamento', payment_confirmed:'Pagamento confirmado',
  preparing:'Preparando', shipped:'Enviado', completed:'Concluído', canceled:'Cancelado'
};
const MOVEMENT_LABELS = {
  in:'Entrada', out:'Saída', sale:'Venda', return:'Devolução', cancel:'Cancelamento',
  adjust_positive:'Ajuste (+)', adjust_negative:'Ajuste (-)', adjustment:'Ajuste'
};

let currentUser = null;
let products = [];
let categories = [];
let banners = [];
let reels = [];
let orders = [];
let stockMovements = [];
let editingGallery = [];
let activeReportTab = 'sales';
let scannerTargetInputId = null;
let scannerStream = null;
let scannerFrameId = null;
let scannerDetector = null;
let scannerZxingReader = null;

function notify(message, isError=false) {
  const el = $('#global-message');
  if (!el) return;
  el.textContent = message;
  el.className = `global-message ${isError ? 'error' : 'success'}`;
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => { el.textContent=''; el.className='global-message'; }, 5000);
}
function setMessage(id, message, error=false) {
  const el = $(id);
  if (!el) return;
  el.textContent = message;
  el.className = `message ${error ? 'error' : 'success'}`;
}
function openDialog(id) {
  const el = $('#' + id);
  if (!el) return;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
}
function closeDialog(id) {
  const el = $('#' + id);
  if (!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  if (id === 'barcode-scanner-dialog') stopCameraScanner();
}
function slugify(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
function dateLabel(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}
function shortDateLabel(value) {
  if (!value) return '—';
  const str = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
}
function statusLabel(value) { return STATUS[value] || value || '—'; }
function movementTypeLabel(type) { return MOVEMENT_LABELS[type] || type || 'Movimentação'; }

async function requireAdmin() {
  const { data: sessionData, error: sessionError } = await db.auth.getSession();
  if (sessionError) throw sessionError;
  const user = sessionData.session?.user;
  if (!user) return false;
  const { data: profile, error } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error) throw new Error('Não foi possível verificar sua permissão: ' + error.message);
  if (profile?.role !== 'admin') {
    await db.auth.signOut();
    throw new Error('Esta conta não possui permissão de administradora.');
  }
  currentUser = user;
  return true;
}
function showAdmin() {
  $('#login-view').hidden = true;
  $('#admin-view').hidden = false;
  $('#admin-email').textContent = currentUser?.email || '';
}
function showLogin(message='') {
  $('#admin-view').hidden = true;
  $('#login-view').hidden = false;
  if (message) setMessage('#login-message', message, true);
}

async function loadAll() {
  await Promise.all([loadProducts(), loadCategories(), loadBanners(), loadReels(), loadOrders(), loadStockMovements()]);
  renderOverview();
  populateReportSelects();
  renderReportView();
}

async function loadProducts() {
  const {data,error} = await db.from('products')
    .select('id,category_id,name,slug,description,price,compare_at_price,cost_price,barcode,expiration_date,min_stock,stock,image_url,gallery,is_active,created_at,category:categories(name)')
    .order('created_at',{ascending:false});
  if (error) throw error;
  products = data || [];
  renderProducts();
  renderStockSection();
  $('#stat-products').textContent = products.filter(p=>p.is_active).length;
}

async function loadCategories() {
  const {data,error} = await db.from('categories')
    .select('id,name,slug,description,is_active,created_at').order('name');
  if (error) throw error;
  categories = data || [];
  renderCategories();
  fillCategorySelect();
}

let bannersLoadError = '';

async function loadBanners() {
  bannersLoadError = '';
  const attempts = [
    () => db.from('store_banners')
      .select('id,eyebrow,title,subtitle,cta_label,cta_url,image_url,sort_order,is_active,created_at')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    () => db.from('store_banners')
      .select('id,eyebrow,title,subtitle,cta_label,cta_url,image_url,sort_order,is_active')
      .order('sort_order', { ascending: true }),
    () => db.from('store_banners').select('*')
  ];

  let lastErr = null;
  for (const runQuery of attempts) {
    try {
      const { data, error } = await runQuery();
      if (!error) {
        banners = Array.isArray(data) ? data : [];
        bannersLoadError = '';
        renderBanners();
        return;
      }
      lastErr = error;
    } catch (err) {
      lastErr = err;
    }
  }

  console.warn('Falha ao carregar store_banners:', lastErr?.message || lastErr);
  banners = [];
  bannersLoadError = lastErr?.message || 'Não foi possível consultar a tabela store_banners.';
  renderBanners();
}

async function loadOrders() {
  const {data,error} = await db.from('orders')
    .select('id,order_number,customer_id,customer_name,customer_phone,shipping_address,subtotal,shipping_fee,total,status,payment_method,tracking_code,admin_notes,created_at,order_items(product_id,product_name,unit_price,unit_cost,quantity,line_total)')
    .order('created_at',{ascending:false}).limit(500);
  if (error) throw error;
  orders = data || [];
  renderOrders();
  renderRecentOrders();
}

async function loadStockMovements() {
  const {data,error} = await db.from('stock_movements')
    .select('*')
    .order('created_at',{ascending:false})
    .limit(200);
  if (error) {
    console.warn('Falha ao carregar stock_movements:', error.message);
    stockMovements = [];
    renderStockMovements();
    return;
  }
  stockMovements = data || [];
  renderStockMovements();
}

function isLowStock(p) {
  const min = Number(p.min_stock ?? 0);
  const qty = Number(p.stock ?? 0);
  return min > 0 ? qty <= min : qty <= 0;
}

function renderOverview() {
  $('#stat-orders').textContent = orders.length;
  $('#stat-open').textContent = orders.filter(o=>!['completed','canceled'].includes(o.status)).length;
  const revenue = orders.filter(o=>o.status==='completed').reduce((sum,o)=>sum+Number(o.total||0),0);
  $('#stat-revenue').textContent = money(revenue);

  const lowItems = products.filter(isLowStock);
  const banner = $('#low-stock-banner');
  if (lowItems.length) {
    banner.hidden = false;
    $('#low-stock-banner-title').textContent = `${lowItems.length} produto(s) em alerta de estoque baixo`;
    $('#low-stock-banner-text').textContent = lowItems.slice(0, 5).map(p => `${p.name} (${p.stock} un. / mín. ${p.min_stock ?? 0})`).join(' · ') + (lowItems.length > 5 ? '…' : '');
  } else {
    banner.hidden = true;
  }
}

function renderProducts() {
  const body = $('#products-table');
  const term = ($('#product-search')?.value || '').toLowerCase().trim();
  const list = products.filter(p => {
    if (!term) return true;
    return `${p.name || ''} ${p.barcode || ''} ${p.category?.name || ''}`.toLowerCase().includes(term);
  });
  if (!list.length) { body.innerHTML='<tr><td colspan="6">Nenhum produto encontrado.</td></tr>'; return; }
  body.innerHTML = list.map(p=>`<tr>
    <td><div class="item-cell">${p.image_url?`<img src="${esc(p.image_url)}" alt="">`:'<span class="thumb-placeholder">KB</span>'}<div><strong>${esc(p.name)}</strong>${p.barcode?`<div class="hint" style="margin:0">Cód.: ${esc(p.barcode)}</div>`:''}</div></div></td>
    <td>${esc(p.category?.name || '—')}</td><td>${money(p.price)}</td><td>${Number(p.stock)}</td>
    <td><span class="pill ${p.is_active?'good':'muted-pill'}">${p.is_active?'Ativo':'Oculto'}</span></td>
    <td><button type="button" class="table-action" data-edit-product="${esc(p.id)}">Editar</button></td>
  </tr>`).join('');
}


(function injectBannerMobileActionStyles() {
  if (document.getElementById('kb-banner-mobile-actions-style')) return;
  const style = document.createElement('style');
  style.id = 'kb-banner-mobile-actions-style';
  style.textContent = `
    .banner-row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
    }
    .banner-row-actions .table-action {
      padding: 7px 12px;
      font-size: 13px;
      font-weight: 600;
      border-radius: 8px;
      border: 1px solid #d5c5cb;
      background: #fff;
      color: #3d242e;
      cursor: pointer;
    }
    .banner-row-actions .table-action[data-delete-banner],
    .banner-row-actions .table-action[data-delete-reel] {
      border-color: #e4b4be;
      background: #fff5f7;
      color: #9f1239;
    }
    @media (max-width: 720px) {
      #banners-table td,
      #reels-table td {
        white-space: normal;
        word-break: break-word;
      }
      .banner-row-actions {
        width: 100%;
      }
    }
  `;
  document.head.appendChild(style);
})();

function renderBanners() {
  const body = $('#banners-table');
  if (!body) return;
  if (!banners.length) {
    const msg = bannersLoadError
      ? `Nenhum slide carregado (${esc(bannersLoadError)}). Verifique a tabela <code>store_banners</code> e as políticas RLS no Supabase ou clique em "+ Novo slide".`
      : 'Nenhum slide cadastrado. Clique em "+ Novo slide" para adicionar.';
    body.innerHTML = `<tr><td colspan="6">${msg}</td></tr>`;
    return;
  }
  body.innerHTML = banners.map(b => `<tr>
    <td><div class="item-cell">${b.image_url ? `<img src="${esc(b.image_url)}" alt="">` : '<span class="thumb-placeholder">KB</span>'}<div><span class="hint" style="margin:0">${esc(b.eyebrow || 'SEM ETIQUETA')}</span></div></div></td>
    <td>
      <strong>${esc(b.title)}</strong>${b.subtitle ? `<div class="hint" style="margin:0">${esc(b.subtitle)}</div>` : ''}
      <div class="banner-row-actions">
        <button type="button" class="table-action" data-edit-banner="${esc(b.id)}">Editar</button>
        <button type="button" class="table-action" data-toggle-banner="${esc(b.id)}">${b.is_active ? 'Ocultar' : 'Ativar'}</button>
        <button type="button" class="table-action" data-delete-banner="${esc(b.id)}">Excluir</button>
      </div>
    </td>
    <td>${b.cta_label ? `<strong>${esc(b.cta_label)}</strong><div class="hint" style="margin:0">${esc(b.cta_url || '#produtos')}</div>` : '<span class="muted">Sem botão</span>'}</td>
    <td>${Number(b.sort_order ?? 0)}</td>
    <td><span class="pill ${b.is_active ? 'good' : 'muted-pill'}">${b.is_active ? 'Ativo' : 'Oculto'}</span></td>
    <td>
      <div class="banner-row-actions" style="margin-top:0">
        <button type="button" class="table-action" data-edit-banner="${esc(b.id)}">Editar</button>
        <button type="button" class="table-action" data-toggle-banner="${esc(b.id)}">${b.is_active ? 'Ocultar' : 'Ativar'}</button>
        <button type="button" class="table-action" data-delete-banner="${esc(b.id)}">Excluir</button>
      </div>
    </td>
  </tr>`).join('');
}

function renderStockSection() {
  const body = $('#stock-table');
  const alertsBox = $('#stock-alerts-box');
  const term = ($('#stock-search')?.value || '').toLowerCase().trim();

  const lowProducts = products.filter(isLowStock);
  if (lowProducts.length) {
    alertsBox.hidden = false;
    $('#stock-alerts-list').textContent = lowProducts
      .map(p => `${p.name}: ${Number(p.stock)} disp. (mín. ${Number(p.min_stock ?? 0)})`)
      .join(' | ');
  } else {
    alertsBox.hidden = true;
  }

  const list = products.filter(p => {
    if (!term) return true;
    return `${p.name || ''} ${p.barcode || ''} ${p.category?.name || ''}`.toLowerCase().includes(term);
  });

  if (!list.length) {
    body.innerHTML = '<tr><td colspan="8">Nenhum produto encontrado no estoque.</td></tr>';
    return;
  }

  body.innerHTML = list.map(p => {
    const low = isLowStock(p);
    const hasCost = p.cost_price !== null && p.cost_price !== undefined && p.cost_price !== '';
    return `<tr>
      <td><strong>${esc(p.name)}</strong></td>
      <td>${p.barcode ? esc(p.barcode) : '<span class="muted">Sem código</span>'}</td>
      <td><strong>${Number(p.stock)}</strong></td>
      <td>${Number(p.min_stock ?? 0)}</td>
      <td>${p.expiration_date ? esc(shortDateLabel(p.expiration_date)) : '<span class="muted">Não informada</span>'}</td>
      <td>${hasCost ? money(p.cost_price) : '<span class="pill warn">Sem custo</span>'}</td>
      <td><span class="pill ${low ? 'danger' : 'good'}">${low ? 'Estoque baixo' : 'Normal'}</span></td>
      <td>
        <button type="button" class="table-action" data-move-stock="${esc(p.id)}" data-move-type="in">+ Entrada</button>
        <button type="button" class="table-action" data-move-stock="${esc(p.id)}" data-move-type="out">- Saída</button>
        <button type="button" class="table-action" data-move-stock="${esc(p.id)}" data-move-type="adjust_positive">Ajuste</button>
      </td>
    </tr>`;
  }).join('');
}

function productNameById(id) {
  return products.find(p => p.id === id)?.name || id || 'Produto';
}

function renderStockMovements() {
  const body = $('#stock-movements-table');
  if (!body) return;
  if (!stockMovements.length) {
    body.innerHTML = '<tr><td colspan="6">Nenhuma movimentação registrada até o momento.</td></tr>';
    return;
  }
  body.innerHTML = stockMovements.map(m => {
    const qtyNum = Number(m.quantity ?? m.delta ?? 0);
    const typeKey = m.movement_type || m.type || '';
    const isPositive = ['in', 'return', 'cancel', 'adjust_positive'].includes(typeKey) || (typeKey === 'adjustment' && qtyNum > 0);
    const unitCost = m.unit_cost !== null && m.unit_cost !== undefined && m.unit_cost !== '' ? money(m.unit_cost) : '—';
    const reason = m.reason || m.notes || m.observation || '—';
    return `<tr>
      <td>${esc(dateLabel(m.created_at))}</td>
      <td><strong>${esc(m.product_name || productNameById(m.product_id))}</strong></td>
      <td><span class="pill ${isPositive ? 'good' : 'warn'}">${esc(movementTypeLabel(typeKey))}</span></td>
      <td><strong>${isPositive && qtyNum > 0 ? '+' : ''}${qtyNum}</strong></td>
      <td>${esc(unitCost)}</td>
      <td>${esc(reason)}</td>
    </tr>`;
  }).join('');
}

function renderCategories() {
  const body=$('#categories-table');
  if (!categories.length) { body.innerHTML='<tr><td colspan="5">Nenhuma categoria cadastrada.</td></tr>'; return; }
  body.innerHTML=categories.map(c=>`<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.slug)}</td><td>${esc(c.description||'—')}</td><td><span class="pill ${c.is_active?'good':'muted-pill'}">${c.is_active?'Ativa':'Inativa'}</span></td><td><button type="button" class="table-action" data-edit-category="${esc(c.id)}">Editar</button></td></tr>`).join('');
}
function orderRow(o, recent=false) {
  return `<tr><td><strong>${esc(o.order_number)}</strong></td><td>${esc(o.customer_name)}</td><td>${dateLabel(o.created_at)}</td><td>${money(o.total)}</td><td><span class="pill">${esc(statusLabel(o.status))}</span></td>${recent?'':`<td><button type="button" class="table-action" data-edit-order="${esc(o.id)}">Gerenciar</button></td>`}</tr>`;
}
function renderOrders() {
  const term=($('#order-search')?.value||'').toLowerCase().trim();
  const list=orders.filter(o=>`${o.order_number} ${o.customer_name} ${o.customer_phone}`.toLowerCase().includes(term));
  $('#orders-table').innerHTML=list.length?list.map(o=>orderRow(o)).join(''):'<tr><td colspan="6">Nenhum pedido encontrado.</td></tr>';
}
function renderRecentOrders() {
  $('#recent-orders').innerHTML=orders.length?orders.slice(0,8).map(o=>orderRow(o,true)).join(''):'<tr><td colspan="5">Ainda não há pedidos.</td></tr>';
}
function fillCategorySelect(selected='') {
  $('#product-category').innerHTML='<option value="">Sem categoria</option>'+categories.filter(c=>c.is_active).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  $('#product-category').value=selected || '';
}
function switchSection(name) {
  document.querySelectorAll('.page-section').forEach(s=>s.hidden=true);
  $('#section-'+name).hidden=false;
  document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.section===name));
  const labels={
    overview:'Visão geral',
    products:'Produtos',
    stock:'Estoque',
    categories:'Categorias',
    banners:'Banners / Slides',
    reels:'Reels (Instagram)',
    orders:'Pedidos',
    reports:'Relatórios PDF'
  };
  $('#page-title').textContent=labels[name]||'Painel';
  if (name === 'reports') renderReportView();
  if (name === 'banners' && !banners.length) {
    loadBanners();
  }
  if (name === 'reels' && !reels.length) {
    loadReels();
  }
}

/* Banners / Slides */
function openNewBanner() {
  $('#banner-form').reset();
  $('#banner-id').value = '';
  $('#banner-dialog-title').textContent = 'Novo slide';
  $('#banner-eyebrow').value = 'NOVIDADES DA SEMANA';
  $('#banner-cta-label').value = 'Explorar produtos';
  $('#banner-cta-url').value = '#produtos';
  $('#banner-sort-order').value = String(banners.length + 1);
  $('#banner-active').checked = true;
  $('#banner-current-image').innerHTML = '';
  setMessage('#banner-message', '');
  openDialog('banner-dialog');
}

function openEditBanner(id) {
  const b = banners.find(x => x.id === id);
  if (!b) return;
  $('#banner-form').reset();
  $('#banner-id').value = b.id;
  $('#banner-dialog-title').textContent = 'Editar slide';
  $('#banner-eyebrow').value = b.eyebrow || '';
  $('#banner-title').value = b.title || '';
  $('#banner-subtitle').value = b.subtitle || '';
  $('#banner-cta-label').value = b.cta_label || '';
  $('#banner-cta-url').value = b.cta_url || '#produtos';
  $('#banner-sort-order').value = String(b.sort_order ?? 0);
  $('#banner-image-url').value = b.image_url || '';
  $('#banner-active').checked = !!b.is_active;
  $('#banner-current-image').innerHTML = b.image_url
    ? `<div class="image-chip"><img src="${esc(b.image_url)}" alt="Imagem do slide"><span>Atual</span></div>`
    : '';
  setMessage('#banner-message', '');
  openDialog('banner-dialog');
}

$('#banner-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#save-banner');
  btn.disabled = true;
  btn.textContent = 'Salvando…';
  try {
    const id = $('#banner-id').value;
    const file = $('#banner-image-file').files[0];
    let imageUrl = $('#banner-image-url').value.trim() || null;
    if (file) {
      imageUrl = await uploadImage(file, 'banners');
    }
    const payload = {
      eyebrow: $('#banner-eyebrow').value.trim() || 'KELLY BEAUTY STORE',
      title: $('#banner-title').value.trim(),
      subtitle: $('#banner-subtitle').value.trim() || null,
      cta_label: $('#banner-cta-label').value.trim() || null,
      cta_url: $('#banner-cta-url').value.trim() || '#produtos',
      image_url: imageUrl,
      sort_order: Number($('#banner-sort-order').value || 0),
      is_active: $('#banner-active').checked
    };
    if (!payload.title) throw new Error('Informe o título principal do slide.');
    if (!Number.isInteger(payload.sort_order)) throw new Error('A ordem deve ser um número inteiro.');

    const result = id
      ? await db.from('store_banners').update(payload).eq('id', id)
      : await db.from('store_banners').insert(payload);
    if (result.error) throw result.error;

    closeDialog('banner-dialog');
    await loadBanners();
    notify('Slide salvo com sucesso.');
  } catch (err) {
    console.error(err);
    setMessage('#banner-message', err.message || 'Falha ao salvar slide.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar slide';
  }
});

$('#new-banner').addEventListener('click', openNewBanner);
$('#banners-table').addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-banner]');
  if (editBtn) { openEditBanner(editBtn.dataset.editBanner); return; }

  const toggleBtn = e.target.closest('[data-toggle-banner]');
  if (toggleBtn) {
    const b = banners.find(x => x.id === toggleBtn.dataset.toggleBanner);
    if (!b) return;
    const { error } = await db.from('store_banners').update({ is_active: !b.is_active }).eq('id', b.id);
    if (error) { notify(error.message, true); return; }
    await loadBanners();
    notify(!b.is_active ? 'Slide ativado.' : 'Slide ocultado.');
    return;
  }

  const delBtn = e.target.closest('[data-delete-banner]');
  if (delBtn) {
    const b = banners.find(x => x.id === delBtn.dataset.deleteBanner);
    if (!b) return;
    if (!window.confirm(`Excluir o slide "${b.title}"?`)) return;
    const { error } = await db.from('store_banners').delete().eq('id', b.id);
    if (error) { notify(error.message, true); return; }
    await loadBanners();
    notify('Slide excluído.');
  }
});

/* Reels (Instagram) */
function cleanInstagramUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    u.search = '';
    u.hash = '';
    if (!u.pathname.endsWith('/')) u.pathname += '/';
    return u.toString();
  } catch {
    return String(raw || '').trim();
  }
}

async function loadReels() {
  const { data, error } = await db.from('store_reels')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('Falha ao carregar store_reels:', error.message);
    reels = [];
    renderReels();
    return;
  }
  reels = data || [];
  renderReels();
}

function renderReels() {
  const body = $('#reels-table');
  if (!body) return;
  if (!reels.length) {
    body.innerHTML = '<tr><td colspan="5">Nenhum Reel cadastrado. Clique em "+ Novo Reel" para adicionar.</td></tr>';
    return;
  }
  body.innerHTML = reels.map(r => `<tr>
    <td><strong>${esc(r.title || 'Sem título')}</strong></td>
    <td><a href="${esc(r.reel_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--rose-dark);text-decoration:underline;">Abrir no Instagram</a></td>
    <td>${Number(r.sort_order ?? 0)}</td>
    <td><span class="pill ${r.is_active ? 'good' : 'muted-pill'}">${r.is_active ? 'Ativo' : 'Oculto'}</span></td>
    <td>
      <div class="banner-row-actions" style="margin-top:0">
        <button type="button" class="table-action" data-edit-reel="${esc(r.id)}">Editar</button>
        <button type="button" class="table-action" data-toggle-reel="${esc(r.id)}">${r.is_active ? 'Ocultar' : 'Ativar'}</button>
        <button type="button" class="table-action" data-delete-reel="${esc(r.id)}">Excluir</button>
      </div>
    </td>
  </tr>`).join('');
}

function openNewReel() {
  $('#reel-form').reset();
  $('#reel-id').value = '';
  $('#reel-dialog-title').textContent = 'Novo Reel';
  $('#reel-sort-order').value = String(reels.length + 1);
  $('#reel-active').checked = true;
  setMessage('#reel-message', '');
  openDialog('reel-dialog');
}

function openEditReel(id) {
  const r = reels.find(x => x.id === id);
  if (!r) return;
  $('#reel-form').reset();
  $('#reel-id').value = r.id;
  $('#reel-dialog-title').textContent = 'Editar Reel';
  $('#reel-title').value = r.title || '';
  $('#reel-url').value = r.reel_url || '';
  $('#reel-sort-order').value = String(r.sort_order ?? 0);
  $('#reel-active').checked = !!r.is_active;
  setMessage('#reel-message', '');
  openDialog('reel-dialog');
}

$('#new-reel')?.addEventListener('click', openNewReel);

$('#reel-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#save-reel');
  btn.disabled = true;
  btn.textContent = 'Salvando…';
  try {
    const id = $('#reel-id').value;
    const payload = {
      title: $('#reel-title').value.trim() || null,
      reel_url: cleanInstagramUrl($('#reel-url').value),
      sort_order: Number($('#reel-sort-order').value || 0),
      is_active: $('#reel-active').checked
    };
    if (!payload.reel_url.includes('instagram.com')) {
      throw new Error('Cole um link válido do Instagram.');
    }
    const result = id
      ? await db.from('store_reels').update(payload).eq('id', id)
      : await db.from('store_reels').insert(payload);
    if (result.error) throw result.error;

    closeDialog('reel-dialog');
    await loadReels();
    notify('Reel salvo com sucesso.');
  } catch (err) {
    setMessage('#reel-message', err.message || 'Falha ao salvar Reel.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar Reel';
  }
});

$('#reels-table')?.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-reel]');
  if (editBtn) { openEditReel(editBtn.dataset.editReel); return; }

  const toggleBtn = e.target.closest('[data-toggle-reel]');
  if (toggleBtn) {
    const r = reels.find(x => x.id === toggleBtn.dataset.toggleReel);
    if (!r) return;
    const { error } = await db.from('store_reels').update({ is_active: !r.is_active }).eq('id', r.id);
    if (error) { notify(error.message, true); return; }
    await loadReels();
    notify(!r.is_active ? 'Reel ativado.' : 'Reel ocultado.');
    return;
  }

  const delBtn = e.target.closest('[data-delete-reel]');
  if (delBtn) {
    const r = reels.find(x => x.id === delBtn.dataset.deleteReel);
    if (!r) return;
    if (!window.confirm(`Excluir o Reel "${r.title || r.reel_url}"?`)) return;
    const { error } = await db.from('store_reels').delete().eq('id', r.id);
    if (error) { notify(error.message, true); return; }
    await loadReels();
    notify('Reel excluído.');
  }
});

/* Produtos */
function openNewProduct() {
  $('#product-form').reset(); $('#product-id').value=''; $('#product-dialog-title').textContent='Novo produto';
  $('#product-active').checked=true; $('#product-min-stock').value='0'; $('#product-cost').value=''; $('#product-expiration').value=''; $('#product-barcode').value='';
  editingGallery=[]; $('#current-images').innerHTML='';
  fillCategorySelect(); setMessage('#product-message','');
  openDialog('product-dialog');
}
function openEditProduct(id) {
  const p=products.find(x=>x.id===id); if(!p)return;
  $('#product-form').reset();
  $('#product-id').value=p.id; $('#product-name').value=p.name||'';
  $('#product-description').value=p.description||''; $('#product-price').value=p.price;
  $('#product-compare').value=p.compare_at_price??'';
  $('#product-cost').value=(p.cost_price===null||p.cost_price===undefined)?'':p.cost_price;
  $('#product-min-stock').value=p.min_stock??0;
  $('#product-stock').value=p.stock;
  $('#product-expiration').value=p.expiration_date ? String(p.expiration_date).slice(0,10) : '';
  $('#product-barcode').value=p.barcode||'';
  $('#product-active').checked=!!p.is_active; $('#product-dialog-title').textContent='Editar produto';
  fillCategorySelect(p.category_id);
  editingGallery=Array.isArray(p.gallery)?[...p.gallery]:[];
  const urls=[p.image_url,...editingGallery].filter(Boolean);
  $('#current-images').innerHTML=urls.map((url,i)=>`<div class="image-chip"><img src="${esc(url)}" alt="Imagem atual"><span>${i===0?'Principal':'Galeria'}</span></div>`).join('');
  setMessage('#product-message','');
  openDialog('product-dialog');
}

async function uploadImage(file, folder='products') {
  if (!file) return null;
  const allowed=['image/jpeg','image/png','image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Formato de imagem não permitido. Use JPG, PNG ou WebP.');
  if (file.size>5*1024*1024) throw new Error('A imagem ultrapassa 5 MB. Reduza o arquivo e tente novamente.');
  const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' })[file.type];
  const path=`${folder}/${crypto.randomUUID()}.${ext}`;
  const {error}=await db.storage.from('product-images').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
  if(error) throw error;
  const {data}=db.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
}

$('#product-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const btn=$('#save-product'); btn.disabled=true; btn.textContent='Salvando…';
  try {
    const id=$('#product-id').value;
    let imageUrl=null;
    const mainFile=$('#product-image').files[0];
    if(mainFile) imageUrl=await uploadImage(mainFile);
    const galleryFiles=[...$('#product-gallery').files];
    const newGallery=[];
    for(const file of galleryFiles) newGallery.push(await uploadImage(file,'gallery'));
    const costRaw = $('#product-cost').value;
    const minStockRaw = $('#product-min-stock').value;
    const expRaw = $('#product-expiration').value;
    const barcodeRaw = $('#product-barcode').value.trim();

    const payload={
      name:$('#product-name').value.trim(),
      slug:slugify($('#product-name').value),
      description:$('#product-description').value.trim(),
      price:Number($('#product-price').value),
      compare_at_price:$('#product-compare').value===''?null:Number($('#product-compare').value),
      cost_price:costRaw===''?null:Number(costRaw),
      min_stock:minStockRaw===''?0:Number(minStockRaw),
      stock:Number($('#product-stock').value),
      expiration_date:expRaw||null,
      barcode:barcodeRaw||null,
      category_id:$('#product-category').value||null,
      is_active:$('#product-active').checked,
      gallery:[...editingGallery,...newGallery]
    };
    if(!payload.name||!Number.isFinite(payload.price)||payload.price<0||!Number.isInteger(payload.stock)||payload.stock<0||!Number.isInteger(payload.min_stock)||payload.min_stock<0) {
      throw new Error('Confira nome, preço, estoque e estoque mínimo.');
    }
    if(payload.cost_price!==null && (!Number.isFinite(payload.cost_price) || payload.cost_price<0)) {
      throw new Error('Preço de custo inválido.');
    }
    if(imageUrl) payload.image_url=imageUrl;
    else if(!id) payload.image_url=null;
    let result;
    if(id) result=await db.from('products').update(payload).eq('id',id);
    else result=await db.from('products').insert(payload);
    if(result.error) throw result.error;
    closeDialog('product-dialog'); await loadProducts(); renderOverview(); notify('Produto salvo com sucesso.');
  } catch(err) { console.error(err); setMessage('#product-message',err.message||'Falha ao salvar produto.',true); }
  finally { btn.disabled=false; btn.textContent='Salvar produto'; }
});

$('#new-product').addEventListener('click',openNewProduct);
$('#product-search').addEventListener('input',renderProducts);
$('#products-table').addEventListener('click',e=>{const b=e.target.closest('[data-edit-product]');if(b)openEditProduct(b.dataset.editProduct);});

/* Estoque e RPC manage_stock */
function populateMovementProductSelect(selectedId='') {
  const select = $('#movement-product');
  select.innerHTML = '<option value="">Selecione um produto…</option>' +
    products.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (atual: ${Number(p.stock)} un.${p.barcode ? ` · ${esc(p.barcode)}` : ''})</option>`).join('');
  select.value = selectedId || (products[0]?.id || '');
}

function openStockMovement(productId='', presetType='in') {
  $('#stock-movement-form').reset();
  populateMovementProductSelect(productId);
  $('#movement-type').value = presetType || 'in';
  $('#movement-qty').value = '1';
  const prod = products.find(p => p.id === (productId || $('#movement-product').value));
  $('#movement-barcode').value = prod?.barcode || '';
  $('#movement-unit-cost').value = (prod?.cost_price !== null && prod?.cost_price !== undefined) ? prod.cost_price : '';
  $('#movement-expiration').value = prod?.expiration_date ? String(prod.expiration_date).slice(0,10) : '';
  setMessage('#stock-message', '');
  openDialog('stock-movement-dialog');
}

function findProductByBarcode(code) {
  const clean = String(code || '').trim().toLowerCase();
  if (!clean) return null;
  return products.find(p => String(p.barcode || '').trim().toLowerCase() === clean) || null;
}

$('#movement-product').addEventListener('change', () => {
  const prod = products.find(p => p.id === $('#movement-product').value);
  if (prod) {
    $('#movement-barcode').value = prod.barcode || '';
    if ($('#movement-unit-cost').value === '' && prod.cost_price !== null && prod.cost_price !== undefined) {
      $('#movement-unit-cost').value = prod.cost_price;
    }
    if (!$('#movement-expiration').value && prod.expiration_date) {
      $('#movement-expiration').value = String(prod.expiration_date).slice(0,10);
    }
  }
});

$('#movement-barcode').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const match = findProductByBarcode($('#movement-barcode').value);
    if (match) {
      $('#movement-product').value = match.id;
      setMessage('#stock-message', `Produto localizado: ${match.name}`, false);
    } else {
      setMessage('#stock-message', 'Código não encontrado entre os produtos cadastrados.', true);
    }
  }
});

async function executeManageStockRpc(params) {
  const attempts = [
    {
      p_product_id: params.productId,
      p_movement_type: params.movementType,
      p_quantity: params.quantity,
      p_unit_cost: params.unitCost,
      p_reason: params.reason,
      p_expiration_date: params.expirationDate
    },
    {
      p_product_id: params.productId,
      p_type: params.movementType,
      p_quantity: params.quantity,
      p_unit_cost: params.unitCost,
      p_reason: params.reason
    },
    {
      p_product_id: params.productId,
      p_movement_type: params.movementType,
      p_quantity: params.quantity,
      p_reason: params.reason
    }
  ];

  let lastError = null;
  for (const args of attempts) {
    const { data, error } = await db.rpc('manage_stock', args);
    if (!error) return data;
    lastError = error;
    const msg = String(error.message || '').toLowerCase();
    if (!msg.includes('function') && !msg.includes('argument') && !msg.includes('parameter') && !msg.includes('schema cache')) {
      throw error;
    }
  }
  throw lastError || new Error('Não foi possível executar manage_stock.');
}

$('#stock-movement-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#save-movement');
  btn.disabled = true;
  btn.textContent = 'Salvando…';
  try {
    const productId = $('#movement-product').value;
    const movementType = $('#movement-type').value;
    const quantity = Number($('#movement-qty').value);
    const unitCostRaw = $('#movement-unit-cost').value;
    const unitCost = unitCostRaw === '' ? null : Number(unitCostRaw);
    const expirationDate = $('#movement-expiration').value || null;
    const reason = $('#movement-reason').value.trim() || null;

    if (!productId) throw new Error('Selecione um produto.');
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Informe uma quantidade inteira maior que zero.');
    if (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) throw new Error('Custo unitário inválido.');

    await executeManageStockRpc({
      productId,
      movementType,
      quantity,
      unitCost,
      reason,
      expirationDate
    });

    const prodUpdate = {};
    if (unitCost !== null) prodUpdate.cost_price = unitCost;
    if (expirationDate) prodUpdate.expiration_date = expirationDate;
    if (Object.keys(prodUpdate).length > 0) {
      await db.from('products').update(prodUpdate).eq('id', productId);
    }

    closeDialog('stock-movement-dialog');
    await Promise.all([loadProducts(), loadStockMovements()]);
    renderOverview();
    notify('Movimentação de estoque registrada com sucesso.');
  } catch (err) {
    console.error(err);
    setMessage('#stock-message', err.message || 'Falha ao movimentar estoque.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Registrar movimentação';
  }
});

$('#new-movement-button').addEventListener('click', () => openStockMovement('', 'in'));
$('#stock-search').addEventListener('input', renderStockSection);
$('#stock-table').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-move-stock]');
  if (btn) openStockMovement(btn.dataset.moveStock, btn.dataset.moveType || 'in');
});

/* Leitor de código de barras (Câmara + USB/Bluetooth + Manual) */
function updateScannerPreview(code) {
  const clean = String(code || '').trim();
  const preview = $('#scanner-product-preview');
  if (!clean) {
    preview.textContent = 'Digite ou escaneie um código para localizar o produto.';
    return;
  }
  const found = findProductByBarcode(clean);
  if (found) {
    preview.innerHTML = `<strong>Produto encontrado: ${esc(found.name)}</strong> · Estoque: ${Number(found.stock)} · Preço: ${money(found.price)}`;
  } else {
    preview.innerHTML = `Código <strong>${esc(clean)}</strong> ainda não vinculado a um produto. Você pode usar este código ao cadastrar ou editar.`;
  }
}

async function acquireCameraStream() {
  const constraintsList = [
    { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
    { video: { facingMode: { ideal: 'environment' } }, audio: false },
    { video: true, audio: false }
  ];
  let lastErr = null;
  for (const constraints of constraintsList) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'SecurityError')) {
        throw err;
      }
    }
  }
  throw lastErr || new Error('Falha ao obter fluxo de vídeo.');
}

async function startCameraScanner() {
  const statusEl = $('#scanner-camera-status');
  const videoEl = $('#scanner-video');
  stopCameraScanner();

  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    statusEl.textContent = 'A câmara exige HTTPS. Use leitor físico USB/Bluetooth ou digite o código manualmente.';
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    statusEl.textContent = 'Câmara indisponível neste navegador. Use leitor físico ou digite manualmente.';
    return;
  }

  try {
    scannerStream = await acquireCameraStream();
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');
    videoEl.muted = true;
    videoEl.srcObject = scannerStream;
    await videoEl.play();

    if ('BarcodeDetector' in window) {
      try {
        scannerDetector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code']
        });
      } catch (_) {
        scannerDetector = new window.BarcodeDetector();
      }
      statusEl.textContent = 'Câmara ativa. Aponte para o código de barras…';
      const scanLoop = async () => {
        if (!scannerStream || !scannerDetector) return;
        if (videoEl.readyState >= 2) {
          try {
            const codes = await scannerDetector.detect(videoEl);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              const val = String(codes[0].rawValue).trim();
              if (val && $('#scanner-manual-input').value !== val) {
                $('#scanner-manual-input').value = val;
                updateScannerPreview(val);
                statusEl.textContent = `Código lido pela câmara: ${val}`;
              }
            }
          } catch (_) {}
        }
        scannerFrameId = window.requestAnimationFrame(scanLoop);
      };
      scannerFrameId = window.requestAnimationFrame(scanLoop);
    } else if (window.ZXing && typeof window.ZXing.BrowserMultiFormatReader === 'function') {
      scannerZxingReader = new window.ZXing.BrowserMultiFormatReader();
      statusEl.textContent = 'Câmara ativa (leitor ótico). Aponte para o código de barras…';
      scannerZxingReader.decodeFromVideoElement(videoEl, (result) => {
        if (!scannerZxingReader) return;
        if (result && typeof result.getText === 'function') {
          const val = String(result.getText()).trim();
          if (val && $('#scanner-manual-input').value !== val) {
            $('#scanner-manual-input').value = val;
            updateScannerPreview(val);
            statusEl.textContent = `Código lido pela câmara: ${val}`;
          }
        }
      }).catch(() => {});
    } else {
      statusEl.textContent = 'Câmara aberta. Este navegador não possui leitura ótica nativa — use leitor USB/Bluetooth ou digite o código.';
    }
  } catch (err) {
    const errName = err && err.name ? err.name : '';
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      statusEl.textContent = 'Permissão da câmara negada. Ative em Definições do site / navegador ou use leitor físico/manual.';
    } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      statusEl.textContent = 'Nenhuma câmara encontrada no dispositivo. Use leitor físico ou digite manualmente.';
    } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
      statusEl.textContent = 'A câmara está em uso por outro aplicativo. Feche outros apps ou use leitor físico/manual.';
    } else {
      statusEl.textContent = 'Não foi possível iniciar a câmara. Use leitor físico USB/Bluetooth ou digitação manual.';
    }
  }
}

function stopCameraScanner() {
  if (scannerFrameId) {
    window.cancelAnimationFrame(scannerFrameId);
    scannerFrameId = null;
  }
  if (scannerZxingReader) {
    try { scannerZxingReader.reset(); } catch (_) {}
    scannerZxingReader = null;
  }
  if (scannerStream) {
    scannerStream.getTracks().forEach(t => t.stop());
    scannerStream = null;
  }
  const videoEl = $('#scanner-video');
  if (videoEl) {
    try { videoEl.pause(); } catch (_) {}
    videoEl.srcObject = null;
  }
  scannerDetector = null;
}

function openBarcodeScanner(targetInputId = null) {
  scannerTargetInputId = targetInputId;
  setMessage('#scanner-message', '');
  const initialVal = targetInputId && $('#' + targetInputId) ? $('#' + targetInputId).value : '';
  $('#scanner-manual-input').value = initialVal;
  updateScannerPreview(initialVal);
  openDialog('barcode-scanner-dialog');
  window.setTimeout(() => {
    $('#scanner-manual-input').focus();
    startCameraScanner();
  }, 80);
}

function applyScannedCode(code) {
  const clean = String(code || '').trim();
  if (!clean) {
    setMessage('#scanner-message', 'Informe ou escaneie um código de barras.', true);
    return;
  }
  if (scannerTargetInputId && $('#' + scannerTargetInputId)) {
    $('#' + scannerTargetInputId).value = clean;
    if (scannerTargetInputId === 'movement-barcode') {
      const match = findProductByBarcode(clean);
      if (match) $('#movement-product').value = match.id;
    }
    closeDialog('barcode-scanner-dialog');
    notify(`Código ${clean} aplicado.`);
    return;
  }

  const found = findProductByBarcode(clean);
  closeDialog('barcode-scanner-dialog');
  if (found) {
    switchSection('stock');
    $('#stock-search').value = clean;
    renderStockSection();
    openStockMovement(found.id, 'in');
  } else {
    openNewProduct();
    $('#product-barcode').value = clean;
    notify(`Código ${clean} não cadastrado — preenchido no novo produto.`);
  }
}

$('#quick-scan-button').addEventListener('click', () => openBarcodeScanner(null));
$('#stock-scan-button').addEventListener('click', () => openBarcodeScanner('movement-barcode'));
document.querySelectorAll('[data-open-scanner]').forEach(btn => {
  btn.addEventListener('click', () => openBarcodeScanner(btn.dataset.openScanner));
});
$('#scanner-manual-input').addEventListener('input', (e) => updateScannerPreview(e.target.value));
$('#scanner-manual-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    applyScannedCode($('#scanner-manual-input').value);
  }
});
$('#scanner-confirm-btn').addEventListener('click', () => applyScannedCode($('#scanner-manual-input').value));

/* Categorias */
function openNewCategory() {
  $('#category-form').reset(); $('#category-id').value=''; $('#category-dialog-title').textContent='Nova categoria'; $('#category-active').checked=true;
  setMessage('#category-message',''); openDialog('category-dialog');
}
function openEditCategory(id) {
  const c=categories.find(x=>x.id===id);if(!c)return;
  $('#category-id').value=c.id;$('#category-name').value=c.name;$('#category-slug').value=c.slug;
  $('#category-description').value=c.description||'';$('#category-active').checked=!!c.is_active;
  $('#category-dialog-title').textContent='Editar categoria';setMessage('#category-message','');openDialog('category-dialog');
}
$('#category-name').addEventListener('input',()=>{if(!$('#category-id').value)$('#category-slug').value=slugify($('#category-name').value);});
$('#category-form').addEventListener('submit',async e=>{
  e.preventDefault();const btn=$('#save-category');btn.disabled=true;
  try{
    const id=$('#category-id').value;
    const payload={name:$('#category-name').value.trim(),slug:slugify($('#category-slug').value),description:$('#category-description').value.trim(),is_active:$('#category-active').checked};
    if(!payload.name||!payload.slug)throw new Error('Informe o nome da categoria.');
    const result=id?await db.from('categories').update(payload).eq('id',id):await db.from('categories').insert(payload);
    if(result.error)throw result.error;
    closeDialog('category-dialog');await loadCategories();populateReportSelects();notify('Categoria salva com sucesso.');
  }catch(err){setMessage('#category-message',err.message||'Falha ao salvar categoria.',true);}
  finally{btn.disabled=false;}
});
$('#new-category').addEventListener('click',openNewCategory);
$('#categories-table').addEventListener('click',e=>{const b=e.target.closest('[data-edit-category]');if(b)openEditCategory(b.dataset.editCategory);});

/* Pedidos */
function openEditOrder(id) {
  const o=orders.find(x=>x.id===id);if(!o)return;
  $('#order-form').reset();$('#order-id').value=o.id;$('#order-dialog-title').textContent=`Pedido ${o.order_number}`;
  $('#order-status').value=o.status;$('#order-subtotal').value=Number(o.subtotal||0).toFixed(2);
  $('#order-shipping').value=Number(o.shipping_fee||0).toFixed(2);$('#order-total').value=Number(o.total||0).toFixed(2);
  $('#order-payment').value=o.payment_method||'';$('#order-tracking').value=o.tracking_code||'';$('#order-notes').value=o.admin_notes||'';
  const address=o.shipping_address||{};
  const addressText=[address.street,address.number,address.complement,address.neighborhood,address.city,address.state,address.postal_code].filter(Boolean).join(', ');
  const itemRows=(o.order_items||[]).map(i=>`<li>${esc(i.product_name)} — ${i.quantity} × ${money(i.unit_price)} = ${money(i.line_total)}</li>`).join('');
  $('#order-summary').innerHTML=`<p><strong>${esc(o.customer_name)}</strong> · ${esc(o.customer_phone||'')}</p><p>${esc(addressText||'Endereço não informado')}</p><ul>${itemRows||'<li>Itens não disponíveis</li>'}</ul>`;
  setMessage('#order-message','');openDialog('order-dialog');
}
$('#order-shipping').addEventListener('input',()=>{
  const subtotal=Number($('#order-subtotal').value||0),fee=Number($('#order-shipping').value||0);
  $('#order-total').value=Math.max(0,subtotal+fee).toFixed(2);
});
$('#order-form').addEventListener('submit',async e=>{
  e.preventDefault();const btn=$('#save-order');btn.disabled=true;btn.textContent='Salvando…';
  try{
    const id=$('#order-id').value;
    const subtotal=Number($('#order-subtotal').value),shipping=Number($('#order-shipping').value);
    if(!Number.isFinite(shipping)||shipping<0)throw new Error('O frete deve ser zero ou maior.');
    const payload={
      status:$('#order-status').value,shipping_fee:shipping,total:subtotal+shipping,
      payment_method:$('#order-payment').value.trim()||null,
      tracking_code:$('#order-tracking').value.trim()||null,
      admin_notes:$('#order-notes').value.trim()||null,
      updated_at:new Date().toISOString()
    };
    const {error}=await db.from('orders').update(payload).eq('id',id);
    if(error)throw error;
    closeDialog('order-dialog');await loadOrders();renderOverview();renderReportView();notify('Pedido atualizado com sucesso.');
  }catch(err){console.error(err);setMessage('#order-message',err.message||'Falha ao atualizar pedido.',true);}
  finally{btn.disabled=false;btn.textContent='Salvar pedido';}
});
$('#orders-table').addEventListener('click',e=>{const b=e.target.closest('[data-edit-order]');if(b)openEditOrder(b.dataset.editOrder);});
$('#order-search').addEventListener('input',renderOrders);

/* Relatórios PDF (Vendas, Estoque e Lucro/Rentabilidade) */
function populateReportSelects() {
  const catSel = $('#report-category');
  const prodSel = $('#report-product');
  const prevCat = catSel.value;
  const prevProd = prodSel.value;

  catSel.innerHTML = '<option value="">Todas as categorias</option>' +
    categories.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  catSel.value = prevCat;

  prodSel.innerHTML = '<option value="">Todos os produtos</option>' +
    products.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  prodSel.value = prevProd;
}

function getReportFilters() {
  const fromStr = $('#report-date-from')?.value || '';
  const toStr = $('#report-date-to')?.value || '';
  const categoryId = $('#report-category')?.value || '';
  const productId = $('#report-product')?.value || '';

  const fromDate = fromStr ? new Date(`${fromStr}T00:00:00`) : null;
  const toDate = toStr ? new Date(`${toStr}T23:59:59.999`) : null;
  return { fromDate, toDate, categoryId, productId };
}

function buildReportDataset() {
  const { fromDate, toDate, categoryId, productId } = getReportFilters();
  const productMap = new Map(products.map(p => [p.id, p]));
  const productByName = new Map(products.map(p => [String(p.name || '').toLowerCase(), p]));

  if (activeReportTab === 'sales') {
    const validOrders = orders.filter(o => {
      if (o.status === 'canceled') return false;
      const d = new Date(o.created_at);
      if (fromDate && (Number.isNaN(d.getTime()) || d < fromDate)) return false;
      if (toDate && (Number.isNaN(d.getTime()) || d > toDate)) return false;
      const items = o.order_items || [];
      if (categoryId) {
        const matchCat = items.some(it => {
          const prod = productMap.get(it.product_id) || productByName.get(String(it.product_name || '').toLowerCase());
          return prod && prod.category_id === categoryId;
        });
        if (!matchCat) return false;
      }
      if (productId) {
        const targetProd = productMap.get(productId);
        const matchProd = items.some(it =>
          it.product_id === productId ||
          (targetProd && String(it.product_name || '').toLowerCase() === String(targetProd.name || '').toLowerCase())
        );
        if (!matchProd) return false;
      }
      return true;
    });

    const totalOrders = validOrders.length;
    const totalShipping = validOrders.reduce((s, o) => s + Number(o.shipping_fee || 0), 0);
    const totalRevenue = validOrders.reduce((s, o) => s + Number(o.total || 0), 0);

    return {
      title: 'Relatório de Vendas',
      kpis: [
        { label: 'Pedidos no período', value: String(totalOrders) },
        { label: 'Total de fretes', value: money(totalShipping) },
        { label: 'Faturamento total', value: money(totalRevenue) },
        { label: 'Ticket médio', value: money(totalOrders ? totalRevenue / totalOrders : 0) }
      ],
      headers: ['Pedido', 'Cliente', 'Data', 'Frete', 'Total', 'Status'],
      rows: validOrders.map(o => ({
        cells: [
          o.order_number || '—',
          o.customer_name || '—',
          dateLabel(o.created_at),
          money(o.shipping_fee || 0),
          money(o.total || 0),
          statusLabel(o.status)
        ]
      }))
    };
  }

  if (activeReportTab === 'stock') {
    const filteredProducts = products.filter(p => {
      if (categoryId && p.category_id !== categoryId) return false;
      if (productId && p.id !== productId) return false;
      if (fromDate || toDate) {
        const exp = p.expiration_date ? new Date(`${String(p.expiration_date).slice(0, 10)}T12:00:00`) : null;
        if (!exp || Number.isNaN(exp.getTime())) return false;
        if (fromDate && exp < fromDate) return false;
        if (toDate && exp > toDate) return false;
      }
      return true;
    });

    const totalUnits = filteredProducts.reduce((s, p) => s + Number(p.stock || 0), 0);
    const lowCount = filteredProducts.filter(isLowStock).length;
    const totalCostStock = filteredProducts.reduce((s, p) => {
      const c = Number(p.cost_price);
      return s + (Number.isFinite(c) ? c * Number(p.stock || 0) : 0);
    }, 0);

    return {
      title: 'Relatório de Estoque',
      kpis: [
        { label: 'Produtos listados', value: String(filteredProducts.length) },
        { label: 'Unidades em estoque', value: String(totalUnits) },
        { label: 'Estoque baixo', value: String(lowCount) },
        { label: 'Custo total em estoque', value: money(totalCostStock) }
      ],
      headers: ['Produto', 'Quantidade', 'Est. mínimo', 'Validade', 'Custo unit.'],
      rows: filteredProducts.map(p => {
        const hasCost = p.cost_price !== null && p.cost_price !== undefined && p.cost_price !== '';
        return {
          cells: [
            p.name || '—',
            String(Number(p.stock || 0)),
            String(Number(p.min_stock ?? 0)),
            p.expiration_date ? shortDateLabel(p.expiration_date) : '—',
            hasCost ? money(p.cost_price) : 'Sem custo'
          ]
        };
      })
    };
  }

  let revenueSum = 0;
  let costSum = 0;
  let missingCostCount = 0;
  const rows = [];

  for (const o of orders) {
    if (o.status === 'canceled') continue;
    const d = new Date(o.created_at);
    if (fromDate && (Number.isNaN(d.getTime()) || d < fromDate)) continue;
    if (toDate && (Number.isNaN(d.getTime()) || d > toDate)) continue;

    for (const item of (o.order_items || [])) {
      const prod = productMap.get(item.product_id) || productByName.get(String(item.product_name || '').toLowerCase());
      if (categoryId && (!prod || prod.category_id !== categoryId)) continue;
      if (productId && (!prod || prod.id !== productId) && item.product_id !== productId) continue;

      const qty = Number(item.quantity || 0);
      const lineRev = item.line_total !== null && item.line_total !== undefined
        ? Number(item.line_total)
        : Number(item.unit_price || 0) * qty;

      const histCost = item.unit_cost !== null && item.unit_cost !== undefined && item.unit_cost !== ''
        ? Number(item.unit_cost)
        : null;
      const hasHistoricalCost = histCost !== null && Number.isFinite(histCost);
      const lineCost = hasHistoricalCost ? histCost * qty : 0;

      if (!hasHistoricalCost) missingCostCount += 1;

      const grossProfit = hasHistoricalCost ? (lineRev - lineCost) : null;
      const marginPct = (hasHistoricalCost && lineRev > 0) ? ((grossProfit / lineRev) * 100) : null;

      revenueSum += lineRev;
      if (hasHistoricalCost) costSum += lineCost;

      rows.push({
        hasHistoricalCost,
        cells: [
          `${o.order_number || ''} · ${item.product_name || 'Item'}`,
          `${qty} × ${money(item.unit_price || 0)} (${money(lineRev)})`,
          hasHistoricalCost ? money(lineCost) : 'Sem custo histórico',
          hasHistoricalCost ? money(grossProfit) : 'Sem custo histórico',
          marginPct !== null ? `${marginPct.toFixed(1)}%` : '—'
        ]
      });
    }
  }

  const totalProfit = revenueSum - costSum;
  const overallMargin = revenueSum > 0 ? ((totalProfit / revenueSum) * 100) : 0;

  return {
    title: 'Relatório de Lucro e Rentabilidade',
    missingCostCount,
    kpis: [
      { label: 'Receita (itens)', value: money(revenueSum) },
      { label: 'Custo histórico (CMV)', value: money(costSum) },
      { label: 'Lucro bruto', value: money(totalProfit) },
      { label: 'Margem / Sem custo', value: `${overallMargin.toFixed(1)}% · ${missingCostCount} sem custo` }
    ],
    headers: ['Pedido / Produto', 'Receita', 'Custo histórico', 'Lucro bruto', 'Margem %'],
    rows: rows.map(r => ({
      cells: r.cells,
      flagMissing: !r.hasHistoricalCost
    }))
  };
}

function renderReportView() {
  const dataset = buildReportDataset();
  $('#report-summary').innerHTML = dataset.kpis.map(k =>
    `<div class="report-kpi"><span>${esc(k.label)}</span><strong>${esc(k.value)}</strong></div>`
  ).join('');

  $('#report-thead').innerHTML = `<tr>${dataset.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr>`;

  if (!dataset.rows.length) {
    $('#report-tbody').innerHTML = `<tr><td colspan="${dataset.headers.length}">Nenhum registro encontrado para os filtros selecionados.</td></tr>`;
  } else {
    $('#report-tbody').innerHTML = dataset.rows.map(r => {
      const cellsHtml = r.cells.map((c, idx) => {
        if (r.flagMissing && (idx === 2 || idx === 3)) {
          return `<td><span class="pill warn">${esc(c)}</span></td>`;
        }
        return `<td>${esc(c)}</td>`;
      }).join('');
      return `<tr>${cellsHtml}</tr>`;
    }).join('');
  }

  if (activeReportTab === 'profitability' && dataset.missingCostCount > 0) {
    setMessage('#report-message', `Atenção: ${dataset.missingCostCount} item(ns) vendido(s) não possuem custo histórico (unit_cost) registrado e foram sinalizados para evitar cálculo incorreto de lucro.`, true);
  } else {
    setMessage('#report-message', '');
  }
}

function exportCurrentReportPdf() {
  const jsPdfLib = window.jspdf?.jsPDF;
  if (!jsPdfLib) {
    notify('Biblioteca jsPDF não carregada. Verifique sua ligação à internet.', true);
    return;
  }
  const dataset = buildReportDataset();
  const doc = new jsPdfLib({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  doc.setFontSize(16);
  doc.text(`Kelly Beauty Store — ${dataset.title}`, 40, 46);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 40, 62);

  let y = 84;
  doc.setFontSize(10);
  doc.setTextColor(30);
  dataset.kpis.forEach((k, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    doc.text(`${k.label}: ${k.value}`, 40 + col * 260, y + row * 18);
  });

  const tableStartY = y + Math.ceil(dataset.kpis.length / 2) * 18 + 14;
  if (typeof doc.autoTable === 'function') {
    doc.autoTable({
      startY: tableStartY,
      head: [dataset.headers],
      body: dataset.rows.map(r => r.cells),
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [168, 95, 117] }
    });
  } else {
    let curY = tableStartY;
    doc.setFontSize(9);
    dataset.rows.forEach(r => {
      doc.text(r.cells.join(' | '), 40, curY);
      curY += 14;
    });
  }

  const fileSlug = activeReportTab === 'sales' ? 'vendas' : (activeReportTab === 'stock' ? 'estoque' : 'rentabilidade');
  doc.save(`kelly-beauty-relatorio-${fileSlug}.pdf`);
  notify('PDF gerado com sucesso.');
}

document.querySelectorAll('.report-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    activeReportTab = tab.dataset.report;
    document.querySelectorAll('.report-tab').forEach(t => t.classList.toggle('active', t === tab));
    renderReportView();
  });
});
['#report-date-from', '#report-date-to', '#report-category', '#report-product'].forEach(sel => {
  $(sel)?.addEventListener('change', renderReportView);
});
$('#clear-report-filters').addEventListener('click', () => {
  $('#report-date-from').value = '';
  $('#report-date-to').value = '';
  $('#report-category').value = '';
  $('#report-product').value = '';
  renderReportView();
});
$('#export-report-pdf').addEventListener('click', exportCurrentReportPdf);

/* Navegação e autenticação */
document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>switchSection(b.dataset.section)));
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>switchSection(b.dataset.go)));
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeDialog(b.dataset.close)));
document.querySelectorAll('.dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)closeDialog(d.id);}));
$('#refresh-button').addEventListener('click',async()=>{try{await loadAll();notify('Dados atualizados.');}catch(e){notify(e.message,true);}});
$('#logout-button').addEventListener('click',async()=>{const {error}=await db.auth.signOut();if(error){notify(error.message,true);return;}currentUser=null;showLogin();});
$('#login-form').addEventListener('submit',async e=>{
  e.preventDefault();const btn=$('#login-submit');btn.disabled=true;btn.textContent='Verificando…';
  try{
    const {data,error}=await db.auth.signInWithPassword({email:$('#login-email').value.trim(),password:$('#login-password').value});
    if(error)throw error;
    currentUser=data.user;
    const ok=await requireAdmin();
    if(!ok)throw new Error('Entre com uma conta autorizada.');
    showAdmin();switchSection('overview');await loadAll();
  }catch(err){console.error(err);setMessage('#login-message',err.message||'Não foi possível entrar.',true);await db.auth.signOut();}
  finally{btn.disabled=false;btn.textContent='Entrar no painel';}
});

(async function init(){
  try{
    const ok=await requireAdmin();
    if(ok){showAdmin();switchSection('overview');await loadAll();}
    else showLogin();
  }catch(err){showLogin(err.message);}
})();
