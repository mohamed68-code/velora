/* ==========================================================================
   VELORA - shared interface layer
   Header, footer, cart drawer, toasts, product cards and page boot.
   ========================================================================== */
window.VELORA = window.VELORA || {};
(function (V) {
  'use strict';
  var store = V.store;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function param(name) { return new URLSearchParams(location.search).get(name); }

  var ICONS = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="m5 13 4 4L19 7"/></svg>',
    truck: '<svg viewBox="0 0 24 24"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>'
  };

  var NAV = [
    { label: 'Shop all', href: 'shop.html' },
    { label: 'Outerwear', href: 'shop.html?category=outerwear' },
    { label: 'Knitwear', href: 'shop.html?category=knitwear' },
    { label: 'Dresses', href: 'shop.html?category=dresses' },
    { label: 'Footwear', href: 'shop.html?category=footwear' },
    { label: 'Sale', href: 'shop.html?tag=sale' }
  ];

  var ui = {
    esc: esc,
    el: el,
    qs: qs,
    qsa: qsa,
    param: param,
    icons: ICONS,
    money: function (c) { return store.money(c); },

    renderHeader: function (active) {
      var host = qs('#site-header');
      if (!host) return;
      var userLabel = store.user ? (store.user.name.split(' ')[0]) : 'Sign in';
      host.innerHTML =
        '<div class="announce">Complimentary shipping over 1,500 EGP &nbsp;·&nbsp; <b>Demo store</b> - no real payments are taken</div>' +
        '<header class="site-header"><div class="wrap bar">' +
        '<a class="logo" href="index.html">VEL<span>O</span>RA</a>' +
        '<nav class="main-nav">' + NAV.map(function (n) {
          return '<a href="' + n.href + '"' + (active && n.href === active ? ' class="active"' : '') + '>' + n.label + '</a>';
        }).join('') + '</nav>' +
        '<div class="header-tools">' +
        '<form class="search-field" id="header-search" role="search"><span>' + ICONS.search + '</span>' +
        '<input type="search" name="q" placeholder="Search pieces" aria-label="Search products"></form>' +
        '<a class="icon-btn" href="account.html" title="Account">' + ICONS.user + '<span class="lbl">' + esc(userLabel) + '</span></a>' +
        '<a class="icon-btn" href="account.html#wishlist" title="Wishlist">' + ICONS.heart + '<span class="lbl">Saved</span></a>' +
        '<button class="icon-btn" id="open-cart" title="Bag">' + ICONS.bag + '<span class="lbl">Bag</span><span class="badge-count" id="cart-count">0</span></button>' +
        '<button class="icon-btn menu-toggle" id="menu-toggle" aria-label="Menu">' + ICONS.menu + '</button>' +
        '</div></div>' +
        '<nav class="mobile-nav" id="mobile-nav">' + NAV.map(function (n) { return '<a href="' + n.href + '">' + n.label + '</a>'; }).join('') +
        '<a href="account.html">Account</a><a href="admin.html">Admin dashboard</a></nav></header>';

      qs('#header-search').addEventListener('submit', function (e) {
        e.preventDefault();
        var q = qs('input[name=q]', this).value.trim();
        location.href = 'shop.html' + (q ? '?q=' + encodeURIComponent(q) : '');
      });
      qs('#menu-toggle').addEventListener('click', function () { qs('#mobile-nav').classList.toggle('open'); });
      qs('#open-cart').addEventListener('click', function () { ui.openCart(); });
    },

    renderFooter: function () {
      var host = qs('#site-footer');
      if (!host) return;
      host.innerHTML =
        '<footer class="site-footer"><div class="wrap">' +
        '<div class="footer-grid">' +
        '<div><span class="logo">VELORA</span><p>Modern wardrobe pieces made in small runs in Cairo and Porto. Demo storefront built as a university project.</p></div>' +
        '<div><h4>Shop</h4><a href="shop.html">All pieces</a><a href="shop.html?tag=new">New in</a><a href="shop.html?tag=bestseller">Best sellers</a><a href="shop.html?tag=sale">Sale</a></div>' +
        '<div><h4>Account</h4><a href="account.html">My account</a><a href="account.html#orders">Orders</a><a href="account.html#wishlist">Wishlist</a><a href="admin.html">Admin dashboard</a></div>' +
        '<div><h4>Help</h4><a href="#" onclick="return false">Delivery &amp; returns</a><a href="#" onclick="return false">Size guide</a><a href="#" onclick="return false">Contact</a><a href="#" onclick="return false">Privacy</a></div>' +
        '</div>' +
        '<div class="footer-bottom"><span>&copy; ' + new Date().getFullYear() + ' VELORA. Demo project - all products, prices and orders are fictional.</span>' +
        '<span>Payments run in <b>demo mode</b>: no card is charged and no card number is stored.</span></div>' +
        '</div></footer>';
    },

    renderDrawer: function () {
      var host = qs('#cart-drawer');
      if (!host) {
        host = document.createElement('div');
        host.id = 'cart-drawer';
        document.body.appendChild(host);
      }
      host.innerHTML =
        '<div class="drawer-scrim" id="drawer-scrim"></div>' +
        '<aside class="drawer" id="drawer" aria-label="Shopping bag">' +
        '<div class="drawer-head"><h3>Your bag <span class="muted" id="drawer-count"></span></h3>' +
        '<button class="icon-btn" id="close-drawer" aria-label="Close">' + ICONS.close + '</button></div>' +
        '<div class="drawer-body" id="drawer-body"></div>' +
        '<div class="drawer-foot" id="drawer-foot"></div></aside>';
      qs('#drawer-scrim').addEventListener('click', ui.closeCart);
      qs('#close-drawer').addEventListener('click', ui.closeCart);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ui.closeCart(); });
    },

    toast: function (message, type) {
      var wrap = qs('.toast-wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'toast-wrap';
        document.body.appendChild(wrap);
      }
      var t = el('<div class="toast ' + (type || '') + '">' + esc(message) + '</div>');
      wrap.appendChild(t);
      setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2600);
      setTimeout(function () { t.remove(); }, 3000);
    },

    updateBadge: function (count) {
      var b = qs('#cart-count');
      if (b) {
        b.textContent = count;
        b.style.display = count > 0 ? 'grid' : 'none';
      }
    },

    refreshBadge: async function () {
      try {
        var cart = await store.cart();
        ui.updateBadge(cart.totals.itemCount);
        return cart;
      } catch (e) { return null; }
    },

    openCart: async function () {
      await ui.renderDrawerBody();
      qs('#drawer').classList.add('open');
      qs('#drawer-scrim').classList.add('open');
    },

    closeCart: function () {
      var d = qs('#drawer');
      var s = qs('#drawer-scrim');
      if (d) d.classList.remove('open');
      if (s) s.classList.remove('open');
    },

    renderDrawerBody: async function () {
      var cart = await store.cart();
      ui.updateBadge(cart.totals.itemCount);
      var body = qs('#drawer-body');
      var foot = qs('#drawer-foot');
      qs('#drawer-count').textContent = cart.totals.itemCount ? '(' + cart.totals.itemCount + ')' : '';
      if (!cart.items.length) {
        body.innerHTML = '<div class="empty-state" style="border:0;background:transparent;padding:60px 10px">' +
          '<h3>Your bag is empty</h3><p class="muted">Start with the winter coats or the cashmere crew.</p>' +
          '<a class="btn btn-ghost" href="shop.html">Shop all pieces</a></div>';
        foot.innerHTML = '';
        return;
      }
      body.innerHTML = cart.items.map(function (line) {
        return '<div class="drawer-line" data-item="' + line.id + '">' +
          '<img src="' + esc(line.image) + '" alt="' + esc(line.name) + '">' +
          '<div><div class="n">' + esc(line.name) + '</div>' +
          '<div class="m">' + esc(line.size) + ' · ' + esc(line.color) + '</div>' +
          '<div class="mini-qty"><button data-act="dec">−</button><span>' + line.qty + '</span><button data-act="inc">+</button></div></div>' +
          '<div style="text-align:right"><div class="price">' + ui.money(line.lineTotal) + '</div>' +
          '<button class="remove" data-act="rm" style="margin-top:8px">Remove</button></div></div>';
      }).join('');
      foot.innerHTML =
        '<div class="row-between" style="margin-bottom:6px"><span class="muted">Subtotal</span><span class="price">' + ui.money(cart.totals.subtotal) + '</span></div>' +
        '<p class="summary-note" style="margin-top:0">Shipping and coupons are calculated at checkout.</p>' +
        '<a class="btn btn-block" href="cart.html">View bag &amp; checkout</a>';

      qsa('[data-act]', body).forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var row = btn.closest('[data-item]');
          var id = Number(row.getAttribute('data-item'));
          var line = cart.items.filter(function (l) { return l.id === id; })[0];
          try {
            if (btn.getAttribute('data-act') === 'rm') await store.removeItem(id);
            else if (btn.getAttribute('data-act') === 'inc') await store.setQty(id, line.qty + 1);
            else await store.setQty(id, line.qty - 1);
            await ui.renderDrawerBody();
          } catch (e) { ui.toast(e.message, 'error'); }
        });
      });
    },

    addToCart: async function (variantId, qty) {
      try {
        await store.addToCart(variantId, qty || 1);
        ui.toast('Added to your bag', 'success');
        await ui.openCart();
      } catch (e) {
        ui.toast(e.message, 'error');
      }
    },

    stars: function (rating) {
      var full = Math.round(rating || 0);
      var out = '';
      for (var i = 0; i < 5; i++) out += i < full ? '★' : '☆';
      return '<span class="stars">' + out + '</span>';
    },

    productCard: function (p) {
      var priceBlock = p.flashDiscount
        ? '<span class="price now">' + ui.money(p.priceCents) + '</span><span class="price was">' + ui.money(p.basePrice) + '</span>'
        : (p.compareAt
          ? '<span class="price now">' + ui.money(p.priceCents) + '</span><span class="price was">' + ui.money(p.compareAt) + '</span>'
          : '<span class="price">' + ui.money(p.priceCents) + '</span>');
      var badge = p.flashDiscount
        ? '<span class="badge flash">Flash -' + p.flashDiscount + '%</span>'
        : (p.compareAt ? '<span class="badge sale">Sale</span>' : (p.badge ? '<span class="badge">' + esc(p.badge) + '</span>' : ''));
      var alt = p.images && p.images[1] ? p.images[1].url : (p.images && p.images[0] ? p.images[0].url : '');
      return '<article class="product-card" data-product="' + p.id + '">' +
        '<div class="product-media">' + badge +
        '<button class="wish-btn" data-wish="' + p.id + '" aria-label="Save">' + ICONS.heart + '</button>' +
        '<a href="product.html?slug=' + encodeURIComponent(p.slug) + '">' +
        '<img class="main-img" src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy">' +
        '<img class="alt-img" src="' + esc(alt) + '" alt="" loading="lazy"></a>' +
        '<button class="quick-add" data-quick="' + p.id + '">Quick add</button></div>' +
        '<div class="product-info"><div class="cat">' + esc(p.category.name) + '</div>' +
        '<h3><a href="product.html?slug=' + encodeURIComponent(p.slug) + '">' + esc(p.name) + '</a></h3>' +
        '<p class="tagline">' + esc(p.tagline || '') + '</p>' +
        '<div class="price-row">' + priceBlock + '</div>' +
        '<div class="row-between" style="margin-top:6px">' +
        '<div class="swatches">' + p.colors.slice(0, 5).map(function (c) {
          return '<span class="swatch" style="background:' + c.hex + '" title="' + esc(c.name) + '"></span>';
        }).join('') + '</div>' +
        '<span class="rating">' + ui.stars(p.rating) + ' <span>' + (p.reviews || 0) + '</span></span></div>' +
        '</div></article>';
    },

    bindProductCards: function (root) {
      qsa('[data-quick]', root).forEach(function (btn) {
        btn.addEventListener('click', async function (e) {
          e.preventDefault();
          var id = Number(btn.getAttribute('data-quick'));
          var product = store.listProducts({ perPage: 999 }).products.filter(function (p) { return p.id === id; })[0];
          if (!product) return;
          var full = store.productBySlug(product.slug);
          var variant = full.variants.filter(function (v) { return v.stock > 0; })[0];
          if (!variant) return ui.toast('This piece is sold out.', 'error');
          await ui.addToCart(variant.id, 1);
        });
      });
      qsa('[data-wish]', root).forEach(function (btn) {
        btn.addEventListener('click', async function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (!store.user) { ui.toast('Sign in to save pieces to your wishlist.'); setTimeout(function () { location.href = 'login.html'; }, 900); return; }
          try {
            var on = await store.toggleWishlist(Number(btn.getAttribute('data-wish')));
            btn.classList.toggle('on', on);
            ui.toast(on ? 'Saved to your wishlist' : 'Removed from your wishlist');
          } catch (err) { ui.toast(err.message, 'error'); }
        });
      });
    },

    guard: function (redirect) {
      if (!store.user) {
        location.href = 'login.html?next=' + encodeURIComponent(redirect || location.pathname.split('/').pop() + location.search);
        return false;
      }
      return true;
    },

    requireAdmin: function () {
      if (!store.user || store.user.role !== 'admin') {
        location.href = 'login.html?next=admin.html&admin=1';
        return false;
      }
      return true;
    },

    formatDate: function (isoString) {
      if (!isoString) return '';
      var d = new Date(isoString);
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' +
        d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    },

    formatDay: function (isoString) {
      if (!isoString) return '';
      return new Date(isoString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    },

    boot: async function (opts) {
      opts = opts || {};
      try {
        await store.boot();
      } catch (e) {
        document.body.insertAdjacentHTML('afterbegin',
          '<div style="background:#9E3B2F;color:#fff;padding:12px 16px;font:14px system-ui">' +
          'Could not open the local database in this browser. Try Chrome or Edge, or move the folder to a normal location. (' + esc(e.message) + ')</div>');
        throw e;
      }
      ui.renderHeader(opts.active);
      ui.renderFooter();
      ui.renderDrawer();
      await ui.refreshBadge();
      if (opts.onReady) await opts.onReady();
    }
  };

  V.ui = ui;
})(window.VELORA);
