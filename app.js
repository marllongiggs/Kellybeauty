/* Kelly Beauty Store — frontend Supabase com Área do Cliente e Detalhes do Produto */
const SUPABASE_URL = 'https://sucrynkgicciezxyavxz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_eCvv07XLS_RQfY7es_TlTg_vXPeEHYi';
const WHATSAPP_NUMBER = '556792568389';
const WHATSAPP_GROUP_URL = 'https://chat.whatsapp.com/G7hDvfQ8XWm5moHZaoFRah?s=sh&p=a&iam=2';
const INSTAGRAM_URL = 'https://www.instagram.com/kelly_beautystore?dmpr=MXd6YjRic3ZxM2lvZA==';

const $ = selector => document.querySelector(selector);
const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function formatDateBr(isoDate) {
  if (!isoDate) return '';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return String(isoDate);
  return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.style.display = 'none'; }, 3500);
}

function showModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
}

function hideModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
}

function openCart() {
  const drawer = $('#cart-drawer');
  if (!drawer) return;
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
}

function closeCart() {
  const drawer = $('#cart-drawer');
  if (!drawer) return;
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}

function applySmartImageFraming(root = document) {
  root.querySelectorAll('.carousel-media img, .product-image img, .pd-main-image img').forEach(img => {
    const frame = img.closest('.carousel-media, .product-image, .pd-main-image');
    if (!frame) return;

    const applyRatio = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const ratio = img.naturalWidth / img.naturalHeight;
      const frameRect = frame.getBoundingClientRect();
      const frameRatio = frameRect.height ? frameRect.width / frameRect.height : 1;
      const distortion = Math.max(ratio / frameRatio, frameRatio / ratio);

      frame.classList.remove('fit-contain', 'fit-cover');
      frame.classList.add(distortion > 1.35 ? 'fit-contain' : 'fit-cover');
    };

    if (img.complete && img.naturalWidth) {
      applyRatio();
    } else {
      img.addEventListener('load', applyRatio, { once: true });
    }
  });
}

let db = null;
function initSupabaseClient() {
  if (db) return db;
  const sdk = window.supabase;
  if (!sdk || typeof sdk.createClient !== 'function') {
    return null;
  }
  try {
    db = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    return db;
  } catch (_) {
    return null;
  }
}

let products = [];
let banners = [];
let reels = [];
let cart = [];
let activeCategory = 'Todos';
let isRegisterMode = false;
let currentUser = null;
let activeSlideIndex = 0;
let carouselTimer = null;
let activeDetailProduct = null;
let reelEmbedTimers = [];

const DEFAULT_CAROUSEL_SLIDES = [
  {
    id: 'slide-default-1',
    eyebrow: 'DESTAQUES KELLY BEAUTY',
    title: 'Novidades que iluminam sua rotina',
    subtitle: 'Escolha seus itens favoritos na vitrine e finalize o pedido direto pelo WhatsApp.',
    cta_label: 'Ver produtos',
    cta_url: '#produtos',
    image_url: ''
  }
];

function getCarouselSlides() {
  return Array.isArray(banners) && banners.length ? banners : DEFAULT_CAROUSEL_SLIDES;
}

function stopCarouselAutoplay() {
  if (carouselTimer) {
    clearInterval(carouselTimer);
    carouselTimer = null;
  }
}

function startCarouselAutoplay() {
  stopCarouselAutoplay();
  const slides = getCarouselSlides();
  if (slides.length <= 1) return;
  carouselTimer = setInterval(() => {
    goToCarouselSlide(activeSlideIndex + 1);
  }, 5500);
}

function goToCarouselSlide(index) {
  const slides = getCarouselSlides();
  if (!slides.length) return;
  activeSlideIndex = ((index % slides.length) + slides.length) % slides.length;
  const track = $('#carousel-track');
  if (track) {
    track.scrollTo({ left: activeSlideIndex * track.clientWidth, behavior: 'smooth' });
  }
  document.querySelectorAll('.carousel-dot').forEach((dot, idx) => {
    dot.classList.toggle('active', idx === activeSlideIndex);
    dot.setAttribute('aria-selected', idx === activeSlideIndex ? 'true' : 'false');
  });
}

