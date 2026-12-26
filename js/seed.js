/* ==========================================================================
   VELORA - demo seed
   Runs once on first open (or after "Reset demo data"). Everything the shop
   needs to look and behave like a live store: catalog, stock, accounts,
   coupons, promotions and two past orders.
   ========================================================================== */
window.VELORA = window.VELORA || {};
(function (V) {
  'use strict';
  var DB = V.DB;
  var DAY = 86400000;
  function iso(ms) { return new Date(ms).toISOString(); }
  function slugify(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  function stockFor(sku) {
    var h = hash(sku), r = h % 100;
    if (r < 6) return 0;
    if (r < 22) return 1 + (h % 3);
    return 3 + (h % 17);
  }

  V.seed = {
    isSeeded: function () {
      return !!DB.find('meta', function (m) { return m.id === 'meta'; });
    },

    run: async function () {
      var data = window.VELORA_DATA;
      var now = Date.now();
      var colors = data.COLORS;

      var catIdBySlug = {};
      for (var i = 0; i < data.CATEGORIES.length; i++) {
        var c = data.CATEGORIES[i];
        var cat = await DB.insert('categories', { slug: c.slug, name: c.name, description: c.description, position: i });
        catIdBySlug[c.slug] = cat.id;
      }

      var productIdBySlug = {};
      for (var p = 0; p < data.PRODUCTS.length; p++) {
        var src = data.PRODUCTS[p];
        var images = [];
        src.colors.forEach(function (cName, idx) {
          var col = colors[cName];
          var base = src.slug + '-' + slugify(col.name);
          images.push({ url: 'img/' + base + '.svg', alt: src.name + ' in ' + col.name, color: col.name });
          if (idx === 0) images.push({ url: 'img/' + base + '-alt.svg', alt: src.name + ' in ' + col.name + ', detail', color: col.name });
        });
        var product = await DB.insert('products', {
          slug: src.slug, name: src.name, tagline: src.tagline, description: src.description,
          details: src.details, categoryId: catIdBySlug[src.category],
          price: src.price, compareAt: src.compare || null, badge: src.badge || null,
          featured: src.featured ? 1 : 0, bestseller: src.bestseller ? 1 : 0, active: 1,
          rating: src.rating, reviews: src.reviews,
          colors: src.colors.map(function (n) { return { name: colors[n].name, hex: colors[n].hex }; }),
          sizes: src.sizes, images: images, createdAt: iso(now - (28 - p) * DAY)
        });
        productIdBySlug[src.slug] = product.id;
        for (var s = 0; s < src.sizes.length; s++) {
          for (var ci = 0; ci < src.colors.length; ci++) {
            var col = colors[src.colors[ci]];
            var sku = ('VLR-' + src.slug.slice(0, 6).toUpperCase() + '-' + slugify(col.name).slice(0, 3).toUpperCase() + '-' + src.sizes[s]).replace(/\s+/g, '');
            await DB.insert('variants', {
              productId: product.id, size: src.sizes[s], color: col.name, colorHex: col.hex,
              sku: sku, stock: stockFor(sku), active: 1
            });
          }
        }
      }

      for (var k = 0; k < data.COUPONS.length; k++) {
        var cp = data.COUPONS[k];
        await DB.insert('coupons', {
          code: cp.code, description: cp.description, type: cp.type, value: cp.value,
          minSubtotal: cp.min, maxUses: cp.max_uses, usedCount: 0,
          startsAt: iso(now - DAY), expiresAt: iso(now + 60 * DAY), active: 1
        });
      }

      var promos = [
        { title: 'Winter Atelier', subtitle: 'Up to 30% off coats, knitwear and leather - while the season lasts.', kind: 'banner', ctaLabel: 'Shop the edit', href: 'shop.html?tag=sale', endsAt: iso(now + 25 * DAY) },
        { title: 'The Gift Edit', subtitle: 'Small leather goods and silk under 1,000 EGP, wrapped and ready.', kind: 'banner', ctaLabel: 'See the edit', href: 'shop.html?category=accessories', endsAt: iso(now + 20 * DAY) },
        { title: 'Flash: 24 hours on the Oasis Puffer', subtitle: 'Recycled down, matte shell. One day only.', kind: 'flash', productId: productIdBySlug['oasis-puffer'], discountPercent: 15, ctaLabel: 'Shop the flash', endsAt: iso(now + 1 * DAY) },
        { title: 'Flash: Court sneaker', subtitle: 'Full-grain leather, gum sole. 48 hours.', kind: 'flash', productId: productIdBySlug['court-minimal-sneaker'], discountPercent: 20, ctaLabel: 'Shop the flash', endsAt: iso(now + 2 * DAY) },
        { title: 'Flash: Linen cap', subtitle: 'End of season on the last of the linen.', kind: 'flash', productId: productIdBySlug['linen-cap'], discountPercent: 25, ctaLabel: 'Shop the flash', endsAt: iso(now + 1 * DAY) },
        { title: 'Free shipping over 1,500 EGP', subtitle: 'On every standard delivery inside Egypt.', kind: 'offer', endsAt: iso(now + 90 * DAY) }
      ];
      for (var pr = 0; pr < promos.length; pr++) {
        await DB.insert('promotions', Object.assign({ startsAt: iso(now - DAY), active: 1 }, promos[pr]));
      }

      var adminPw = await V.crypto.hashPassword('VeloraAdmin!2026');
      var demoPw = await V.crypto.hashPassword('Demo1234!');
      var admin = await DB.insert('customers', {
        name: 'Velora Studio', email: 'admin@velora.shop', password: adminPw,
        phone: '+20 100 000 0000', role: 'admin', createdAt: iso(now - 60 * DAY)
      });
      var demo = await DB.insert('customers', {
        name: 'Mohamed Esam', email: 'demo@velora.shop', password: demoPw,
        phone: '+20 155 431 7640', role: 'customer', createdAt: iso(now - 40 * DAY)
      });

      await DB.insert('addresses', {
        customerId: demo.id, label: 'Home', fullName: 'Mohamed Esam', phone: '+20 155 431 7640',
        street: '12 El Horreya Street, Apt 4', city: 'Arish', governorate: 'North Sinai',
        postalCode: '45511', country: 'Egypt', isDefault: 1
      });
      await DB.insert('addresses', {
        customerId: demo.id, label: 'Work', fullName: 'Mohamed Esam', phone: '+20 155 431 7640',
        street: '7 Ahmed Orabi Street, 3rd floor', city: 'Cairo', governorate: 'Cairo',
        postalCode: '11511', country: 'Egypt', isDefault: 0
      });

      await DB.insert('wishlist', { customerId: demo.id, productId: productIdBySlug['atelier-wool-coat'], createdAt: iso(now - 10 * DAY) });
      await DB.insert('wishlist', { customerId: demo.id, productId: productIdBySlug['marlow-leather-loafer'], createdAt: iso(now - 6 * DAY) });

      await seedPastOrders(now, demo);
      await DB.insert('meta', { id: 'meta', seededAt: iso(now), version: 1, mode: DB.mode, adminId: admin.id, demoId: demo.id });
      return true;
    }
  };

  async function seedPastOrders(now, demo) {
    var DBx = DB;
    async function pastOrder(number, items, status, daysAgo, delivery, payment) {
      var subtotal = items.reduce(function (s, it) { return s + it.unit * it.qty; }, 0);
      var shipping = delivery === 'express' ? 12000 : 0;
      var created = iso(now - daysAgo * DAY);
      var order = await DBx.insert('orders', {
        number: number, customerId: demo.id, email: 'demo@velora.shop',
        subtotal: subtotal, discount: 0, shipping: shipping, tax: 0, total: subtotal + shipping,
        couponCode: null, paymentMethod: payment, paymentStatus: 'paid', status: status,
        deliveryMethod: delivery,
        address: { fullName: 'Mohamed Esam', phone: '+20 155 431 7640', street: '12 El Horreya Street, Apt 4', city: 'Arish', governorate: 'North Sinai', postalCode: '45511', country: 'Egypt' },
        notes: null,
        trackingNumber: (status === 'shipped' || status === 'delivered') ? 'VLR-TRK-8C21F0A4' : null,
        carrier: (status === 'shipped' || status === 'delivered') ? 'Aramex' : null,
        createdAt: created, updatedAt: created
      });
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        await DBx.insert('orderItems', {
          orderId: order.id, variantId: null, productSlug: it.slug, productName: it.name, image: it.image,
          size: it.size, color: it.color, sku: it.sku, unitPrice: it.unit, qty: it.qty, lineTotal: it.unit * it.qty
        });
      }
      await DBx.insert('orderEvents', { orderId: order.id, status: 'pending', note: 'Order placed', createdAt: created });
      await DBx.insert('orderEvents', { orderId: order.id, status: 'confirmed', note: 'Payment confirmed (demo mode)', createdAt: iso(now - daysAgo * DAY + 3600e3) });
      if (status !== 'confirmed') await DBx.insert('orderEvents', { orderId: order.id, status: 'processing', note: 'Packed at the Cairo studio', createdAt: iso(now - daysAgo * DAY + 8 * 3600e3) });
      if (status === 'shipped' || status === 'delivered') await DBx.insert('orderEvents', { orderId: order.id, status: 'shipped', note: 'Handed to Aramex - VLR-TRK-8C21F0A4', createdAt: iso(now - daysAgo * DAY + 26 * 3600e3) });
      if (status === 'delivered') await DBx.insert('orderEvents', { orderId: order.id, status: 'delivered', note: 'Delivered to the customer', createdAt: iso(now - (daysAgo - 2) * DAY) });
    }

    await pastOrder('VLR-261212-8KQ2M', [
      { slug: 'ivory-poplin-shirt', name: 'Ivory Poplin Shirt', image: 'img/ivory-poplin-shirt-ivory.svg', size: 'M', color: 'Ivory', sku: 'VLR-IVORYP-IVO-M', unit: 165000, qty: 2 },
      { slug: 'woven-leather-belt', name: 'Woven Leather Belt', image: 'img/woven-leather-belt-camel.svg', size: 'M', color: 'Camel', sku: 'VLR-WOVENL-CAM-M', unit: 89000, qty: 1 }
    ], 'delivered', 14, 'standard', 'card');

    await pastOrder('VLR-261222-4TZ9X', [
      { slug: 'court-minimal-sneaker', name: 'Court Minimal Sneaker', image: 'img/court-minimal-sneaker-ivory.svg', size: '42', color: 'Ivory', sku: 'VLR-COURTM-IVO-42', unit: 289000, qty: 1 }
    ], 'shipped', 4, 'express', 'card');
  }
})(window.VELORA);
