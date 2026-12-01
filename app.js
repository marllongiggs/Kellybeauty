/* Kelly Beauty Store — frontend Supabase.
   Somente URL e publishable key no navegador. Nunca inserir service_role/secret.
*/
const SUPABASE_URL = 'https://sucrynkgicciezxyavxz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_eCvv07XLS_RQfY7es_TlTg_vXPeEHYi';
const WHATSAPP_NUMBER = '556792568389';

const { createClient } = window.supabase;
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let products = [];
let cart = [];
let activeCategory = 'Todos';
let isRegisterMode = false;
let currentUser = null;
const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const $ = selector => document.querySelector(selector);
const grid = $('#product-grid');
const categories = $('#category-list');
const search = $('#search');
$('#year').textContent = new Date().getFullYear();

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.style.display = 'none'; }, 3500);
}
function showModal(id) { const el = document.getElementById(id); el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); }
function hideModal(id) { const el = document.getElementById(id); el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); }
function categoryName(product) { return product.category?.name || 'Beleza'; }

const HERO_FALLBACK_SLIDES = [
  {
    id: 'slide-1',
    eyebrow: 'SEU MOMENTO DE BELEZA',
    title: 'Realce sua beleza. Cuide de você.',
    subtitle: 'Produtos escolhidos para acompanhar a sua rotina com praticidade e cuidado.',
    cta_label: 'Explorar produtos',
    cta_url: '#produtos',
    image_url: ''
  },
  {
    id: 'slide-2',
    eyebrow: 'MAQUIAGEM & CUIDADOS',
    title: 'Acabamento impecável todos os dias',
    subtitle: 'Seleção especial para realçar o seu estilo em cada ocasião.',
    cta_label: 'Ver novidades',
    cta_url: '#produtos',
    image_url: ''
  }
];
let heroSlides = [];
let heroSlideIndex = 0;
let heroSlideTimer = null;
let heroControlsBound = false;

function getHeroSlides() {
  if (heroSlides.length) return heroSlides;
  if (Array.isArray(products) && products.length) {
    return products.slice(0, 5).map((p, idx) => ({
      id: p.id || `prod-slide-${idx}`,
      eyebrow: categoryName(p),
      title: p.name,
      subtitle: p.description || money(p.price),
      cta_label: 'Ver na vitrine',
      cta_url: '#produtos',
      image_url: p.image_url || (Array.isArray(p.gallery) ? p.gallery[0] : '') || ''
    }));
  }
  return HERO_FALLBACK_SLIDES;
}