function renderCarousel() {
  const track = $('#carousel-track');
  const dots = $('#carousel-dots');
  if (!track || !dots) return;
  const slides = getCarouselSlides();
  activeSlideIndex = 0;
  track.innerHTML = slides.map((slide, idx) => {
    const ctaLabel = slide.cta_label || 'Explorar produtos';
    const ctaUrl = slide.cta_url || '#produtos';
    const hasImg = Boolean(slide.image_url);
    const loadingMode = idx === 0 ? 'eager' : 'lazy';
    return `<article class="carousel-slide${hasImg ? '' : ' no-image'}"><div class="carousel-copy"><p class="eyebrow">${escapeHtml(slide.eyebrow || 'KELLY BEAUTY STORE')}</p><h2>${escapeHtml(slide.title || 'Beleza e autocuidado')}</h2>${slide.subtitle ? `<p>${escapeHtml(slide.subtitle)}</p>` : ''}<a class="primary-button" href="${escapeHtml(ctaUrl)}">${escapeHtml(ctaLabel)}</a></div>${hasImg ? `<div class="carousel-media"><img src="${escapeHtml(slide.image_url)}" alt="${escapeHtml(slide.title || 'Destaque')}" loading="${loadingMode}" decoding="async"></div>` : ''}</article>`;
  }).join('');
  dots.innerHTML = slides.map((_s, idx) => `<button class="carousel-dot ${idx === 0 ? 'active' : ''}" type="button" data-slide="${idx}" aria-label="Slide ${idx + 1}" aria-selected="${idx === 0 ? 'true' : 'false'}"></button>`).join('');
  applySmartImageFraming(track);
  startCarouselAutoplay();
}

function normalizeReelUrl(raw) {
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

function ensureInstagramEmbedScript() {
  if (window.instgrm?.Embeds?.process) return;
  const existing = document.querySelector('script[src*="instagram.com/embed.js"]');
  if (existing) return;
  const script = document.createElement('script');
  script.async = true;
  script.defer = true;
  script.src = 'https://www.instagram.com/embed.js';
  script.onload = () => {
    if (window.instgrm?.Embeds?.process) {
      window.instgrm.Embeds.process();
    }
  };
  document.body.appendChild(script);
}

function clearReelEmbedTimers() {
  reelEmbedTimers.forEach(t => clearTimeout(t));
  reelEmbedTimers = [];
}

function renderReels() {
  const section = $('#reels');
  const grid = $('#reels-grid');
  if (!section || !grid) return;

  clearReelEmbedTimers();
  const list = Array.isArray(reels) ? reels.filter(r => r && r.reel_url) : [];
  if (!list.length) {
    grid.innerHTML = '';
    section.hidden = true;
    return;
  }

  section.hidden = false;
  grid.innerHTML = list.map(reel => {
    const url = normalizeReelUrl(reel.reel_url);
    const title = reel.title || 'Reel da Kelly Beauty Store';
    return `<article class="reel-card">
      <blockquote class="instagram-media" data-instgrm-permalink="${escapeHtml(url)}" data-instgrm-version="14">
        <div class="reel-fallback">
          <strong>${escapeHtml(title)}</strong>
          <a class="secondary-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Abrir Reel no Instagram</a>
        </div>
      </blockquote>
    </article>`;
  }).join('');

  ensureInstagramEmbedScript();

  const triggerEmbed = () => {
    if (window.instgrm?.Embeds?.process) {
      try {
        window.instgrm.Embeds.process();
      } catch (_) {}
    }
  };

  triggerEmbed();
  reelEmbedTimers = [
    setTimeout(triggerEmbed, 800),
    setTimeout(triggerEmbed, 2200)
  ];
}

function categoryName(product) {
  return product.category?.name || product.category_name || 'Beleza';
}

function renderCategories() {
  const el = $('#category-list');
  if (!el) return;
  const values = ['Todos', ...new Set(products.map(categoryName))];
  el.innerHTML = values.map(name => `<button class="category-chip ${name === activeCategory ? 'active' : ''}" data-category="${escapeHtml(name)}" type="button">${escapeHtml(name)}</button>`).join('');
}

function getProductImages(product) {
  const list = [];
  if (product.image_url) list.push(product.image_url);
  if (Array.isArray(product.gallery)) {
    product.gallery.forEach(url => {
      if (url && !list.includes(url)) list.push(url);
    });
  }
  return list;
}

function setDetailMainImage(url, title) {
  const img = $('#pd-image');
  const fallback = $('#pd-image-fallback');
  const frame = img?.closest('.pd-main-image');
  if (!img || !fallback) return;
  if (url) {
    img.src = url;
    img.alt = title || 'Produto';
    img.classList.remove('hidden');
    fallback.classList.add('hidden');
    if (frame) applySmartImageFraming(frame);
  } else {
    img.removeAttribute('src');
    img.classList.add('hidden');
    fallback.classList.remove('hidden');
  }
}

function openProductDetail(productId) {
  const product = products.find(p => String(p.id) === String(productId));
  if (!product) return;
  activeDetailProduct = product;

  const images = getProductImages(product);
  setDetailMainImage(images[0] || '', product.name);

  const thumbsEl = $('#pd-thumbs');
  if (thumbsEl) {
    if (images.length > 1) {
      thumbsEl.hidden = false;
      thumbsEl.innerHTML = images.map((url, idx) =>
        `<button type="button" class="pd-thumb ${idx === 0 ? 'active' : ''}" data-pd-thumb="${escapeHtml(url)}" aria-label="Foto ${idx + 1}">
          <img src="${escapeHtml(url)}" alt="${escapeHtml(product.name)} - foto ${idx + 1}" loading="lazy">
        </button>`
      ).join('');
    } else {
      thumbsEl.hidden = true;
      thumbsEl.innerHTML = '';
    }
  }

  $('#pd-category').textContent = categoryName(product);
  $('#pd-title').textContent = product.name || 'Produto';
  $('#pd-price').textContent = money(product.price);
  $('#pd-description').textContent = product.description || 'Um cuidado especial para sua rotina.';

  const stockNum = Number(product.stock ?? 1);
  const unavailable = stockNum < 1;
  const stockEl = $('#pd-stock');
  if (stockEl) {
    stockEl.textContent = unavailable
      ? 'Produto indisponível no momento'
      : `${stockNum} unidade(s) disponível(is)`;
  }

  const addBtn = $('#pd-add-cart');
  if (addBtn) {
    addBtn.disabled = unavailable;
    addBtn.textContent = unavailable ? 'Indisponível' : 'Adicionar à sacola';
  }

  showModal('product-modal');
  requestAnimationFrame(() => {
    const modal = $('#product-modal');
    if (modal) applySmartImageFraming(modal);
  });
}

function addProductToCart(product) {
  const stockNum = Number(product.stock ?? 1);
  if (stockNum < 1) return false;
  const existing = cart.find(item => String(item.id) === String(product.id));
  if (existing) {
    if (existing.qty >= stockNum) {
      toast('Quantidade máxima disponível em estoque.');
      return false;
    }
    existing.qty += 1;
  } else {
    cart.push({ id: product.id, name: product.name, price: Number(product.price), qty: 1 });
  }
  updateCart();
  toast('Produto adicionado à sacola.');
  return true;
}

function renderProducts() {
  const grid = $('#product-grid');
  const search = $('#search');
  if (!grid) return;
  const term = ((search && search.value) || '').toLowerCase().trim();
  const list = products.filter(p =>
    (activeCategory === 'Todos' || categoryName(p) === activeCategory) &&
    (`${p.name || ''} ${p.description || ''} ${categoryName(p)}`).toLowerCase().includes(term)
  );
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state">Nenhum produto disponível no momento. Volte em breve!</div>';
    return;
  }
  grid.innerHTML = list.map((p, idx) => {
    const image = p.image_url || (Array.isArray(p.gallery) ? p.gallery[0] : '');
    const stockNum = Number(p.stock ?? 1);
    const unavailable = stockNum < 1;
    const loadingMode = idx < 4 ? 'eager' : 'lazy';
    return `<article class="product-card"><div class="product-image" data-detail="${escapeHtml(p.id)}">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(p.name)}" loading="${loadingMode}" decoding="async">` : 'Kelly Beauty'}</div><div class="product-info"><span class="product-category">${escapeHtml(categoryName(p))}</span><h3 data-detail="${escapeHtml(p.id)}">${escapeHtml(p.name)}</h3><p data-detail="${escapeHtml(p.id)}">${escapeHtml(p.description || 'Um cuidado especial para sua rotina.')}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${escapeHtml(p.id)}" aria-label="Adicionar ${escapeHtml(p.name)}" type="button" ${unavailable ? 'disabled' : ''}>${unavailable ? '−' : '+'}</button></div>${unavailable ? '<small class="stock-note">Indisponível</small>' : ''}</div></article>`;
  }).join('');
  applySmartImageFraming(grid);
}

