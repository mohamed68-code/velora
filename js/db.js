/* ==========================================================================
   VELORA - data layer
   IndexedDB is the primary store. If a browser refuses IndexedDB (some setups
   block it for file:// pages) the same API falls back to localStorage, and
   then to memory, so the app always opens. Everything is classic script:
   no modules, no build step, no server.
   ========================================================================== */
window.VELORA = window.VELORA || {};
(function (V) {
  'use strict';

  var DB_NAME = 'velora-db';
  var DB_VERSION = 1;
  var STORES = ['meta', 'categories', 'products', 'variants', 'customers', 'addresses',
    'carts', 'cartItems', 'orders', 'orderItems', 'orderEvents', 'coupons',
    'promotions', 'wishlist', 'sessions'];

  var DB = {
    mode: 'memory',       // 'idb' | 'local' | 'memory'
    ready: false,
    cache: {},
    _idb: null,
    _lsPrefix: 'velora:db:'
  };

  /* ---------------- IndexedDB plumbing ---------------- */
  function openIdb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('no indexedDB'));
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return reject(e); }
      var settled = false;
      req.onupgradeneeded = function () {
        var db = req.result;
        STORES.forEach(function (name) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        });
      };
      req.onsuccess = function () { settled = true; resolve(req.result); };
      req.onerror = function () { settled = true; reject(req.error || new Error('idb open failed')); };
      req.onblocked = function () { settled = true; reject(new Error('idb blocked')); };
      setTimeout(function () { if (!settled) reject(new Error('idb timeout')); }, 4000);
    });
  }

  function idbReadAll(db, name) {
    return new Promise(function (resolve, reject) {
      try {
        var tx = db.transaction(name, 'readonly');
        var req = tx.objectStore(name).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      } catch (e) { reject(e); }
    });
  }

  function idbWrite(db, name, op, record) {
    return new Promise(function (resolve, reject) {
      try {
        var tx = db.transaction(name, 'readwrite');
        var store = tx.objectStore(name);
        if (op === 'put') store.put(record);
        else if (op === 'delete') store.delete(record);
        else if (op === 'clear') store.clear();
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error || new Error('write aborted')); };
      } catch (e) { reject(e); }
    });
  }

  /* ---------------- localStorage fallback ---------------- */
  function lsAvailable() {
    try {
      var k = '__velora_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }
  function lsRead(name) {
    try {
      var raw = localStorage.getItem(DB._lsPrefix + name);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function lsWrite(name, rows) {
    try { localStorage.setItem(DB._lsPrefix + name, JSON.stringify(rows)); return true; }
    catch (e) { console.warn('localStorage write failed', e); return false; }
  }

  /* ---------------- public API ---------------- */
  DB.init = async function () {
    STORES.forEach(function (s) { DB.cache[s] = []; });
    try {
      DB._idb = await openIdb();
      DB.mode = 'idb';
      for (var i = 0; i < STORES.length; i++) {
        DB.cache[STORES[i]] = await idbReadAll(DB._idb, STORES[i]);
      }
    } catch (err) {
      console.warn('IndexedDB unavailable, falling back:', err && err.message);
      if (lsAvailable()) {
        DB.mode = 'local';
        STORES.forEach(function (s) { DB.cache[s] = lsRead(s); });
      } else {
        DB.mode = 'memory';
      }
    }
    DB.ready = true;
    return DB.mode;
  };

  DB.all = function (name) { return (DB.cache[name] || []).slice(); };

  DB.find = function (name, predicate) {
    var rows = DB.cache[name] || [];
    for (var i = 0; i < rows.length; i++) if (predicate(rows[i])) return rows[i];
    return null;
  };

  DB.filter = function (name, predicate) {
    return (DB.cache[name] || []).filter(predicate);
  };

  DB.get = function (name, id) {
    var rows = DB.cache[name] || [];
    for (var i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i];
    return null;
  };

  DB.nextId = function (name) {
    var rows = DB.cache[name] || [];
    var max = 0;
    for (var i = 0; i < rows.length; i++) if (rows[i].id > max) max = rows[i].id;
    return max + 1;
  };

  DB.insert = async function (name, record) {
    if (record.id == null) record.id = DB.nextId(name);
    DB.cache[name] = (DB.cache[name] || []).concat([record]);
    await DB._persist(name);
    return record;
  };

  DB.update = async function (name, id, patch) {
    var rows = DB.cache[name] || [];
    var next = rows.map(function (r) { return r.id === id ? Object.assign({}, r, patch) : r; });
    DB.cache[name] = next;
    await DB._persist(name);
    var out = null;
    next.forEach(function (r) { if (r.id === id) out = r; });
    return out;
  };

  DB.remove = async function (name, id) {
    DB.cache[name] = (DB.cache[name] || []).filter(function (r) { return r.id !== id; });
    await DB._persist(name, id, 'delete');
  };

  DB.replaceAll = async function (name, rows) {
    DB.cache[name] = rows.slice();
    if (DB.mode === 'idb') {
      await idbWrite(DB._idb, name, 'clear');
      for (var i = 0; i < rows.length; i++) await idbWrite(DB._idb, name, 'put', rows[i]);
    } else if (DB.mode === 'local') {
      lsWrite(name, rows);
    }
  };

  DB._persist = async function (name, id, op) {
    var rows = DB.cache[name] || [];
    if (DB.mode === 'idb') {
      if (op === 'delete') return idbWrite(DB._idb, name, 'delete', id);
      var last = rows[rows.length - 1];
      if (last) return idbWrite(DB._idb, name, 'put', last);
      return true;
    }
    if (DB.mode === 'local') lsWrite(name, rows);
    return true;
  };

  DB.reset = async function () {
    STORES.forEach(function (s) { DB.cache[s] = []; });
    if (DB.mode === 'idb') {
      for (var i = 0; i < STORES.length; i++) await idbWrite(DB._idb, STORES[i], 'clear');
    } else if (DB.mode === 'local') {
      STORES.forEach(function (s) { lsWrite(s, []); });
      try { localStorage.removeItem('velora:session'); } catch (e) {}
    }
  };

  /* ---------------- crypto ---------------- */
  var B64 = {
    enc: function (bytes) {
      var s = '';
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s);
    },
    dec: function (str) {
      var raw = atob(str);
      var out = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    }
  };

  function toHex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += ('0' + bytes[i].toString(16)).slice(-2);
    return s;
  }

  /* Pure-JS SHA-256: used only if the browser hides SubtleCrypto. */
  function sha256Hex(ascii) {
    function ror(x, n) { return (x >>> n) | (x << (32 - n)); }
    var K = [1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298];
    var H = [1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225];
    var bytes = [];
    for (var i = 0; i < ascii.length; i++) bytes.push(ascii.charCodeAt(i) & 255);
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var b = 7; b >= 0; b--) bytes.push((bitLen / Math.pow(2, b * 8)) & 255);
    var w = new Array(64);
    for (var off = 0; off < bytes.length; off += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
      }
      for (var t2 = 16; t2 < 64; t2++) {
        var s0 = ror(w[t2 - 15], 7) ^ ror(w[t2 - 15], 18) ^ (w[t2 - 15] >>> 3);
        var s1 = ror(w[t2 - 2], 17) ^ ror(w[t2 - 2], 19) ^ (w[t2 - 2] >>> 10);
        w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) | 0;
      }
      var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t3 = 0; t3 < 64; t3++) {
        var S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[t3] + w[t3]) | 0;
        var S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
        var maj = (a & bb) ^ (a & c) ^ (bb & c);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = bb; bb = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  function randomHex(bytes) {
    var arr = new Uint8Array(bytes);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (var i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
    return toHex(arr);
  }

  V.crypto = {
    randomHex: randomHex,
    /* PBKDF2-SHA256 (120k rounds) when SubtleCrypto is available, otherwise an
       iterated SHA-256. The plaintext password is never stored. */
    hashPassword: async function (password, saltHex) {
      var salt = saltHex || randomHex(16);
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        try {
          var enc = new TextEncoder();
          var key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
          var bits = await crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: V.crypto._hexToBytes(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
          return { algo: 'pbkdf2-sha256', iterations: 120000, salt: salt, hash: toHex(new Uint8Array(bits)) };
        } catch (e) { /* fall through */ }
      }
      var digest = salt + ':' + password;
      for (var i = 0; i < 8000; i++) digest = sha256Hex(digest + ':' + i);
      return { algo: 'sha256-iterated', iterations: 8000, salt: salt, hash: digest };
    },
    verifyPassword: async function (password, record) {
      var out = await V.crypto.hashPassword(password, record.salt);
      return out.hash === record.hash;
    },
    _hexToBytes: function (hex) {
      var out = new Uint8Array(hex.length / 2);
      for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
      return out;
    },
    b64: B64
  };

  V.DB = DB;
})(window.VELORA);
