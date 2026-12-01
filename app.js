/* Kelly Beauty Store — vitrine pública.
   Apenas publishable key no navegador. Nunca inserir service_role/secret.
*/
const SUPABASE_URL = 'https://sucrynkgicciezxyavxz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_eCvv07XLS_RQfY7es_TlTg_vXPeEHYi';
const { createClient } = window.supabase;
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (s) => document.querySelector(s);
const money = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const FALLBACK_SLIDES = [
  {
    id: 'default-1',
    eyebrow: 'KELLY BEAUTY STORE',
    title: 'Realce sua beleza. Cuide de você.',
    subtitle: 'Produtos escolhidos para acompanhar a sua rotina com praticidade e cuidado.',
    cta_label: 'Explorar produtos',
    cta_url: '#produtos',
    image_url: ''
  }
];

let categories = [];
let products = [];
let banners = [];
let activeCategory = '';
let currentSlideIndex = 0;
let autoSlideTimer = null;
let cart = [];

try {
  cart = JSON.parse(localStorage.getItem('kb_cart') || '[]');
  if (!Array.isArray(cart)) cart = [];
} catch (_) {
  cart = [];
}

function saveCart() {
  localStorage.setItem('kb_cart', JSON.stringify(cart));
  renderCart();
}

function toast(msg) {
  const el = $('#store-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => el.classList.remove('show'), 3000);
}

function getSlides() {
  return banners.length ? banners : FALLBACK_SLIDES;
}

function goToSlide(index) {
  const slides = getSlides();
  if (!slides.length) return;
  currentSlideIndex = ((index % slides.length) + slides.length) % slides.length;
  const track = $('#hero-slides');
  if (track) {
    track.scrollTo({ left: currentSlideIndex * track.clientWidth, behavior: 'smooth' });
  }
  document.querySelectorAll('.carousel-dot').forEach((dot, idx) => {
    dot.classList.toggle('active', idx === currentSlideIndex);
    dot.setAttribute('aria-selected', idx === currentSlideIndex ? 'true' : 'false');
  });
}

function startAutoSlide() {
  stopAutoSlide();
  const slides = getSlides();
  if (slides.length <= 1) return;
  autoSlideTimer = window.setInterval(() => {
    goToSlide(currentSlideIndex + 1);
  }, 6000);
}

function stopAutoSlide() {
  if (autoSlideTimer) {
    window.clearInterval(autoSlideTimer);
    autoSlideTimer = null;
  }
}

function renderCarousel() {
  const track = $('#hero-slides');
  const dots = $('#carousel-dots');
  if (!track || !dots) return;
  const slides = getSlides();
  currentSlideIndex = 0;

  track.innerHTML = slides.map(s => `
    <article class="hero-slide">
      <div>
        <p class="eyebrow">${esc(s.eyebrow || 'KELLY BEAUTY STORE')}</p>
        <h1>${esc(s.title)}</h1>
        ${s.subtitle ? `<p>${esc(s.subtitle)}</p>` : ''}
        ${s.cta_label ? `<a href="${esc(s.cta_url || '#produtos')}" class="btn primary">${esc(s.cta_label)}</a>` : ''}
      </div>
      ${s.image_url ? `<div class="hero-media"><img src="${esc(s.image_url)}" alt="${esc(s.title)}"></div>` : ''}
    </article>
  `).join('');

  dots.innerHTML = slides.map((s, idx) => `
    <button type="button" class="carousel-dot ${idx === 0 ? 'active' : ''}" data-slide-dot="${idx}" aria-label="Slide ${idx + 1}" aria-selected="${idx === 0 ? 'true' : 'false'}"></button>
  `).join('');

  startAutoSlide();
}

function renderCategories() {
  const wrap = $('#category-filters');
  if (!wrap) return;
  const activeCats = categories.filter(c => c.is_active);
  wrap.innerHTML =
    `<button type="button" class="filter-chip ${activeCategory === '' ? 'active' : ''}" data-cat="">Todos</button>` +
    activeCats.map(c => `<button type="button" class="filter-chip ${activeCategory === c.id ? 'active' : ''}" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join('');
}

function renderProducts() {
  const grid = $('#products-grid');
  if (!grid) return;
  const term = ($('#store-search')?.value || '').toLowerCase().trim();

  const filtered = products.filter(p => {
    if (!p.is_active) return false;
    if (activeCategory && p.category_id !== activeCategory) return false;
    if (term) {
      const hay = `${p.name || ''} ${p.description || ''} ${p.category?.name || ''}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    grid.innerHTML = '<p class="muted">Nenhum produto encontrado.</p>';
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const outOfStock = Number(p.stock || 0) <= 0;
    const hasCompare = p.compare_at_price !== null && p.compare_at_price !== undefined && Number(p.compare_at_price) > Number(p.price);
    return `
      <article class="product-card">
        <div>
          <div class="product-thumb">
            ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}">` : '<span class="muted">Sem foto</span>'}
          </div>
          <div class="product-cat" style="margin-top:10px">${esc(p.category?.name || 'Beleza')}</div>
          <h3 class="product-title">${esc(p.name)}</h3>
          ${p.description ? `<p class="muted" style="font-size:0.86rem;margin:0 0 10px">${esc(p.description.slice(0, 110))}${p.description.length > 110 ? '…' : ''}</p>` : ''}
        </div>
        <div>
          <div class="product-price-row">
            <span class="product-price">${money(p.price)}</span>
            ${hasCompare ? `<span class="product-compare">${money(p.compare_at_price)}</span>` : ''}
          </div>
          <button type="button" class="btn primary full sm" data-add-cart="${esc(p.id)}" ${outOfStock ? 'disabled' : ''}>
            ${outOfStock ? 'Esgotado' : 'Adicionar à sacola'}
          </button>
        </div>
      </article>
    `;
  }).join('');
}

function addToCart(productId) {
  const prod = products.find(p => p.id === productId);
  if (!prod || Number(prod.stock || 0) <= 0) return;

  const existing = cart.find(item => item.product_id === prod.id);
  const currentQty = existing ? existing.quantity : 0;
  if (currentQty + 1 > Number(prod.stock || 0)) {
    toast('Quantidade máxima em estoque atingida.');
    return;
  }

  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      product_id: prod.id,
      product_name: prod.name,
      unit_price: Number(prod.price || 0),
      unit_cost: prod.cost_price !== null && prod.cost_price !== undefined ? Number(prod.cost_price) : null,
      quantity: 1
    });
  }
  saveCart();
  toast(`${prod.name} adicionado à sacola.`);
}

function changeCartQty(productId, delta) {
  const idx = cart.findIndex(item => item.product_id === productId);
  if (idx === -1) return;
  const prod = products.find(p => p.id === productId);
  const nextQty = cart[idx].quantity + delta;
  if (nextQty <= 0) {
    cart.splice(idx, 1);
  } else if (prod && nextQty > Number(prod.stock || 0)) {
    toast('Estoque insuficiente para essa quantidade.');
    return;
  } else {
    cart[idx].quantity = nextQty;
  }
  saveCart();
}

function renderCart() {
  const wrap = $('#cart-items');
  const countEl = $('#cart-count');
  const subEl = $('#cart-subtotal');

  const totalItems = cart.reduce((s, i) => s + i.quantity, 0);
  const subtotal = cart.reduce((s, i) => s + i.unit_price * i.quantity, 0);

  if (countEl) countEl.textContent = String(totalItems);
  if (subEl) subEl.textContent = money(subtotal);

  if (!wrap) return;
  if (!cart.length) {
    wrap.innerHTML = '<p class="muted">Sua sacola está vazia.</p>';
    return;
  }

  wrap.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div>
        <strong>${esc(item.product_name)}</strong>
        <div class="muted" style="font-size:0.82rem">${money(item.unit_price)} un.</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <button type="button" class="btn outline sm" data-cart-dec="${esc(item.product_id)}">−</button>
        <span>${item.quantity}</span>
        <button type="button" class="btn outline sm" data-cart-inc="${esc(item.product_id)}">+</button>
      </div>
    </div>
  `).join('');
}

