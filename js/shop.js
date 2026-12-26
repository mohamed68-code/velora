/* Shop / catalog page */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;
  var state = { q: '', category: '', tag: '', sort: 'featured', page: 1, size: '', color: '', minPrice: '', maxPrice: '', inStock: false };

  function readUrl() {
    var p = new URLSearchParams(location.search);
    state.q = p.get('q') || '';
    state.category = p.get('category') || '';
    state.tag = p.get('tag') || '';
    state.sort = p.get('sort') || 'featured';
    state.page = Number(p.get('page') || 1);
    state.size = p.get('size') || '';
    state.color = p.get('color') || '';
    state.minPrice = p.get('min') || '';
    state.maxPrice = p.get('max') || '';
    state.inStock = p.get('stock') === '1';
  }

  function writeUrl() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category) p.set('category', state.category);
    if (state.tag) p.set('tag', state.tag);
    if (state.sort && state.sort !== 'featured') p.set('sort', state.sort);
    if (state.page > 1) p.set('page', state.page);
    if (state.size) p.set('size', state.size);
    if (state.color) p.set('color', state.color);
    if (state.minPrice) p.set('min', state.minPrice);
    if (state.maxPrice) p.set('max', state.maxPrice);
    if (state.inStock) p.set('stock', '1');
    var qs = p.toString();
    history.replaceState(null, '', 'shop.html' + (qs ? '?' + qs : ''));
  }

  function heading(result) {
    var cats = store.categories();
    var cat = cats.filter(function (c) { return c.slug === state.category; })[0];
    var title = 'Shop all pieces';
    var eyebrow = 'The collection';
    var sub = result.total + ' piece' + (result.total === 1 ? '' : 's') + ' ready to ship.';
    if (state.q) { title = 'Search: “' + state.q + '”'; eyebrow = 'Search'; sub = result.total + ' result' + (result.total === 1 ? '' : 's'); }
    else if (state.tag === 'sale') { title = 'The sale'; eyebrow = 'Reduced'; sub = 'Last sizes and end-of-run pieces, while they last.'; }
    else if (state.tag === 'new') { title = 'New in'; eyebrow = 'Just arrived'; }
    else if (state.tag === 'bestseller') { title = 'Best sellers'; eyebrow = 'Most wanted'; }
    else if (state.tag === 'featured') { title = 'The edit'; eyebrow = 'Featured'; }
    else if (cat) { title = cat.name; eyebrow = 'Category'; sub = cat.description || sub; }
    document.getElementById('shop-title').textContent = title;
    document.getElementById('shop-eyebrow').textContent = eyebrow;
    document.getElementById('shop-subtitle').textContent = sub;
    document.title = title + ' · VELORA';
  }

  function renderFilters(result) {
    var cats = store.categories();
    document.getElementById('filter-categories').innerHTML =
      '<label><input type="radio" name="cat" value=""' + (!state.category ? ' checked' : '') + '> All pieces</label>' +
      cats.map(function (c) {
        return '<label><input type="radio" name="cat" value="' + c.slug + '"' + (state.category === c.slug ? ' checked' : '') + '> ' +
          ui.esc(c.name) + ' <span class="muted">(' + c.productCount + ')</span></label>';
      }).join('');
    ui.qsa('input[name=cat]').forEach(function (input) {
      input.addEventListener('change', function () { state.category = input.value; state.page = 1; render(); });
    });

    var sizes = ['XS', 'S', 'M', 'L', 'XL', '39', '40', '41', '42', '43', '44', 'One Size'];
    document.getElementById('filter-sizes').innerHTML = sizes.map(function (s) {
      return '<button class="chip' + (state.size === s ? ' on' : '') + '" data-size="' + s + '">' + s + '</button>';
    }).join('');
    ui.qsa('[data-size]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.size = state.size === b.getAttribute('data-size') ? '' : b.getAttribute('data-size');
        state.page = 1; render();
      });
    });

    document.getElementById('filter-colors').innerHTML = result.facets.colors.map(function (c) {
      return '<button class="color-chip' + (state.color === c.name ? ' on' : '') + '" data-color="' + ui.esc(c.name) +
        '" style="background:' + c.hex + '" title="' + ui.esc(c.name) + ' (' + c.n + ')"></button>';
    }).join('');
    ui.qsa('[data-color]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.color = state.color === b.getAttribute('data-color') ? '' : b.getAttribute('data-color');
        state.page = 1; render();
      });
    });

    document.getElementById('filter-min').value = state.minPrice;
    document.getElementById('filter-max').value = state.maxPrice;
    document.getElementById('filter-stock').checked = state.inStock;
  }

  function renderActive(result) {
    var chips = [];
    if (state.q) chips.push(['q', 'Search: ' + state.q]);
    if (state.category) {
      var c = store.categories().filter(function (x) { return x.slug === state.category; })[0];
      if (c) chips.push(['category', c.name]);
    }
    if (state.tag) chips.push(['tag', state.tag]);
    if (state.size) chips.push(['size', 'Size ' + state.size]);
    if (state.color) chips.push(['color', state.color]);
    if (state.minPrice || state.maxPrice) chips.push(['price', 'Price ' + (state.minPrice || 0) + '-' + (state.maxPrice || 'any') + ' EGP']);
    if (state.inStock) chips.push(['stock', 'In stock']);
    var host = document.getElementById('active-filters');
    if (!chips.length) { host.innerHTML = ''; return; }
    host.innerHTML = chips.map(function (c) {
      return '<span class="filter-pill">' + ui.esc(c[1]) + '<button data-clear="' + c[0] + '">×</button></span>';
    }).join('') + '<button class="btn-link" id="clear-inline">Clear all</button>';
    ui.qsa('[data-clear]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-clear');
        if (k === 'price') { state.minPrice = ''; state.maxPrice = ''; }
        else if (k === 'stock') state.inStock = false;
        else state[k] = '';
        state.page = 1; render();
      });
    });
    document.getElementById('clear-inline').addEventListener('click', clearAll);
  }

  function clearAll() {
    state.q = ''; state.category = ''; state.tag = ''; state.size = ''; state.color = '';
    state.minPrice = ''; state.maxPrice = ''; state.inStock = false; state.page = 1;
    document.getElementById('shop-search').value = '';
    render();
  }

  function renderPagination(result) {
    var host = document.getElementById('pagination');
    if (result.totalPages <= 1) { host.innerHTML = ''; return; }
    var out = ['<button data-page="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + '>←</button>'];
    for (var i = 1; i <= result.totalPages; i++) {
      out.push('<button data-page="' + i + '"' + (i === state.page ? ' class="on"' : '') + '>' + i + '</button>');
    }
    out.push('<button data-page="' + (state.page + 1) + '"' + (state.page === result.totalPages ? ' disabled' : '') + '>→</button>');
    host.innerHTML = out.join('');
    ui.qsa('[data-page]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var p = Number(b.getAttribute('data-page'));
        if (p < 1 || p > result.totalPages) return;
        state.page = p; render(); window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  function render() {
    writeUrl();
    var result = store.listProducts({
      q: state.q, category: state.category, tag: state.tag, sort: state.sort, page: state.page,
      size: state.size, color: state.color,
      minPrice: state.minPrice === '' ? null : Number(state.minPrice),
      maxPrice: state.maxPrice === '' ? null : Number(state.maxPrice),
      inStock: state.inStock, perPage: 9
    });
    heading(result);
    renderFilters(result);
    renderActive(result);
    document.getElementById('result-count').textContent = result.total + ' piece' + (result.total === 1 ? '' : 's');
    var grid = document.getElementById('product-grid');
    var empty = document.getElementById('empty-slot');
    if (!result.products.length) {
      grid.innerHTML = '';
      empty.innerHTML = '<div class="empty-state"><h3>Nothing matches those filters</h3>' +
        '<p class="muted">Try removing a filter, or search for something else.</p>' +
        '<button class="btn btn-ghost" onclick="location.href=\'shop.html\'">Reset the shop</button></div>';
    } else {
      empty.innerHTML = '';
      grid.innerHTML = result.products.map(ui.productCard).join('');
      ui.bindProductCards(grid);
    }
    renderPagination(result);
    document.getElementById('sort-select').value = state.sort;
  }

  ui.boot({
    active: 'shop.html',
    onReady: function () {
      readUrl();
      document.getElementById('shop-search').value = state.q;
      document.getElementById('shop-search').addEventListener('input', function (e) {
        state.q = e.target.value.trim(); state.page = 1;
        clearTimeout(window.__searchTimer);
        window.__searchTimer = setTimeout(render, 220);
      });
      document.getElementById('sort-select').addEventListener('change', function (e) {
        state.sort = e.target.value; state.page = 1; render();
      });
      document.getElementById('apply-price').addEventListener('click', function () {
        state.minPrice = document.getElementById('filter-min').value;
        state.maxPrice = document.getElementById('filter-max').value;
        state.page = 1; render();
      });
      document.getElementById('filter-stock').addEventListener('change', function (e) {
        state.inStock = e.target.checked; state.page = 1; render();
      });
      document.getElementById('clear-filters').addEventListener('click', clearAll);
      var toggle = document.getElementById('toggle-filters');
      if (window.matchMedia('(max-width: 1080px)').matches) {
        toggle.style.display = 'inline-flex';
        toggle.addEventListener('click', function () { document.getElementById('filters').classList.toggle('open'); });
      }
      render();
    }
  });
})();