function syncHeroDots() {
  document.querySelectorAll('#hero-carousel-dots .carousel-dot').forEach((dot, idx) => {
    const active = idx === heroSlideIndex;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function goToHeroSlide(index, smooth = true) {
  const slides = getHeroSlides();
  if (!slides.length) return;
  heroSlideIndex = ((index % slides.length) + slides.length) % slides.length;
  const track = $('#hero-carousel-slides');
  if (track) {
    track.scrollTo({
      left: heroSlideIndex * track.clientWidth,
      behavior: smooth ? 'smooth' : 'auto'
    });
  }
  syncHeroDots();
}

function stopHeroAutoSlide() {
  if (heroSlideTimer) {
    clearInterval(heroSlideTimer);
    heroSlideTimer = null;
  }
}

function startHeroAutoSlide() {
  stopHeroAutoSlide();
  const slides = getHeroSlides();
  if (slides.length <= 1) return;
  heroSlideTimer = setInterval(() => {
    goToHeroSlide(heroSlideIndex + 1, true);
  }, 5500);
}

function renderHeroCarousel() {
  const track = $('#hero-carousel-slides');
  const dots = $('#hero-carousel-dots');
  if (!track || !dots) return;
  const slides = getHeroSlides();
  heroSlideIndex = 0;

  track.innerHTML = slides.map(s => `
    <div class="carousel-slide">
      <div class="carousel-slide-media">
        ${s.image_url
          ? `<img src="${escapeHtml(s.image_url)}" alt="${escapeHtml(s.title)}" loading="lazy">`
          : `<div class="carousel-slide-placeholder">Kelly <b>Beauty</b></div>`}
      </div>
      <div>
        ${s.eyebrow ? `<p class="carousel-slide-eyebrow">${escapeHtml(s.eyebrow)}</p>` : ''}
        <h3 class="carousel-slide-title">${escapeHtml(s.title)}</h3>
        ${s.subtitle ? `<p class="carousel-slide-sub">${escapeHtml(s.subtitle)}</p>` : ''}
        ${s.cta_label ? `<a class="primary-button carousel-slide-cta" href="${escapeHtml(s.cta_url || '#produtos')}">${escapeHtml(s.cta_label)}</a>` : ''}
      </div>
    </div>
  `).join('');

  dots.innerHTML = slides.map((_s, idx) => `
    <button type="button" class="carousel-dot ${idx === 0 ? 'active' : ''}" data-hero-dot="${idx}" aria-label="Slide ${idx + 1}" aria-selected="${idx === 0 ? 'true' : 'false'}"></button>
  `).join('');

  track.scrollLeft = 0;
  startHeroAutoSlide();
}

function normalizeBannerRow(row, idx) {
  return {
    id: row.id || `banner-${idx}`,
    eyebrow: row.eyebrow || row.tag || row.subtitle_top || 'DESTAQUE',
    title: row.title || row.name || 'Kelly Beauty Store',
    subtitle: row.subtitle || row.description || '',
    cta_label: row.cta_label || row.button_text || 'Explorar produtos',
    cta_url: row.cta_url || row.button_url || row.link_url || '#produtos',
    image_url: row.image_url || row.banner_url || row.img_url || ''
  };
}

async function loadHeroSlides() {
  const candidateTables = ['store_banners', 'hero_slides', 'banners', 'carousel_slides'];
  for (const tableName of candidateTables) {
    try {
      const { data, error } = await db.from(tableName).select('*');
      if (!error && Array.isArray(data) && data.length) {
        const activeRows = data
          .filter(r => r.is_active !== false && r.active !== false)
          .sort((a, b) => Number(a.sort_order ?? a.position ?? a.order ?? 0) - Number(b.sort_order ?? b.position ?? b.order ?? 0));
        if (activeRows.length) {
          heroSlides = activeRows.map(normalizeBannerRow);
          renderHeroCarousel();
          return;
        }
      }
    } catch (_) {}
  }
  renderHeroCarousel();
}

function bindHeroCarouselControls() {
  if (heroControlsBound) return;
  heroControlsBound = true;
  $('#hero-prev')?.addEventListener('click', () => {
    goToHeroSlide(heroSlideIndex - 1, true);
    startHeroAutoSlide();
  });
  $('#hero-next')?.addEventListener('click', () => {
    goToHeroSlide(heroSlideIndex + 1, true);
    startHeroAutoSlide();
  });
  $('#hero-carousel-dots')?.addEventListener('click', event => {
    const dot = event.target.closest('[data-hero-dot]');
    if (!dot) return;
    goToHeroSlide(Number(dot.dataset.heroDot), true);
    startHeroAutoSlide();
  });
  $('#hero-carousel-slides')?.addEventListener('scroll', () => {
    const track = $('#hero-carousel-slides');
    if (!track || !track.clientWidth) return;
    const nearest = Math.round(track.scrollLeft / track.clientWidth);
    const total = getHeroSlides().length;
    if (total && nearest >= 0 && nearest < total && nearest !== heroSlideIndex) {
      heroSlideIndex = nearest;
      syncHeroDots();
    }
  }, { passive: true });
  $('#hero-carousel-slides')?.addEventListener('mouseenter', stopHeroAutoSlide);
  $('#hero-carousel-slides')?.addEventListener('mouseleave', startHeroAutoSlide);
  window.addEventListener('resize', () => {
    goToHeroSlide(heroSlideIndex, false);
  });
}

function renderCategories() {
  const values = ['Todos', ...new Set(products.map(categoryName))];
  categories.innerHTML = values.map(name => `<button class="category-chip ${name === activeCategory ? 'active' : ''}" data-category="${escapeHtml(name)}" type="button">${escapeHtml(name)}</button>`).join('');
}
function renderProducts() {
  const term = (search.value || '').toLowerCase().trim();
  const list = products.filter(p => (activeCategory === 'Todos' || categoryName(p) === activeCategory) && (`${p.name} ${p.description || ''} ${categoryName(p)}`).toLowerCase().includes(term));
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state">Nenhum produto disponível no momento. Volte em breve!</div>';
    return;
  }
  grid.innerHTML = list.map(p => {
    const image = p.image_url || (Array.isArray(p.gallery) ? p.gallery[0] : '');
    return `<article class="product-card"><div class="product-image">${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(p.name)}" loading="lazy">` : 'Kelly Beauty'}</div><div class="product-info"><span class="product-category">${escapeHtml(categoryName(p))}</span><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description || 'Um cuidado especial para sua rotina.')}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${escapeHtml(p.id)}" aria-label="Adicionar ${escapeHtml(p.name)}" type="button" ${Number(p.stock) < 1 ? 'disabled' : ''}>${Number(p.stock) < 1 ? '−' : '+'}</button></div>${Number(p.stock) < 1 ? '<small class="stock-note">Indisponível</small>' : ''}</div></article>`;
  }).join('');
}
async function loadProducts() {
  grid.innerHTML = '<div class="empty-state">Carregando produtos...</div>';
  const { data, error } = await db.from('products').select('id,name,description,price,stock,image_url,gallery,category:categories(name)').eq('is_active', true).order('created_at', { ascending: false });
  if (error) {
    console.error('Erro ao carregar catálogo:', error);
    grid.innerHTML = '<div class="empty-state">Não foi possível carregar os produtos. Atualize a página em instantes.</div>';
    return;
  }
  products = data || [];
  renderCategories();
  renderProducts();
}
function updateCart() {
  $('#cart-count').textContent = cart.reduce((sum, item) => sum + item.qty, 0);
  $('#cart-total').textContent = money(cart.reduce((sum, item) => sum + Number(item.price) * item.qty, 0));
  $('#cart-items').innerHTML = cart.length ? cart.map(item => `<div class="cart-row"><div><strong>${escapeHtml(item.name)}</strong><small>${item.qty} × ${money(item.price)}</small></div><div><strong>${money(item.qty * item.price)}</strong><br><button type="button" data-remove="${escapeHtml(item.id)}">Remover</button></div></div>`).join('') : '<p class="small-note">Sua sacola está vazia.</p>';
}
function setAccountButton(user) {
  currentUser = user || null;
  const button = $('#account-button');
  if (currentUser) {
    button.textContent = 'Sair';
    button.title = currentUser.email || 'Conta conectada';
  } else {
    button.textContent = 'Entrar';
    button.title = 'Entrar ou criar conta';
  }
}
async function refreshSession() {
  const { data, error } = await db.auth.getSession();
  if (error) console.warn(error);
  setAccountButton(data.session?.user || null);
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
$('#auth-toggle').addEventListener('click', () => {
  isRegisterMode = !isRegisterMode;
  $('#auth-title').textContent = isRegisterMode ? 'Criar minha conta' : 'Entrar na sua conta';
  $('#auth-name-wrap').hidden = !isRegisterMode;
  $('#auth-name').required = isRegisterMode;
  $('#auth-submit').textContent = isRegisterMode ? 'Criar conta' : 'Entrar';
  $('#auth-toggle').textContent = isRegisterMode ? 'Já tenho conta. Entrar' : 'Ainda não tenho conta. Criar cadastro';
  $('#auth-password').autocomplete = isRegisterMode ? 'new-password' : 'current-password';
});
$('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#auth-submit');
  button.disabled = true;
  try {
    const email = $('#auth-email').value.trim();
    const password = $('#auth-password').value;
    let result;
    if (isRegisterMode) {
      const fullName = $('#auth-name').value.trim();
      result = await db.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
      if (result.error) throw result.error;
      if (!result.data.session) {
        hideModal('auth-modal');
        toast('Cadastro criado! Confirme seu e-mail e depois entre na sua conta.');
        return;
      }
      toast('Conta criada com sucesso!');
    } else {
      result = await db.auth.signInWithPassword({ email, password });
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
$('#account-button').addEventListener('click', async () => {
  if (!currentUser) { openAuth(); return; }
  const { error } = await db.auth.signOut();
  if (error) { toast('Não foi possível sair da conta.'); return; }
  setAccountButton(null);
  toast('Você saiu da sua conta.');
});

function openCheckout() {
  if (!cart.length) { toast('Adicione produtos antes de continuar.'); return; }
  $('#customer-name').value = '';
  showModal('checkout-modal');
  if (currentUser?.user_metadata?.full_name) $('#customer-name').value = currentUser.user_metadata.full_name;
  loadCustomerProfile();
}
async function loadCustomerProfile() {
  if (!currentUser) return;
  const { data } = await db.from('profiles').select('full_name,phone,postal_code,street,address_number,complement,neighborhood,city,state').eq('id', currentUser.id).maybeSingle();
  if (!data) return;
  const map = { 'customer-name':'full_name', 'customer-phone':'phone', 'postal-code':'postal_code', street:'street', 'address-number':'address_number', complement:'complement', neighborhood:'neighborhood', city:'city', state:'state' };
  Object.entries(map).forEach(([field, key]) => { if (data[key] && !document.getElementById(field).value) document.getElementById(field).value = data[key]; });
}
function digits(value) { return String(value || '').replace(/\D/g, ''); }
function buildWhatsAppMessage(order, items, address) {
  const lines = items.map(item => `• ${item.product_name} — ${item.quantity} × ${money(item.unit_price)} = ${money(item.line_total)}`).join('\n');
  return `Olá! Gostaria de confirmar meu pedido na Kelly Beauty Store.\n\nPedido: ${order.order_number}\n\n${lines}\n\nSubtotal: ${money(order.subtotal)}\nFrete: a combinar\nTotal parcial: ${money(order.total)}\n\nEntrega: ${address.street}, ${address.number}${address.complement ? ' - ' + address.complement : ''}, ${address.neighborhood}, ${address.city}/${address.state}, CEP ${address.postal_code}.\n\nPor favor, confirme a disponibilidade e informe as opções de pagamento e entrega.`;
}
$('#checkout-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentUser) { hideModal('checkout-modal'); openAuth(); toast('Entre ou crie sua conta para registrar o pedido.'); return; }
  if (!cart.length) { hideModal('checkout-modal'); toast('Sua sacola está vazia.'); return; }
  const button = $('#place-order');
  // Abre uma janela durante o clique para reduzir bloqueio de pop-up após a chamada assíncrona.
  const whatsappWindow = window.open('about:blank', '_blank');
  if (whatsappWindow) whatsappWindow.document.write('<p style="font-family:Arial;padding:24px">Registrando seu pedido com segurança. Aguarde...</p>');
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

    // Atualiza dados de contato/endereço do próprio perfil. RLS restringe ao usuário logado.
    const { error: profileError } = await db.from('profiles').update({
      full_name: customerName, phone: customerPhone, postal_code: address.postal_code,
      street: address.street, address_number: address.number, complement: address.complement,
      neighborhood: address.neighborhood, city: address.city, state: address.state
    }).eq('id', currentUser.id);
    if (profileError) console.warn('Perfil não atualizado; o pedido ainda poderá ser criado:', profileError.message);

    const { data: order, error } = await db.rpc('create_store_order', {
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_shipping_address: address,
      p_items: items
    });
    if (error) throw error;
    if (!order?.success || !order?.order_id) throw new Error('O banco não confirmou a criação do pedido.');

    const { data: savedItems, error: itemsError } = await db.from('order_items')
      .select('product_name,unit_price,quantity,line_total')
      .eq('order_id', order.order_id);
    if (itemsError) throw new Error('Pedido registrado, mas não foi possível carregar o resumo. Entre em contato com a loja informando ' + order.order_number + '.');

    const message = buildWhatsAppMessage(order, savedItems || [], address);
    const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    cart = [];
    updateCart();
    hideModal('checkout-modal');
    closeCart();
    await loadProducts();
    if (whatsappWindow && !whatsappWindow.closed) whatsappWindow.location.href = whatsappUrl;
    else {
      toast('Pedido ' + order.order_number + ' registrado! Toque no link do WhatsApp para continuar.');
      const link = document.createElement('a');
      link.href = whatsappUrl; link.target = '_blank'; link.rel = 'noopener'; link.className = 'whatsapp-fallback';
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

categories.addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  activeCategory = button.dataset.category;
  renderCategories(); renderProducts();
});
grid.addEventListener('click', event => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  const product = products.find(p => String(p.id) === button.dataset.add);
  if (!product || Number(product.stock) < 1) return;
  const existing = cart.find(item => String(item.id) === String(product.id));
  if (existing) {
    if (existing.qty >= Number(product.stock)) { toast('Quantidade máxima disponível em estoque.'); return; }
    existing.qty += 1;
  } else cart.push({ id: product.id, name: product.name, price: Number(product.price), qty: 1 });
  updateCart(); toast('Produto adicionado à sacola.');
});
$('#cart-items').addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  cart = cart.filter(item => String(item.id) !== button.dataset.remove);
  updateCart();
});
search.addEventListener('input', renderProducts);
$('#cart-open').addEventListener('click', () => { $('#cart-drawer').classList.add('open'); $('#cart-drawer').setAttribute('aria-hidden', 'false'); });
function closeCart() { $('#cart-drawer').classList.remove('open'); $('#cart-drawer').setAttribute('aria-hidden', 'true'); }
$('#cart-close').addEventListener('click', closeCart);
$('#cart-drawer').addEventListener('click', event => { if (event.target.id === 'cart-drawer') closeCart(); });
$('#checkout').addEventListener('click', async () => {
  if (!cart.length) { toast('Adicione produtos antes de continuar.'); return; }
  if (!currentUser) { closeCart(); openAuth(); toast('Entre ou crie sua conta para continuar.'); return; }
  openCheckout();
});
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => hideModal(button.dataset.close)));
document.querySelectorAll('.modal').forEach(modal => modal.addEventListener('click', event => { if (event.target === modal) hideModal(modal.id); }));
$('#state').addEventListener('input', event => { event.target.value = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2); });
$('#postal-code').addEventListener('input', event => { const v = digits(event.target.value).slice(0, 8); event.target.value = v.length > 5 ? v.slice(0, 5) + '-' + v.slice(5) : v; });

db.auth.onAuthStateChange((_event, session) => setAccountButton(session?.user || null));
(async function init() {
  bindHeroCarouselControls();
  renderHeroCarousel();
  await refreshSession();
  await loadProducts();
  await loadHeroSlides();
  updateCart();
})();