function openCart() {
  renderCart();
  $('#cart-drawer')?.classList.add('open');
  $('#cart-drawer')?.setAttribute('aria-hidden', 'false');
}

function closeCart() {
  $('#cart-drawer')?.classList.remove('open');
  $('#cart-drawer')?.setAttribute('aria-hidden', 'true');
}

async function loadStoreData() {
  const [catRes, prodRes, bannerRes] = await Promise.all([
    db.from('categories').select('id,name,slug,description,is_active').order('name'),
    db.from('products').select('id,category_id,name,slug,description,price,compare_at_price,cost_price,stock,image_url,is_active,category:categories(name)').order('created_at', { ascending: false }),
    db.from('store_banners').select('id,eyebrow,title,subtitle,cta_label,cta_url,image_url,sort_order,is_active').eq('is_active', true).order('sort_order', { ascending: true }).order('created_at', { ascending: false })
  ]);

  if (!catRes.error) categories = catRes.data || [];
  if (!prodRes.error) products = prodRes.data || [];
  if (!bannerRes.error) banners = bannerRes.data || [];

  renderCarousel();
  renderCategories();
  renderProducts();
  renderCart();
}

$('#prev-slide')?.addEventListener('click', () => { goToSlide(currentSlideIndex - 1); startAutoSlide(); });
$('#next-slide')?.addEventListener('click', () => { goToSlide(currentSlideIndex + 1); startAutoSlide(); });
$('#carousel-dots')?.addEventListener('click', (e) => {
  const dot = e.target.closest('[data-slide-dot]');
  if (dot) { goToSlide(Number(dot.dataset.slideDot)); startAutoSlide(); }
});
$('#hero-slides')?.addEventListener('mouseenter', stopAutoSlide);
$('#hero-slides')?.addEventListener('mouseleave', startAutoSlide);
window.addEventListener('resize', () => {
  const track = $('#hero-slides');
  if (track) track.scrollLeft = currentSlideIndex * track.clientWidth;
});

