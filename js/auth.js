/* Sign in / sign up */
(function () {
  'use strict';
  var V = window.VELORA, ui = V.ui, store = V.store;

  function nextUrl(fallback) {
    var next = ui.param('next');
    return next ? decodeURIComponent(next) : (fallback || 'account.html');
  }

  function showError(msg) {
    var box = document.getElementById('auth-error');
    box.classList.remove('hide');
    box.textContent = msg;
  }

  function busy(btn, on) {
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.innerHTML = '<span class="spinner"></span>'; }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  }

  ui.boot({
    active: 'index.html',
    onReady: function () {
      if (store.user) { location.href = nextUrl(); return; }
      if (ui.param('admin') === '1') {
        var hint = document.getElementById('demo-hint');
        if (hint) hint.style.borderColor = '#A3563C';
      }
      var loginForm = document.getElementById('login-form');
      if (loginForm) {
        loginForm.addEventListener('submit', async function (e) {
          e.preventDefault();
          var btn = document.getElementById('submit-btn');
          busy(btn, true);
          try {
            await store.login(document.getElementById('email').value, document.getElementById('password').value);
            ui.toast('Welcome back, ' + store.user.name.split(' ')[0], 'success');
            location.href = nextUrl(store.user.role === 'admin' && ui.param('admin') === '1' ? 'admin.html' : 'account.html');
          } catch (err) {
            showError(err.message);
            busy(btn, false);
          }
        });
      }
      var signupForm = document.getElementById('signup-form');
      if (signupForm) {
        signupForm.addEventListener('submit', async function (e) {
          e.preventDefault();
          var btn = document.getElementById('submit-btn');
          busy(btn, true);
          try {
            await store.signup({
              name: document.getElementById('name').value,
              email: document.getElementById('email').value,
              password: document.getElementById('password').value
            });
            ui.toast('Account created', 'success');
            location.href = nextUrl();
          } catch (err) {
            showError(err.message);
            busy(btn, false);
          }
        });
      }
    }
  });
})();