function updateCart() {
  const countEl = $('#cart-count');
  const totalEl = $('#cart-total');
  const itemsEl = $('#cart-items');
  if (countEl) countEl.textContent = cart.reduce((sum, item) => sum + item.qty, 0);
  if (totalEl) totalEl.textContent = money(cart.reduce((sum, item) => sum + Number(item.price) * item.qty, 0));
  if (itemsEl) {
    itemsEl.innerHTML = cart.length
      ? cart.map(item => `<div class="cart-row"><div><strong>${escapeHtml(item.name)}</strong><small>${item.qty} × ${money(item.price)}</small></div><div><strong>${money(item.qty * item.price)}</strong><br><button type="button" data-remove="${escapeHtml(item.id)}">Remover</button></div></div>`).join('')
      : '<p class="small-note">Sua sacola está vazia.</p>';
  }
}

function setAccountButton(user) {
  currentUser = user || null;
  const button = $('#account-button');
  if (!button) return;
  if (currentUser) {
    button.textContent = 'Minha conta';
    button.classList.add('signed-in');
    button.title = currentUser.email || 'Área do cliente';
  } else {
    button.textContent = 'Entrar';
    button.classList.remove('signed-in');
    button.title = 'Entrar ou criar conta';
  }
}

function openAuth() {
  isRegisterMode = false;
  $('#auth-title').textContent = 'Entrar na sua conta';
  $('#auth-name-wrap').hidden = true;
  $('#auth-name').required = false;
  $('#auth-submit').textContent = 'Entrar';
  $('#auth-toggle').textContent = 'Ainda não tenho conta. Criar cadastro';
  $('#auth-password').autocomplete = 'current-password';
  showModal('auth-modal');
}

