/* Checkout page */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;
  var state = { delivery: 'standard', payment: 'card', addressId: null, useNew: true, cart: null };

  function showError(message) {
    var box = document.getElementById('checkout-error');
    if (!message) { box.classList.add('hide'); box.textContent = ''; return; }
    box.classList.remove('hide');
    box.textContent = message;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderAddresses() {
    var host = document.getElementById('saved-addresses');
    var note = document.getElementById('signin-note');
    var toggle = document.getElementById('new-address-toggle');
    var saveRow = document.getElementById('save-address-row');
    if (!store.user) {
      host.innerHTML = '';
      toggle.classList.add('hide');
      saveRow.classList.add('hide');
      state.useNew = true;
      document.getElementById('address-fields').classList.remove('hide');
      note.innerHTML = 'Checking out as a guest. <a href="login.html?next=checkout.html" style="border-bottom:1px solid #14130F">Sign in</a> to use your saved addresses and keep this order in your history.';
      return;
    }
    note.innerHTML = 'Signed in as <b>' + ui.esc(store.user.email) + '</b>';
    var addresses = store.addresses();
    if (!addresses.length) {
      host.innerHTML = '';
      toggle.classList.add('hide');
      state.useNew = true;
      document.getElementById('address-fields').classList.remove('hide');
      return;
    }
    host.innerHTML = addresses.map(function (a) {
      return '<label class="saved-address' + (state.addressId === a.id ? ' on' : '') + '" data-addr="' + a.id + '">' +
        '<div class="row-between"><strong>' + ui.esc(a.label) + (a.isDefault ? ' · default' : '') + '</strong>' +
        '<input type="radio" name="addr" ' + (state.addressId === a.id ? 'checked' : '') + ' style="accent-color:#14130F"></div>' +
        '<span>' + ui.esc(a.fullName) + ' · ' + ui.esc(a.phone) + '</span>' +
        '<span>' + ui.esc(a.street) + ', ' + ui.esc(a.city) + (a.governorate ? ', ' + ui.esc(a.governorate) : '') + '</span></label>';
    }).join('');
    ui.qsa('[data-addr]', host).forEach(function (card) {
      card.addEventListener('click', function () {
        state.addressId = Number(card.getAttribute('data-addr'));
        state.useNew = false;
        document.getElementById('address-fields').classList.add('hide');
        renderAddresses();
      });
    });
    if (state.addressId == null && addresses.length) {
      state.addressId = addresses[0].id;
      state.useNew = false;
      renderAddresses();
    }
  }

  function renderDelivery() {
    var cart = state.cart;
    document.getElementById('delivery-options').innerHTML = Object.keys(store.DELIVERY).map(function (key) {
      var d = store.DELIVERY[key];
      var cost = d.cents;
      if (d.freeOver != null && cart.totals.subtotal >= d.freeOver) cost = 0;
      return '<label class="radio-card' + (state.delivery === key ? ' on' : '') + '" data-delivery="' + key + '">' +
        '<input type="radio" name="delivery" ' + (state.delivery === key ? 'checked' : '') + ' style="accent-color:#14130F">' +
        '<div><strong>' + ui.esc(d.label) + '</strong><div class="muted" style="font-size:.82rem">' + ui.esc(d.eta) + '</div></div>' +
        '<span class="price">' + (cost ? ui.money(cost) : 'Free') + '</span></label>';
    }).join('');
    ui.qsa('[data-delivery]').forEach(function (card) {
      card.addEventListener('click', async function () {
        state.delivery = card.getAttribute('data-delivery');
        await refresh();
      });
    });
  }

  function renderPayment() {
    document.getElementById('payment-options').innerHTML =
      '<label class="radio-card' + (state.payment === 'card' ? ' on' : '') + '" data-pay="card">' +
      '<input type="radio" name="pay" ' + (state.payment === 'card' ? 'checked' : '') + ' style="accent-color:#14130F">' +
      '<div><strong>Card (demo)</strong><div class="muted" style="font-size:.82rem">Visa, Mastercard, Amex - validated then discarded</div></div></label>' +
      '<label class="radio-card' + (state.payment === 'cod' ? ' on' : '') + '" data-pay="cod">' +
      '<input type="radio" name="pay" ' + (state.payment === 'cod' ? 'checked' : '') + ' style="accent-color:#14130F">' +
      '<div><strong>Cash on delivery</strong><div class="muted" style="font-size:.82rem">Pay the courier when it arrives</div></div></label>';
    ui.qsa('[data-pay]').forEach(function (card) {
      card.addEventListener('click', function () {
        state.payment = card.getAttribute('data-pay');
        renderPayment();
      });
    });
    document.getElementById('card-fields').style.display = state.payment === 'card' ? '' : 'none';
  }

  function renderSummary() {
    var cart = state.cart;
    var t = cart.totals;
    document.getElementById('checkout-summary').innerHTML =
      '<h3>Your order</h3>' +
      cart.items.map(function (line) {
        return '<div class="order-mini"><img src="' + ui.esc(line.image) + '" alt="">' +
          '<div><div class="n">' + ui.esc(line.name) + '</div><div class="q">' + ui.esc(line.size) + ' · ' + ui.esc(line.color) + ' · ×' + line.qty + '</div></div>' +
          '<div class="p">' + ui.money(line.lineTotal) + '</div></div>';
      }).join('') +
      '<div class="summary-row" style="margin-top:12px"><span>Subtotal</span><span>' + ui.money(t.subtotal) + '</span></div>' +
      (cart.coupon ? '<div class="summary-row" style="color:#2F6B4A"><span>Discount (' + ui.esc(cart.coupon.code) + ')</span><span>−' + ui.money(t.discount) + '</span></div>' : '') +
      '<div class="summary-row"><span>' + ui.esc(t.delivery.label) + '</span><span>' + (t.shipping ? ui.money(t.shipping) : 'Free') + '</span></div>' +
      '<div class="summary-row total"><span>Total</span><span>' + ui.money(t.total) + '</span></div>' +
      '<p class="summary-note">VAT included · demo mode, no real charge</p>' +
      '<button class="btn btn-clay btn-block" id="place-order" type="button">Place order · ' + ui.money(t.total) + '</button>' +
      '<p class="form-note" style="margin-top:12px">By placing the order you agree to the demo terms: this is a university project, not a real shop.</p>';
    document.getElementById('place-order').addEventListener('click', placeOrder);
  }

  async function refresh() {
    state.cart = await store.cart(state.delivery);
    renderDelivery();
    renderSummary();
  }

  async function placeOrder() {
    var btn = document.getElementById('place-order');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    showError('');
    var payload = {
      email: document.getElementById('email').value.trim(),
      deliveryMethod: state.delivery,
      paymentMethod: state.payment,
      notes: document.getElementById('notes').value.trim()
    };
    if (state.useNew || !store.user) {
      payload.address = {
        fullName: document.getElementById('a-name').value,
        phone: document.getElementById('a-phone').value,
        street: document.getElementById('a-street').value,
        city: document.getElementById('a-city').value,
        governorate: document.getElementById('a-gov').value,
        postalCode: document.getElementById('a-postal').value,
        country: document.getElementById('a-country').value || 'Egypt'
      };
      payload.saveAddress = !!(document.getElementById('a-save') && document.getElementById('a-save').checked);
    } else {
      payload.addressId = state.addressId;
    }
    if (state.payment === 'card') {
      payload.card = {
        number: document.getElementById('c-number').value,
        expiry: document.getElementById('c-expiry').value,
        cvc: document.getElementById('c-cvc').value,
        name: document.getElementById('c-name').value
      };
    }
    try {
      var order = await store.createOrder(payload);
      await ui.refreshBadge();
      location.href = 'order.html?number=' + encodeURIComponent(order.number) + '&email=' + encodeURIComponent(order.email);
    } catch (e) {
      showError(e.message);
      btn.disabled = false;
      btn.textContent = 'Place order · ' + ui.money(state.cart.totals.total);
    }
  }

  function bindInputs() {
    var number = document.getElementById('c-number');
    number.addEventListener('input', function () {
      var digits = number.value.replace(/\D/g, '').slice(0, 19);
      number.value = digits.replace(/(.{4})/g, '$1 ').trim();
    });
    var expiry = document.getElementById('c-expiry');
    expiry.addEventListener('input', function () {
      var digits = expiry.value.replace(/\D/g, '').slice(0, 4);
      expiry.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
    });
    document.getElementById('c-cvc').addEventListener('input', function (e) {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    });
    document.getElementById('new-address-toggle').addEventListener('click', function () {
      state.useNew = true;
      state.addressId = null;
      document.getElementById('address-fields').classList.remove('hide');
      renderAddresses();
    });
  }

  ui.boot({
    active: 'index.html',
    onReady: async function () {
      state.cart = await store.cart(state.delivery);
      if (!state.cart.items.length) {
        location.href = 'cart.html';
        return;
      }
      if (store.user) {
        document.getElementById('email').value = store.user.email;
        var defaultAddr = store.addresses()[0];
        if (defaultAddr) {
          state.addressId = defaultAddr.id;
          state.useNew = false;
          document.getElementById('address-fields').classList.add('hide');
        }
      }
      renderAddresses();
      renderPayment();
      bindInputs();
      await refresh();
    }
  });
})();
