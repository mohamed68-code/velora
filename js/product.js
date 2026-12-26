/* Product detail page */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;
  var product = null;
  var selected = { color: null, size: null, qty: 1 };

  function variantFor(color, size) {
    return product.variants.filter(function (v) { return v.color === color && v.size === size; })[0] || null;
  }

  function priceHtml() {
    if (product.flashDiscount) {
      return '<span class="price now">' + ui.money(product.priceCents) + '</span>' +
        '<span class="price was">' + ui.money(product.basePrice) + '</span>' +
        '<span class="badge flash" style="position:static">Flash -' + product.flashDiscount + '%</span>';
    }
    if (product.compareAt) {
      return '<span class="price now">' + ui.money(product.priceCents) + '</span>' +
        '<span class="price was">' + ui.money(product.compareAt) + '</span>' +
        '<span class="muted" style="font-size:.8rem">Save ' + ui.money(product.compareAt - product.priceCents) + '</span>';
    }
    return '<span class="price">' + ui.money(product.priceCents) + '</span>';
  }

  function galleryHtml() {
    var images = product.images.slice(0, 3);
    return '<div class="gallery">' + images.map(function (img, i) {
      return '<img src="' + ui.esc(img.url) + '" alt="' + ui.esc(img.alt || product.name) + '"' + (i === 0 ? '' : ' loading="lazy"') + '>';
    }).join('') + '</div>';
  }

  function sizesHtml() {
    return product.sizes.map(function (size) {
      var v = variantFor(selected.color, size);
      var out = !v || v.stock <= 0;
      return '<button class="size-btn' + (selected.size === size ? ' on' : '') + '" data-size="' + ui.esc(size) + '"' +
        (out ? ' disabled title="Sold out"' : '') + '>' + ui.esc(size) + '</button>';
    }).join('');
  }

  function colorsHtml() {
    return product.colors.map(function (c) {
      var stock = product.variants.filter(function (v) { return v.color === c.name; })
        .reduce(function (s, v) { return s + v.stock; }, 0);
      return '<button class="color-chip' + (selected.color === c.name ? ' on' : '') + '" data-color="' + ui.esc(c.name) + '"' +
        ' style="background:' + c.hex + ';opacity:' + (stock ? 1 : 0.35) + '" title="' + ui.esc(c.name) + '"></button>';
    }).join('');
  }

  function render() {
    var v = variantFor(selected.color, selected.size);
    var stock = v ? v.stock : 0;
    var root = document.getElementById('pdp-root');
    root.innerHTML =
      '<nav class="muted" style="padding:22px 0;font-size:.78rem;letter-spacing:.08em">' +
      '<a href="index.html">Home</a> / <a href="shop.html?category=' + product.category.slug + '">' + ui.esc(product.category.name) + '</a> / ' +
      '<span style="color:#14130F">' + ui.esc(product.name) + '</span></nav>' +
      '<div class="pdp">' + galleryHtml() +
      '<div class="pdp-info">' +
      '<span class="eyebrow">' + ui.esc(product.category.name) + (product.badge ? ' · ' + ui.esc(product.badge) : '') + '</span>' +
      '<h1>' + ui.esc(product.name) + '</h1>' +
      '<div class="rating">' + ui.stars(product.rating) + ' <span>' + product.rating.toFixed(1) + ' · ' + product.reviews + ' reviews</span></div>' +
      '<div class="pdp-price">' + priceHtml() + '</div>' +
      '<p class="pdp-desc">' + ui.esc(product.description) + '</p>' +
      '<div class="option-block"><div class="label-row"><b>Colour</b><span>' + ui.esc(selected.color) + '</span></div>' +
      '<div class="color-chips">' + colorsHtml() + '</div></div>' +
      '<div class="option-block"><div class="label-row"><b>Size</b><span>' +
      (stock > 0 ? (stock <= 3 ? 'Only ' + stock + ' left' : 'In stock') : 'Sold out') + '</span></div>' +
      '<div class="size-chips">' + sizesHtml() + '</div></div>' +
      '<div class="buy-row"><div class="qty-stepper"><button id="qty-dec">−</button>' +
      '<input id="qty" value="' + selected.qty + '" readonly><button id="qty-inc">+</button></div>' +
      '<button class="btn btn-clay" id="add-to-cart"' + (stock <= 0 ? ' disabled' : '') + '>' +
      (stock <= 0 ? 'Sold out' : 'Add to bag · ' + ui.money(product.priceCents * selected.qty)) + '</button>' +
      '<button class="btn btn-ghost" id="save-btn" title="Save for later" style="flex:0 0 54px">' + ui.icons.heart + '</button></div>' +
      '<div class="pdp-meta">' +
      '<div>' + ui.icons.truck + '<span>Free standard delivery over 1,500 EGP · Express in 1-2 days</span></div>' +
      '<div>' + ui.icons.refresh + '<span>30-day returns, prepaid label included</span></div>' +
      '<div>' + ui.icons.shield + '<span>Demo checkout: no card is charged, no card number is stored</span></div>' +
      '</div>' +
      '<div class="accordion">' +
      '<details open><summary>Details &amp; materials <span>+</span></summary><ul>' +
      (product.details || []).map(function (d) { return '<li>' + ui.esc(d) + '</li>'; }).join('') + '</ul></details>' +
      '<details><summary>Size &amp; fit <span>+</span></summary><ul><li>' + ui.esc(product.tagline) + '</li>' +
      '<li>Model is 176 cm and wears a size S.</li><li>Between sizes? Size up for outerwear, down for knitwear.</li></ul></details>' +
      '<details><summary>Delivery &amp; returns <span>+</span></summary><ul>' +
      '<li>Standard: 3-5 business days, 60 EGP (free over 1,500 EGP).</li>' +
      '<li>Express: 1-2 business days, 120 EGP.</li>' +
      '<li>Store pickup at the Cairo flagship, ready in 2 hours.</li></ul></details>' +
      '</div></div></div>';

    ui.qsa('[data-color]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        selected.color = b.getAttribute('data-color');
        var current = variantFor(selected.color, selected.size);
        if (!current || current.stock <= 0) {
          var alt = product.sizes.filter(function (s) {
            var v2 = variantFor(selected.color, s);
            return v2 && v2.stock > 0;
          })[0];
          if (alt) selected.size = alt;
        }
        render();
      });
    });
    ui.qsa('[data-size]', root).forEach(function (b) {
      b.addEventListener('click', function () { selected.size = b.getAttribute('data-size'); render(); });
    });
    document.getElementById('qty-dec').addEventListener('click', function () {
      selected.qty = Math.max(1, selected.qty - 1); render();
    });
    document.getElementById('qty-inc').addEventListener('click', function () {
      selected.qty = Math.min(stock || 1, selected.qty + 1); render();
    });
    document.getElementById('add-to-cart').addEventListener('click', function () {
      var vv = variantFor(selected.color, selected.size);
      if (!vv) return ui.toast('Choose a colour and size first.', 'error');
      ui.addToCart(vv.id, selected.qty);
    });
    var save = document.getElementById('save-btn');
    if (store.user && store.inWishlist(product.id)) save.classList.add('on');
    save.addEventListener('click', async function () {
      if (!store.user) {
        ui.toast('Sign in to save pieces to your wishlist.');
        setTimeout(function () { location.href = 'login.html'; }, 900);
        return;
      }
      var on = await store.toggleWishlist(product.id);
      save.classList.toggle('on', on);
      ui.toast(on ? 'Saved to your wishlist' : 'Removed from your wishlist');
    });
  }

  ui.boot({
    active: 'shop.html',
    onReady: function () {
      var slug = ui.param('slug');
      product = slug ? store.productBySlug(slug) : null;
      if (!product) {
        document.getElementById('pdp-root').innerHTML = '<div class="empty-state" style="margin:60px 0">' +
          '<h3>We could not find that piece</h3><p class="muted">It may have sold out or been renamed.</p>' +
          '<a class="btn btn-ghost" href="shop.html">Back to the shop</a></div>';
        return;
      }
      document.title = product.name + ' · VELORA';
      var inStockColor = product.colors.filter(function (c) {
        return product.variants.some(function (v) { return v.color === c.name && v.stock > 0; });
      })[0];
      selected.color = (inStockColor || product.colors[0]).name;
      var inStockSizes = product.sizes.filter(function (s) {
        var v = variantFor(selected.color, s);
        return v && v.stock > 0;
      });
      selected.size = (inStockSizes.indexOf('M') !== -1 ? 'M' : inStockSizes[0]) || product.sizes[0];
      render();

      var related = store.related(product, 4);
      if (related.length) {
        document.getElementById('related-section').hidden = false;
        document.getElementById('related-grid').innerHTML = related.map(ui.productCard).join('');
        ui.bindProductCards(document.getElementById('related-grid'));
      }
    }
  });
})();