function switchCustomerTab(tabName) {
  const isProfile = tabName === 'profile';
  $('#tab-profile')?.classList.toggle('active', isProfile);
  $('#tab-profile')?.setAttribute('aria-selected', isProfile ? 'true' : 'false');
  $('#tab-orders')?.classList.toggle('active', !isProfile);
  $('#tab-orders')?.setAttribute('aria-selected', !isProfile ? 'true' : 'false');

  const panelProfile = $('#panel-profile');
  const panelOrders = $('#panel-orders');
  if (panelProfile) {
    panelProfile.classList.toggle('active', isProfile);
    panelProfile.hidden = !isProfile;
  }
  if (panelOrders) {
    panelOrders.classList.toggle('active', !isProfile);
    panelOrders.hidden = isProfile;
  }

  if (!isProfile) {
    loadCustomerOrders();
  }
}

async function openCustomerArea(defaultTab = 'profile') {
  if (!currentUser) {
    openAuth();
    return;
  }
  const emailLabel = $('#customer-email-label');
  if (emailLabel) emailLabel.textContent = currentUser.email || '';
  showModal('customer-modal');
  switchCustomerTab(defaultTab);
  await fillCustomerProfileForm();
}

async function fetchCustomerProfileData() {
  const client = initSupabaseClient();
  if (!client || !currentUser) return null;
  const { data, error } = await client.from('profiles')
    .select('full_name,phone,postal_code,street,address_number,complement,neighborhood,city,state')
    .eq('id', currentUser.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function fillCustomerProfileForm() {
  try {
    const data = await fetchCustomerProfileData();
    const map = {
      'profile-name': data?.full_name || currentUser?.user_metadata?.full_name || '',
      'profile-phone': data?.phone || '',
      'profile-postal-code': data?.postal_code || '',
      'profile-street': data?.street || '',
      'profile-address-number': data?.address_number || '',
      'profile-complement': data?.complement || '',
      'profile-neighborhood': data?.neighborhood || '',
      'profile-city': data?.city || '',
      'profile-state': data?.state || ''
    };
    Object.entries(map).forEach(([id, val]) => {
      const input = document.getElementById(id);
      if (input) input.value = val;
    });
  } catch (_) {}
}

function openCheckout() {
  if (!cart.length) {
    toast('Adicione produtos antes de continuar.');
    return;
  }
  $('#customer-name').value = currentUser?.user_metadata?.full_name || '';
  showModal('checkout-modal');
  loadCustomerProfile();
}

async function loadCustomerProfile() {
  if (!currentUser) return;
  try {
    const data = await fetchCustomerProfileData();
    if (!data) return;
    const map = {
      'customer-name': 'full_name',
      'customer-phone': 'phone',
      'postal-code': 'postal_code',
      street: 'street',
      'address-number': 'address_number',
      complement: 'complement',
      neighborhood: 'neighborhood',
      city: 'city',
      state: 'state'
    };
    Object.entries(map).forEach(([field, key]) => {
      const input = document.getElementById(field);
      if (data[key] && input && !input.value) input.value = data[key];
    });
  } catch (_) {}
}

function getOrderStatusClass(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('entregue') || s.includes('confirmado') || s.includes('enviado')) return 'ok';
  if (s.includes('cancel') || s.includes('pendente') || s.includes('aguardando')) return 'warn';
  return '';
}

function getProductCurrentState(productId, liveMap) {
  if (!productId) {
    return { label: 'Situação: item registrado no pedido', cls: '' };
  }
  const live = liveMap.get(String(productId));
  if (!live) {
    return { label: 'Produto indisponível na vitrine atual', cls: 'off' };
  }
  if (live.is_active === false) {
    return { label: 'Produto pausado / fora de linha', cls: 'off' };
  }
  const stockNum = Number(live.stock ?? 0);
  if (stockNum < 1) {
    return { label: 'Esgotado no momento', cls: 'warn' };
  }
  return { label: `Disponível na loja (${stockNum} em estoque)`, cls: 'ok' };
}

async function loadCustomerOrders() {
  const container = $('#customer-orders-list');
  if (!container) return;
  const client = initSupabaseClient();
  if (!client || !currentUser) {
    container.innerHTML = '<p class="small-note">Entre na sua conta para consultar o histórico de compras.</p>';
    return;
  }

  container.innerHTML = '<p class="small-note">Carregando histórico de compras...</p>';
  try {
    const { data: orders, error: ordersError } = await client.from('orders')
      .select('*')
      .eq('customer_id', currentUser.id)
      .order('created_at', { ascending: false });
    if (ordersError) throw ordersError;

    if (!Array.isArray(orders) || !orders.length) {
      container.innerHTML = '<div class="empty-state">Você ainda não possui compras registradas nesta conta.</div>';
      return;
    }

    const orderIds = orders.map(o => o.id);
    const { data: items, error: itemsError } = await client.from('order_items')
      .select('*')
      .in('order_id', orderIds);
    if (itemsError) throw itemsError;

    const productIds = [...new Set((items || []).map(i => i.product_id).filter(Boolean))];
    const liveProductMap = new Map();
    if (productIds.length) {
      const { data: liveProds } = await client.from('products')
        .select('id,name,stock,is_active')
        .in('id', productIds);
      (liveProds || []).forEach(p => liveProductMap.set(String(p.id), p));
    }

    const itemsByOrder = new Map();
    (items || []).forEach(item => {
      const key = String(item.order_id);
      if (!itemsByOrder.has(key)) itemsByOrder.set(key, []);
      itemsByOrder.get(key).push(item);
    });

    container.innerHTML = orders.map(order => {
      const orderItems = itemsByOrder.get(String(order.id)) || [];
      const statusText = order.status || 'Aguardando confirmação';
      const statusClass = getOrderStatusClass(statusText);
      const noteText = order.status_note || order.notes || order.tracking_code || '';

      const itemsHtml = orderItems.length
        ? orderItems.map(item => {
            const state = getProductCurrentState(item.product_id, liveProductMap);
            return `<div class="order-item-row">
              <div>
                <strong>${escapeHtml(item.product_name)}</strong>
                <div class="small-note">${item.quantity} × ${money(item.unit_price)}${item.item_status ? ` • ${escapeHtml(item.item_status)}` : ''}</div>
                <span class="product-state-badge ${state.cls}">${escapeHtml(state.label)}</span>
              </div>
              <strong>${money(item.line_total ?? (item.quantity * item.unit_price))}</strong>
            </div>`;
          }).join('')
        : '<div class="small-note">Itens não detalhados.</div>';

      return `<article class="order-card">
        <div class="order-top">
          <div>
            <div class="order-number">Pedido ${escapeHtml(order.order_number)}</div>
            <div class="order-date">Realizado em ${escapeHtml(formatDateBr(order.created_at))}</div>
          </div>
          <span class="order-status ${statusClass}">${escapeHtml(statusText)}</span>
        </div>
        ${noteText ? `<div class="order-note">${escapeHtml(noteText)}</div>` : ''}
        <div class="order-items">${itemsHtml}</div>
        <div class="order-footer">
          <span class="small-note">${order.shipping_fee > 0 ? `Frete: ${money(order.shipping_fee)}` : 'Frete combinado pelo WhatsApp'}</span>
          <strong>Total: ${money(order.total ?? order.subtotal)}</strong>
        </div>
      </article>`;
    }).join('');
  } catch (err) {
    console.error('Erro ao carregar histórico:', err);
    container.innerHTML = '<div class="empty-state">Não foi possível carregar suas compras agora. Tente atualizar em instantes.</div>';
  }
}

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function buildWhatsAppMessage(order, items, address) {
  const lines = items.map(item => `• ${item.product_name} — ${item.quantity} × ${money(item.unit_price)} = ${money(item.line_total)}`).join('\n');
  return `Olá! Gostaria de confirmar meu pedido na Kelly Beauty Store.\n\nPedido: ${order.order_number}\n\n${lines}\n\nSubtotal: ${money(order.subtotal)}\nFrete: a combinar\nTotal parcial: ${money(order.total)}\n\nEntrega: ${address.street}, ${address.number}${address.complement ? ' - ' + address.complement : ''}, ${address.neighborhood}, ${address.city}/${address.state}, CEP ${address.postal_code}.\n\nPor favor, confirme a disponibilidade e informe as opções de pagamento e entrega.`;
}

async function loadBanners() {
  const client = initSupabaseClient();
  if (!client) {
    banners = [];
    renderCarousel();
    return;
  }
  const bannerQueries = [
    () => client.from('store_banners').select('id,eyebrow,title,subtitle,cta_label,cta_url,image_url,sort_order,is_active').eq('is_active', true).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
    () => client.from('store_banners').select('id,eyebrow,title,subtitle,cta_label,cta_url,image_url,sort_order,is_active').eq('is_active', true).order('sort_order', { ascending: true }),
    () => client.from('store_banners').select('*').eq('is_active', true),
    () => client.from('store_banners').select('*')
  ];
  for (const runQuery of bannerQueries) {
    try {
      const { data, error } = await runQuery();
      if (!error) {
        banners = Array.isArray(data) ? data.filter(item => item.is_active !== false) : [];
        renderCarousel();
        return;
      }
    } catch (_) {}
  }
  banners = [];
  renderCarousel();
}

async function loadReels() {
  const client = initSupabaseClient();
  if (!client) {
    reels = [];
    renderReels();
    return;
  }
  const reelQueries = [
    () => client.from('store_reels').select('id,title,reel_url,sort_order,is_active').eq('is_active', true).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
    () => client.from('store_reels').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
    () => client.from('store_reels').select('*')
  ];
  for (const runQuery of reelQueries) {
    try {
      const { data, error } = await runQuery();
      if (!error) {
        reels = Array.isArray(data) ? data.filter(item => item.is_active !== false) : [];
        renderReels();
        return;
      }
    } catch (_) {}
  }
  reels = [];
  renderReels();
}

async function loadProducts() {
  const grid = $('#product-grid');
  if (!grid) return;
  grid.innerHTML = '<div class="empty-state">Carregando produtos...</div>';

  const client = initSupabaseClient();
  if (!client) {
    products = [];
    renderCategories();
    grid.innerHTML = '<div class="empty-state">Conexão com o catálogo indisponível no momento. Verifique a conexão com a internet e recarregue a página.</div>';
    return;
  }

  const productQueries = [
    () => client.from('products').select('id,name,description,price,stock,image_url,gallery,category:categories(name)').eq('is_active', true).order('created_at', { ascending: false }),
    () => client.from('products').select('id,name,description,price,stock,image_url,gallery,category:categories(name)').eq('is_active', true),
    () => client.from('products').select('*').eq('is_active', true).order('created_at', { ascending: false }),
    () => client.from('products').select('*').eq('is_active', true),
    () => client.from('products').select('*')
  ];

  let loadedData = null;
  let lastError = null;
  for (const runQuery of productQueries) {
    try {
      const { data, error } = await runQuery();
      if (!error) {
        loadedData = Array.isArray(data) ? data.filter(p => p.is_active !== false) : [];
        lastError = null;
        break;
      }
      lastError = error;
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError && !loadedData) {
    console.error('Erro ao carregar catálogo:', lastError);
    products = [];
    renderCategories();
    grid.innerHTML = '<div class="empty-state">Não foi possível carregar os produtos. Atualize a página em instantes.</div>';
    return;
  }

  products = loadedData || [];
  renderCategories();
  renderProducts();
}

async function refreshSession() {
  const client = initSupabaseClient();
  if (!client) {
    setAccountButton(null);
    return;
  }
  try {
    const { data, error } = await client.auth.getSession();
    if (!error) setAccountButton(data?.session?.user || null);
  } catch (_) {
    setAccountButton(null);
  }
}

function bindEvents() {
  ['#link-instagram', '#footer-instagram'].forEach(sel => {
    const el = $(sel);
    if (el && INSTAGRAM_URL) el.href = INSTAGRAM_URL;
  });

  ['#link-whatsapp-group', '#footer-whatsapp-group', '[data-whatsapp-group]'].forEach(sel => {
    document.querySelectorAll(sel).forEach(el => {
      if (!WHATSAPP_GROUP_URL) return;
      if (el.tagName === 'A') {
        el.href = WHATSAPP_GROUP_URL;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      } else {
        el.addEventListener('click', () => {
          window.open(WHATSAPP_GROUP_URL, '_blank', 'noopener,noreferrer');
        });
      }
    });
  });

  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  $('#account-button')?.addEventListener('click', async () => {
    if (!currentUser) {
      openAuth();
      return;
    }
    await openCustomerArea('profile');
  });

  $('#customer-logout')?.addEventListener('click', async () => {
    const client = initSupabaseClient();
    if (client) {
      const { error } = await client.auth.signOut();
      if (error) {
        toast('Não foi possível sair da conta.');
        return;
      }
    }
    setAccountButton(null);
    hideModal('customer-modal');
    toast('Você saiu da sua conta.');
  });

  document.querySelectorAll('.tab-button[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchCustomerTab(btn.dataset.tab));
  });

  $('#refresh-orders')?.addEventListener('click', () => loadCustomerOrders());

  $('#profile-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const client = initSupabaseClient();
    if (!client || !currentUser) {
      toast('Entre na sua conta para salvar seus dados.');
      return;
    }
    const button = $('#save-profile');
    button.disabled = true;
    button.textContent = 'Salvando...';
    try {
      const payload = {
        id: currentUser.id,
        full_name: $('#profile-name').value.trim(),
        phone: $('#profile-phone').value.trim(),
        postal_code: $('#profile-postal-code').value.trim(),
        street: $('#profile-street').value.trim(),
        address_number: $('#profile-address-number').value.trim(),
        complement: $('#profile-complement').value.trim(),
        neighborhood: $('#profile-neighborhood').value.trim(),
        city: $('#profile-city').value.trim(),
        state: $('#profile-state').value.trim().toUpperCase(),
        updated_at: new Date().toISOString()
      };
      const { error } = await client.from('profiles').upsert(payload, { onConflict: 'id' });
      if (error) throw error;
      toast('Dados atualizados com sucesso!');
    } catch (error) {
      console.error('Erro ao salvar perfil:', error);
      toast(error.message || 'Não foi possível salvar seus dados.');
    } finally {
      button.disabled = false;
      button.textContent = 'Salvar meus dados';
    }
  });

  $('#auth-toggle')?.addEventListener('click', () => {
    isRegisterMode = !isRegisterMode;
    $('#auth-title').textContent = isRegisterMode ? 'Criar minha conta' : 'Entrar na sua conta';
    $('#auth-name-wrap').hidden = !isRegisterMode;
    $('#auth-name').required = isRegisterMode;
    $('#auth-submit').textContent = isRegisterMode ? 'Criar conta' : 'Entrar';
    $('#auth-toggle').textContent = isRegisterMode ? 'Já tenho conta. Entrar' : 'Ainda não tenho conta. Criar cadastro';
    $('#auth-password').autocomplete = isRegisterMode ? 'new-password' : 'current-password';
  });

  $('#auth-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const client = initSupabaseClient();
    if (!client) {
      toast('Serviço de autenticação indisponível no momento.');
      return;
    }
    const button = $('#auth-submit');
    button.disabled = true;
    try {
      const email = $('#auth-email').value.trim();
      const password = $('#auth-password').value;
      let result;
      if (isRegisterMode) {
        const fullName = $('#auth-name').value.trim();
        result = await client.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
        if (result.error) throw result.error;
        if (!result.data.session) {
          hideModal('auth-modal');
          toast('Cadastro criado! Confirme seu e-mail e depois entre na sua conta.');
          return;
        }
        toast('Conta criada com sucesso!');
      } else {
        result = await client.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        toast('Login realizado com sucesso!');
      }
      setAccountButton(result.data.user || result.data.session?.user);
      hideModal('auth-modal');
      if (cart.length) {
        openCheckout();
      } else {
        await openCustomerArea('profile');
      }
    } catch (error) {
      console.error(error);
      toast(error.message || 'Não foi possível autenticar. Confira seus dados.');
    } finally {
      button.disabled = false;
    }
  });

  $('#checkout-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const client = initSupabaseClient();
    if (!client) {
      toast('Serviço de pedidos indisponível no momento.');
      return;
    }
    if (!currentUser) {
      hideModal('checkout-modal');
      openAuth();
      toast('Entre ou crie sua conta para registrar o pedido.');
      return;
    }
    if (!cart.length) {
      hideModal('checkout-modal');
      toast('Sua sacola está vazia.');
      return;
    }
    const button = $('#place-order');
    const whatsappWindow = window.open('about:blank', '_blank');
    if (whatsappWindow) {
      whatsappWindow.document.write('<p style="font-family:Arial;padding:24px">Registrando seu pedido com segurança. Aguarde...</p>');
    }
    button.disabled = true;
    button.textContent = 'Registrando pedido...';
    try {
      const address = {
        postal_code: $('#postal-code').value.trim(),
        street: $('#street').value.trim(),
        number: $('#address-number').value.trim(),
        complement: $('#complement').value.trim(),
        neighborhood: $('#neighborhood').value.trim(),
        city: $('#city').value.trim(),
        state: $('#state').value.trim().toUpperCase()
      };
      const items = cart.map(item => ({ product_id: item.id, quantity: item.qty }));
      const customerName = $('#customer-name').value.trim();
      const customerPhone = $('#customer-phone').value.trim();

      await client.from('profiles').upsert({
        id: currentUser.id,
        full_name: customerName,
        phone: customerPhone,
        postal_code: address.postal_code,
        street: address.street,
        address_number: address.number,
        complement: address.complement,
        neighborhood: address.neighborhood,
        city: address.city,
        state: address.state,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      const { data: order, error } = await client.rpc('create_store_order', {
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_shipping_address: address,
        p_items: items
      });
      if (error) throw error;
      if (!order?.success || !order?.order_id) {
        throw new Error('O banco não confirmou a criação do pedido.');
      }

      const { data: savedItems, error: itemsError } = await client.from('order_items')
        .select('product_name,unit_price,quantity,line_total')
        .eq('order_id', order.order_id);
      if (itemsError) {
        throw new Error('Pedido registrado, mas não foi possível carregar o resumo. Entre em contato com a loja informando ' + order.order_number + '.');
      }

      const message = buildWhatsAppMessage(order, savedItems || [], address);
      const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      cart = [];
      updateCart();
      hideModal('checkout-modal');
      closeCart();
      await loadProducts();

      if (whatsappWindow && !whatsappWindow.closed) {
        whatsappWindow.location.href = whatsappUrl;
      } else {
        toast('Pedido ' + order.order_number + ' registrado! Toque no link do WhatsApp para continuar.');
        const link = document.createElement('a');
        link.href = whatsappUrl;
        link.target = '_blank';
        link.rel = 'noopener';
        link.className = 'whatsapp-fallback';
        link.textContent = 'Abrir WhatsApp com pedido ' + order.order_number;
        document.body.appendChild(link);
        setTimeout(() => link.remove(), 15000);
      }
    } catch (error) {
      console.error('Falha no checkout:', error);
      if (whatsappWindow && !whatsappWindow.closed) whatsappWindow.close();
      toast(error.message || 'Não foi possível registrar o pedido. Tente novamente.');
    } finally {
      button.disabled = false;
      button.textContent = 'Registrar pedido e abrir WhatsApp';
    }
  });

  $('#category-list')?.addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    activeCategory = button.dataset.category;
    renderCategories();
    renderProducts();
  });

  $('#product-grid')?.addEventListener('click', event => {
    const addButton = event.target.closest('[data-add]');
    if (addButton) {
      const product = products.find(p => String(p.id) === addButton.dataset.add);
      if (product) addProductToCart(product);
      return;
    }

    const detailTrigger = event.target.closest('[data-detail]');
    if (detailTrigger) {
      openProductDetail(detailTrigger.dataset.detail);
    }
  });

  $('#pd-thumbs')?.addEventListener('click', event => {
    const thumb = event.target.closest('[data-pd-thumb]');
    if (!thumb || !activeDetailProduct) return;
    setDetailMainImage(thumb.dataset.pdThumb, activeDetailProduct.name);
    document.querySelectorAll('.pd-thumb').forEach(el => {
      el.classList.toggle('active', el === thumb);
    });
  });

  $('#pd-add-cart')?.addEventListener('click', () => {
    if (!activeDetailProduct) return;
    if (addProductToCart(activeDetailProduct)) {
      hideModal('product-modal');
      openCart();
    }
  });

  $('#cart-items')?.addEventListener('click', event => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    cart = cart.filter(item => String(item.id) !== button.dataset.remove);
    updateCart();
  });

  $('#search')?.addEventListener('input', renderProducts);
  $('#cart-open')?.addEventListener('click', openCart);
  $('#cart-close')?.addEventListener('click', closeCart);
  $('#cart-drawer')?.addEventListener('click', event => {
    if (event.target.id === 'cart-drawer') closeCart();
  });

  $('#checkout')?.addEventListener('click', () => {
    if (!cart.length) {
      toast('Adicione produtos antes de continuar.');
      return;
    }
    if (!currentUser) {
      closeCart();
      openAuth();
      toast('Entre ou crie sua conta para continuar.');
      return;
    }
    openCheckout();
  });

  document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => hideModal(button.dataset.close));
  });

  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', event => {
      if (event.target === modal) hideModal(modal.id);
    });
  });

  $('#state')?.addEventListener('input', event => {
    event.target.value = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  });

  $('#profile-state')?.addEventListener('input', event => {
    event.target.value = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  });

  $('#postal-code')?.addEventListener('input', event => {
    const v = digits(event.target.value).slice(0, 8);
    event.target.value = v.length > 5 ? v.slice(0, 5) + '-' + v.slice(5) : v;
  });

  $('#profile-postal-code')?.addEventListener('input', event => {
    const v = digits(event.target.value).slice(0, 8);
    event.target.value = v.length > 5 ? v.slice(0, 5) + '-' + v.slice(5) : v;
  });

  $('#carousel-prev')?.addEventListener('click', () => {
    goToCarouselSlide(activeSlideIndex - 1);
    startCarouselAutoplay();
  });

  $('#carousel-next')?.addEventListener('click', () => {
    goToCarouselSlide(activeSlideIndex + 1);
    startCarouselAutoplay();
  });

  $('#carousel-dots')?.addEventListener('click', event => {
    const dot = event.target.closest('[data-slide]');
    if (dot) {
      goToCarouselSlide(Number(dot.dataset.slide));
      startCarouselAutoplay();
    }
  });

  $('#carousel-track')?.addEventListener('mouseenter', stopCarouselAutoplay);
  $('#carousel-track')?.addEventListener('mouseleave', startCarouselAutoplay);

  window.addEventListener('resize', () => {
    const track = $('#carousel-track');
    if (track) track.scrollLeft = activeSlideIndex * track.clientWidth;
    applySmartImageFraming(document);
  });
}

(async function init() {
  bindEvents();
  renderCarousel();
  renderCategories();
  updateCart();

  const client = initSupabaseClient();
  if (client?.auth?.onAuthStateChange) {
    try {
      client.auth.onAuthStateChange((_event, session) => setAccountButton(session?.user || null));
    } catch (_) {}
  }

  await Promise.allSettled([refreshSession(), loadBanners(), loadReels(), loadProducts()]);
})();
