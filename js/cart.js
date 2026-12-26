/* Cart page */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;

  async function render() {
    var cart = await store.cart();
    var lines = document.getElementById('cart-lines');
    var summary = document.getElementById('cart-summary');

    if (!cart.items.length) {
      lines.innerHTML = '<div class="empty-state"><h3>Your bag is empty</h3>' +
        '<p class="muted">Nothing here yet. The winter coats are a good place to start.</p>' +
        '<a class="btn" href="shop.html">Shop all pieces</a></div>';
      summary.innerHTML = '';
      return;
    }

    lines.innerHTML = cart.items.map(function (line) {
      return '<div class="cart-line" data-item="' + line.id + '">' +
        '<a href="product.html?slug=' + encodeURIComponent(line.productSlug) + '"><img src="' + ui.esc(line.image) + '" alt="' + ui.esc(line.name) + '"></a>' +
        '<div><h3><a href="product.html?slug=' + encodeURIComponent(line.productSlug) + '">' + ui.esc(line.name) + '</a></h3>' +
        '<div class="meta">Size ' + ui.esc(line.size) + ' · ' + ui.esc(line.color) +
        (line.flashDiscount ? ' · <span style="color:#A3563C">Flash -' + line.flashDiscount + '%</span>' : '') + '</div>' +
        '<div class="line-actions"><div class="qty-stepper">' +
        '<button data-act="dec">−</button><input value="' + line.qty + '" readonly><button data-act="inc">+</button></div>' +
        '<button class="remove" data-act="rm">Remove</button>' +
        (line.stock <= 3 ? '<span class="muted" style="font-size:.76rem">Only ' + line.stock + ' left</span>' : '') +
        '</div></div>' +
        '<div style="text-align:right"><div class="price">' + ui.money(line.lineTotal) + '</div>' +
        '<div class="muted" style="font-size:.78rem">' + ui.money(line.unitPrice) + ' each</div></div></div>';
    }).join('') +
      '<div class="row-between" style="padding-top:22px"><a class="btn btn-ghost btn-sm" href="shop.html">← Continue shopping</a>' +
      '<span class="muted" style="font-size:.82rem">' + cart.totals.itemCount + ' item(s)</span></div>';

    ui.qsa('[data-act]', lines).forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var row = btn.closest('[data-item]');
        var id = Number(row.getAttribute('data-item'));
        var line = cart.items.filter(function (l) { return l.id === id; })[0];
        try {
          var act = btn.getAttribute('data-act');
          if (act === 'rm') await store.removeItem(id);
          else if (act === 'inc') await store.setQty(id, line.qty + 1);
          else await store.setQty(id, line.qty - 1);
          await render();
          await ui.refreshBadge();
        } catch (e) { ui.toast(e.message, 'error'); }
      });
    });

    summary.innerHTML =
      '<h3>Order summary</h3>' +
      '<div class="summary-row"><span>Subtotal</span><span>' + ui.money(cart.totals.subtotal) + '</span></div>' +
      (cart.coupon ? '<div class="summary-row" style="color:#2F6B4A"><span>' + ui.esc(cart.coupon.code) + '</span><span>−' +
        ui.money(cart.coupon.type === 'shipping' ? cart.totals.shipping : cart.totals.discount) + '</span></div>' : '') +
      '<div class="summary-row"><span>Shipping (standard)</span><span>' + (cart.totals.shipping ? ui.money(cart.totals.shipping) : 'Free') + '</span></div>' +
      '<div class="summary-row total"><span>Total</span><span>' + ui.money(cart.totals.total) + '</span></div>' +
      '<p class="summary-note">VAT included. Shipping upgrades are chosen at checkout.</p>' +
      (cart.coupon
        ? '<div class="applied-coupon" style="margin-bottom:14px"><span>Code ' + ui.esc(cart.coupon.code) + ' applied</span>' +
          '<button class="btn-link" id="remove-coupon">Remove</button></div>'
        : '<form class="coupon-form" id="coupon-form"><input class="input" id="coupon-input" placeholder="Discount code" aria-label="Discount code">' +
          '<button class="btn btn-ghost btn-sm" type="submit">Apply</button></form>' +
          '<p class="form-note" id="coupon-error"></p>') +
      '<a class="btn btn-block" href="checkout.html" style="margin-top:8px">Checkout</a>' +
      '<div class="summary-note" style="display:flex;gap:8px;align-items:center;margin-top:14px">' +
      ui.icons.shield + '<span>Demo payment mode - no card is charged.</span></div>';

    var form = document.getElementById('coupon-form');
    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var code = document.getElementById('coupon-input').value.trim();
        if (!code) return;
        try {
          await store.applyCoupon(code);
          ui.toast('Discount applied', 'success');
          render();
        } catch (err) {
          document.getElementById('coupon-error').textContent = err.message;
        }
      });
    }
    var remove = document.getElementById('remove-coupon');
    if (remove) {
      remove.addEventListener('click', async function () { await store.clearCoupon(); render(); });
    }
  }

  ui.boot({ active: 'index.html', onReady: render });
})();
