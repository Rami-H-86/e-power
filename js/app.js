/*
 * E-POWER app: start-up, sign-in, and the two pages
 *   - Generators (customer view): generator units the user can see
 *   - Configuration (owner only): mark units as generators, inspect a unit's sensors and parameters
 */
(function () {
  var CONFIG = window.EPOWER_CONFIG;
  var t = I18N.t;
  var $app = document.getElementById('app');
  var $toast = document.getElementById('toast');
  var query = new URLSearchParams(location.search);

  var api = null;
  var state = {
    mode: null,          // 'wialon' | 'token' | 'demo'
    user: null,
    units: [],
    isOwner: false,
    page: 'customer',    // 'customer' | 'config'
    customerSearch: '',
    configSearch: '',
    configFilter: 'all', // 'all' | 'gen' | 'other'
    saving: {},
    loadingUnits: false,
    live: {},            // unitId -> { sensorId: value }
    view: null,          // null | { type: 'gen' | 'setup', id }
    detailTab: 'overview',
    step: null,          // what the app was doing, shown with errors
    inspectId: null
  };
  var refreshTimer = null;
  var clockTimer = null;

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(html) {
    var d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstChild;
  }
  var ICON = {
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 4 13.5h6.5L9 22l10-12h-6.6L13.5 2z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  var toastTimer = null;
  function toast(message, kind) {
    $toast.textContent = message;
    $toast.className = 'show' + (kind === 'error' ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $toast.className = ''; }, kind === 'error' ? 6000 : 3000);
  }

  function errorMessage(e) {
    switch (e && e.kind) {
      case 'sdk': return t('error.sdk', { url: e.message });
      case 'host': return t('error.host', { host: e.message });
      case 'session': return state.mode === 'wialon' ? t('error.sessionWialon') : t('error.session');
      case 'access': return t('error.access');
      case 'token': return t('error.token');
      case 'network': return t('error.network');
      case 'api': return t('error.generic', { code: e.code });
      default: return t('error.unknown', { reason: (e && e.message) || String(e) });
    }
  }

  // Technical details under an error, to help find the cause.
  function errorDetails(e) {
    if (!e) return '';
    var parts = [];
    if (state.step) parts.push(t('error.detailStep', { step: t('step.' + state.step) }));
    if (e.svc) parts.push(t('error.detailRequest', { svc: e.svc }));
    if (e.code != null && e.code !== '') parts.push(t('error.detailCode', { code: e.code }) + (e.text ? ' (' + e.text + ')' : ''));
    if (e.reason) parts.push(t('error.detailReason', { reason: e.reason }));
    return parts.join('\n');
  }

  function stopTimers() {
    clearInterval(refreshTimer); refreshTimer = null;
    clearInterval(clockTimer); clockTimer = null;
  }

  // ---------- screens: loading, error, login ----------
  function brandBlock() {
    return '<div class="brand"><span class="brand-mark">' + ICON.bolt + '</span>' +
      '<span class="brand-text"><strong>' + esc(CONFIG.APP_NAME) + '</strong><small>' + esc(t('app.tagline')) + '</small></span></div>';
  }

  function showLoading(message) {
    $app.innerHTML = '<main class="center-screen"><div class="loading-block">' + brandBlock() +
      '<p class="loading-text"><span class="spinner" aria-hidden="true"></span>' + esc(message) + '</p></div></main>';
  }

  function showError(e) {
    stopTimers();
    var canSignIn = state.mode === 'token' || (!state.mode && e && (e.kind === 'token'));
    var action = canSignIn
      ? '<button class="btn primary" data-act="signin">' + esc(t('error.signIn')) + '</button>'
      : '<button class="btn primary" data-act="retry">' + esc(t('error.retry')) + '</button>';
    $app.innerHTML = '<main class="center-screen"><section class="panel narrow">' + brandBlock() +
      '<h1 class="screen-title">' + esc(t('error.title')) + '</h1>' +
      '<p class="screen-text">' + esc(errorMessage(e)) + '</p>' +
      (errorDetails(e) ? '<pre class="details">' + esc(errorDetails(e)) + '</pre>' : '') +
      '<div class="actions">' + action + '</div></section></main>';
    var btn = $app.querySelector('[data-act]');
    btn.addEventListener('click', function () {
      if (btn.dataset.act === 'signin') showLogin();
      else location.reload();
    });
    btn.focus();
  }

  function oauthUrl() {
    var redirect = location.origin + location.pathname;
    var p = new URLSearchParams({
      client_id: CONFIG.APP_NAME,
      access_type: String(CONFIG.OAUTH_ACCESS_TYPE),
      activation_time: '0',
      duration: String(CONFIG.OAUTH_DURATION_SECONDS),
      flags: '0x1',
      redirect_uri: redirect
    });
    return CONFIG.OAUTH_URL + '?' + p.toString();
  }

  function showLogin(errorText, errorObj) {
    stopTimers();
    state.mode = null;
    var canOauth = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    $app.innerHTML =
      '<main class="center-screen"><section class="panel narrow">' + brandBlock() +
      '<h1 class="screen-title">' + esc(t('login.title')) + '</h1>' +
      '<p class="screen-text">' + esc(t('login.intro')) + '</p>' +
      (errorText ? '<p class="inline-error" role="alert">' + esc(errorText) + '</p>' : '') +
      (errorObj && errorDetails(errorObj) ? '<pre class="details">' + esc(errorDetails(errorObj)) + '</pre>' : '') +
      (canOauth ? '<button class="btn primary wide" type="button" data-act="oauth">' + esc(t('login.oauth')) + '</button>' +
        '<p class="hint center" id="oauth-hint" hidden>' + esc(t('login.oauthWaiting')) + '</p>' +
        '<p class="divider"><span>' + esc(t('login.or')) + '</span></p>' : '') +
      '<form class="token-form" autocomplete="off">' +
      '<label for="token">' + esc(t('login.tokenLabel')) + '</label>' +
      '<input id="token" name="token" type="password" spellcheck="false" required>' +
      '<p class="hint">' + esc(t('login.tokenHint')) + '</p>' +
      '<button class="btn wide" type="submit">' + esc(t('login.submit')) + '</button>' +
      '</form>' +
      '<p class="demo-link"><a href="?demo=owner">' + esc(t('login.demo')) + '</a></p>' +
      '</section></main>';
    var form = $app.querySelector('form');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var token = extractToken(form.token.value);
      if (token) loginWithToken(token);
    });
    var oauthBtn = $app.querySelector('[data-act="oauth"]');
    if (oauthBtn) oauthBtn.addEventListener('click', openOauthWindow);
  }

  // Accepts a bare token or a whole address that contains "access_token=...".
  function extractToken(text) {
    text = String(text || '').trim();
    var m = text.match(/access_token=([^&#\s]+)/);
    return m ? decodeURIComponent(m[1]) : text;
  }

  // "Sign in with Wialon": open the Wialon login page in its own window.
  // Wialon's login page hands the token back to this window with a message;
  // if it redirects instead, the copy of the app in that window passes it back.
  var oauthWindow = null;
  function openOauthWindow() {
    var w = 520, h = 680;
    var left = Math.max(0, (screen.width - w) / 2), top = Math.max(0, (screen.height - h) / 2);
    oauthWindow = window.open(oauthUrl(), 'epower_wialon_login',
      'width=' + w + ',height=' + h + ',left=' + left + ',top=' + top);
    if (!oauthWindow) { location.href = oauthUrl(); return; } // pop-up blocked: use this tab
    var hint = document.getElementById('oauth-hint');
    if (hint) hint.hidden = false;
  }

  window.addEventListener('message', function (ev) {
    var oauthOrigin;
    try { oauthOrigin = new URL(CONFIG.OAUTH_URL).origin; } catch (e) { return; }
    if (ev.origin !== oauthOrigin && ev.origin !== location.origin) return;
    var data = ev.data;
    var text = typeof data === 'string' ? data
      : (data && typeof data.epowerToken === 'string' ? 'access_token=' + data.epowerToken : '');
    if (text.indexOf('access_token=') < 0) return;
    if (state.mode !== null) return; // already signed in or signing in
    var token = extractToken(text);
    try { if (oauthWindow) oauthWindow.close(); } catch (e) { /* ignore */ }
    if (token) loginWithToken(token);
  });

  // ---------- start-up ----------
  function cleanUrl(keys) {
    var u = new URL(location.href);
    keys.forEach(function (k) { u.searchParams.delete(k); });
    history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? '?' + u.searchParams : '') + u.hash);
  }

  function loginWithToken(token) {
    state.mode = 'token';
    api = window.WialonApi;
    showLoading(t('login.busy'));
    state.step = 'library';
    api.init(CONFIG.DEFAULT_API_URL)
      .then(function () { state.step = 'signin'; return api.loginWithToken(token); })
      .then(afterLogin)
      .catch(function (e) {
        if (e.kind === 'token') showLogin(t('error.token'), e);
        else showError(e);
      });
  }

  function start() {
    I18N.setLang(query.get('lang'));

    var demo = query.get('demo');
    if (demo !== null) {
      state.mode = 'demo';
      api = window.DemoApi.create(demo === 'customer' ? 'customer' : 'owner');
      showLoading(t('loading.connect'));
      api.init().then(afterLogin).catch(showError);
      return;
    }

    var sid = query.get('sid');
    var authHash = query.get('authHash') || query.get('auth_hash');
    var baseUrl = query.get('baseUrl') || query.get('hostUrl') || CONFIG.DEFAULT_API_URL;

    // Returning from "Sign in with Wialon"
    // svc_error=0 means "no error"; only a non-zero value without a token is a real failure.
    var accessToken = query.get('access_token');
    var svcError = query.get('svc_error');
    var oauthError = !accessToken && svcError && svcError !== '0' ? svcError : null;
    if (accessToken || svcError !== null) {
      cleanUrl(['access_token', 'svc_error', 'user_name', 'success_uri', 'wialon_sdk_url']);
    }

    if (sid || authHash) {
      state.mode = 'wialon';
      api = window.WialonApi;
      showLoading(t('loading.connect'));
      state.step = 'library';
      api.init(baseUrl)
        .then(function () { state.step = 'signin'; return authHash ? api.loginWithAuthHash(authHash) : api.loginWithSid(sid, query.get('user')); })
        .then(afterLogin)
        .catch(showError);
      return;
    }
    if (oauthError) return showLogin(t('error.oauth', { reason: oauthError }));
    if (accessToken) {
      // Opened as the sign-in window: hand the token to the app window and close.
      var opener = null;
      try { opener = window.opener && window.opener.location.origin === location.origin ? window.opener : null; } catch (e) { opener = null; }
      if (opener) {
        opener.postMessage({ epowerToken: accessToken }, location.origin);
        $app.innerHTML = '<main class="center-screen"><p class="screen-text">' + esc(t('login.doneWindow')) + '</p></main>';
        setTimeout(function () { window.close(); }, 300);
        return;
      }
      return loginWithToken(accessToken);
    }
    showLogin();
  }

  function afterLogin() {
    state.step = 'user';
    state.user = api.currentUser();
    state.step = 'units';
    showLoading(t('loading.units'));
    return Units.loadUnits(api).then(function (units) {
      state.units = units;
      var anyEditable = units.some(function (u) { return u.canEditFields; });
      var admins = (CONFIG.ADMIN_USERS || []).map(function (s) { return String(s).toLowerCase(); });
      var listed = state.mode === 'demo' || !admins.length || admins.indexOf(String(state.user.name).toLowerCase()) >= 0;
      state.isOwner = anyEditable && listed;

      if (!location.hash && state.isOwner && !units.some(function (u) { return u.isGenerator; })) {
        history.replaceState(null, '', location.pathname + location.search + '#configuration');
      }
      readRoute();
      state.step = null;
      renderShell();
      startTimers();
      return loadLive().then(function () { if (!state.view) renderList(); });
    }).catch(showError);
  }

  // ---------- routes: #generators, #configuration, #gen-<id>, #setup-<id> ----------
  function readRoute() {
    var h = location.hash || '';
    var m = /^#(gen|setup)-(\d+)$/.exec(h);
    if (m && (m[1] === 'gen' || state.isOwner)) {
      state.view = { type: m[1], id: Number(m[2]) };
      state.page = m[1] === 'setup' ? 'config' : 'customer';
    } else {
      state.view = null;
      state.page = h === '#configuration' && state.isOwner ? 'config' : 'customer';
    }
  }

  function go(hash) {
    if (location.hash === hash) { readRoute(); renderPage(); return; }
    location.hash = hash; // the hashchange listener renders the page
  }

  window.addEventListener('hashchange', function () {
    if (!state.user) return;
    readRoute();
    closeInspector();
    renderPage();
    window.scrollTo(0, 0);
  });

  /** Current sensor values for the generators (all of them, or the given ids). */
  function loadLive(ids) {
    var list = ids || state.units.filter(function (u) { return u.isGenerator; }).map(function (u) { return u.id; });
    if (!list.length) return Promise.resolve();
    return Units.loadLive(api, list).then(function (map) {
      Object.keys(map).forEach(function (id) { state.live[id] = map[id]; });
    }).catch(function (e) {
      if (e && e.kind === 'session') throw e;
      // Values are optional: the lists still work without them.
    });
  }

  function viewCtx() {
    return {
      api: api, state: state, esc: esc, t: t, toast: toast, errorMessage: errorMessage,
      showError: showError, led: led, go: go, loadLive: loadLive
    };
  }

  function startTimers() {
    stopTimers();
    if (CONFIG.REFRESH_SECONDS > 0) {
      refreshTimer = setInterval(function () { if (!document.hidden) reloadUnits(true); }, CONFIG.REFRESH_SECONDS * 1000);
    }
    // Keep "x minutes ago" and status colours current between reloads.
    clockTimer = setInterval(function () { if (!document.hidden && !state.view) renderList(); }, 30000);
  }

  function reloadUnits(silent) {
    if (state.loadingUnits) return;
    if (Object.keys(state.saving).length) return; // don't overwrite a change being saved
    state.loadingUnits = true;
    var btn = document.querySelector('[data-act="refresh"]');
    if (btn) btn.classList.add('spinning');
    Units.loadUnits(api).then(function (units) {
      state.units = units;
      return loadLive();
    }).then(function () {
      if (!state.view) renderList();
      else if (!silent && state.view.type === 'gen') renderPage();
      if (!silent) toast(t('nav.refresh') + ' ✓');
    }).catch(function (e) {
      if (e.kind === 'session') showError(e);
      else if (!silent) toast(errorMessage(e), 'error');
    }).then(function () {
      state.loadingUnits = false;
      if (btn) btn.classList.remove('spinning');
    });
  }

  // ---------- app shell ----------
  function renderShell() {
    var tabs = state.isOwner
      ? '<nav class="tabs" aria-label="Pages">' +
        '<button class="tab" data-page="customer">' + esc(t('nav.customer')) + '</button>' +
        '<button class="tab" data-page="config">' + esc(t('nav.config')) + '</button></nav>'
      : '';
    var signOut = state.mode !== 'wialon'
      ? '<button class="btn ghost small" data-act="signout">' + esc(t('nav.signOut')) + '</button>'
      : '';
    var demoBadge = state.mode === 'demo' ? '<span class="badge">' + esc(t('nav.demo')) + '</span>' : '';

    $app.innerHTML =
      '<header class="topbar">' + brandBlock() + tabs +
      '<div class="topbar-end">' + demoBadge +
      '<span class="user" title="' + esc(state.user.name) + '">' + esc(state.user.name) + '</span>' +
      '<button class="icon-btn" data-act="refresh" title="' + esc(t('nav.refresh')) + '" aria-label="' + esc(t('nav.refresh')) + '">' + ICON.refresh + '</button>' +
      signOut + '</div></header>' +
      '<main id="page" class="page"></main>' +
      '<aside id="inspector" class="inspector" hidden></aside>';

    $app.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { goTo(b.dataset.page); });
    });
    $app.querySelector('[data-act="refresh"]').addEventListener('click', function () { reloadUnits(false); });
    var so = $app.querySelector('[data-act="signout"]');
    if (so) so.addEventListener('click', function () {
      stopTimers();
      // Reload after signing out so the next sign-in starts with a clean page.
      api.logout().then(function () { location.href = location.pathname; });
    });
    renderPage();
  }

  function goTo(page) {
    go(page === 'config' ? '#configuration' : '#generators');
  }

  function renderPage() {
    $app.querySelectorAll('.tab').forEach(function (b) {
      var on = b.dataset.page === state.page;
      b.classList.toggle('active', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
    });
    if (window.Views) Views.stopDetail();
    if (state.view && state.view.type === 'gen') return Views.renderDetail(document.getElementById('page'), viewCtx(), state.view.id);
    if (state.view && state.view.type === 'setup' && state.isOwner) return Views.renderSetup(document.getElementById('page'), viewCtx(), state.view.id);
    if (state.page === 'config' && state.isOwner) renderConfigPage();
    else renderCustomerPage();
  }

  function renderList() {
    if (state.view) return;
    if (state.page === 'config' && state.isOwner) renderConfigList();
    else renderCustomerList();
  }

  function led(status) {
    return '<span class="led ' + status + '" aria-hidden="true"></span>';
  }

  // ---------- customer page ----------
  function renderCustomerPage() {
    var page = document.getElementById('page');
    page.innerHTML =
      '<div class="toolbar">' +
      '<label class="search">' + ICON.search + '<span class="sr-only">' + esc(t('customer.search')) + '</span>' +
      '<input type="search" id="customer-search" placeholder="' + esc(t('customer.search')) + '" value="' + esc(state.customerSearch) + '"></label>' +
      '<p class="summary" id="customer-summary"></p></div>' +
      '<div id="period-bar"></div>' +
      '<div id="customer-list"></div>';
    page.querySelector('#customer-search').addEventListener('input', function (e) {
      state.customerSearch = e.target.value;
      renderCustomerList();
    });
    if (state.units.some(function (u) { return u.isGenerator; })) {
      Views.mountPicker(page.querySelector('#period-bar'), viewCtx(), renderCustomerList, shownGenerators, function (units) {
        return units.length === 1 ? units[0].name : 'report';
      });
    }
    renderCustomerList();
  }

  /** Generators on the Generators page after the search filter (the report covers these). */
  function shownGenerators() {
    var gens = state.units.filter(function (u) { return u.isGenerator; });
    var q = (state.customerSearch || '').trim().toLowerCase();
    return q ? gens.filter(function (u) {
      return u.name.toLowerCase().indexOf(q) >= 0 || (u.setup && u.setup.site && u.setup.site.toLowerCase().indexOf(q) >= 0);
    }) : gens;
  }

  /** Why no generator shows: details for the service provider, unit by unit. */
  function whyEmptyHtml() {
    var units = state.units;
    var rows = units.slice(0, 30).map(function (u) {
      var why = !u.canViewFields ? t('why.noRight')
        : u.genFieldValue != null ? t('why.otherValue', { v: u.genFieldValue, want: CONFIG.GENERATOR_FIELD_VALUE })
        : u.fieldCount ? t('why.noField', { name: CONFIG.GENERATOR_FIELD_NAME, n: u.fieldCount })
        : t('why.noFields', { name: CONFIG.GENERATOR_FIELD_NAME });
      return '<li><strong>' + esc(u.name) + '</strong> · ' + esc(why) + '</li>';
    }).join('');
    return '<details class="why"><summary>' + esc(t('why.title')) + '</summary>' +
      '<p>' + esc(t('why.user', { user: (state.user && state.user.name) || '', n: units.length })) + '</p>' +
      (units.length ? '<ul>' + rows + '</ul>' + (units.length > 30 ? '<p>' + esc(t('why.more', { n: units.length - 30 })) + '</p>' : '') : '<p>' + esc(t('why.noUnits')) + '</p>') +
      '<p class="hint">' + esc(t('why.hint', { name: CONFIG.GENERATOR_FIELD_NAME, v: CONFIG.GENERATOR_FIELD_VALUE })) + '</p></details>';
  }

  function renderCustomerList() {
    var list = document.getElementById('customer-list');
    if (!list) return;
    var gens = state.units.filter(function (u) { return u.isGenerator; });
    var shown = shownGenerators();

    var online = gens.filter(function (u) { return Units.status(u) === 'online'; }).length;
    var running = gens.filter(function (u) { return Model.isRunning(u.setup, state.live[u.id]) === true; }).length;
    document.getElementById('customer-summary').innerHTML = gens.length
      ? '<strong>' + esc(gens.length === 1 ? t('customer.count1') : t('customer.count', { n: gens.length })) + '</strong>' +
        '<span class="summary-online">' + led('online') + esc(t('customer.online', { n: online })) + '</span>' +
        '<span class="summary-online"><span class="run-dot" aria-hidden="true"></span>' + esc(t('customer.running', { n: running })) + '</span>'
      : '';

    if (!gens.length) {
      var cannotRead = state.units.length && !state.units.some(function (u) { return u.canViewFields; });
      var msg = cannotRead ? t('customer.noFieldsRight') : (state.isOwner ? t('customer.emptyOwner') : t('customer.emptyClient'));
      list.innerHTML = '<div class="empty"><p>' + esc(msg) + '</p>' +
        (state.isOwner && !cannotRead ? '<button class="btn primary" data-goto="config">' + esc(t('nav.config')) + '</button>' : '') +
        whyEmptyHtml() + '</div>';
      var g = list.querySelector('[data-goto]');
      if (g) g.addEventListener('click', function () { goTo('config'); });
      return;
    }
    if (!shown.length) {
      list.innerHTML = '<div class="empty"><p>' + esc(t('customer.noMatch', { q: state.customerSearch.trim() })) + '</p></div>';
      return;
    }
    Views.renderGeneratorList(list, viewCtx(), shown);
  }

  // ---------- configuration page ----------
  function renderConfigPage() {
    var page = document.getElementById('page');
    var filters = [['all', 'config.filterAll'], ['gen', 'config.filterGen'], ['other', 'config.filterOther']];
    page.innerHTML =
      '<div class="page-intro"><p>' + esc(t('config.intro')) + '</p>' +
      '<p class="hint">' + esc(t('config.fieldNote', { name: CONFIG.GENERATOR_FIELD_NAME })) + '</p></div>' +
      reportSettingsHtml() +
      '<div class="toolbar">' +
      '<label class="search">' + ICON.search + '<span class="sr-only">' + esc(t('config.search')) + '</span>' +
      '<input type="search" id="config-search" placeholder="' + esc(t('config.search')) + '" value="' + esc(state.configSearch) + '"></label>' +
      '<div class="segmented" role="group">' + filters.map(function (f) {
        return '<button data-filter="' + f[0] + '" aria-pressed="' + (state.configFilter === f[0]) + '">' + esc(t(f[1])) + '</button>';
      }).join('') + '</div>' +
      '<p class="summary" id="config-summary"></p></div>' +
      '<div id="config-list"></div>';

    page.querySelector('#config-search').addEventListener('input', function (e) {
      state.configSearch = e.target.value;
      renderConfigList();
    });
    page.querySelectorAll('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.configFilter = b.dataset.filter;
        page.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderConfigList();
      });
    });
    var wsSave = page.querySelector('#ws-save');
    if (wsSave) wsSave.addEventListener('click', saveWeekStart);
    // One listener for all rows
    page.querySelector('#config-list').addEventListener('click', function (e) {
      var sw = e.target.closest('[data-toggle]');
      if (sw) return toggleGenerator(Number(sw.dataset.toggle));
      var ins = e.target.closest('[data-inspect]');
      if (ins) return openInspector(Number(ins.dataset.inspect));
      var su = e.target.closest('[data-setup]');
      if (su) return go('#setup-' + su.dataset.setup);
    });
    renderConfigList();
  }

  // ---------- report settings (saved with every generator's setup, so customers read the same) ----------
  function reportSettingsHtml() {
    var ws = Model.weekStart(state.units);
    return '<section class="panel report-settings"><div class="phead"><h3>' + esc(t('report.settingsTitle')) + '</h3></div><div class="pbody">' +
      '<label class="inline-field"><span>' + esc(t('report.weekStart')) + '</span><select id="ws-select">' +
      [6, 0, 1].map(function (d) { return '<option value="' + d + '"' + (d === ws ? ' selected' : '') + '>' + esc(I18N.weekdayName(d)) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="inline-field"><span>' + esc(t('report.company')) + '</span><input id="co-input" type="text" maxlength="80" value="' + esc(Model.reportCompany(state.units)) + '" placeholder="' + esc(t('report.companyPh')) + '"></label> ' +
      '<button class="btn small primary" id="ws-save">' + esc(t('report.save')) + '</button>' +
      '<p class="hint">' + esc(t('report.hint')) + '</p><p class="hint" id="ws-result" role="status"></p></div></section>';
  }

  function saveWeekStart() {
    var btn = document.getElementById('ws-save');
    var ws = Number(document.getElementById('ws-select').value);
    var co = document.getElementById('co-input').value.trim().slice(0, 80);
    var out = document.getElementById('ws-result');
    var targets = state.units.filter(function (u) { return u.isGenerator && u.setup && u.canEditFields; });
    if (!targets.length) { out.textContent = t('report.savedNone'); return; }
    btn.disabled = true;
    var ok = 0;
    targets.reduce(function (p, u) {
      return p.then(function () {
        var next = JSON.parse(JSON.stringify(u.setup));
        next.ws = ws;
        if (co) next.co = co; else delete next.co;
        return Units.saveSetup(api, u, next).then(function () { ok++; }, function (e) { if (e && e.kind === 'session') throw e; });
      });
    }, Promise.resolve()).then(function () {
      Views.clearPeriod(state);
      out.textContent = ok === targets.length ? t('report.saved', { n: ok }) : t('report.failed', { ok: ok, n: targets.length });
      if (ok === targets.length) toast(t('report.saved', { n: ok }));
    }).catch(showError).then(function () { btn.disabled = false; });
  }

  function renderConfigList() {
    var list = document.getElementById('config-list');
    if (!list) return;
    var q = state.configSearch.trim().toLowerCase();
    var shown = state.units.filter(function (u) {
      if (state.configFilter === 'gen' && !u.isGenerator) return false;
      if (state.configFilter === 'other' && u.isGenerator) return false;
      return !q || u.name.toLowerCase().indexOf(q) >= 0;
    });
    document.getElementById('config-summary').textContent = t('config.count', { shown: shown.length, total: state.units.length });

    if (!state.units.length) { list.innerHTML = '<div class="empty"><p>' + esc(t('config.empty')) + '</p></div>'; return; }
    if (!shown.length) { list.innerHTML = '<div class="empty"><p>' + esc(t('config.noMatch')) + '</p></div>'; return; }

    list.innerHTML = '<div class="config-table" role="table">' +
      '<div class="config-head" role="row"><span role="columnheader">' + esc(t('config.colUnit')) + '</span>' +
      '<span role="columnheader">' + esc(t('config.colData')) + '</span>' +
      '<span role="columnheader" class="col-setup">' + esc(t('config.colSetup')) + '</span>' +
      '<span role="columnheader" class="col-gen">' + esc(t('config.colGen')) + '</span></div>' +
      shown.map(function (u) {
        var s = Units.status(u);
        var saving = !!state.saving[u.id];
        var sw = '<button class="switch' + (saving ? ' saving' : '') + '" role="switch" aria-checked="' + u.isGenerator + '"' +
          ' data-toggle="' + u.id + '"' + (u.canEditFields && !saving ? '' : ' disabled') +
          ' aria-label="' + esc(t('config.colGen') + ': ' + u.name) + '"><span class="knob"></span></button>';
        return '<div class="config-row' + (state.inspectId === u.id ? ' selected' : '') + '" role="row">' +
          '<span role="cell" class="cell-name">' + led(s) +
          '<button class="link" data-inspect="' + u.id + '">' + esc(u.name) + '</button></span>' +
          '<span role="cell" class="cell-time" title="' + esc(I18N.absoluteTime(u.lastTime)) + '">' + esc(I18N.relativeTime(u.lastTime)) + '</span>' +
          '<span role="cell" class="col-setup">' + (u.isGenerator && u.canEditFields
            ? '<button class="btn small' + (u.setup ? ' ghost' : '') + '" data-setup="' + u.id + '">' + esc(u.setup ? t('setup.edit') : t('setup.open')) + '</button>'
            : '') + '</span>' +
          '<span role="cell" class="col-gen">' + (u.canEditFields ? '' : '<small class="muted">' + esc(t('config.noRights')) + '</small>') + sw + '</span>' +
          '</div>';
      }).join('') + '</div>';
  }

  function toggleGenerator(id) {
    var u = state.units.filter(function (x) { return x.id === id; })[0];
    if (!u || state.saving[id] || !u.canEditFields) return;
    var on = !u.isGenerator;
    state.saving[id] = true;
    renderConfigList();
    Units.setGenerator(api, u, on).then(function () {
      toast(t(on ? 'config.saved.on' : 'config.saved.off', { name: u.name }));
    }).catch(function (e) {
      if (e.kind === 'session') return showError(e);
      toast(t('config.saveFailed', { name: u.name, reason: errorMessage(e) }), 'error');
    }).then(function () {
      delete state.saving[id];
      renderConfigList();
      var again = document.querySelector('[data-toggle="' + id + '"]');
      if (again) again.focus();
    });
  }

  // ---------- unit inspector (owner) ----------
  var inspectorReturnFocus = null;

  function closeInspector() {
    var box = document.getElementById('inspector');
    if (!box || box.hidden) return;
    box.hidden = true;
    box.innerHTML = '';
    document.body.classList.remove('inspector-open');
    state.inspectId = null;
    renderConfigList();
    if (inspectorReturnFocus && document.body.contains(inspectorReturnFocus)) inspectorReturnFocus.focus();
  }

  function openInspector(id) {
    var u = state.units.filter(function (x) { return x.id === id; })[0];
    if (!u) return;
    inspectorReturnFocus = document.activeElement;
    state.inspectId = id;
    renderConfigList();
    var box = document.getElementById('inspector');
    box.hidden = false;
    document.body.classList.add('inspector-open');
    box.innerHTML = inspectorHeader(u.name, '') +
      '<div class="inspector-body"><p class="loading-text"><span class="spinner" aria-hidden="true"></span>' + esc(t('inspect.loading')) + '</p></div>';
    wireInspector(box);
    Units.loadDetails(api, id).then(function (d) {
      if (state.inspectId !== id) return;
      box.innerHTML = inspectorHeader(d.name, d) + inspectorBody(d);
      wireInspector(box, d);
    }).catch(function (e) {
      if (e.kind === 'session') return showError(e);
      if (state.inspectId !== id) return;
      box.querySelector('.inspector-body').innerHTML = '<p class="inline-error">' + esc(errorMessage(e)) + '</p>';
    });
  }

  function inspectorHeader(name, d) {
    var meta = [];
    if (d && d.deviceType) meta.push(esc(d.deviceType));
    if (d && d.uniqueId) meta.push(esc(t('inspect.uniqueId')) + ' ' + esc(d.uniqueId));
    return '<div class="inspector-head"><div><h2>' + esc(name) + '</h2>' +
      (meta.length ? '<p class="muted">' + meta.join('<br>') + '</p>' : '') + '</div>' +
      '<button class="icon-btn" data-act="close-inspector" aria-label="' + esc(t('inspect.close')) + '">' + ICON.close + '</button></div>';
  }

  function inspectorBody(d) {
    var sensors = d.sensors.length
      ? '<table class="kv"><thead><tr><th>' + esc(t('inspect.sensor')) + '</th><th>' + esc(t('inspect.param')) + '</th><th class="num">' + esc(t('inspect.value')) + '</th></tr></thead><tbody>' +
        d.sensors.map(function (s) {
          var v = s.value == null ? '—' : esc(s.value) + (s.unit ? ' <span class="muted">' + esc(s.unit) + '</span>' : '');
          return '<tr><td>' + esc(s.name) + '<br><small class="muted">' + esc(s.type) + '</small></td><td><code>' + esc(s.param) + '</code></td><td class="num">' + v + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="muted">' + esc(t('inspect.noSensors')) + '</p>';

    var params = d.params.length
      ? '<table class="kv"><thead><tr><th>' + esc(t('inspect.param')) + '</th><th class="num">' + esc(t('inspect.value')) + '</th></tr></thead><tbody>' +
        d.params.map(function (p) {
          return '<tr><td><code>' + esc(p.name) + '</code></td><td class="num">' + (p.value == null ? '—' : esc(p.value)) + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="muted">' + esc(t('inspect.noParams')) + '</p>';

    return '<div class="inspector-body">' +
      '<button class="btn small" data-act="copy">' + esc(t('inspect.copy')) + '</button>' +
      '<h3>' + esc(t('inspect.sensors', { n: d.sensors.length })) + '</h3>' + sensors +
      '<h3>' + esc(t('inspect.params', { n: d.params.length })) + '</h3>' +
      (d.lastTime ? '<p class="muted small">' + esc(t('inspect.lastMessage', { time: I18N.absoluteTime(d.lastTime) })) + '</p>' : '') +
      params + '</div>';
  }

  function detailsAsText(d) {
    var lines = ['Unit: ' + d.name];
    if (d.deviceType) lines.push('Device type: ' + d.deviceType);
    lines.push('Last message: ' + (d.lastTime ? new Date(d.lastTime * 1000).toISOString() : 'none'));
    lines.push('', 'SENSORS (name | type | parameter | value | unit)');
    d.sensors.forEach(function (s) { lines.push([s.name, s.type, s.param, s.value == null ? '-' : s.value, s.unit || ''].join(' | ')); });
    lines.push('', 'LAST MESSAGE PARAMETERS (name = value)');
    d.params.forEach(function (p) { lines.push(p.name + ' = ' + (p.value == null ? '-' : p.value)); });
    return lines.join('\n');
  }

  function wireInspector(box, details) {
    box.querySelector('[data-act="close-inspector"]').addEventListener('click', closeInspector);
    var copy = box.querySelector('[data-act="copy"]');
    if (copy && details) copy.addEventListener('click', function () {
      var text = detailsAsText(details);
      var done = function () { toast(t('inspect.copied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else { fallbackCopy(text); done(); }
    });
    box.querySelector('[data-act="close-inspector"]').focus();
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeInspector();
  });

  start();
})();
