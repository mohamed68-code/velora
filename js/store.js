/* ==========================================================================
   VELORA - application data service
   Every screen talks to this file. It sits on top of VELORA.DB (IndexedDB)
   and holds the business rules: pricing with flash sales, cart totals,
   coupons, stock checks, order creation, order status flow and admin writes.
   ========================================================================== */
window.VELORA = window.VELORA || {};
(function (V) {
  'use strict';
  var DB = V.DB;

  var SESSION_KEY = 'velora:session';
  var CART_KEY = 'velora:cart';

  var DELIVERY = {
    standard: { id: 'standard', label: 'Standard delivery', eta: '3-5 business days', cents: 6000, freeOver: 200000 },
    express: { id: 'express', label: 'Express delivery', eta: '1-2 business days', cents: 12000, freeOver: null },
    pickup: { id: 'pickup', label: 'Store pickup - Cairo flagship', eta: 'Ready in 2 hours', cents: 0, freeOver: null }
  };

  var FLOW = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
  var ORDER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  /* ---------------- small helpers ---------------- */
  function money(cents) {
    var n = (Number(cents) || 0) / 100;
    return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: n % 1 === 0 ? 0 : 2 }) + ' EGP';
  }
  function iso(ms) { return new Date(ms == null ? Date.now() : ms).toISOString(); }
  function daysFromNow(d) { return iso(Date.now() + d * 86400000); }
  function randomCode(len) {
    var out = '';
    var arr = new Uint8Array(len);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (var j = 0; j < len; j++) arr[j] = Math.floor(Math.random() * 256);
    for (var i = 0; i < len; i++) out += ORDER_ALPHABET[arr[i] % ORDER_ALPHABET.length];
    return out;
  }
  function orderNumber() {
    var d = new Date();
    var ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    return 'VLR-' + ymd + '-' + randomCode(5);
  }
  function trackingNumber() { return 'VLR-TRK-' + (V.crypto.randomHex(4)).toUpperCase(); }
  function slugify(v) { return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function luhnValid(num) {
    var digits = String(num).replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) return false;
    var sum = 0, alt = false;
    for (var i = digits.length - 1; i >= 0; i--) {
      var n = parseInt(digits[i], 10);
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n; alt = !alt;
    }
    return sum % 10 === 0;
  }
  function cardBrand(num) {
    var d = String(num).replace(/\D/g, '');
    if (/^4/.test(d)) return 'Visa';
    if (/^5[1-5]/.test(d)) return 'Mastercard';
    if (/^3[47]/.test(d)) return 'Amex';
    if (/^6/.test(d)) return 'Discover';
    return 'Card';
  }
  function fail(message) { var e = new Error(message); e.expected = true; throw e; }
  function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()); }
  function txt(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 200); }

  /* ---------------- promotions / pricing ---------------- */
  function activePromotions(now) {
    var t = (now || new Date()).getTime();
    return DB.filter('promotions', function (p) {
      if (!p.active) return false;
      if (p.startsAt && new Date(p.startsAt).getTime() > t) return false;
      if (p.endsAt && new Date(p.endsAt).getTime() <= t) return false;
      return true;
    });
  }

  function flashMap(now) {
    var map = {};
    activePromotions(now).forEach(function (p) {
      if (p.kind === 'flash' && p.productId && p.discountPercent) {
        map[p.productId] = Math.max(map[p.productId] || 0, p.discountPercent);
      }
    });
    return map;
  }

  function unitPrice(variant, product, flash) {
    var base = variant && variant.price != null ? variant.price : product.price;
    var d = flash[product.id] || 0;
    return d ? Math.round(base * (100 - d) / 100) : base;
  }

  /* ---------------- catalog ---------------- */
  function categoryOf(product) {
    var c = DB.get('categories', product.categoryId);
    return c ? { id: c.id, slug: c.slug, name: c.name } : { id: null, slug: '', name: '' };
  }

  function hydrate(product, flash) {
    var variants = DB.filter('variants', function (v) { return v.productId === product.id && v.active !== 0; });
    var colors = [];
    var sizes = [];
    variants.forEach(function (v) {
      if (!colors.some(function (c) { return c.name === v.color; })) colors.push({ name: v.color, hex: v.colorHex });
      if (sizes.indexOf(v.size) === -1) sizes.push(v.size);
    });
    var stock = variants.reduce(function (s, v) { return s + v.stock; }, 0);
    var d = flash[product.id] || 0;
    var price = d ? Math.round(product.price * (100 - d) / 100) : product.price;
    return Object.assign({}, product, {
      category: categoryOf(product),
      priceCents: price,
      basePrice: product.price,
      flashDiscount: d || null,
      image: product.images && product.images[0] ? product.images[0].url : '',
      stock: stock,
      inStock: stock > 0,
      variantCount: variants.length
    });
  }

  function publicProduct(product) {
    var out = Object.assign({}, product);
    out.category = categoryOf(product);
    return out;
  }

  var store = {
    DELIVERY: DELIVERY,
    FLOW: FLOW,
    money: money,
    iso: iso,
    daysFromNow: daysFromNow,
    slugify: slugify,
    luhnValid: luhnValid,
    cardBrand: cardBrand,
    user: null,

    /* -------- boot -------- */
    boot: async function () {
      await DB.init();
      if (!V.seed.isSeeded()) await V.seed.run();
      await store.restoreSession();
      return DB.mode;
    },

    resetDemo: async function () {
      await DB.reset();
      await V.seed.run();
      store.user = null;
      try { localStorage.removeItem(SESSION_KEY); localStorage.removeItem(CART_KEY); } catch (e) {}
    },

    /* -------- catalog -------- */
    categories: function () {
      return DB.all('categories').slice().sort(function (a, b) { return (a.position || 0) - (b.position || 0); })
        .map(function (c) {
          return Object.assign({}, c, {
            productCount: DB.filter('products', function (p) { return p.categoryId === c.id && p.active; }).length
          });
        });
    },

    productBySlug: function (slug) {
      var p = DB.find('products', function (x) { return x.slug === slug && x.active; });
      if (!p) return null;
      var flash = flashMap();
      var out = hydrate(p, flash);
      out.variants = DB.filter('variants', function (v) { return v.productId === p.id && v.active !== 0; });
      return out;
    },

    related: function (product, limit) {
      var flash = flashMap();
      return DB.filter('products', function (p) {
        return p.active && p.categoryId === product.categoryId && p.id !== product.id;
      }).slice(0, limit || 4).map(function (p) { return hydrate(p, flash); });
    },

    listProducts: function (opts) {
      opts = opts || {};
      var flash = flashMap();
      var rows = DB.filter('products', function (p) { return p.active; }).map(function (p) { return hydrate(p, flash); });

      var q = txt(opts.q, 80).toLowerCase();
      if (q) {
        rows = rows.filter(function (p) {
          return (p.name + ' ' + p.tagline + ' ' + p.description + ' ' + p.category.name).toLowerCase().indexOf(q) !== -1;
        });
      }
      if (opts.category) rows = rows.filter(function (p) { return p.category.slug === opts.category; });
      if (opts.tag === 'sale') rows = rows.filter(function (p) { return p.compareAt || p.flashDiscount; });
      if (opts.tag === 'new') rows = rows.filter(function (p) { return p.badge === 'New'; });
      if (opts.tag === 'bestseller') rows = rows.filter(function (p) { return p.bestseller; });
      if (opts.tag === 'featured') rows = rows.filter(function (p) { return p.featured; });
      if (opts.size) rows = rows.filter(function (p) { return p.sizes.indexOf(opts.size) !== -1; });
      if (opts.color) {
        rows = rows.filter(function (p) {
          return p.colors.some(function (c) { return c.name === opts.color; });
        });
      }
      if (opts.minPrice != null && opts.minPrice !== '') rows = rows.filter(function (p) { return p.priceCents >= opts.minPrice * 100; });
      if (opts.maxPrice != null && opts.maxPrice !== '') rows = rows.filter(function (p) { return p.priceCents <= opts.maxPrice * 100; });
      if (opts.inStock) rows = rows.filter(function (p) { return p.inStock; });

      var sort = opts.sort || 'featured';
      var sorts = {
        featured: function (a, b) { return (b.featured - a.featured) || (b.bestseller - a.bestseller) || (a.id - b.id); },
        newest: function (a, b) { return b.id - a.id; },
        'price-asc': function (a, b) { return a.priceCents - b.priceCents; },
        'price-desc': function (a, b) { return b.priceCents - a.priceCents; },
        rating: function (a, b) { return (b.rating - a.rating) || (b.reviews - a.reviews); },
        bestselling: function (a, b) { return (b.bestseller - a.bestseller) || (b.reviews - a.reviews); }
      };
      rows.sort(sorts[sort] || sorts.featured);

      var perPage = Math.max(1, Math.min(48, opts.perPage || 12));
      var page = Math.max(1, opts.page || 1);
      var total = rows.length;
      var slice = rows.slice((page - 1) * perPage, page * perPage);

      var all = DB.filter('products', function (p) { return p.active; }).map(function (p) { return hydrate(p, flash); });
      var colorCounts = {};
      var sizeCounts = {};
      all.forEach(function (p) {
        p.colors.forEach(function (c) { colorCounts[c.name] = colorCounts[c.name] || { name: c.name, hex: c.hex, n: 0 }; colorCounts[c.name].n++; });
        p.sizes.forEach(function (s) { sizeCounts[s] = (sizeCounts[s] || 0) + 1; });
      });

      return {
        products: slice, page: page, perPage: perPage, total: total,
        totalPages: Math.max(1, Math.ceil(total / perPage)),
        facets: {
          colors: Object.keys(colorCounts).map(function (k) { return colorCounts[k]; }),
          sizes: Object.keys(sizeCounts).map(function (k) { return { name: k, n: sizeCounts[k] }; }),
          price: { min: Math.min.apply(null, all.map(function (p) { return p.priceCents; })), max: Math.max.apply(null, all.map(function (p) { return p.priceCents; })) }
        }
      };
    },

    promotions: function () {
      var active = activePromotions();
      var flash = flashMap();
      return {
        banners: active.filter(function (p) { return p.kind === 'banner'; }),
        offers: active.filter(function (p) { return p.kind === 'offer'; }),
        flashes: active.filter(function (p) { return p.kind === 'flash'; }).map(function (p) {
          var prod = DB.get('products', p.productId);
          return prod ? Object.assign(hydrate(prod, flash), { endsAt: p.endsAt, discountPercent: p.discountPercent, promoTitle: p.title }) : null;
        }).filter(Boolean)
      };
    },

    featured: function (limit) {
      var flash = flashMap();
      return DB.filter('products', function (p) { return p.active && p.featured; }).slice(0, limit || 4)
        .map(function (p) { return hydrate(p, flash); });
    },

    bestsellers: function (limit) {
      var flash = flashMap();
      return DB.filter('products', function (p) { return p.active && p.bestseller; }).slice(0, limit || 4)
        .map(function (p) { return hydrate(p, flash); });
    },

    newArrivals: function (limit) {
      var flash = flashMap();
      return DB.all('products').filter(function (p) { return p.active; }).sort(function (a, b) { return b.id - a.id; })
        .slice(0, limit || 4).map(function (p) { return hydrate(p, flash); });
    },

    /* -------- session -------- */
    restoreSession: async function () {
      var token = null;
      try { token = localStorage.getItem(SESSION_KEY); } catch (e) {}
      if (!token) { store.user = null; return null; }
      var session = DB.find('sessions', function (s) { return s.token === token; });
      if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
        store.user = null;
        try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
        return null;
      }
      var user = DB.get('customers', session.customerId);
      store.user = user ? store.publicUser(user) : null;
      return store.user;
    },

    publicUser: function (c) {
      return { id: c.id, name: c.name, email: c.email, phone: c.phone, role: c.role, createdAt: c.createdAt };
    },

    signup: async function (payload) {
      var name = txt(payload.name, 80);
      var email = txt(payload.email, 254).toLowerCase();
      var password = String(payload.password || '');
      if (name.length < 2) fail('Please enter your full name.');
      if (!isEmail(email)) fail('Please enter a valid email address.');
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        fail('Password must be at least 8 characters and include a letter and a number.');
      }
      if (DB.find('customers', function (c) { return c.email === email; })) fail('An account with this email already exists.');
      var hashed = await V.crypto.hashPassword(password);
      var customer = await DB.insert('customers', {
        name: name, email: email, password: hashed, phone: txt(payload.phone, 30) || null,
        role: 'customer', createdAt: iso()
      });
      await store.startSession(customer.id);
      await store.mergeGuestCart(customer.id);
      store.user = store.publicUser(customer);
      return store.user;
    },

    login: async function (email, password) {
      var clean = txt(email, 254).toLowerCase();
      var customer = DB.find('customers', function (c) { return c.email === clean; });
      if (!customer) fail('Email or password is incorrect.');
      var okPw = await V.crypto.verifyPassword(String(password || ''), customer.password);
      if (!okPw) fail('Email or password is incorrect.');
      await store.startSession(customer.id);
      await store.mergeGuestCart(customer.id);
      store.user = store.publicUser(customer);
      return store.user;
    },

    startSession: async function (customerId) {
      var token = V.crypto.randomHex(24);
      await DB.insert('sessions', { token: token, customerId: customerId, createdAt: iso(), expiresAt: daysFromNow(30) });
      try { localStorage.setItem(SESSION_KEY, token); } catch (e) {}
    },

    logout: async function () {
      var token = null;
      try { token = localStorage.getItem(SESSION_KEY); } catch (e) {}
      var session = token ? DB.find('sessions', function (s) { return s.token === token; }) : null;
      if (session) await DB.remove('sessions', session.id);
      try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      store.user = null;
    },

    updateProfile: async function (patch) {
      if (!store.user) fail('Please sign in first.');
      var name = txt(patch.name, 80) || store.user.name;
      var updated = await DB.update('customers', store.user.id, { name: name, phone: txt(patch.phone, 30) || null });
      store.user = store.publicUser(updated);
      return store.user;
    },

    changePassword: async function (current, next) {
      if (!store.user) fail('Please sign in first.');
      var customer = DB.get('customers', store.user.id);
      var okPw = await V.crypto.verifyPassword(String(current || ''), customer.password);
      if (!okPw) fail('Current password is incorrect.');
      if (String(next || '').length < 8 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) {
        fail('New password must be at least 8 characters and include a letter and a number.');
      }
      var hashed = await V.crypto.hashPassword(String(next));
      await DB.update('customers', customer.id, { password: hashed });
      return true;
    },

    /* -------- cart -------- */
    cartRecord: async function () {
      if (store.user) {
        var mine = DB.find('carts', function (c) { return c.customerId === store.user.id; });
        if (mine) return mine;
        var created = await DB.insert('carts', { customerId: store.user.id, token: V.crypto.randomHex(12), couponCode: null, createdAt: iso(), updatedAt: iso() });
        return created;
      }
      var token = null;
      try { token = localStorage.getItem(CART_KEY); } catch (e) {}
      var guest = token ? DB.find('carts', function (c) { return c.token === token && !c.customerId; }) : null;
      if (guest) return guest;
      var fresh = await DB.insert('carts', { customerId: null, token: V.crypto.randomHex(12), couponCode: null, createdAt: iso(), updatedAt: iso() });
      try { localStorage.setItem(CART_KEY, fresh.token); } catch (e) {}
      return fresh;
    },

    mergeGuestCart: async function (customerId) {
      var token = null;
      try { token = localStorage.getItem(CART_KEY); } catch (e) {}
      var guest = token ? DB.find('carts', function (c) { return c.token === token && !c.customerId; }) : null;
      if (!guest) return;
      var mine = DB.find('carts', function (c) { return c.customerId === customerId; });
      if (!mine) {
        await DB.update('carts', guest.id, { customerId: customerId });
        try { localStorage.setItem(CART_KEY, guest.token); } catch (e) {}
        return;
      }
      var items = DB.filter('cartItems', function (i) { return i.cartId === guest.id; });
      for (var i = 0; i < items.length; i++) {
        var existing = DB.find('cartItems', function (x) { return x.cartId === mine.id && x.variantId === items[i].variantId; });
        if (existing) await DB.update('cartItems', existing.id, { qty: Math.min(99, existing.qty + items[i].qty) });
        else await DB.insert('cartItems', { cartId: mine.id, variantId: items[i].variantId, qty: items[i].qty });
        await DB.remove('cartItems', items[i].id);
      }
      if (!mine.couponCode && guest.couponCode) await DB.update('carts', mine.id, { couponCode: guest.couponCode });
      await DB.remove('carts', guest.id);
      try { localStorage.setItem(CART_KEY, mine.token); } catch (e) {}
    },

    cartLines: function (cart) {
      var flash = flashMap();
      return DB.filter('cartItems', function (i) { return i.cartId === cart.id; }).map(function (item) {
        var variant = DB.get('variants', item.variantId);
        if (!variant) return null;
        var product = DB.get('products', variant.productId);
        if (!product || !product.active) return null;
        var unit = unitPrice(variant, product, flash);
        return {
          id: item.id, variantId: variant.id, productSlug: product.slug, name: product.name,
          size: variant.size, color: variant.color, colorHex: variant.colorHex,
          image: product.images && product.images[0] ? product.images[0].url : '',
          qty: item.qty, stock: variant.stock, unitPrice: unit, lineTotal: unit * item.qty,
          flashDiscount: flash[product.id] || null
        };
      }).filter(Boolean);
    },

    findCoupon: function (code) {
      if (!code) return null;
      return DB.find('coupons', function (c) { return c.code.toUpperCase() === String(code).toUpperCase(); });
    },

    validateCoupon: function (coupon, subtotal) {
      if (!coupon || !coupon.active) return { ok: false, reason: 'This code is not valid.' };
      var now = Date.now();
      if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now) return { ok: false, reason: 'This code is not active yet.' };
      if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < now) return { ok: false, reason: 'This code has expired.' };
      if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) return { ok: false, reason: 'This code has reached its limit.' };
      if (subtotal < (coupon.minSubtotal || 0)) {
        return { ok: false, reason: 'Spend at least ' + money(coupon.minSubtotal) + ' to use this code.' };
      }
      return { ok: true };
    },

    totals: function (lines, coupon, deliveryId) {
      var subtotal = lines.reduce(function (s, l) { return s + l.lineTotal; }, 0);
      var method = DELIVERY[deliveryId] || DELIVERY.standard;
      var shipping = method.cents;
      if (method.freeOver != null && subtotal >= method.freeOver) shipping = 0;
      var discount = 0;
      if (coupon) {
        if (coupon.type === 'percent') discount = Math.round(subtotal * coupon.value / 100);
        else if (coupon.type === 'fixed') discount = Math.min(coupon.value, subtotal);
        else if (coupon.type === 'shipping') shipping = 0;
      }
      return {
        subtotal: subtotal, discount: discount, shipping: shipping, tax: 0,
        total: Math.max(0, subtotal - discount) + shipping,
        itemCount: lines.reduce(function (s, l) { return s + l.qty; }, 0),
        delivery: method
      };
    },

    cart: async function (deliveryId) {
      var cart = await store.cartRecord();
      var lines = store.cartLines(cart);
      var coupon = cart.couponCode ? store.findCoupon(cart.couponCode) : null;
      var couponError = null;
      var subtotal = lines.reduce(function (s, l) { return s + l.lineTotal; }, 0);
      if (coupon) {
        var check = store.validateCoupon(coupon, subtotal);
        if (!check.ok) { couponError = check.reason; coupon = null; }
      }
      return {
        id: cart.id,
        items: lines,
        coupon: coupon ? { code: coupon.code, description: coupon.description, type: coupon.type, value: coupon.value } : null,
        couponError: couponError,
        totals: store.totals(lines, coupon, deliveryId || 'standard')
      };
    },

    addToCart: async function (variantId, qty) {
      var variant = DB.get('variants', variantId);
      if (!variant || variant.active === 0) fail('That option is no longer available.');
      if (variant.stock <= 0) fail('This option is sold out.');
      var cart = await store.cartRecord();
      var existing = DB.find('cartItems', function (i) { return i.cartId === cart.id && i.variantId === variantId; });
      var want = Math.max(1, qty || 1);
      var next = Math.min(variant.stock, (existing ? existing.qty : 0) + want);
      if (existing) await DB.update('cartItems', existing.id, { qty: next });
      else await DB.insert('cartItems', { cartId: cart.id, variantId: variantId, qty: next });
      await DB.update('carts', cart.id, { updatedAt: iso() });
      return store.cart();
    },

    setQty: async function (itemId, qty) {
      var cart = await store.cartRecord();
      var item = DB.get('cartItems', itemId);
      if (!item || item.cartId !== cart.id) fail('Item not in cart.');
      if (qty <= 0) { await DB.remove('cartItems', item.id); return store.cart(); }
      var variant = DB.get('variants', item.variantId);
      if (qty > variant.stock) fail('Only ' + variant.stock + ' left in stock.');
      await DB.update('cartItems', item.id, { qty: Math.min(qty, 20) });
      return store.cart();
    },

    removeItem: async function (itemId) {
      var cart = await store.cartRecord();
      var item = DB.get('cartItems', itemId);
      if (item && item.cartId === cart.id) await DB.remove('cartItems', item.id);
      return store.cart();
    },

    applyCoupon: async function (code) {
      var cart = await store.cartRecord();
      var coupon = store.findCoupon(txt(code, 40));
      var lines = store.cartLines(cart);
      var subtotal = lines.reduce(function (s, l) { return s + l.lineTotal; }, 0);
      var check = store.validateCoupon(coupon, subtotal);
      if (!check.ok) fail(check.reason);
      await DB.update('carts', cart.id, { couponCode: coupon.code });
      return store.cart();
    },

    clearCoupon: async function () {
      var cart = await store.cartRecord();
      await DB.update('carts', cart.id, { couponCode: null });
      return store.cart();
    },

    cartCount: async function () {
      var c = await store.cart();
      return c.totals.itemCount;
    }
  };

  /* ---------------- addresses ---------------- */
  store.addresses = function () {
    if (!store.user) return [];
    return DB.filter('addresses', function (a) { return a.customerId === store.user.id; })
      .sort(function (a, b) { return (b.isDefault - a.isDefault) || (a.id - b.id); });
  };

  function addressPayload(input) {
    var a = input || {};
    var out = {
      label: txt(a.label, 30) || 'Home',
      fullName: txt(a.fullName, 80),
      phone: txt(a.phone, 30),
      street: txt(a.street, 160),
      city: txt(a.city, 60),
      governorate: txt(a.governorate, 60),
      postalCode: txt(a.postalCode, 12),
      country: txt(a.country, 60) || 'Egypt'
    };
    if (!out.fullName || !out.phone || !out.street || !out.city) fail('Name, phone, street and city are required.');
    return out;
  }

  store.saveAddress = async function (input, id) {
    if (!store.user) fail('Please sign in first.');
    var data = addressPayload(input);
    var mine = store.addresses();
    var isDefault = input.isDefault ? 1 : (id ? (DB.get('addresses', id) || {}).isDefault : (mine.length === 0 ? 1 : 0));
    if (isDefault) {
      for (var i = 0; i < mine.length; i++) if (mine[i].isDefault && mine[i].id !== id) await DB.update('addresses', mine[i].id, { isDefault: 0 });
    }
    if (id) {
      var updated = await DB.update('addresses', id, Object.assign(data, { isDefault: isDefault }));
      return updated;
    }
    return DB.insert('addresses', Object.assign(data, { customerId: store.user.id, isDefault: isDefault }));
  };

  store.deleteAddress = async function (id) {
    var addr = DB.get('addresses', id);
    if (!addr || !store.user || addr.customerId !== store.user.id) fail('Address not found.');
    await DB.remove('addresses', id);
    if (addr.isDefault) {
      var rest = store.addresses();
      if (rest.length) await DB.update('addresses', rest[0].id, { isDefault: 1 });
    }
    return true;
  };

  /* ---------------- wishlist ---------------- */
  store.wishlist = function () {
    if (!store.user) return [];
    var flash = flashMap();
    return DB.filter('wishlist', function (w) { return w.customerId === store.user.id; })
      .sort(function (a, b) { return b.id - a.id; })
      .map(function (w) {
        var p = DB.get('products', w.productId);
        return p && p.active ? hydrate(p, flash) : null;
      }).filter(Boolean);
  };

  store.inWishlist = function (productId) {
    if (!store.user) return false;
    return !!DB.find('wishlist', function (w) { return w.customerId === store.user.id && w.productId === productId; });
  };

  store.toggleWishlist = async function (productId) {
    if (!store.user) fail('Sign in to save pieces to your wishlist.');
    var existing = DB.find('wishlist', function (w) { return w.customerId === store.user.id && w.productId === productId; });
    if (existing) { await DB.remove('wishlist', existing.id); return false; }
    await DB.insert('wishlist', { customerId: store.user.id, productId: productId, createdAt: iso() });
    return true;
  };

  /* ---------------- orders ---------------- */
  store.orderDetail = function (order) {
    var items = DB.filter('orderItems', function (i) { return i.orderId === order.id; });
    var events = DB.filter('orderEvents', function (e) { return e.orderId === order.id; })
      .sort(function (a, b) { return new Date(a.createdAt) - new Date(b.createdAt); });
    return Object.assign({}, order, { items: items, events: events });
  };

  store.orders = function () {
    if (!store.user) return [];
    return DB.filter('orders', function (o) { return o.customerId === store.user.id; })
      .sort(function (a, b) { return b.id - a.id; }).map(store.orderDetail);
  };

  store.findOrder = function (number) {
    var order = DB.find('orders', function (o) { return o.number === String(number || '').trim().toUpperCase(); });
    return order ? store.orderDetail(order) : null;
  };

  store.quote = async function (deliveryId) {
    var cart = await store.cart(deliveryId);
    return { totals: cart.totals, coupon: cart.coupon };
  };

  store.createOrder = async function (payload) {
    payload = payload || {};
    var cartRecord = await store.cartRecord();
    var lines = store.cartLines(cartRecord);
    if (!lines.length) fail('Your cart is empty.');

    var deliveryId = payload.deliveryMethod || 'standard';
    if (!DELIVERY[deliveryId]) fail('Unknown delivery method.');

    var email = txt(payload.email, 254).toLowerCase() || (store.user ? store.user.email : '');
    if (!isEmail(email)) fail('A valid email is required for the order confirmation.');

    var address;
    if (payload.addressId && store.user) {
      var saved = DB.get('addresses', payload.addressId);
      if (!saved || saved.customerId !== store.user.id) fail('That saved address was not found.');
      address = { fullName: saved.fullName, phone: saved.phone, street: saved.street, city: saved.city, governorate: saved.governorate, postalCode: saved.postalCode, country: saved.country };
    } else {
      address = addressPayload(payload.address || {});
      if (payload.saveAddress && store.user) {
        try { await store.saveAddress(payload.address, null); } catch (e) { /* non-fatal */ }
      }
    }

    var method = payload.paymentMethod === 'cod' ? 'cod' : 'card';
    var paymentNote;
    if (method === 'card') {
      var card = payload.card || {};
      var number = String(card.number || '').replace(/\s+/g, '');
      if (!luhnValid(number)) fail('That card number is not valid.');
      var m = String(card.expiry || '').match(/^(\d{2})\s*\/\s*(\d{2})$/);
      if (!m) fail('Card expiry must be MM/YY.');
      var month = parseInt(m[1], 10), year = 2000 + parseInt(m[2], 10);
      var expEnd = new Date(year, month, 1).getTime();
      if (month < 1 || month > 12 || expEnd < Date.now()) fail('That card has expired.');
      if (!/^\d{3,4}$/.test(String(card.cvc || ''))) fail('CVC must be 3 or 4 digits.');
      if (txt(card.name, 80).length < 2) fail('Enter the name on the card.');
      paymentNote = 'Card ' + cardBrand(number) + ' ending ' + number.slice(-4) + ' - demo mode, no real charge';
    } else {
      paymentNote = 'Cash on delivery';
    }

    var coupon = cartRecord.couponCode ? store.findCoupon(cartRecord.couponCode) : null;
    var subtotal = lines.reduce(function (s, l) { return s + l.lineTotal; }, 0);
    var check = coupon ? store.validateCoupon(coupon, subtotal) : { ok: true };
    var t = store.totals(lines, check.ok ? coupon : null, deliveryId);

    for (var i = 0; i < lines.length; i++) {
      var v = DB.get('variants', lines[i].variantId);
      if (!v || lines[i].qty > v.stock) {
        fail(lines[i].name + ' (' + lines[i].size + ') only has ' + (v ? v.stock : 0) + ' left in stock.');
      }
    }

    var number = orderNumber();
    while (DB.find('orders', function (o) { return o.number === number; })) number = orderNumber();

    var order = await DB.insert('orders', {
      number: number,
      customerId: store.user ? store.user.id : null,
      email: email,
      subtotal: t.subtotal, discount: t.discount, shipping: t.shipping, tax: 0, total: t.total,
      couponCode: check.ok && coupon ? coupon.code : null,
      paymentMethod: method,
      paymentStatus: method === 'card' ? 'paid' : 'pending',
      status: 'confirmed',
      deliveryMethod: deliveryId,
      address: address,
      notes: txt(payload.notes, 400) || null,
      trackingNumber: null,
      carrier: null,
      createdAt: iso(),
      updatedAt: iso()
    });

    for (var j = 0; j < lines.length; j++) {
      var line = lines[j];
      await DB.insert('orderItems', {
        orderId: order.id, variantId: line.variantId, productSlug: line.productSlug, productName: line.name,
        image: line.image, size: line.size, color: line.color,
        sku: (DB.get('variants', line.variantId) || {}).sku || '',
        unitPrice: line.unitPrice, qty: line.qty, lineTotal: line.lineTotal
      });
      var variant = DB.get('variants', line.variantId);
      await DB.update('variants', variant.id, { stock: Math.max(0, variant.stock - line.qty) });
    }

    await DB.insert('orderEvents', { orderId: order.id, status: 'pending', note: 'Order placed', createdAt: iso() });
    await DB.insert('orderEvents', {
      orderId: order.id, status: 'confirmed',
      note: method === 'card' ? 'Payment captured in demo mode. ' + paymentNote : 'Order confirmed - payment due on delivery',
      createdAt: iso()
    });

    if (check.ok && coupon) await DB.update('coupons', coupon.id, { usedCount: (coupon.usedCount || 0) + 1 });

    var items = DB.filter('cartItems', function (x) { return x.cartId === cartRecord.id; });
    for (var k = 0; k < items.length; k++) await DB.remove('cartItems', items[k].id);
    await DB.update('carts', cartRecord.id, { couponCode: null, updatedAt: iso() });

    return store.orderDetail(order);
  };

  store.cancelOrder = async function (number) {
    var order = DB.find('orders', function (o) { return o.number === String(number || '').trim().toUpperCase(); });
    if (!order) fail('Order not found.');
    var isOwner = store.user && order.customerId === store.user.id;
    var isAdmin = store.user && store.user.role === 'admin';
    if (!isOwner && !isAdmin) fail('You cannot cancel this order.');
    if (['pending', 'confirmed', 'processing'].indexOf(order.status) === -1) {
      fail('An order that is ' + order.status + ' can no longer be cancelled online. Contact the studio.');
    }
    var items = DB.filter('orderItems', function (i) { return i.orderId === order.id; });
    for (var i = 0; i < items.length; i++) {
      if (items[i].variantId) {
        var v = DB.get('variants', items[i].variantId);
        if (v) await DB.update('variants', v.id, { stock: v.stock + items[i].qty });
      }
    }
    await DB.update('orders', order.id, {
      status: 'canceled',
      paymentStatus: order.paymentStatus === 'paid' ? 'refunded' : order.paymentStatus,
      updatedAt: iso()
    });
    await DB.insert('orderEvents', { orderId: order.id, status: 'canceled', note: 'Cancelled by customer - stock returned', createdAt: iso() });
    return store.orderDetail(DB.get('orders', order.id));
  };

  /* ---------------- admin ---------------- */
  function requireAdmin() {
    if (!store.user || store.user.role !== 'admin') fail('Administrator access only.');
  }

  store.admin = {
    overview: function () {
      requireAdmin();
      var orders = DB.all('orders');
      var live = orders.filter(function (o) { return o.status !== 'canceled'; });
      var byStatus = {};
      orders.forEach(function (o) { byStatus[o.status] = (byStatus[o.status] || 0) + 1; });
      var series = [];
      for (var i = 13; i >= 0; i--) {
        var day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        var dayOrders = live.filter(function (o) { return (o.createdAt || '').slice(0, 10) === day; });
        series.push({
          day: day,
          orders: dayOrders.length,
          revenue: dayOrders.reduce(function (s, o) { return s + o.total; }, 0)
        });
      }
      var topMap = {};
      live.forEach(function (o) {
        DB.filter('orderItems', function (it) { return it.orderId === o.id; }).forEach(function (it) {
          var key = it.productSlug;
          topMap[key] = topMap[key] || { productName: it.productName, productSlug: key, qty: 0, revenue: 0 };
          topMap[key].qty += it.qty;
          topMap[key].revenue += it.lineTotal;
        });
      });
      return {
        revenue: live.reduce(function (s, o) { return s + o.total; }, 0),
        orders: orders.length,
        customers: DB.filter('customers', function (c) { return c.role === 'customer'; }).length,
        products: DB.filter('products', function (p) { return p.active; }).length,
        lowStock: DB.filter('variants', function (v) { return v.stock <= 3 && v.active !== 0; }).length,
        byStatus: byStatus,
        series: series,
        recentOrders: orders.slice().sort(function (a, b) { return b.id - a.id; }).slice(0, 8).map(store.orderDetail),
        topProducts: Object.keys(topMap).map(function (k) { return topMap[k]; }).sort(function (a, b) { return b.revenue - a.revenue; }).slice(0, 5)
      };
    },

    products: function (opts) {
      requireAdmin();
      opts = opts || {};
      var q = txt(opts.q, 80).toLowerCase();
      var flash = flashMap();
      var rows = DB.all('products').filter(function (p) {
        if (!q) return true;
        return (p.name + ' ' + p.slug).toLowerCase().indexOf(q) !== -1;
      }).sort(function (a, b) { return b.id - a.id; });
      return rows.map(function (p) {
        var h = hydrate(p, flash);
        h.categoryName = h.category.name;
        return h;
      });
    },

    product: function (id) { return publicProduct(DB.get('products', id)); },

    categories: function () { return store.categories(); },

    saveProduct: async function (input, id) {
      requireAdmin();
      var data = input || {};
      var name = txt(data.name, 120);
      if (name.length < 2) fail('Product name is required.');
      var price = Math.round(Number(String(data.price).replace(/[^0-9.]/g, '')) * 100);
      if (!isFinite(price) || price <= 0) fail('Enter a valid price.');
      var compareAt = data.compareAt ? Math.round(Number(String(data.compareAt).replace(/[^0-9.]/g, '')) * 100) : null;
      var categoryId = Number(data.categoryId);
      if (!DB.get('categories', categoryId)) fail('Choose a category.');
      var colors = (data.colors && data.colors.length) ? data.colors : [{ name: 'Natural', hex: '#C9C1B4' }];
      var sizes = (data.sizes && data.sizes.length) ? data.sizes : ['One Size'];
      var details = (data.details || []).filter(Boolean);
      var stock = Math.max(0, Number(data.stock == null ? 10 : data.stock));

      if (id) {
        var existing = DB.get('products', id);
        if (!existing) fail('Product not found.');
        var patch = {
          name: name, tagline: txt(data.tagline, 160), description: txt(data.description, 4000),
          details: details, categoryId: categoryId, price: price, compareAt: compareAt,
          badge: txt(data.badge, 20) || null,
          featured: data.featured ? 1 : 0, bestseller: data.bestseller ? 1 : 0,
          active: data.active === 0 || data.active === false ? 0 : 1,
          colors: colors, sizes: sizes
        };
        if (data.images && data.images.length) patch.images = data.images;
        var updated = await DB.update('products', id, patch);
        // make sure every colour/size combination has a variant row
        for (var s = 0; s < sizes.length; s++) {
          for (var c = 0; c < colors.length; c++) {
            var has = DB.find('variants', function (v) { return v.productId === id && v.size === sizes[s] && v.color === colors[c].name; });
            if (!has) {
              await DB.insert('variants', {
                productId: id, size: sizes[s], color: colors[c].name, colorHex: colors[c].hex,
                sku: skuFor(name, colors[c].name, sizes[s]), stock: stock, active: 1
              });
            }
          }
        }
        return updated;
      }

      var slug = slugify(txt(data.slug, 120) || name) || 'product-' + Date.now();
      if (DB.find('products', function (p) { return p.slug === slug; })) slug = slug + '-' + Math.floor(Math.random() * 9000 + 1000);
      var product = await DB.insert('products', {
        slug: slug, name: name, tagline: txt(data.tagline, 160),
        description: txt(data.description, 4000) || 'New from the VELORA studio.',
        details: details, categoryId: categoryId, price: price, compareAt: compareAt,
        badge: txt(data.badge, 20) || null, featured: data.featured ? 1 : 0,
        bestseller: data.bestseller ? 1 : 0, active: 1, rating: 4.6, reviews: 0,
        colors: colors, sizes: sizes,
        images: data.images && data.images.length ? data.images : [generatedImage(name, colors[0].hex, categoryId)],
        createdAt: iso()
      });
      for (var s2 = 0; s2 < sizes.length; s2++) {
        for (var c2 = 0; c2 < colors.length; c2++) {
          await DB.insert('variants', {
            productId: product.id, size: sizes[s2], color: colors[c2].name, colorHex: colors[c2].hex,
            sku: skuFor(name, colors[c2].name, sizes[s2]), stock: stock, active: 1
          });
        }
      }
      return product;
    },

    archiveProduct: async function (id) {
      requireAdmin();
      await DB.update('products', id, { active: 0 });
      return true;
    },

    deleteProduct: async function (id) {
      requireAdmin();
      var variants = DB.filter('variants', function (v) { return v.productId === id; });
      for (var i = 0; i < variants.length; i++) await DB.remove('variants', variants[i].id);
      await DB.remove('products', id);
      return true;
    },

    saveCategory: async function (input, id) {
      requireAdmin();
      var name = txt(input.name, 60);
      if (!name) fail('Category name is required.');
      if (id) return DB.update('categories', id, { name: name, description: txt(input.description, 300) });
      var slug = slugify(name);
      if (DB.find('categories', function (c) { return c.slug === slug; })) fail('That category already exists.');
      return DB.insert('categories', { slug: slug, name: name, description: txt(input.description, 300), position: DB.all('categories').length });
    },

    deleteCategory: async function (id) {
      requireAdmin();
      var used = DB.filter('products', function (p) { return p.categoryId === id; }).length;
      if (used) fail('Move the ' + used + ' product(s) in this category first.');
      await DB.remove('categories', id);
      return true;
    },

    inventory: function (lowOnly) {
      requireAdmin();
      return DB.all('variants').map(function (v) {
        var p = DB.get('products', v.productId);
        return {
          id: v.id, sku: v.sku, size: v.size, color: v.color, stock: v.stock,
          productName: p ? p.name : '(deleted)', productId: v.productId, slug: p ? p.slug : ''
        };
      }).filter(function (v) { return v.productName !== '(deleted)' && (!lowOnly || v.stock <= 3); })
        .sort(function (a, b) { return a.stock - b.stock; });
    },

    setStock: async function (variantId, stock) {
      requireAdmin();
      var v = DB.get('variants', variantId);
      if (!v) fail('Variant not found.');
      return DB.update('variants', variantId, { stock: Math.max(0, Number(stock) || 0) });
    },

    orders: function (opts) {
      requireAdmin();
      opts = opts || {};
      var q = txt(opts.q, 80).toLowerCase();
      return DB.all('orders').filter(function (o) {
        if (opts.status && o.status !== opts.status) return false;
        if (q && (o.number + ' ' + o.email).toLowerCase().indexOf(q) === -1) return false;
        return true;
      }).sort(function (a, b) { return b.id - a.id; }).map(store.orderDetail);
    },

    setOrderStatus: async function (orderId, status, note) {
      requireAdmin();
      var order = DB.get('orders', orderId);
      if (!order) fail('Order not found.');
      if (FLOW.indexOf(status) === -1 && status !== 'canceled') fail('Unknown status.');
      if (status === order.status && !note) fail('That is already the current status.');
      if (status !== 'canceled' && order.status !== 'canceled' && FLOW.indexOf(status) < FLOW.indexOf(order.status)) {
        fail('Orders cannot move backwards in the flow.');
      }
      if (status === 'canceled' && order.status !== 'canceled') {
        var items = DB.filter('orderItems', function (i) { return i.orderId === order.id; });
        for (var i = 0; i < items.length; i++) {
          if (items[i].variantId) {
            var v = DB.get('variants', items[i].variantId);
            if (v) await DB.update('variants', v.id, { stock: v.stock + items[i].qty });
          }
        }
      }
      var tracking = order.trackingNumber || (status === 'shipped' ? trackingNumber() : null);
      var carrier = order.carrier || (status === 'shipped' ? 'Aramex' : null);
      await DB.update('orders', order.id, {
        status: status, trackingNumber: tracking, carrier: carrier,
        paymentStatus: status === 'delivered' && order.paymentMethod === 'cod' ? 'paid' : order.paymentStatus,
        updatedAt: iso()
      });
      await DB.insert('orderEvents', {
        orderId: order.id, status: status,
        note: txt(note, 200) || ('Status updated to ' + status + ' by the studio'), createdAt: iso()
      });
      return store.orderDetail(DB.get('orders', order.id));
    },

    coupons: function () { requireAdmin(); return DB.all('coupons').slice().sort(function (a, b) { return b.id - a.id; }); },

    saveCoupon: async function (input, id) {
      requireAdmin();
      if (id) return DB.update('coupons', id, {
        description: txt(input.description, 160),
        active: input.active === false ? 0 : 1,
        expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString() : null
      });
      var code = txt(input.code, 30).toUpperCase().replace(/\s+/g, '');
      if (!code) fail('Coupon code is required.');
      if (DB.find('coupons', function (c) { return c.code === code; })) fail('That code already exists.');
      var type = input.type;
      if (['percent', 'fixed', 'shipping'].indexOf(type) === -1) fail('Choose percent, fixed or shipping.');
      var value = 0;
      if (type === 'percent') value = Math.min(90, Math.max(1, Number(input.value) || 10));
      if (type === 'fixed') value = Math.round((Number(String(input.value).replace(/[^0-9.]/g, '')) || 0) * 100);
      return DB.insert('coupons', {
        code: code, description: txt(input.description, 160), type: type, value: value,
        minSubtotal: input.minSubtotal ? Math.round(Number(String(input.minSubtotal).replace(/[^0-9.]/g, '')) * 100) : 0,
        maxUses: input.maxUses ? Number(input.maxUses) : null, usedCount: 0,
        startsAt: iso(), expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString() : daysFromNow(60), active: 1
      });
    },

    deleteCoupon: async function (id) { requireAdmin(); await DB.remove('coupons', id); return true; },

    promotions: function () {
      requireAdmin();
      return DB.all('promotions').slice().sort(function (a, b) { return b.id - a.id; }).map(function (p) {
        var prod = p.productId ? DB.get('products', p.productId) : null;
        return Object.assign({}, p, { productName: prod ? prod.name : null });
      });
    },

    savePromotion: async function (input, id) {
      requireAdmin();
      var patch = {
        title: txt(input.title, 120), subtitle: txt(input.subtitle, 220),
        discountPercent: input.discountPercent ? Number(input.discountPercent) : null,
        endsAt: input.endsAt ? new Date(input.endsAt).toISOString() : null,
        active: input.active === false ? 0 : 1
      };
      if (id) return DB.update('promotions', id, patch);
      if (['banner', 'flash', 'offer'].indexOf(input.kind) === -1) fail('Choose banner, flash or offer.');
      if (!patch.title) fail('A title is required.');
      return DB.insert('promotions', Object.assign({
        kind: input.kind, productId: input.productId ? Number(input.productId) : null,
        ctaLabel: txt(input.ctaLabel, 40) || null, href: txt(input.href, 200) || null, startsAt: iso()
      }, patch));
    },

    deletePromotion: async function (id) { requireAdmin(); await DB.remove('promotions', id); return true; },

    customers: function () {
      requireAdmin();
      return DB.filter('customers', function () { return true; }).slice().sort(function (a, b) { return b.id - a.id; }).map(function (c) {
        var orders = DB.filter('orders', function (o) { return o.customerId === c.id; });
        return {
          id: c.id, name: c.name, email: c.email, phone: c.phone, role: c.role, createdAt: c.createdAt,
          orders: orders.length,
          spent: orders.filter(function (o) { return o.status !== 'canceled'; }).reduce(function (s, o) { return s + o.total; }, 0)
        };
      });
    }
  };

  /* ---------------- generated imagery for admin-created products ---------------- */
  function skuFor(name, color, size) {
    var a = slugify(name).slice(0, 6).toUpperCase().replace(/-/g, 'X');
    var b = slugify(color).slice(0, 3).toUpperCase();
    return 'VLR-' + a + '-' + b + '-' + size + '-' + Math.floor(Math.random() * 900 + 100);
  }

  var SHAPES = {
    coat: 'M330 300 L570 300 L648 332 L692 566 L642 582 L618 470 L632 838 L268 838 L282 470 L258 582 L208 566 L252 332 Z',
    sweater: 'M322 306 L578 306 L652 340 L692 596 L642 612 L614 500 L626 782 L274 782 L286 500 L258 612 L208 596 L248 340 Z',
    shirt: 'M336 300 L404 288 L450 336 L496 288 L564 300 L640 332 L676 566 L632 582 L608 470 L618 812 L282 812 L292 470 L268 582 L224 566 L260 332 Z',
    dress: 'M344 300 L556 300 L596 340 L586 520 L648 862 L252 862 L314 520 L304 340 Z',
    trousers: 'M300 300 L600 300 L612 372 L586 846 L492 846 L466 520 L434 520 L408 846 L314 846 L288 372 Z',
    shoe: 'M226 720 C226 686 250 664 300 652 L404 626 C452 614 480 578 520 556 C556 536 596 540 620 566 L668 616 C690 640 700 676 698 706 L694 732 L232 732 Z',
    bag: 'M296 470 L604 470 C616 470 622 476 622 488 L622 756 C622 768 616 774 604 774 L296 774 C284 774 278 768 278 756 L278 488 C278 476 284 470 296 470 Z'
  };
  var CATEGORY_SHAPE = { outerwear: 'coat', knitwear: 'sweater', shirting: 'shirt', dresses: 'dress', trousers: 'trousers', footwear: 'shoe', accessories: 'bag' };

  function generatedImage(name, hex, categoryId) {
    var cat = DB.get('categories', categoryId);
    var shape = SHAPES[CATEGORY_SHAPE[cat && cat.slug]] || SHAPES.shirt;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1100" width="900" height="1100">' +
      '<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8F3EA"/><stop offset="1" stop-color="#EEE4D3"/></linearGradient>' +
      '<linearGradient id="f" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="' + hex + '"/><stop offset="1" stop-color="#3a332a"/></linearGradient></defs>' +
      '<rect width="900" height="1100" fill="url(#b)"/>' +
      '<ellipse cx="450" cy="880" rx="250" ry="38" fill="#3a2e20" opacity="0.16"/>' +
      '<path d="' + shape + '" fill="url(#f)" stroke="rgba(0,0,0,.12)" stroke-width="2"/></svg>';
    return { url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), alt: name, color: 'Default' };
  }

  store.generatedImage = generatedImage;
  V.store = store;
})(window.VELORA);
