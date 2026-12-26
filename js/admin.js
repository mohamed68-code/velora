/* Admin dashboard */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;
  var main = function () { return document.getElementById('admin-main'); };
  var STATUS_LABEL = {
    pending: 'Pending', confirmed: 'Confirmed', processing: 'Packing',
    shipped: 'Shipped', delivered: 'Delivered', canceled: 'Canceled'
  };

  function head(title, eyebrow, actions) {
    return '<div class="admin-head"><div><span class="eyebrow">' + ui.esc(eyebrow) + '</span><h1>' + ui.esc(title) + '</h1></div>' +
      '<div class="row" style="gap:10px">' + (actions || '') + '</div></div>';
  }

  function modal(html) {
    var scrim = document.createElement('div');
    scrim.className = 'modal-scrim';
    scrim.innerHTML = '<div class="modal">' + html + '</div>';
    scrim.addEventListener('click', function (e) { if (e.target === scrim) scrim.remove(); });
    document.body.appendChild(scrim);
    return scrim;
  }

  /* ---------------- overview ---------------- */
  function renderOverview() {
    var o = store.admin.overview();
    var maxRev = Math.max.apply(null, o.series.map(function (s) { return s.revenue; }).concat([1]));
    main().innerHTML = head('Overview', 'Dashboard', '<a class="btn btn-ghost btn-sm" href="shop.html">View storefront</a>') +
      '<div class="kpis">' +
      '<div class="kpi"><div class="label">Revenue</div><div class="value">' + ui.money(o.revenue) + '</div><div class="delta">All non-cancelled orders</div></div>' +
      '<div class="kpi"><div class="label">Orders</div><div class="value">' + o.orders + '</div><div class="delta">' + (o.byStatus.confirmed || 0) + ' confirmed · ' + (o.byStatus.shipped || 0) + ' shipped</div></div>' +
      '<div class="kpi"><div class="label">Customers</div><div class="value">' + o.customers + '</div><div class="delta">Registered accounts</div></div>' +
      '<div class="kpi"><div class="label">Low stock</div><div class="value">' + o.lowStock + '</div><div class="delta">Variants with 3 or fewer</div></div>' +
      '</div>' +
      '<div class="chart"><div class="row-between"><h3 style="margin:0">Last 14 days</h3><span class="muted" style="font-size:.8rem">Revenue per day</span></div>' +
      '<div class="chart-bars">' + o.series.map(function (s) {
        var h = Math.max(3, Math.round(s.revenue / maxRev * 140));
        return '<div style="height:' + h + 'px" title="' + s.day + ': ' + ui.money(s.revenue) + '"><span>' +
          s.day.slice(8) + '</span></div>';
      }).join('') + '</div></div>' +
      '<div class="panel-card"><div class="row-between"><h3 style="margin:0">Recent orders</h3>' +
      '<button class="btn-link" data-goto="orders">All orders</button></div>' +
      '<table class="grid"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead><tbody>' +
      o.recentOrders.map(function (od) {
        return '<tr><td><b>' + ui.esc(od.number) + '</b></td><td>' + ui.esc(od.address.fullName) + '</td>' +
          '<td>' + ui.formatDay(od.createdAt) + '</td><td class="num">' + ui.money(od.total) + '</td>' +
          '<td><span class="status-pill ' + od.status + '">' + STATUS_LABEL[od.status] + '</span></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="two-col">' +
      '<div class="panel-card"><h3>Top products</h3>' +
      (o.topProducts.length ? '<table class="grid"><thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead><tbody>' +
        o.topProducts.map(function (t) {
          return '<tr><td>' + ui.esc(t.productName) + '</td><td class="num">' + t.qty + '</td><td class="num">' + ui.money(t.revenue) + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p class="muted">No sales yet.</p>') + '</div>' +
      '<div class="panel-card"><h3>Low stock</h3>' +
      '<table class="grid"><thead><tr><th>Product</th><th>Size</th><th>Left</th></tr></thead><tbody>' +
      store.admin.inventory(true).slice(0, 6).map(function (v) {
        return '<tr><td>' + ui.esc(v.productName) + '</td><td>' + ui.esc(v.size) + ' / ' + ui.esc(v.color) + '</td>' +
          '<td class="num" style="color:#9E3B2F">' + v.stock + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';

    ui.qsa('[data-goto]', main()).forEach(function (b) {
      b.addEventListener('click', function () { show(b.getAttribute('data-goto')); });
    });
  }

  /* ---------------- orders ---------------- */
  var orderFilter = { status: '', q: '' };

  function renderOrders() {
    var orders = store.admin.orders(orderFilter);
    main().innerHTML = head('Orders', 'Fulfilment', '<span class="muted">' + orders.length + ' order(s)</span>') +
      '<div class="admin-toolbar">' +
      '<div class="search-field"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="order-q" placeholder="Search number or email" value="' + ui.esc(orderFilter.q) + '"></div>' +
      '<select class="select" id="order-status"><option value="">All statuses</option>' +
      ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'canceled'].map(function (s) {
        return '<option value="' + s + '"' + (orderFilter.status === s ? ' selected' : '') + '>' + STATUS_LABEL[s] + '</option>';
      }).join('') + '</select></div>' +
      '<div class="panel-card" style="padding:0;overflow-x:auto"><table class="grid"><thead><tr>' +
      '<th>Order</th><th>Customer</th><th>Placed</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th></th></tr></thead><tbody>' +
      (orders.length ? orders.map(function (o) {
        return '<tr><td><b>' + ui.esc(o.number) + '</b>' + (o.trackingNumber ? '<div class="muted" style="font-size:.72rem">' + ui.esc(o.trackingNumber) + '</div>' : '') + '</td>' +
          '<td>' + ui.esc(o.address.fullName) + '<div class="muted" style="font-size:.74rem">' + ui.esc(o.email) + '</div></td>' +
          '<td>' + ui.formatDay(o.createdAt) + '</td>' +
          '<td class="num">' + o.items.reduce(function (s, i) { return s + i.qty; }, 0) + '</td>' +
          '<td class="num">' + ui.money(o.total) + '</td>' +
          '<td>' + ui.esc(o.paymentMethod === 'card' ? 'Card' : 'COD') + '<div class="muted" style="font-size:.72rem">' + ui.esc(o.paymentStatus) + '</div></td>' +
          '<td><span class="status-pill ' + o.status + '">' + STATUS_LABEL[o.status] + '</span></td>' +
          '<td><button class="btn-link" data-order="' + o.id + '">Manage</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="muted" style="padding:26px">No orders match that filter.</td></tr>') +
      '</tbody></table></div>';

    document.getElementById('order-q').addEventListener('input', function (e) {
      orderFilter.q = e.target.value; renderOrders();
      document.getElementById('order-q').focus();
    });
    document.getElementById('order-status').addEventListener('change', function (e) {
      orderFilter.status = e.target.value; renderOrders();
    });
    ui.qsa('[data-order]', main()).forEach(function (b) {
      b.addEventListener('click', function () { openOrder(Number(b.getAttribute('data-order'))); });
    });
  }

  function openOrder(id) {
    var order = store.admin.orders({}).filter(function (o) { return o.id === id; })[0];
    if (!order) return;
    var scrim = modal(
      '<h2>Order ' + ui.esc(order.number) + '</h2>' +
      '<p class="muted">' + ui.formatDate(order.createdAt) + ' · ' + ui.esc(order.email) + '</p>' +
      '<div style="margin:16px 0">' + order.items.map(function (it) {
        return '<div class="order-mini"><img src="' + ui.esc(it.image || '') + '" alt="">' +
          '<div><div class="n">' + ui.esc(it.productName) + '</div><div class="q">' + ui.esc(it.size) + ' · ' + ui.esc(it.color) + ' · ×' + it.qty + ' · ' + ui.esc(it.sku) + '</div></div>' +
          '<div class="p">' + ui.money(it.lineTotal) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="summary-row"><span>Subtotal</span><span>' + ui.money(order.subtotal) + '</span></div>' +
      (order.discount ? '<div class="summary-row"><span>Discount</span><span>−' + ui.money(order.discount) + '</span></div>' : '') +
      '<div class="summary-row"><span>Shipping</span><span>' + ui.money(order.shipping) + '</span></div>' +
      '<div class="summary-row total"><span>Total</span><span>' + ui.money(order.total) + '</span></div>' +
      '<div style="margin-top:18px;padding-top:16px;border-top:1px solid #E4DACA">' +
      '<div class="muted" style="font-size:.84rem;line-height:1.7">' + ui.esc(order.address.fullName) + ' · ' + ui.esc(order.address.phone) + '<br>' +
      ui.esc(order.address.street) + ', ' + ui.esc(order.address.city) + '</div></div>' +
      '<div class="field" style="margin-top:18px"><label>Update status</label>' +
      '<select class="select" id="status-update" style="width:100%">' +
      ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'canceled'].map(function (s) {
        return '<option value="' + s + '"' + (order.status === s ? ' selected' : '') + '>' + STATUS_LABEL[s] + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label>Note for the customer</label><input id="status-note" placeholder="Handed to the courier"></div>' +
      '<div class="actions"><button class="btn btn-ghost" id="close-modal">Close</button>' +
      '<button class="btn" id="save-status">Save status</button></div>' +
      '<div style="margin-top:20px"><h3 style="font-size:1rem">History</h3>' +
      order.events.map(function (e) {
        return '<div style="font-size:.82rem;padding:6px 0;border-bottom:1px solid #E4DACA"><b>' + STATUS_LABEL[e.status] + '</b> · ' +
          ui.formatDate(e.createdAt) + '<div class="muted">' + ui.esc(e.note || '') + '</div></div>';
      }).join('') + '</div>'
    );
    scrim.querySelector('#close-modal').addEventListener('click', function () { scrim.remove(); });
    scrim.querySelector('#save-status').addEventListener('click', async function () {
      try {
        await store.admin.setOrderStatus(order.id,
          scrim.querySelector('#status-update').value,
          scrim.querySelector('#status-note').value);
        ui.toast('Order updated', 'success');
        scrim.remove();
        renderOrders();
      } catch (e) { ui.toast(e.message, 'error'); }
    });
  }

  /* ---------------- products ---------------- */
  var productQuery = '';

  function renderProducts() {
    var products = store.admin.products({ q: productQuery });
    var cats = store.admin.categories();
    main().innerHTML = head('Products', 'Catalog', '<button class="btn btn-sm" id="new-product">+ New product</button>') +
      '<div class="admin-toolbar">' +
      '<div class="search-field"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input id="product-q" placeholder="Search products" value="' + ui.esc(productQuery) + '"></div>' +
      '<span class="muted">' + products.length + ' product(s) · ' + cats.length + ' categories</span>' +
      '<button class="btn btn-ghost btn-sm" id="manage-cats" style="margin-left:auto">Manage categories</button></div>' +
      '<div class="panel-card" style="padding:0;overflow-x:auto"><table class="grid"><thead><tr>' +
      '<th></th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr></thead><tbody>' +
      products.map(function (p) {
        return '<tr><td><img src="' + ui.esc(p.image) + '" alt=""></td>' +
          '<td><b>' + ui.esc(p.name) + '</b><div class="muted" style="font-size:.74rem">' + ui.esc(p.slug) + '</div></td>' +
          '<td>' + ui.esc(p.category.name) + '</td>' +
          '<td class="num">' + ui.money(p.priceCents) + (p.compareAt ? '<div class="muted" style="font-size:.72rem;text-decoration:line-through">' + ui.money(p.compareAt) + '</div>' : '') + '</td>' +
          '<td class="num" style="color:' + (p.stock === 0 ? '#9E3B2F' : '#14130F') + '">' + p.stock + '</td>' +
          '<td>' + (p.active ? '<span class="status-pill delivered">Live</span>' : '<span class="status-pill canceled">Archived</span>') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn-link" data-edit="' + p.id + '">Edit</button> ' +
          '<button class="btn-link" data-archive="' + p.id + '" style="color:#9E3B2F">' + (p.active ? 'Archive' : 'Delete') + '</button></td></tr>';
      }).join('') + '</tbody></table></div>';

    document.getElementById('product-q').addEventListener('input', function (e) {
      productQuery = e.target.value; renderProducts();
      document.getElementById('product-q').focus();
    });
    document.getElementById('new-product').addEventListener('click', function () { productForm(null); });
    document.getElementById('manage-cats').addEventListener('click', categoryManager);
    ui.qsa('[data-edit]', main()).forEach(function (b) {
      b.addEventListener('click', function () { productForm(Number(b.getAttribute('data-edit'))); });
    });
    ui.qsa('[data-archive]', main()).forEach(function (b) {
      b.addEventListener('click', async function () {
        var id = Number(b.getAttribute('data-archive'));
        var p = store.admin.products({}).filter(function (x) { return x.id === id; })[0];
        if (!p) return;
        if (p.active) {
          if (!confirm('Archive "' + p.name + '"? It disappears from the storefront but keeps its order history.')) return;
          await store.admin.archiveProduct(id);
          ui.toast('Product archived');
        } else {
          if (!confirm('Permanently delete "' + p.name + '" and its variants?')) return;
          await store.admin.deleteProduct(id);
          ui.toast('Product deleted');
        }
        renderProducts();
      });
    });
  }

  function productForm(id) {
    var product = id ? store.admin.product(id) : null;
    var cats = store.admin.categories();
    var colors = product ? product.colors : [{ name: 'Natural', hex: '#C9C1B4' }];
    var sizes = product ? product.sizes : ['S', 'M', 'L'];
    var scrim = modal(
      '<h2>' + (product ? 'Edit product' : 'New product') + '</h2>' +
      '<form id="product-form">' +
      '<div class="field-row"><div class="field"><label>Name</label><input id="p-name" value="' + ui.esc(product ? product.name : '') + '" required></div>' +
      '<div class="field"><label>Category</label><select id="p-cat">' + cats.map(function (c) {
        return '<option value="' + c.id + '"' + (product && product.categoryId === c.id ? ' selected' : '') + '>' + ui.esc(c.name) + '</option>';
      }).join('') + '</select></div></div>' +
      '<div class="field"><label>Tagline</label><input id="p-tagline" value="' + ui.esc(product ? product.tagline || '' : '') + '" placeholder="Short line shown under the name"></div>' +
      '<div class="field"><label>Description</label><textarea id="p-desc" rows="3">' + ui.esc(product ? product.description : '') + '</textarea></div>' +
      '<div class="field"><label>Details (one per line)</label><textarea id="p-details" rows="3">' + ui.esc(product ? (product.details || []).join('\n') : '') + '</textarea></div>' +
      '<div class="field-row"><div class="field"><label>Price (EGP)</label><input id="p-price" value="' + (product ? product.price / 100 : '') + '"></div>' +
      '<div class="field"><label>Compare-at price (optional)</label><input id="p-compare" value="' + (product && product.compareAt ? product.compareAt / 100 : '') + '"></div></div>' +
      '<div class="field-row"><div class="field"><label>Badge</label><input id="p-badge" value="' + ui.esc(product ? product.badge || '' : '') + '" placeholder="New / Limited"></div>' +
      '<div class="field"><label>Stock per variant</label><input id="p-stock" type="number" min="0" value="' + (product ? 0 : 10) + '"></div></div>' +
      '<div class="field"><label>Sizes (comma separated)</label><input id="p-sizes" value="' + ui.esc(sizes.join(', ')) + '"></div>' +
      '<div class="field"><label>Colours (name:hex, comma separated)</label>' +
      '<input id="p-colors" value="' + ui.esc(colors.map(function (c) { return c.name + ':' + c.hex; }).join(', ')) + '"></div>' +
      '<div class="field" style="display:flex;gap:22px"><label style="display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;font-size:.86rem">' +
      '<input type="checkbox" id="p-featured" ' + (product && product.featured ? 'checked' : '') + ' style="accent-color:#14130F"> Featured</label>' +
      '<label style="display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;font-size:.86rem">' +
      '<input type="checkbox" id="p-best" ' + (product && product.bestseller ? 'checked' : '') + ' style="accent-color:#14130F"> Best seller</label>' +
      '<label style="display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;font-size:.86rem">' +
      '<input type="checkbox" id="p-active" ' + (!product || product.active ? 'checked' : '') + ' style="accent-color:#14130F"> Live</label></div>' +
      '<div class="actions"><button type="button" class="btn btn-ghost" id="cancel-product">Cancel</button>' +
      '<button type="submit" class="btn">' + (product ? 'Save changes' : 'Create product') + '</button></div></form>'
    );
    scrim.querySelector('#cancel-product').addEventListener('click', function () { scrim.remove(); });
    scrim.querySelector('#product-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var colorList = scrim.querySelector('#p-colors').value.split(',').map(function (part) {
        var bits = part.split(':');
        return { name: (bits[0] || '').trim(), hex: (bits[1] || '#C9C1B4').trim() };
      }).filter(function (c) { return c.name; });
      var sizeList = scrim.querySelector('#p-sizes').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      try {
        await store.admin.saveProduct({
          name: scrim.querySelector('#p-name').value,
          categoryId: scrim.querySelector('#p-cat').value,
          tagline: scrim.querySelector('#p-tagline').value,
          description: scrim.querySelector('#p-desc').value,
          details: scrim.querySelector('#p-details').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
          price: scrim.querySelector('#p-price').value,
          compareAt: scrim.querySelector('#p-compare').value,
          badge: scrim.querySelector('#p-badge').value,
          stock: scrim.querySelector('#p-stock').value,
          colors: colorList,
          sizes: sizeList,
          featured: scrim.querySelector('#p-featured').checked,
          bestseller: scrim.querySelector('#p-best').checked,
          active: scrim.querySelector('#p-active').checked ? 1 : 0
        }, product ? product.id : null);
        ui.toast(product ? 'Product saved' : 'Product created', 'success');
        scrim.remove();
        renderProducts();
      } catch (err) { ui.toast(err.message, 'error'); }
    });
  }

  function categoryManager() {
    var cats = store.admin.categories();
    var scrim = modal('<h2>Categories</h2>' +
      '<table class="grid"><thead><tr><th>Name</th><th>Slug</th><th>Products</th><th></th></tr></thead><tbody>' +
      cats.map(function (c) {
        return '<tr><td>' + ui.esc(c.name) + '</td><td class="muted">' + ui.esc(c.slug) + '</td><td class="num">' + c.productCount + '</td>' +
          '<td><button class="btn-link" data-cat-del="' + c.id + '" style="color:#9E3B2F">Delete</button></td></tr>';
      }).join('') + '</tbody></table>' +
      '<form id="cat-form" style="margin-top:20px"><div class="field-row"><div class="field"><label>New category</label>' +
      '<input id="cat-name" placeholder="Swimwear"></div><div class="field"><label>Description</label>' +
      '<input id="cat-desc" placeholder="Optional"></div></div>' +
      '<div class="actions"><button type="button" class="btn btn-ghost" id="close-cats">Close</button>' +
      '<button class="btn" type="submit">Add category</button></div></form>');
    scrim.querySelector('#close-cats').addEventListener('click', function () { scrim.remove(); renderProducts(); });
    ui.qsa('[data-cat-del]', scrim).forEach(function (b) {
      b.addEventListener('click', async function () {
        try {
          await store.admin.deleteCategory(Number(b.getAttribute('data-cat-del')));
          ui.toast('Category deleted');
          scrim.remove();
          categoryManager();
        } catch (e) { ui.toast(e.message, 'error'); }
      });
    });
    scrim.querySelector('#cat-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await store.admin.saveCategory({ name: scrim.querySelector('#cat-name').value, description: scrim.querySelector('#cat-desc').value }, null);
        ui.toast('Category added', 'success');
        scrim.remove();
        categoryManager();
      } catch (err) { ui.toast(err.message, 'error'); }
    });
  }

  /* ---------------- inventory ---------------- */
  function renderInventory() {
    var variants = store.admin.inventory(false);
    main().innerHTML = head('Inventory', 'Stock control', '<span class="muted">' + variants.length + ' variants</span>') +
      '<p class="muted" style="max-width:60ch;margin-top:-10px">Every colour and size combination is its own stock line. Change a number and press Save - the storefront updates immediately.</p>' +
      '<div class="panel-card" style="padding:0;overflow-x:auto"><table class="grid"><thead><tr>' +
      '<th>Product</th><th>Size</th><th>Colour</th><th>SKU</th><th>Stock</th><th></th></tr></thead><tbody>' +
      variants.slice(0, 120).map(function (v) {
        return '<tr data-variant="' + v.id + '"><td>' + ui.esc(v.productName) + '</td><td>' + ui.esc(v.size) + '</td>' +
          '<td>' + ui.esc(v.color) + '</td><td class="muted" style="font-size:.74rem">' + ui.esc(v.sku) + '</td>' +
          '<td><input class="mini-input" type="number" min="0" value="' + v.stock + '"></td>' +
          '<td><button class="btn-link" data-save-stock="' + v.id + '">Save</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    ui.qsa('[data-save-stock]', main()).forEach(function (b) {
      b.addEventListener('click', async function () {
        var row = b.closest('[data-variant]');
        var input = row.querySelector('input');
        await store.admin.setStock(Number(b.getAttribute('data-save-stock')), input.value);
        ui.toast('Stock saved', 'success');
      });
    });
  }

  /* ---------------- coupons ---------------- */
  function renderCoupons() {
    var coupons = store.admin.coupons();
    main().innerHTML = head('Coupons', 'Promotions', '<button class="btn btn-sm" id="new-coupon">+ New code</button>') +
      '<div class="panel-card" style="padding:0;overflow-x:auto"><table class="grid"><thead><tr>' +
      '<th>Code</th><th>Type</th><th>Value</th><th>Minimum</th><th>Used</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>' +
      coupons.map(function (c) {
        return '<tr><td><b>' + ui.esc(c.code) + '</b><div class="muted" style="font-size:.74rem">' + ui.esc(c.description || '') + '</div></td>' +
          '<td>' + ui.esc(c.type) + '</td>' +
          '<td class="num">' + (c.type === 'percent' ? c.value + '%' : (c.type === 'fixed' ? ui.money(c.value) : 'Free ship')) + '</td>' +
          '<td class="num">' + (c.minSubtotal ? ui.money(c.minSubtotal) : '—') + '</td>' +
          '<td class="num">' + c.usedCount + (c.maxUses ? ' / ' + c.maxUses : '') + '</td>' +
          '<td>' + (c.expiresAt ? ui.formatDay(c.expiresAt) : '—') + '</td>' +
          '<td>' + (c.active ? '<span class="status-pill delivered">Active</span>' : '<span class="status-pill canceled">Off</span>') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn-link" data-toggle-coupon="' + c.id + '">' + (c.active ? 'Disable' : 'Enable') + '</button> ' +
          '<button class="btn-link" data-del-coupon="' + c.id + '" style="color:#9E3B2F">Delete</button></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="panel-card"><h3>How codes work</h3><p class="muted" style="font-size:.86rem;max-width:70ch">Percent codes take a share off the subtotal, fixed codes take an amount off, and shipping codes remove the delivery fee. A minimum spend is checked against the live cart before the code is accepted.</p></div>';

    document.getElementById('new-coupon').addEventListener('click', function () {
      var scrim = modal('<h2>New coupon</h2><form id="coupon-form">' +
        '<div class="field-row"><div class="field"><label>Code</label><input id="c-code" placeholder="SPRING15"></div>' +
        '<div class="field"><label>Type</label><select id="c-type"><option value="percent">Percent off</option>' +
        '<option value="fixed">Fixed amount off</option><option value="shipping">Free shipping</option></select></div></div>' +
        '<div class="field-row"><div class="field"><label>Value (% or EGP)</label><input id="c-value" value="15"></div>' +
        '<div class="field"><label>Minimum spend (EGP)</label><input id="c-min" value="0"></div></div>' +
        '<div class="field"><label>Description</label><input id="c-desc" placeholder="15% off the winter edit"></div>' +
        '<div class="actions"><button type="button" class="btn btn-ghost" id="cancel-coupon">Cancel</button>' +
        '<button class="btn" type="submit">Create code</button></div></form>');
      scrim.querySelector('#cancel-coupon').addEventListener('click', function () { scrim.remove(); });
      scrim.querySelector('#coupon-form').addEventListener('submit', async function (e) {
        e.preventDefault();
        try {
          await store.admin.saveCoupon({
            code: scrim.querySelector('#c-code').value,
            type: scrim.querySelector('#c-type').value,
            value: scrim.querySelector('#c-value').value,
            minSubtotal: scrim.querySelector('#c-min').value,
            description: scrim.querySelector('#c-desc').value
          }, null);
          ui.toast('Coupon created', 'success');
          scrim.remove();
          renderCoupons();
        } catch (err) { ui.toast(err.message, 'error'); }
      });
    });
    ui.qsa('[data-toggle-coupon]', main()).forEach(function (b) {
      b.addEventListener('click', async function () {
        var id = Number(b.getAttribute('data-toggle-coupon'));
        var c = store.admin.coupons().filter(function (x) { return x.id === id; })[0];
        await store.admin.saveCoupon({ description: c.description, active: !c.active, expiresAt: c.expiresAt }, id);
        renderCoupons();
      });
    });
    ui.qsa('[data-del-coupon]', main()).forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!confirm('Delete this coupon?')) return;
        await store.admin.deleteCoupon(Number(b.getAttribute('data-del-coupon')));
        renderCoupons();
      });
    });
  }

  /* ---------------- promotions ---------------- */
  function renderPromotions() {
    var promos = store.admin.promotions();
    var products = store.admin.products({});
    main().innerHTML = head('Promotions', 'Merchandising', '<button class="btn btn-sm" id="new-promo">+ New promotion</button>') +
      '<div class="panel-card" style="padding:0;overflow-x:auto"><table class="grid"><thead><tr>' +
      '<th>Title</th><th>Type</th><th>Applies to</th><th>Discount</th><th>Ends</th><th>Status</th><th></th></tr></thead><tbody>' +
      promos.map(function (p) {
        return '<tr><td><b>' + ui.esc(p.title) + '</b><div class="muted" style="font-size:.74rem">' + ui.esc(p.subtitle || '') + '</div></td>' +
          '<td>' + ui.esc(p.kind) + '</td><td>' + ui.esc(p.productName || 'Whole store') + '</td>' +
          '<td class="num">' + (p.discountPercent ? p.discountPercent + '%' : '—') + '</td>' +
          '<td>' + (p.endsAt ? ui.formatDay(p.endsAt) : 'No end date') + '</td>' +
          '<td>' + (p.active ? '<span class="status-pill delivered">Live</span>' : '<span class="status-pill canceled">Off</span>') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn-link" data-toggle-promo="' + p.id + '">' + (p.active ? 'Disable' : 'Enable') + '</button> ' +
          '<button class="btn-link" data-del-promo="' + p.id + '" style="color:#9E3B2F">Delete</button></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="panel-card"><h3>Live flash sale</h3><p class="muted" style="font-size:.86rem;max-width:70ch">A flash promotion drops the price of one product for every shopper, on the storefront, in the cart and at checkout - the discount is applied by the pricing engine, not written into the product record.</p></div>';

    document.getElementById('new-promo').addEventListener('click', function () {
      var scrim = modal('<h2>New promotion</h2><form id="promo-form">' +
        '<div class="field-row"><div class="field"><label>Type</label><select id="pr-kind">' +
        '<option value="banner">Banner</option><option value="flash">Flash sale (product discount)</option><option value="offer">Offer note</option>' +
        '</select></div><div class="field"><label>Product (flash only)</label><select id="pr-product">' +
        products.map(function (p) { return '<option value="' + p.id + '">' + ui.esc(p.name) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="field"><label>Title</label><input id="pr-title" placeholder="24 hours on the puffer"></div>' +
        '<div class="field"><label>Subtitle</label><input id="pr-subtitle" placeholder="One day only"></div>' +
        '<div class="field-row"><div class="field"><label>Discount % (flash)</label><input id="pr-discount" value="15"></div>' +
        '<div class="field"><label>Ends</label><input id="pr-ends" type="date"></div></div>' +
        '<div class="actions"><button type="button" class="btn btn-ghost" id="cancel-promo">Cancel</button>' +
        '<button class="btn" type="submit">Create promotion</button></div></form>');
      scrim.querySelector('#cancel-promo').addEventListener('click', function () { scrim.remove(); });
      scrim.querySelector('#promo-form').addEventListener('submit', async function (e) {
        e.preventDefault();
        try {
          await store.admin.savePromotion({
            kind: scrim.querySelector('#pr-kind').value,
            productId: scrim.querySelector('#pr-product').value,
            title: scrim.querySelector('#pr-title').value,
            subtitle: scrim.querySelector('#pr-subtitle').value,
            discountPercent: scrim.querySelector('#pr-discount').value,
            endsAt: scrim.querySelector('#pr-ends').value || null
          }, null);
          ui.toast('Promotion created', 'success');
          scrim.remove();
          renderPromotions();
        } catch (err) { ui.toast(err.message, 'error'); }
      });
    });
    ui.qsa('[data-toggle-promo]', main()).forEach(function (b) {
      b.addEventListener('click', async function () {
        var id = Number(b.getAttribute('data-toggle-promo'));
        var p = store.admin.promotions().filter(function (x) { return x.id === id; })[0];
        await store.admin.savePromotion({ title: p.title, subtitle: p.subtitle, discountPercent: p.discountPercent, endsAt: p.endsAt, active: !p.active }, id);
        renderPromotions();
      });
    });
    ui.qsa('[data-del-promo]', main()).forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!confirm('Delete this promotion?')) return;
        await store.admin.deletePromotion(Number(b.getAttribute('data-del-promo')));
        renderPromotions();
      });
    });
  }

  /* ---------------- customers ---------------- */
  function renderCustomers() {
    var rows = store.admin.customers();
    main().innerHTML = head('Customers', 'Accounts', '<span class="muted">' + rows.length + ' accounts</span>') +
      '<div class="panel-card" style="padding:0;overflow-x:auto"><table class="grid"><thead><tr>' +
      '<th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Orders</th><th>Spent</th><th>Joined</th></tr></thead><tbody>' +
      rows.map(function (c) {
        return '<tr><td><b>' + ui.esc(c.name) + '</b></td><td>' + ui.esc(c.email) + '</td><td>' + ui.esc(c.phone || '—') + '</td>' +
          '<td>' + ui.esc(c.role) + '</td><td class="num">' + c.orders + '</td><td class="num">' + ui.money(c.spent) + '</td>' +
          '<td>' + ui.formatDay(c.createdAt) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ---------------- shell ---------------- */
  function show(section) {
    ui.qsa('#admin-nav [data-sec]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-sec') === section); });
    if (section === 'overview') renderOverview();
    else if (section === 'orders') renderOrders();
    else if (section === 'products') renderProducts();
    else if (section === 'inventory') renderInventory();
    else if (section === 'coupons') renderCoupons();
    else if (section === 'promotions') renderPromotions();
    else if (section === 'customers') renderCustomers();
    history.replaceState(null, '', 'admin.html#' + section);
  }

  ui.boot({
    active: null,
    onReady: function () {
      if (!ui.requireAdmin()) return;
      document.getElementById('admin-user').textContent = store.user.name + ' · ' + store.user.email;
      document.getElementById('admin-storage').textContent = 'Storage: ' + V.DB.mode;
      document.getElementById('nav-orders-count').textContent = store.admin.orders({ status: 'confirmed' }).length || '';
      ui.qsa('#admin-nav [data-sec]').forEach(function (b) {
        b.addEventListener('click', function () { show(b.getAttribute('data-sec')); });
      });
      document.getElementById('admin-logout').addEventListener('click', async function (e) {
        e.preventDefault();
        await store.logout();
        location.href = 'login.html';
      });
      var start = (location.hash || '#overview').slice(1);
      show(['overview', 'orders', 'products', 'inventory', 'coupons', 'promotions', 'customers'].indexOf(start) === -1 ? 'overview' : start);
    }
  });
})();
