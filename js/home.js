/* Home page */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;

  function categoryTile(cat, product) {
    return '<a class="cat-tile" href="shop.html?category=' + cat.slug + '">' +
      '<img src="' + ui.esc(product ? product.image : '') + '" alt="' + ui.esc(cat.name) + '">' +
      '<div class="label"><span>' + cat.productCount + ' pieces</span><h3>' + ui.esc(cat.name) + '</h3></div></a>';
  }

  function startCountdown(isoEnd) {
    var end = new Date(isoEnd).getTime();
    function tick() {
      var left = Math.max(0, end - Date.now());
      var h = Math.floor(left / 3600000);
      var m = Math.floor(left % 3600000 / 60000);
      var s = Math.floor(left % 60000 / 1000);
      document.getElementById('cd-h').textContent = String(h).padStart(2, '0');
      document.getElementById('cd-m').textContent = String(m).padStart(2, '0');
      document.getElementById('cd-s').textContent = String(s).padStart(2, '0');
    }
    tick();
    setInterval(tick, 1000);
  }

  ui.boot({
    active: 'index.html',
    onReady: async function () {
      var promo = store.promotions();

      /* flash sale */
      if (promo.flashes.length) {
        var section = document.getElementById('flash-section');
        section.hidden = false;
        document.getElementById('flash-title').textContent = promo.flashes[0].promoTitle || 'Flash sale';
        document.getElementById('flash-subtitle').textContent = 'One day only. Prices drop automatically at checkout while the clock runs.';
        document.getElementById('flash-products').innerHTML = promo.flashes.slice(0, 3).map(function (p) {
          return '<a class="mini-card" href="product.html?slug=' + encodeURIComponent(p.slug) + '">' +
            '<img src="' + ui.esc(p.image) + '" alt="' + ui.esc(p.name) + '">' +
            '<div class="body"><h4>' + ui.esc(p.name) + '</h4>' +
            '<div class="row" style="gap:8px"><span class="price">' + ui.money(p.priceCents) + '</span>' +
            '<span class="price was" style="color:#B9B2A2">' + ui.money(p.basePrice) + '</span></div></div></a>';
        }).join('');
        var soonest = promo.flashes.map(function (f) { return f.endsAt; }).sort()[0];
        startCountdown(soonest);
      }

      /* categories */
      var cats = store.categories();
      document.getElementById('cat-grid').innerHTML = cats.slice(0, 4).map(function (cat) {
        var p = store.listProducts({ category: cat.slug, perPage: 1 }).products[0];
        return categoryTile(cat, p);
      }).join('');

      /* product grids */
      var featured = store.featured(4);
      var best = store.bestsellers(4);
      var newest = store.newArrivals(2);
      document.getElementById('featured-grid').innerHTML = featured.map(ui.productCard).join('');
      document.getElementById('bestseller-grid').innerHTML = best.map(ui.productCard).join('');
      document.getElementById('new-grid').innerHTML = newest.map(ui.productCard).join('');
      ui.bindProductCards(document);

      /* banners */
      document.getElementById('promo-banners').innerHTML = promo.banners.map(function (b, i) {
        return '<a class="card" href="' + ui.esc(b.href || 'shop.html') + '" style="padding:38px;background:' +
          (i === 0 ? 'linear-gradient(135deg,#EFE2CD,#DFC9A6)' : 'linear-gradient(135deg,#DDE5DA,#C3D1C0)') + '">' +
          '<span class="eyebrow">' + (i === 0 ? 'Seasonal edit' : 'Gifting') + '</span>' +
          '<h2 style="margin:10px 0 8px">' + ui.esc(b.title) + '</h2>' +
          '<p class="muted" style="max-width:34ch">' + ui.esc(b.subtitle || '') + '</p>' +
          '<span class="section-link">' + ui.esc(b.ctaLabel || 'Shop') + '</span></a>';
      }).join('');
    }
  });
})();
