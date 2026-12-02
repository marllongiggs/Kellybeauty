/* Kelly Beauty Store — frontend Supabase resiliente */
const SUPABASE_URL = 'https://sucrynkgicciezxyavxz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_eCvv07XLS_RQfY7es_TlTg_vXPeEHYi';
const WHATSAPP_NUMBER = '556792568389';

const $ = selector => document.querySelector(selector);
const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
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

let db = null;
function initSupabaseClient() {
  if (db) return db;
  const sdk = window.supabase;
  if (!sdk || typeof sdk.createClient !== 'function') {
    return null;
  }
  db = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  return db;
}

let products = [];
let banners = [];
let cart = [];
let activeCategory = 'Todos';
let isRegisterMode = false;
let currentUser = null;
let activeSlideIndex = 0;
let carouselTimer = null;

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
  track.innerHTML = slides.map(slide => {
    const ctaLabel = slide.cta_label || 'Explorar produtos';
    const ctaUrl = slide.cta_url || '#produtos';
    const hasImg = Boolean(slide.image_url);
    return `<article class="carousel-slide${hasImg ? '' : ' no-image'}"><div class="carousel-copy"><p class="eyebrow">${escapeHtml(slide.eyebrow || 'KELLY BEAUTY STORE')}</p><h2>${escapeHtml(slide.title || 'Beleza e autocuidado')}</h2>${slide.subtitle ? `<p>${escapeHtml(slide.subtitle)}</p>` : ''}<a class="primary-button" href="${escapeHtml(ctaUrl)}">${escapeHtml(ctaLabel)}</a></div>${hasImg ? `<div class="carousel-media"><img src="${escapeHtml(slide.image_url)}" alt="${escapeHtml(slide.title || 'Destaque')}" loading="lazy"></div>` : ''}</article>`;
  }).join('');
  dots.innerHTML = slides.map((_s, idx) => `<button class="carousel-dot ${idx === 0 ? 'active' : ''}" type="button" data-slide="${idx}" aria-label="Slide ${idx + 1}" aria-selected="${idx === 0 ? 'true' : 'false'}"></button>`).join('');
  startCarouselAutoplay();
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
  grid.innerHTML = list.map(p => {
    const image = p.image_url || (Array.isArray(p.gallery) ? p.gallery[0] : '');
    const stockNum = Number(p.stock ?? 1);
    const unavailable = stockNum < 1;
    return `<article class="product-card"><div class="product-image">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(p.name)}" loading="lazy">` : 'Kelly Beauty'}</div><div class="product-info"><span class="product-category">${escapeHtml(categoryName(p))}</span><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description || 'Um cuidado especial para sua rotina.')}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${escapeHtml(p.id)}" aria-label="Adicionar ${escapeHtml(p.name)}" type="button" ${unavailable ? 'disabled' : ''}>${unavailable ? '−' : '+'}</button></div>${unavailable ? '<small class="stock-note">Indisponível</small>' : ''}</div></article>`;
  }).join('');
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
    button.textContent = 'Sair';
    button.title = currentUser.email || 'Conta conectada';
  } else {
    button.textContent = 'Entrar';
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
  const client = initSupabaseClient();
  if (!client || !currentUser) return;
  try {
    const { data } = await client.from('profiles')
      .select('full_name,phone,postal_code,street,address_number,complement,neighborhood,city,state')
      .eq('id', currentUser.id)
      .maybeSingle();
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

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function buildWhatsAppMessage(order, items, address) {
  const lines = items.map(item => `• ${item.product_name} — ${item.quantity} × ${money(item.unit_price)} = ${money(item.line_total)}`).join('\n');
  return `Olá! Gostaria de confirmar meu pedido na Kelly Beauty Store.

Pedido: ${order.order_number}

${lines}

Subtotal: ${money(order.subtotal)}
Frete: a combinar
Total parcial: ${money(order.total)}

Entrega: ${address.street}, ${address.number}${address.complement ? ' - ' + address.complement : ''}, ${address.neighborhood}, ${address.city}/${address.state}, CEP ${address.postal_code}.

Por favor, confirme a disponibilidade e informe as opções de pagamento e entrega.`;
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
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  $('#account-button')?.addEventListener('click', async () => {
    if (!currentUser) {
      openAuth();
      return;
    }
    const client = initSupabaseClient();
    if (!client) {
      setAccountButton(null);
      return;
    }
    const { error } = await client.auth.signOut();
    if (error) {
      toast('Não foi possível sair da conta.');
      return;
    }
    setAccountButton(null);
    toast('Você saiu da sua conta.');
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
      if (cart.length) openCheckout();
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

      await client.from('profiles').update({
        full_name: customerName,
        phone: customerPhone,
        postal_code: address.postal_code,
        street: address.street,
        address_number: address.number,
        complement: address.complement,
        neighborhood: address.neighborhood,
        city: address.city,
        state: address.state
      }).eq('id', currentUser.id);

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
    const button = event.target.closest('[data-add]');
    if (!button) return;
    const product = products.find(p => String(p.id) === button.dataset.add);
    if (!product || Number(product.stock ?? 1) < 1) return;
    const existing = cart.find(item => String(item.id) === String(product.id));
    if (existing) {
      if (existing.qty >= Number(product.stock)) {
        toast('Quantidade máxima disponível em estoque.');
        return;
      }
      existing.qty += 1;
    } else {
      cart.push({ id: product.id, name: product.name, price: Number(product.price), qty: 1 });
    }
    updateCart();
    toast('Produto adicionado à sacola.');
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

  $('#postal-code')?.addEventListener('input', event => {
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
  });
}

(async function init() {
  bindEvents();
  renderCarousel();
  renderCategories();
  updateCart();

  const client = initSupabaseClient();
  if (client?.auth?.onAuthStateChange) {
    client.auth.onAuthStateChange((_event, session) => setAccountButton(session?.user || null));
  }

  await Promise.allSettled([refreshSession(), loadBanners(), loadProducts()]);
})();
