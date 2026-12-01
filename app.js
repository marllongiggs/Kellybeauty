/*
 Kelly Beauty Store — camada inicial de interface.
 Nesta etapa o catálogo usa dados demonstrativos locais.
 Na próxima etapa substituiremos o catálogo por consulta segura à Supabase.
 Não coloque senhas, service_role ou tokens privados neste arquivo.
*/
const WHATSAPP_NUMBER = ""; // Preencher futuramente com número comercial no formato 5567XXXXXXXX
const demoProducts = [];
let products = [...demoProducts];
let cart = [];
let activeCategory = "Todos";
const money = value => Number(value || 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const grid = document.querySelector("#product-grid");
const categories = document.querySelector("#category-list");
const search = document.querySelector("#search");
document.querySelector("#year").textContent = new Date().getFullYear();

function renderCategories(){
  const values=["Todos",...new Set(products.map(p=>p.category).filter(Boolean))];
  categories.innerHTML=values.map(c=>`<button class="category-chip ${c===activeCategory?"active":""}" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("");
}
function renderProducts(){
  const term=(search.value||"").toLowerCase().trim();
  const list=products.filter(p=>(activeCategory==="Todos"||p.category===activeCategory)&&(`${p.name} ${p.description||""} ${p.category||""}`).toLowerCase().includes(term));
  if(!list.length){grid.innerHTML='<div class="empty-state">Nenhum produto encontrado. Os produtos serão cadastrados no painel administrativo.</div>';return;}
  grid.innerHTML=list.map(p=>`<article class="product-card"><div class="product-image">${p.image?`<img src="${escapeAttr(p.image)}" alt="${escapeAttr(p.name)}" loading="lazy">`:"Kelly Beauty"}</div><div class="product-info"><span class="product-category">${escapeHtml(p.category||"Beleza")}</span><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description||"Um cuidado especial para sua rotina.")}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${escapeAttr(p.id)}" aria-label="Adicionar ${escapeAttr(p.name)}">+</button></div></div></article>`).join("");
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeAttr(v){return escapeHtml(v);}
function toast(message){const el=document.querySelector("#toast");el.textContent=message;el.style.display="block";setTimeout(()=>el.style.display="none",2200);}
function updateCart(){
  document.querySelector("#cart-count").textContent=cart.reduce((n,i)=>n+i.qty,0);
  document.querySelector("#cart-total").textContent=money(cart.reduce((n,i)=>n+i.price*i.qty,0));
  const el=document.querySelector("#cart-items");
  el.innerHTML=cart.length?cart.map(i=>`<div class="cart-row"><div><strong>${escapeHtml(i.name)}</strong><small>${i.qty} × ${money(i.price)}</small></div><div><strong>${money(i.qty*i.price)}</strong><br><button data-remove="${escapeAttr(i.id)}">Remover</button></div></div>`).join(""):'<p class="small-note">Sua sacola está vazia.</p>';
}
categories.addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;activeCategory=b.dataset.category;renderCategories();renderProducts();});
grid.addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(!b)return;const p=products.find(x=>String(x.id)===b.dataset.add);if(!p)return;const item=cart.find(x=>String(x.id)===String(p.id));item?item.qty++:cart.push({...p,qty:1});updateCart();toast("Produto adicionado à sacola.");});
document.querySelector("#cart-items").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(!b)return;cart=cart.filter(i=>String(i.id)!==b.dataset.remove);updateCart();});
search.addEventListener("input",renderProducts);
document.querySelector("#cart-open").addEventListener("click",()=>{document.querySelector("#cart-drawer").classList.add("open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","false");});
function closeCart(){document.querySelector("#cart-drawer").classList.remove("open");document.querySelector("#cart-drawer").setAttribute("aria-hidden","true");}
document.querySelector("#cart-close").addEventListener("click",closeCart);
document.querySelector("#cart-drawer").addEventListener("click",e=>{if(e.target.id==="cart-drawer")closeCart();});
document.querySelector("#checkout").addEventListener("click",()=>{
  if(!cart.length){toast("Adicione produtos antes de continuar.");return;}
  if(!WHATSAPP_NUMBER){toast("WhatsApp será configurado na próxima etapa.");return;}
  const total=cart.reduce((n,i)=>n+i.price*i.qty,0);
  const lines=cart.map(i=>`• ${i.name} — ${i.qty} × ${money(i.price)} = ${money(i.qty*i.price)}`).join("\n");
  const msg=`Olá! Quero consultar este pedido na Kelly Beauty Store:\n\n${lines}\n\nTotal dos produtos: ${money(total)}\n\nPor favor, confirme disponibilidade, pagamento e frete.`;
  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,"_blank","noopener");
});
renderCategories();renderProducts();updateCart();