$('#category-filters')?.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  activeCategory = chip.dataset.cat || '';
  renderCategories();
  renderProducts();
});

$('#store-search')?.addEventListener('input', renderProducts);

$('#products-grid')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add-cart]');
  if (btn) addToCart(btn.dataset.addCart);
});

$('#cart-items')?.addEventListener('click', (e) => {
  const inc = e.target.closest('[data-cart-inc]');
  const dec = e.target.closest('[data-cart-dec]');
  if (inc) changeCartQty(inc.dataset.cartInc, 1);
  if (dec) changeCartQty(dec.dataset.cartDec, -1);
});

$('#open-cart')?.addEventListener('click', openCart);
$('#close-cart')?.addEventListener('click', closeCart);
$('#cart-drawer')?.addEventListener('click', (e) => {
  if (e.target === $('#cart-drawer')) closeCart();
});

$('#checkout-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msgEl = $('#checkout-message');
  const btn = $('#submit-order');
  if (!cart.length) {
    if (msgEl) { msgEl.textContent = 'Adicione ao menos um item à sacola.'; msgEl.className = 'message error'; }
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Enviando pedido…';
  if (msgEl) { msgEl.textContent = ''; msgEl.className = 'message'; }

  try {
    const subtotal = cart.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const orderNumber = 'KB-' + Date.now().toString().slice(-6);
    const orderPayload = {
      order_number: orderNumber,
      customer_name: $('#customer-name').value.trim(),
      customer_phone: $('#customer-phone').value.trim(),
      shipping_address: { street: $('#customer-address').value.trim() },
      subtotal,
      shipping_fee: 0,
      total: subtotal,
      status: 'new'
    };

    const { data: createdOrder, error: orderErr } = await db
      .from('orders')
      .insert(orderPayload)
      .select('id')
      .single();

    if (orderErr) throw orderErr;

    const itemsPayload = cart.map(item => ({
      order_id: createdOrder.id,
      product_id: item.product_id,
      product_name: item.product_name,
      unit_price: item.unit_price,
      unit_cost: item.unit_cost,
      quantity: item.quantity,
      line_total: item.unit_price * item.quantity
    }));

    const { error: itemsErr } = await db.from('order_items').insert(itemsPayload);
    if (itemsErr) throw itemsErr;

    cart = [];
    saveCart();
    $('#checkout-form').reset();
    if (msgEl) {
      msgEl.textContent = `Pedido ${orderNumber} registrado com sucesso!`;
      msgEl.className = 'message success';
    }
    toast(`Pedido ${orderNumber} enviado!`);
  } catch (err) {
    console.error(err);
    if (msgEl) {
      msgEl.textContent = err.message || 'Não foi possível concluir o pedido.';
      msgEl.className = 'message error';
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Finalizar pedido';
  }
});

loadStoreData();
