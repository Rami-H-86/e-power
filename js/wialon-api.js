/*
 * Connection to Wialon.
 * Login uses the official Wialon JS SDK (wialon.js), loaded from the Wialon server.
 * Data requests use the Wialon Remote API (svc names as in the Remote API docs),
 * sent through the SDK's session.
 */
(function () {
  var CONFIG = window.EPOWER_CONFIG;

  function ApiError(kind, code, message) {
    var e = new Error(message || kind);
    e.kind = kind;     // 'session' | 'access' | 'token' | 'network' | 'sdk' | 'host' | 'api'
    e.code = code;
    return e;
  }

  // Wialon Remote API error codes -> kinds
  function errorFromCode(code, svc, reason) {
    code = Number(code);
    var e;
    if (code === 1) e = ApiError('session', code);
    else if (code === 7) e = ApiError('access', code);
    else if (code === 8) e = ApiError('token', code);
    else e = ApiError('api', code);
    e.svc = svc || '';
    e.reason = reason || '';
    try { e.text = window.wialon && wialon.core.Errors ? wialon.core.Errors.getErrorText(code) : ''; } catch (x) { e.text = ''; }
    return e;
  }

  // After a failed request, ask the Remote API directly once to get Wialon's own "reason" text.
  function addReason(err, svc, params) {
    if (!session || err.kind === 'session') return Promise.resolve(err);
    var body = 'params=' + encodeURIComponent(JSON.stringify(params || {}));
    var url = baseUrl + '/wialon/ajax.html?svc=' + encodeURIComponent(svc) + '&sid=' + encodeURIComponent(session.getId() || '');
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
      .then(function (r) { return r.json(); })
      .then(function (data) { if (data && data.reason) err.reason = String(data.reason); return err; })
      .catch(function () { return err; });
  }

  function checkHost(url) {
    var host;
    try {
      var u = new URL(url);
      if (u.protocol !== 'https:') throw new Error('not https');
      host = u.hostname.toLowerCase();
    } catch (e) {
      throw ApiError('host', null, String(url));
    }
    var ok = CONFIG.ALLOWED_API_HOSTS.indexOf(host) >= 0 ||
      CONFIG.ALLOWED_API_HOST_SUFFIXES.some(function (s) { return host.slice(-s.length) === s; });
    if (!ok) throw ApiError('host', null, host);
    return 'https://' + host;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var timer = setTimeout(function () { reject(ApiError('sdk', null, src)); }, 20000);
      s.src = src;
      s.async = true;
      s.onload = function () { clearTimeout(timer); resolve(); };
      s.onerror = function () { clearTimeout(timer); reject(ApiError('sdk', null, src)); };
      document.head.appendChild(s);
    });
  }

  var baseUrl = null;
  var session = null;

  function sdkCallback(resolve, reject, svc) {
    return function (code) {
      if (code) reject(errorFromCode(code, svc)); else resolve();
    };
  }

  var WialonApi = {
    isDemo: false,

    /** Load wialon.js from the given server and start a session object. */
    init: function (url) {
      try {
        baseUrl = checkHost(url || CONFIG.DEFAULT_API_URL);
      } catch (e) {
        return Promise.reject(e);
      }
      var sdkUrl = baseUrl + '/wsdk/script/wialon.js';
      if (window.wialon && session) {
        // Already loaded (signing in again). Signing out resets the library, so set it up again;
        // initSession does nothing if it is still set up.
        session.initSession(baseUrl);
        return Promise.resolve();
      }
      return loadScript(sdkUrl).then(function () {
        if (!window.wialon || !wialon.core || !wialon.core.Session) throw ApiError('sdk', null, sdkUrl);
        session = wialon.core.Session.getInstance();
        session.initSession(baseUrl);
      });
    },

    /** Opened from Wialon with a session id: duplicate that session. */
    loginWithSid: function (sid, user) {
      return new Promise(function (resolve, reject) {
        session.duplicate(sid, user || '', true, sdkCallback(resolve, reject, 'core/duplicate'));
      });
    },

    /** Opened from Wialon with an authorization hash. */
    loginWithAuthHash: function (authHash) {
      return new Promise(function (resolve, reject) {
        session.loginAuthHash(authHash, sdkCallback(resolve, reject, 'core/use_auth_hash'));
      });
    },

    /** Local testing with an access token. */
    loginWithToken: function (token) {
      return new Promise(function (resolve, reject) {
        session.loginToken(token, '', function (code) {
          if (!code) return resolve();
          var err = errorFromCode(code, 'token/login');
          if (code === 1 || code === 4 || code === 8) err.kind = 'token';
          // Ask Wialon directly for its reason text, to show on the error screen.
          var url = baseUrl + '/wialon/ajax.html?svc=token/login';
          fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'params=' + encodeURIComponent(JSON.stringify({ token: token })) })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.reason) err.reason = String(d.reason);
              else if (d && d.eid) err.reason = 'A direct sign-in with this token works; the Wialon library sign-in failed.';
            })
            .catch(function () { /* reason is optional */ })
            .then(function () { reject(err); });
        });
      });
    },

    currentUser: function () {
      var u = session.getCurrUser();
      return { id: u ? u.getId() : null, name: u ? u.getName() : '' };
    },

    logout: function () {
      return new Promise(function (resolve) {
        try { session.logout(function () { resolve(); }); } catch (e) { resolve(); }
      });
    },

    /** Call any Remote API service, e.g. call('core/search_items', {...}). */
    call: function (svc, params) {
      var remote = wialon.core.Remote && wialon.core.Remote.getInstance && wialon.core.Remote.getInstance();
      if (remote && typeof remote.remoteCall === 'function') {
        return new Promise(function (resolve, reject) {
          remote.remoteCall(svc, params || {}, function (code, data) {
            if (!code) return resolve(data);
            var err = errorFromCode(code, svc, data && data.reason);
            if (err.reason) return reject(err);
            addReason(err, svc, params).then(reject);
          });
        });
      }
      // Fallback: plain HTTPS request to the Remote API.
      var body = 'params=' + encodeURIComponent(JSON.stringify(params || {}));
      var url = baseUrl + '/wialon/ajax.html?svc=' + encodeURIComponent(svc) + '&sid=' + encodeURIComponent(session.getId());
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
        .catch(function () { throw ApiError('network'); })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data && typeof data === 'object' && !Array.isArray(data) && data.error) throw errorFromCode(data.error, svc, data.reason);
          return data;
        });
    }
  };

  window.ApiError = ApiError;
  window.WialonApi = WialonApi;
})();
