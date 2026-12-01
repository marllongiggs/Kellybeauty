$('#checkout-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msgEl = $('#checkout-message');
  const btn = $('#submit-order');
  if (!cart.length) {
    if (msgEl) { msgEl.textContent = 'Adicione ao menos um item à sacola.'; msgEl.className = 'message error'; }
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Validando pedido…';
  if (msgEl) { msgEl.textContent = ''; msgEl.className = 'message'; }

  try {
    const productIds = [...new Set(cart.map(i => i.product_id).filter(Boolean))];
    if (!productIds.length) {
      throw new Error('Itens inválidos na sacola.');
    }

    // 1. Consulta preços, estoque e disponibilidade reais no Supabase
    const { data: liveProducts, error: prodErr } = await db
      .from('products')
      .select('id,name,description,price,cost_price,stock,is_active')
      .in('id', productIds);

    if (prodErr) throw prodErr;

    const liveMap = new Map((liveProducts || []).map(p => [p.id, p]));
    const validatedItems = [];

    for (const item of cart) {
      const live = liveMap.get(item.product_id);
      if (!live || !live.is_active) {
        throw new Error(`O produto "${item.product_name}" não está disponível no momento.`);
      }
      const qty = Number(item.quantity || 0);
      const availableStock = Number(live.stock || 0);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new Error(`Quantidade inválida para "${live.name}".`);
      }
      if (qty > availableStock) {
        throw new Error(`Estoque insuficiente para "${live.name}" (disponível: ${availableStock}).`);
      }

      const realUnitPrice = Number(live.price || 0);
      const realUnitCost = (live.cost_price !== null && live.cost_price !== undefined)
        ? Number(live.cost_price)
        : null;

      validatedItems.push({
        product_id: live.id,
        product_name: live.name,
        product_description: live.description || item.product_description || '',
        unit_price: realUnitPrice,
        unit_cost: realUnitCost,
        quantity: qty,
        line_total: realUnitPrice * qty
      });
    }

    const subtotal = validatedItems.reduce((s, i) => s + i.line_total, 0);
    const orderNumber = 'KB-' + Date.now().toString().slice(-6);
    const customerName = $('#customer-name').value.trim();
    const customerPhone = $('#customer-phone').value.trim();
    const customerAddress = $('#customer-address').value.trim();

    // 2. Registra o pedido e os itens com preços reais
    const orderPayload = {
      order_number: orderNumber,
      customer_name: customerName,
      customer_phone: customerPhone,
      shipping_address: { street: customerAddress },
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

    const itemsPayload = validatedItems.map(item => ({
      order_id: createdOrder.id,
      product_id: item.product_id,
      product_name: item.product_name,
      unit_price: item.unit_price,
      unit_cost: item.unit_cost,
      quantity: item.quantity,
      line_total: item.line_total
    }));

    const { error: itemsErr } = await db.from('order_items').insert(itemsPayload);
    if (itemsErr) throw itemsErr;

    // 3. Desconta o estoque via função segura no Supabase
    const rpcAttempts = [
      { p_order_id: createdOrder.id },
      { order_id: createdOrder.id }
    ];
    let stockDecremented = false;
    let lastRpcErr = null;

    for (const args of rpcAttempts) {
      const { error: rpcErr } = await db.rpc('decrement_order_stock', args);
      if (!rpcErr) {
        stockDecremented = true;
        break;
      }
      lastRpcErr = rpcErr;
      const msg = String(rpcErr.message || '').toLowerCase();
      if (!msg.includes('function') && !msg.includes('argument') && !msg.includes('parameter') && !msg.includes('schema cache')) {
        throw rpcErr;
      }
    }

    if (!stockDecremented) {
      for (const item of validatedItems) {
        const { error: moveErr } = await db.rpc('manage_stock', {
          p_product_id: item.product_id,
          p_movement_type: 'out',
          p_quantity: item.quantity,
          p_unit_cost: item.unit_cost,
          p_reason: `Venda pedido ${orderNumber}`
        });
        if (moveErr) {
          throw lastRpcErr || moveErr;
        }
      }
    }

    // 4. Direciona para o WhatsApp da loja com nome do cliente e descrição do produto
    const itemsLines = validatedItems.map((item, idx) => {
      const descPart = item.product_description ? ` — ${item.product_description.trim()}` : '';
      return `${idx + 1}. *${item.product_name}* (${item.quantity}x · ${money(item.line_total)})${descPart}`;
    }).join('\n');

    const whatsappText = [
      `*Novo Pedido — Kelly Beauty Store*`,
      `Pedido: *${orderNumber}*`,
      `Cliente: *${customerName}*`,
      `Telefone: ${customerPhone}`,
      `Endereço: ${customerAddress}`,
      ``,
      `*Itens:*`,
      itemsLines,
      ``,
      `*Total: ${money(subtotal)}*`
    ].join('\n');

    const cleanPhone = String(STORE_WHATSAPP_PHONE || '').replace(/\D+/g, '');
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(whatsappText)}`
      : `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

    cart = [];
    saveCart();
    $('#checkout-form').reset();
    await loadStoreData();

    if (msgEl) {
      msgEl.innerHTML = `Pedido <strong>${esc(orderNumber)}</strong> registrado! <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:700">Abrir WhatsApp da loja</a>`;
      msgEl.className = 'message success';
    }
    toast(`Pedido ${orderNumber} enviado! Abrindo WhatsApp…`);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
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
