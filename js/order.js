/* Order confirmation and tracking */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;
  var STATUS_LABEL = {
    pending: 'Order placed', confirmed: 'Confirmed', processing: 'Being packed',
    shipped: 'Shipped', delivered: 'Delivered', canceled: 'Canceled'
  };

  function timeline(order) {
    var steps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
    if (order.status === 'canceled') steps = ['pending', 'confirmed', 'canceled'];
    var reached = {};
    order.events.forEach(function (e) { reached[e.status] = e; });
    return '<ol class="timeline">' + steps.map(function (s) {
      var ev = reached[s];
      return '<li class="' + (ev ? 'done' : '') + '"><span class="dot">' + (ev ? '✓' : '') + '</span>' +
        '<div><b>' + STATUS_LABEL[s] + '</b>' +
        '<div class="when">' + (ev ? ui.formatDate(ev.createdAt) + ' · ' + ui.esc(ev.note || '') : 'Pending') + '</div></div></li>';
    }).join('') + '</ol>';
  }

  function render(order) {
    var root = document.getElementById('track-root');
    root.innerHTML =
      '<div class="track-head">' +
      '<span class="eyebrow">' + (order.status === 'canceled' ? 'Order canceled' : 'Thank you - your order is confirmed') + '</span>' +
      '<h1>' + (order.status === 'canceled' ? 'Order ' : 'Your order is in. ') + '<span style="color:#A3563C">' + ui.esc(order.number) + '</span></h1>' +
      '<p class="muted">A confirmation went to ' + ui.esc(order.email) + '. Keep this number: it is all you need to track the order.</p>' +
      '<div class="row" style="gap:14px;flex-wrap:wrap;margin-top:14px">' +
      '<span class="status-pill ' + order.status + '">' + STATUS_LABEL[order.status] + '</span>' +
      '<span class="muted">Placed ' + ui.formatDate(order.createdAt) + '</span>' +
      (order.trackingNumber ? '<span class="muted">Tracking ' + ui.esc(order.trackingNumber) + (order.carrier ? ' · ' + ui.esc(order.carrier) : '') + '</span>' : '') +
      '<span class="muted">Payment: ' + ui.esc(order.paymentMethod === 'card' ? 'Card (demo)' : 'Cash on delivery') + ' · ' + ui.esc(order.paymentStatus) + '</span>' +
      '</div></div>' +
      '<div class="two-col">' +
      '<div class="card"><h3>Progress</h3>' + timeline(order) + '</div>' +
      '<div>' +
      '<div class="card" style="margin-bottom:20px"><h3>Items</h3>' +
      order.items.map(function (it) {
        return '<div class="order-mini"><img src="' + ui.esc(it.image || '') + '" alt="">' +
          '<div><div class="n">' + ui.esc(it.productName) + '</div>' +
          '<div class="q">Size ' + ui.esc(it.size) + ' · ' + ui.esc(it.color) + ' · ×' + it.qty + '</div></div>' +
          '<div class="p">' + ui.money(it.lineTotal) + '</div></div>';
      }).join('') +
      '<div class="summary-row" style="margin-top:12px"><span>Subtotal</span><span>' + ui.money(order.subtotal) + '</span></div>' +
      (order.discount ? '<div class="summary-row" style="color:#2F6B4A"><span>Discount' + (order.couponCode ? ' (' + ui.esc(order.couponCode) + ')' : '') + '</span><span>−' + ui.money(order.discount) + '</span></div>' : '') +
      '<div class="summary-row"><span>Shipping</span><span>' + (order.shipping ? ui.money(order.shipping) : 'Free') + '</span></div>' +
      '<div class="summary-row total"><span>Total</span><span>' + ui.money(order.total) + '</span></div></div>' +
      '<div class="card"><h3>Delivering to</h3>' +
      '<div style="font-size:.9rem;line-height:1.7">' + ui.esc(order.address.fullName) + '<br>' +
      ui.esc(order.address.street) + '<br>' + ui.esc(order.address.city) +
      (order.address.governorate ? ', ' + ui.esc(order.address.governorate) : '') + '<br>' +
      ui.esc(order.address.country) + (order.address.postalCode ? ' · ' + ui.esc(order.address.postalCode) : '') + '<br>' +
      '<span class="muted">' + ui.esc(order.address.phone) + '</span></div>' +
      (order.notes ? '<p class="form-note" style="margin-top:12px">Note: ' + ui.esc(order.notes) + '</p>' : '') +
      '</div></div></div>' +
      '<div class="row" style="gap:12px;margin-top:26px;flex-wrap:wrap">' +
      '<a class="btn btn-ghost" href="shop.html">Continue shopping</a>' +
      (store.user && order.customerId === store.user.id ? '<a class="btn" href="account.html#orders">See it in my account</a>' : '') +
      (['pending', 'confirmed', 'processing'].indexOf(order.status) !== -1
        ? '<button class="btn btn-ghost" id="cancel-order" style="border-color:#9E3B2F;color:#9E3B2F">Cancel this order</button>' : '') +
      '</div>';

    var cancel = document.getElementById('cancel-order');
    if (cancel) {
      cancel.addEventListener('click', async function () {
        if (!confirm('Cancel this order? Stock is returned immediately.')) return;
        try {
          var updated = await store.cancelOrder(order.number);
          ui.toast('Order cancelled', 'success');
          render(updated);
        } catch (e) { ui.toast(e.message, 'error'); }
      });
    }
  }

  function showLookup(message) {
    document.getElementById('track-root').innerHTML =
      '<div class="card" style="max-width:520px;margin:60px auto">' +
      '<h2>Track an order</h2><p class="muted">Enter the order number and the email used at checkout.</p>' +
      '<form id="lookup-form"><div class="field"><label>Order number</label>' +
      '<input id="lookup-number" placeholder="VLR-261226-AB12C"></div>' +
      '<div class="field"><label>Email</label><input id="lookup-email" type="email" placeholder="you@example.com"></div>' +
      '<button class="btn btn-block" type="submit">Find my order</button></form>' +
      '<p class="form-note" style="color:#9E3B2F">' + ui.esc(message || '') + '</p></div>';
    document.getElementById('lookup-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var number = document.getElementById('lookup-number').value.trim();
      var email = document.getElementById('lookup-email').value.trim();
      location.href = 'order.html?number=' + encodeURIComponent(number) + '&email=' + encodeURIComponent(email);
    });
  }

  ui.boot({
    active: 'index.html',
    onReady: function () {
      var number = ui.param('number');
      var email = ui.param('email');
      if (!number) {
        if (store.user && store.orders().length) {
          location.href = 'account.html#orders';
          return;
        }
        showLookup('');
        return;
      }
      var order = store.findOrder(number);
      if (!order) return showLookup('We could not find an order with that number.');
      var isOwner = store.user && order.customerId === store.user.id;
      var isAdmin = store.user && store.user.role === 'admin';
      var emailOk = email && email.toLowerCase() === String(order.email).toLowerCase();
      if (!isOwner && !isAdmin && !emailOk) {
        return showLookup('Sign in with the account that placed the order, or add the email used at checkout.');
      }
      document.title = 'Order ' + order.number + ' · VELORA';
      render(order);
    }
  });
})();
