/* Account area: orders, wishlist, addresses, profile */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;
  var STATUS_LABEL = {
    pending: 'Pending', confirmed: 'Confirmed', processing: 'Packing',
    shipped: 'Shipped', delivered: 'Delivered', canceled: 'Canceled'
  };

  function renderOrders() {
    var orders = store.orders();
    var host = document.getElementById('panel-orders');
    if (!orders.length) {
      host.innerHTML = '<div class="empty-state"><h3>No orders yet</h3>' +
        '<p class="muted">When you place an order it will show up here with its tracking.</p>' +
        '<a class="btn" href="shop.html">Start shopping</a></div>';
      return;
    }
    host.innerHTML = orders.map(function (o) {
      return '<div class="order-card"><div class="top">' +
        '<div><div class="eyebrow">' + ui.esc(o.number) + '</div>' +
        '<div class="muted" style="font-size:.82rem">' + ui.formatDate(o.createdAt) + ' · ' + o.items.length + ' item(s) · ' + ui.money(o.total) + '</div></div>' +
        '<div class="row" style="gap:12px"><span class="status-pill ' + o.status + '">' + STATUS_LABEL[o.status] + '</span>' +
        '<a class="btn btn-ghost btn-sm" href="order.html?number=' + encodeURIComponent(o.number) + '">Track</a></div></div>' +
        '<div class="body">' + o.items.slice(0, 4).map(function (it) {
          return '<img src="' + ui.esc(it.image || '') + '" alt="' + ui.esc(it.productName) + '" title="' + ui.esc(it.productName) + '">';
        }).join('') + '<span class="muted" style="font-size:.84rem">' +
        o.items.map(function (it) { return it.productName + ' ×' + it.qty; }).join(', ') + '</span></div></div>';
    }).join('');
  }

  function renderWishlist() {
    var items = store.wishlist();
    var host = document.getElementById('panel-wishlist');
    if (!items.length) {
      host.innerHTML = '<div class="empty-state"><h3>Nothing saved yet</h3>' +
        '<p class="muted">Tap the heart on any piece to keep it here.</p>' +
        '<a class="btn" href="shop.html">Browse the shop</a></div>';
      return;
    }
    host.innerHTML = '<div class="product-grid" style="grid-template-columns:repeat(3,1fr)">' +
      items.map(ui.productCard).join('') + '</div>';
    ui.bindProductCards(host);
    ui.qsa('[data-wish]', host).forEach(function (b) { b.classList.add('on'); });
  }

  function renderAddresses() {
    var list = store.addresses();
    var host = document.getElementById('panel-addresses');
    host.innerHTML = '<div class="two-col" style="grid-template-columns:repeat(2,1fr)">' +
      list.map(function (a) {
        return '<div class="addr-card"><div class="row-between"><strong>' + ui.esc(a.label) + '</strong>' +
          (a.isDefault ? '<span class="default-tag">Default</span>' : '') + '</div>' +
          '<div style="font-size:.88rem;line-height:1.7;color:#3A372F">' + ui.esc(a.fullName) + '<br>' +
          ui.esc(a.street) + '<br>' + ui.esc(a.city) + (a.governorate ? ', ' + ui.esc(a.governorate) : '') + '<br>' +
          ui.esc(a.country) + (a.postalCode ? ' · ' + ui.esc(a.postalCode) : '') + '<br>' +
          '<span class="muted">' + ui.esc(a.phone) + '</span></div>' +
          '<div class="row" style="gap:14px;margin-top:14px">' +
          '<button class="btn-link" data-edit="' + a.id + '">Edit</button>' +
          '<button class="btn-link" data-del="' + a.id + '" style="color:#9E3B2F">Delete</button></div></div>';
      }).join('') +
      '<div class="addr-card" style="border-style:dashed;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center">' +
      '<p class="muted" style="margin:0 0 12px">Add another delivery address</p>' +
      '<button class="btn btn-ghost btn-sm" id="add-address">+ New address</button></div></div>' +
      '<div id="address-form-slot"></div>';

    ui.qsa('[data-del]', host).forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!confirm('Delete this address?')) return;
        await store.deleteAddress(Number(b.getAttribute('data-del')));
        renderAddresses();
      });
    });
    ui.qsa('[data-edit]', host).forEach(function (b) {
      b.addEventListener('click', function () { addressForm(Number(b.getAttribute('data-edit'))); });
    });
    document.getElementById('add-address').addEventListener('click', function () { addressForm(null); });
  }

  function addressForm(id) {
    var existing = id ? store.addresses().filter(function (a) { return a.id === id; })[0] : null;
    var slot = document.getElementById('address-form-slot');
    slot.innerHTML = '<div class="card" style="margin-top:18px"><h3>' + (existing ? 'Edit address' : 'New address') + '</h3>' +
      '<form id="addr-form"><div class="field-row">' +
      '<div class="field"><label>Label</label><input id="f-label" value="' + ui.esc(existing ? existing.label : 'Home') + '"></div>' +
      '<div class="field"><label>Full name</label><input id="f-name" value="' + ui.esc(existing ? existing.fullName : '') + '"></div></div>' +
      '<div class="field-row"><div class="field"><label>Phone</label><input id="f-phone" value="' + ui.esc(existing ? existing.phone : '') + '"></div>' +
      '<div class="field"><label>Street</label><input id="f-street" value="' + ui.esc(existing ? existing.street : '') + '"></div></div>' +
      '<div class="field-row"><div class="field"><label>City</label><input id="f-city" value="' + ui.esc(existing ? existing.city : '') + '"></div>' +
      '<div class="field"><label>Governorate</label><input id="f-gov" value="' + ui.esc(existing ? existing.governorate : '') + '"></div></div>' +
      '<div class="field-row"><div class="field"><label>Postal code</label><input id="f-postal" value="' + ui.esc(existing ? existing.postalCode : '') + '"></div>' +
      '<div class="field"><label>Country</label><input id="f-country" value="' + ui.esc(existing ? existing.country : 'Egypt') + '"></div></div>' +
      '<label style="display:flex;gap:9px;align-items:center;font-size:.86rem;margin-bottom:16px">' +
      '<input type="checkbox" id="f-default" ' + (existing && existing.isDefault ? 'checked' : '') + ' style="accent-color:#14130F"> Make this my default address</label>' +
      '<div class="row" style="gap:10px"><button class="btn" type="submit">Save address</button>' +
      '<button class="btn btn-ghost" type="button" id="cancel-addr">Cancel</button></div></form></div>';
    document.getElementById('cancel-addr').addEventListener('click', function () { slot.innerHTML = ''; });
    document.getElementById('addr-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await store.saveAddress({
          label: document.getElementById('f-label').value,
          fullName: document.getElementById('f-name').value,
          phone: document.getElementById('f-phone').value,
          street: document.getElementById('f-street').value,
          city: document.getElementById('f-city').value,
          governorate: document.getElementById('f-gov').value,
          postalCode: document.getElementById('f-postal').value,
          country: document.getElementById('f-country').value,
          isDefault: document.getElementById('f-default').checked
        }, id);
        ui.toast('Address saved', 'success');
        renderAddresses();
      } catch (err) { ui.toast(err.message, 'error'); }
    });
    slot.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderProfile() {
    var u = store.user;
    document.getElementById('panel-profile').innerHTML =
      '<div class="two-col">' +
      '<div class="card"><h3>Your details</h3>' +
      '<form id="profile-form"><div class="field"><label>Name</label><input id="p-name" value="' + ui.esc(u.name) + '"></div>' +
      '<div class="field"><label>Email</label><input value="' + ui.esc(u.email) + '" disabled></div>' +
      '<div class="field"><label>Phone</label><input id="p-phone" value="' + ui.esc(u.phone || '') + '"></div>' +
      '<button class="btn btn-sm" type="submit">Save changes</button></form></div>' +
      '<div class="card"><h3>Password</h3>' +
      '<form id="password-form"><div class="field"><label>Current password</label><input id="pw-current" type="password"></div>' +
      '<div class="field"><label>New password</label><input id="pw-next" type="password"><p class="form-note">8+ characters with a letter and a number.</p></div>' +
      '<button class="btn btn-sm" type="submit">Update password</button></form></div></div>' +
      '<div class="card" style="margin-top:18px"><h3>Demo data</h3>' +
      '<p class="muted" style="font-size:.86rem">This store keeps everything in your browser (IndexedDB). Resetting restores the seeded catalog, accounts and orders - your own orders will be removed.</p>' +
      '<button class="btn btn-ghost btn-sm" id="reset-demo">Reset demo data</button>' +
      '<span class="muted" id="storage-mode" style="font-size:.76rem;margin-left:10px"></span></div>';

    document.getElementById('profile-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      await store.updateProfile({ name: document.getElementById('p-name').value, phone: document.getElementById('p-phone').value });
      ui.toast('Profile updated', 'success');
      ui.renderHeader('index.html');
      document.getElementById('account-title').textContent = 'Hello, ' + store.user.name.split(' ')[0];
    });
    document.getElementById('password-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await store.changePassword(document.getElementById('pw-current').value, document.getElementById('pw-next').value);
        ui.toast('Password updated', 'success');
        e.target.reset();
      } catch (err) { ui.toast(err.message, 'error'); }
    });
    document.getElementById('reset-demo').addEventListener('click', async function () {
      if (!confirm('Reset all demo data? Your own orders and accounts will be removed.')) return;
      await store.resetDemo();
      location.href = 'index.html';
    });
    document.getElementById('storage-mode').textContent = 'Storage: ' + V.DB.mode;
  }

  function showTab(tab) {
    ui.qsa('#account-nav [data-tab]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    ui.qsa('.panel').forEach(function (p) { p.classList.toggle('on', p.id === 'panel-' + tab); });
    if (tab === 'orders') renderOrders();
    if (tab === 'wishlist') renderWishlist();
    if (tab === 'addresses') renderAddresses();
    if (tab === 'profile') renderProfile();
    history.replaceState(null, '', '#' + tab);
  }

  ui.boot({
    active: 'index.html',
    onReady: function () {
      if (!ui.guard('account.html')) return;
      document.getElementById('account-title').textContent = 'Hello, ' + store.user.name.split(' ')[0];
      document.getElementById('account-eyebrow').textContent = store.user.role === 'admin' ? 'Admin account' : 'My account';
      ui.qsa('#account-nav [data-tab]').forEach(function (b) {
        b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
      });
      document.getElementById('logout-btn').addEventListener('click', async function () {
        await store.logout();
        location.href = 'index.html';
      });
      var start = (location.hash || '#orders').slice(1);
      showTab(['orders', 'wishlist', 'addresses', 'profile'].indexOf(start) === -1 ? 'orders' : start);
    }
  });
})();
