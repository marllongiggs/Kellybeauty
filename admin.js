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
let currentUser = null;
let products = [];
let categories = [];
let orders = [];
let editingGallery = [];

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
  el.textContent = message;
  el.className = `message ${error ? 'error' : 'success'}`;
}
function openDialog(id) { const el=$('#'+id); el.classList.add('open'); el.setAttribute('aria-hidden','false'); }
function closeDialog(id) { const el=$('#'+id); el.classList.remove('open'); el.setAttribute('aria-hidden','true'); }
function slugify(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
function dateLabel(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}
function statusLabel(value) { return STATUS[value] || value || '—'; }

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
  await Promise.all([loadProducts(), loadCategories(), loadOrders()]);
  renderOverview();
}
async function loadProducts() {
  const {data,error} = await db.from('products')
    .select('id,category_id,name,slug,description,price,compare_at_price,stock,image_url,gallery,is_active,created_at,category:categories(name)')
    .order('created_at',{ascending:false});
  if (error) throw error;
  products = data || [];
  renderProducts();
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
async function loadOrders() {
  const {data,error} = await db.from('orders')
    .select('id,order_number,customer_id,customer_name,customer_phone,shipping_address,subtotal,shipping_fee,total,status,payment_method,tracking_code,admin_notes,created_at,order_items(product_name,unit_price,quantity,line_total)')
    .order('created_at',{ascending:false}).limit(300);
  if (error) throw error;
  orders = data || [];
  renderOrders();
  renderRecentOrders();
}
function renderOverview() {
  $('#stat-orders').textContent = orders.length;
  $('#stat-open').textContent = orders.filter(o=>!['completed','canceled'].includes(o.status)).length;
  const revenue = orders.filter(o=>o.status==='completed').reduce((sum,o)=>sum+Number(o.total||0),0);
  $('#stat-revenue').textContent = money(revenue);
}
function renderProducts() {
  const body = $('#products-table');
  if (!products.length) { body.innerHTML='<tr><td colspan="6">Nenhum produto cadastrado.</td></tr>'; return; }
  body.innerHTML = products.map(p=>`<tr>
    <td><div class="item-cell">${p.image_url?`<img src="${esc(p.image_url)}" alt="">`:'<span class="thumb-placeholder">KB</span>'}<strong>${esc(p.name)}</strong></div></td>
    <td>${esc(p.category?.name || '—')}</td><td>${money(p.price)}</td><td>${Number(p.stock)}</td>
    <td><span class="pill ${p.is_active?'good':'muted-pill'}">${p.is_active?'Ativo':'Oculto'}</span></td>
    <td><button class="table-action" data-edit-product="${esc(p.id)}">Editar</button></td>
  </tr>`).join('');
}
function renderCategories() {
  const body=$('#categories-table');
  if (!categories.length) { body.innerHTML='<tr><td colspan="5">Nenhuma categoria cadastrada.</td></tr>'; return; }
  body.innerHTML=categories.map(c=>`<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.slug)}</td><td>${esc(c.description||'—')}</td><td><span class="pill ${c.is_active?'good':'muted-pill'}">${c.is_active?'Ativa':'Inativa'}</span></td><td><button class="table-action" data-edit-category="${esc(c.id)}">Editar</button></td></tr>`).join('');
}
function orderRow(o, recent=false) {
  return `<tr><td><strong>${esc(o.order_number)}</strong></td><td>${esc(o.customer_name)}</td><td>${dateLabel(o.created_at)}</td><td>${money(o.total)}</td><td><span class="pill">${esc(statusLabel(o.status))}</span></td>${recent?'':`<td><button class="table-action" data-edit-order="${esc(o.id)}">Gerenciar</button></td>`}</tr>`;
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
  const labels={overview:'Visão geral',products:'Produtos',categories:'Categorias',orders:'Pedidos'};
  $('#page-title').textContent=labels[name]||'Painel';
}
function openNewProduct() {
  $('#product-form').reset(); $('#product-id').value=''; $('#product-dialog-title').textContent='Novo produto';
  $('#product-active').checked=true; editingGallery=[]; $('#current-images').innerHTML='';
  fillCategorySelect(); setMessage('#product-message','');
  openDialog('product-dialog');
}
function openEditProduct(id) {
  const p=products.find(x=>x.id===id); if(!p)return;
  $('#product-form').reset();
  $('#product-id').value=p.id; $('#product-name').value=p.name||'';
  $('#product-description').value=p.description||''; $('#product-price').value=p.price;
  $('#product-compare').value=p.compare_at_price??''; $('#product-stock').value=p.stock;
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
    const payload={
      name:$('#product-name').value.trim(),
      slug:slugify($('#product-name').value),
      description:$('#product-description').value.trim(),
      price:Number($('#product-price').value),
      compare_at_price:$('#product-compare').value===''?null:Number($('#product-compare').value),
      stock:Number($('#product-stock').value),
      category_id:$('#product-category').value||null,
      is_active:$('#product-active').checked,
      gallery:[...editingGallery,...newGallery]
    };
    if(!payload.name||!Number.isFinite(payload.price)||payload.price<0||!Number.isInteger(payload.stock)||payload.stock<0) throw new Error('Confira nome, preço e estoque.');
    if(imageUrl) payload.image_url=imageUrl;
    else if(!id) payload.image_url=null;
    let result;
    if(id) result=await db.from('products').update(payload).eq('id',id);
    else result=await db.from('products').insert(payload);
    if(result.error) throw result.error;
    closeDialog('product-dialog'); await loadProducts(); notify('Produto salvo com sucesso.');
  } catch(err) { console.error(err); setMessage('#product-message',err.message||'Falha ao salvar produto.',true); }
  finally { btn.disabled=false; btn.textContent='Salvar produto'; }
});
$('#new-product').addEventListener('click',openNewProduct);
$('#products-table').addEventListener('click',e=>{const b=e.target.closest('[data-edit-product]');if(b)openEditProduct(b.dataset.editProduct);});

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
    closeDialog('category-dialog');await loadCategories();notify('Categoria salva com sucesso.');
  }catch(err){setMessage('#category-message',err.message||'Falha ao salvar categoria.',true);}
  finally{btn.disabled=false;}
});
$('#new-category').addEventListener('click',openNewCategory);
$('#categories-table').addEventListener('click',e=>{const b=e.target.closest('[data-edit-category]');if(b)openEditCategory(b.dataset.editCategory);});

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
    closeDialog('order-dialog');await loadOrders();notify('Pedido atualizado com sucesso.');
  }catch(err){console.error(err);setMessage('#order-message',err.message||'Falha ao atualizar pedido.',true);}
  finally{btn.disabled=false;btn.textContent='Salvar pedido';}
});
$('#orders-table').addEventListener('click',e=>{const b=e.target.closest('[data-edit-order]');if(b)openEditOrder(b.dataset.editOrder);});
$('#order-search').addEventListener('input',renderOrders);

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
