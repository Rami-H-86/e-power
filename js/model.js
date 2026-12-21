/*
 * The generator model: which values a generator can show (roles), how each role is
 * read from Wialon sensors, the nameplate, and the warning/alarm limits.
 *
 * Everything that turns raw sensor values into numbers on screen happens here, once,
 * so every page shows the same value for the same thing.
 *
 * A generator's setup is saved as compact JSON in the hidden unit custom property
 * CONFIG.SETUP_PROPERTY ("epower_setup"), which Wialon does not show on screen:
 *   { v:1,
 *     np:  { kva, kw, hz, rpm, v, i, dc, tank, svc, svcAt, model },   // nameplate
 *     site: "Riyadh warehouse",
 *     run: { s:[sensorId], op:'>' | '=', x:0 },                       // running rule
 *     m:   { kw:[[sensorId,...], factor], ... } }                     // role -> sensors
 * A role mapped to several sensors shows their sum (for example fuel meter mode hours).
 */
(function () {
  var INVALID = -348201.3876;

  // group, unit shown, kind ('value' or 'counter'), suggestion patterns on sensor names
  var ROLES = [
    // Electrical
    { key: 'kw', group: 'electrical', unit: 'kW', re: [/^total[\s-]*kw$/i, /total.*active power/i, /^total[\s-]*kw\b(?!.*%)/i] },
    { key: 'kva', group: 'electrical', unit: 'kVA', re: [/total apparent power/i, /^total[\s-]*kva$/i] },
    { key: 'kvar', group: 'electrical', unit: 'kVAr', re: [/^total[\s-]*kvar$/i, /total.*reactive/i] },
    { key: 'pf', group: 'electrical', unit: '', re: [/total[\s-]*pf/i, /^power factor$/i, /^pf$/i] },
    { key: 'hz', group: 'electrical', unit: 'Hz', re: [/freq/i] },
    { key: 'vl12', group: 'electrical', unit: 'V', re: [/l1\s*-\s*l2/i] },
    { key: 'vl23', group: 'electrical', unit: 'V', re: [/l2\s*-\s*l3/i] },
    { key: 'vl31', group: 'electrical', unit: 'V', re: [/l3\s*-\s*l1/i] },
    { key: 'vl1n', group: 'electrical', unit: 'V', re: [/l1\s*-\s*n\b/i] },
    { key: 'vl2n', group: 'electrical', unit: 'V', re: [/l2\s*-\s*n\b/i] },
    { key: 'vl3n', group: 'electrical', unit: 'V', re: [/l3\s*-\s*n\b/i] },
    { key: 'i1', group: 'electrical', unit: 'A', re: [/current\s*-?\s*l1\b/i, /\bi\s*l1\b/i] },
    { key: 'i2', group: 'electrical', unit: 'A', re: [/current\s*-?\s*l2\b/i, /\bi\s*l2\b/i] },
    { key: 'i3', group: 'electrical', unit: 'A', re: [/current\s*-?\s*l3\b/i, /\bi\s*l3\b/i] },
    { key: 'kw1', group: 'electrical', unit: 'kW', re: [/kw\s*-?\s*l1\b/i, /\bl1\b.*\bkw\b/i] },
    { key: 'kw2', group: 'electrical', unit: 'kW', re: [/kw\s*-?\s*l2\b/i, /\bl2\b.*\bkw\b/i] },
    { key: 'kw3', group: 'electrical', unit: 'kW', re: [/kw\s*-?\s*l3\b/i, /\bl3\b.*\bkw\b/i] },
    { key: 'kva1', group: 'electrical', unit: 'kVA', re: [/apparent power,?\s*l1\b/i, /kva\s*-?\s*l1\b/i, /\bl1\b.*\bkva\b/i] },
    { key: 'kva2', group: 'electrical', unit: 'kVA', re: [/apparent power,?\s*l2\b/i, /kva\s*-?\s*l2\b/i, /\bl2\b.*\bkva\b/i] },
    { key: 'kva3', group: 'electrical', unit: 'kVA', re: [/apparent power,?\s*l3\b/i, /kva\s*-?\s*l3\b/i, /\bl3\b.*\bkva\b/i] },
    { key: 'kwh', group: 'electrical', unit: 'kWh', kind: 'counter', re: [/kwh/i, /energy/i] },
    // Engine
    { key: 'rpm', group: 'engine', unit: 'rpm', re: [/rpm/i, /engine speed/i] },
    { key: 'oil', group: 'engine', unit: 'bar', re: [/oil.*press/i] },
    { key: 'coolant', group: 'engine', unit: '°C', re: [/coolant/i, /water temp/i, /engine temp/i] },
    { key: 'batt', group: 'engine', unit: 'V', re: [/^battery voltage$/i, /engine battery/i, /battery/i] },
    { key: 'hours', group: 'engine', unit: 'h', kind: 'counter', type: 'engine hours', re: [/engine (operating )?hours?\b/i, /run(ning)? hours?/i] },
    { key: 'alarm', group: 'engine', unit: '', re: [/alarm/i] },
    { key: 'opstate', group: 'engine', unit: '', re: [/operating state/i, /engine state/i] },
    // Fuel
    { key: 'fuelRate', group: 'fuel', unit: 'L/h', re: [/instant.*fuel/i, /fuel rate/i, /fuel.*l\/h/i] },
    { key: 'fuelTotal', group: 'fuel', unit: 'L', kind: 'counter', re: [/total fuel/i] },
    { key: 'fuelPct', group: 'fuel', unit: '%', type: 'fuel level', re: [/fuel level/i] },
    { key: 'fuelL', group: 'fuel', unit: 'L', re: [/fuel volume/i, /fuel level.*\(l\)/i] }
  ];
  var ROLE = {};
  ROLES.forEach(function (r) { ROLE[r.key] = r; });
  var GROUPS = ['electrical', 'engine', 'fuel'];

  var NAMEPLATE_FIELDS = ['kva', 'kw', 'hz', 'rpm', 'v', 'i', 'dc', 'tank', 'svc', 'svcAt', 'model'];

  function num(x) {
    if (x === '' || x == null) return null;
    var n = Number(x);
    return isFinite(n) ? n : null;
  }

  function isDay(x) { return typeof x === 'number' && x >= 0 && x <= 6 && x % 1 === 0; }

  // ---------- setup JSON ----------
  function emptySetup() {
    return { v: 1, np: {}, site: '', run: null, m: {} };
  }

  function parseSetup(text) {
    if (!text) return null;
    try {
      // Wialon returns property values with < > & as HTML entities
      var o = JSON.parse(String(text).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&'));
      if (!o || typeof o !== 'object') return null;
      var s = emptySetup();
      s.np = o.np && typeof o.np === 'object' ? o.np : {};
      s.site = typeof o.site === 'string' ? o.site : '';
      s.run = o.run && Array.isArray(o.run.s) ? o.run : null;
      s.m = o.m && typeof o.m === 'object' ? o.m : {};
      if (isDay(o.ws)) s.ws = o.ws;
      if (typeof o.co === 'string' && o.co.trim()) s.co = o.co.trim().slice(0, 80);
      return s;
    } catch (e) {
      return null;
    }
  }

  function serializeSetup(s) {
    var np = {};
    NAMEPLATE_FIELDS.forEach(function (k) {
      var v = s.np[k];
      if (v !== '' && v != null) np[k] = k === 'model' ? String(v) : num(v);
    });
    var m = {};
    Object.keys(s.m || {}).forEach(function (k) {
      var e = s.m[k];
      if (ROLE[k] && e && e[0] && e[0].length) m[k] = [e[0].map(Number), num(e[1]) == null ? 1 : num(e[1])];
    });
    var out = { v: 1, np: np, m: m };
    if (s.site) out.site = s.site.trim();
    if (isDay(s.ws)) out.ws = s.ws;
    if (s.co && String(s.co).trim()) out.co = String(s.co).trim().slice(0, 80);
    if (s.run && s.run.s && s.run.s.length) out.run = { s: [Number(s.run.s[0])], op: s.run.op === '=' ? '=' : '>', x: num(s.run.x) || 0 };
    return JSON.stringify(out);
  }

  // ---------- nameplate ----------
  function nameplate(setup) {
    var np = (setup && setup.np) || {};
    var kva = num(np.kva), kw = num(np.kw), hz = num(np.hz), v = num(np.v);
    var r = {
      kva: kva, kw: kw, hz: hz, v: v, dc: num(np.dc) || 24,
      tank: num(np.tank), svc: num(np.svc), svcAt: num(np.svcAt), model: np.model || ''
    };
    r.rpm = num(np.rpm) || (hz === 50 ? 1500 : hz === 60 ? 1800 : null);
    r.i = num(np.i) || (kva && v ? Math.round(kva * 1000 / (Math.sqrt(3) * v)) : null);
    r.vln = v ? v / Math.sqrt(3) : null;
    r.pfRated = kva && kw ? kw / kva : null;
    return r;
  }

  // ---------- values ----------
  function sensorValue(values, id) {
    if (!values) return null;
    var v = values[id];
    if (v == null || v === INVALID || typeof v !== 'number' || !isFinite(v)) return null;
    return v;
  }

  /** Value of one role: sum of its sensors × factor. undefined = not set up, null = not reported. */
  function roleValue(setup, values, key) {
    var e = setup && setup.m && setup.m[key];
    if (!e || !e[0] || !e[0].length) return undefined;
    var sum = 0;
    for (var i = 0; i < e[0].length; i++) {
      var v = sensorValue(values, e[0][i]);
      if (v == null) return null;
      sum += v;
    }
    var f = num(e[1]);
    return sum * (f == null ? 1 : f);
  }

  function isRunning(setup, values) {
    if (!setup || !setup.run || !setup.run.s || !setup.run.s.length) return null;
    var v = sensorValue(values, setup.run.s[0]);
    if (v == null) return null;
    var x = num(setup.run.x) || 0;
    return setup.run.op === '=' ? Math.abs(v - x) < 1e-9 : v > x;
  }

  function imbalance(arr) {
    var a = arr.filter(function (x) { return x != null; });
    if (a.length < 2) return null;
    var avg = a.reduce(function (s, x) { return s + x; }, 0) / a.length;
    if (!avg) return null;
    var maxDev = Math.max.apply(null, a.map(function (x) { return Math.abs(x - avg); }));
    return { avg: avg, pct: maxDev / avg * 100 };
  }

  /** Everything a page needs about one generator, worked out once. */
  function snapshot(unit, values) {
    var setup = unit.setup;
    var np = nameplate(setup);
    var r = { setup: setup, np: np, roles: {}, running: isRunning(setup, values) };
    ROLES.forEach(function (role) { r.roles[role.key] = roleValue(setup, values, role.key); });
    var v = r.roles;

    // Controllers often report 0 while the genset is stopped (their data link sleeps): that is "no data", not a reading.
    if (r.running === false) ['coolant', 'batt'].forEach(function (k) { if (v[k] === 0) v[k] = null; });
    // Modbus error values (e.g. 65531) are not readings either
    if (v.oil != null && v.oil > 100) v.oil = null;
    if (v.coolant != null && v.coolant > 200) v.coolant = null;
    if (v.batt != null && v.batt > 100) v.batt = null;

    // Fuel level: % and litres from each other when the tank size is known
    if (v.fuelPct == null && v.fuelL != null && np.tank) v.fuelPct = v.fuelL / np.tank * 100;
    if (v.fuelL == null && v.fuelPct != null && np.tank) v.fuelL = v.fuelPct / 100 * np.tank;

    // Totals from phases when no total is set up
    if (v.kw === undefined && (v.kw1 != null || v.kw2 != null || v.kw3 != null)) v.kw = (v.kw1 || 0) + (v.kw2 || 0) + (v.kw3 || 0);
    if (v.kva === undefined && (v.kva1 != null || v.kva2 != null || v.kva3 != null)) v.kva = (v.kva1 || 0) + (v.kva2 || 0) + (v.kva3 || 0);
    if (v.pf != null && v.pf > 1.5) v.pf = v.pf / 100; // some controllers send PF × 100

    r.kwPct = v.kw != null && np.kw ? v.kw / np.kw * 100 : null;
    r.kvaPct = v.kva != null && np.kva ? v.kva / np.kva * 100 : null;
    r.headroom = v.kw != null && np.kw ? np.kw - v.kw : null;
    r.vImbLL = imbalance([v.vl12, v.vl23, v.vl31]);
    r.vImbLN = imbalance([v.vl1n, v.vl2n, v.vl3n]);
    r.iImb = imbalance([v.i1, v.i2, v.i3]);
    r.kwPhase = imbalance([v.kw1, v.kw2, v.kw3]);
    r.kvaPhase = imbalance([v.kva1, v.kva2, v.kva3]);
    // Live fuel per kWh, only when there is real load
    r.lPerKwh = v.fuelRate != null && v.kw != null && v.kw > 5 ? v.fuelRate / v.kw : null;
    r.hoursLeft = v.fuelL != null && v.fuelRate ? v.fuelL / v.fuelRate : null;
    // Service countdown
    if (np.svc && v.hours != null) {
      var since = np.svcAt != null ? v.hours - np.svcAt : v.hours % np.svc;
      r.service = { since: since, left: np.svc - since, pct: Math.max(0, Math.min(100, since / np.svc * 100)) };
    } else {
      r.service = null;
    }
    r.configured = !!(setup && Object.keys(setup.m || {}).length);
    return r;
  }

  // ---------- limits (from the parameter spec, scaled by the nameplate) ----------
  function band(pct, warnAt, alarmAt) {
    if (pct == null) return null;
    return pct > alarmAt ? 'alarm' : pct >= warnAt ? 'warn' : 'ok';
  }

  /** 'ok' | 'warn' | 'alarm' | null (no judgement possible). */
  function level(snap, key, value) {
    var np = snap.np, run = snap.running === true;
    if (value == null) return null;
    switch (key) {
      case 'kwPct': case 'kvaPct': return band(value, 90, 100);
      case 'kw': return np.kw ? band(value / np.kw * 100, 90, 100) : null;
      case 'kva': return np.kva ? band(value / np.kva * 100, 90, 100) : null;
      case 'kw1': case 'kw2': case 'kw3': return np.kw ? band(value / (np.kw / 3) * 100, 90, 100) : null;
      case 'kva1': case 'kva2': case 'kva3': return np.kva ? band(value / (np.kva / 3) * 100, 90, 100) : null;
      case 'i1': case 'i2': case 'i3': return np.i ? band(value / np.i * 100, 90, 100) : null;
      case 'hz': {
        if (!run || !np.hz) return null;
        var d = Math.abs(value - np.hz);
        return d > 2.5 ? 'alarm' : d > 1 ? 'warn' : 'ok';
      }
      case 'vl12': case 'vl23': case 'vl31': case 'vl1n': case 'vl2n': case 'vl3n': {
        var nom = key.slice(-1) === 'n' ? np.vln : np.v;
        if (!run || !nom) return null;
        var p = (value - nom) / nom * 100;
        return p < -15 || p > 10 ? 'alarm' : Math.abs(p) > 6 ? 'warn' : 'ok';
      }
      case 'pf': return run && snap.kwPct != null && snap.kwPct > 10 ? (value < 0.8 ? 'warn' : 'ok') : null;
      case 'rpm': {
        if (!run || !np.rpm) return null;
        var rp = value / np.rpm * 100;
        return rp < 85 || rp > 115 ? 'alarm' : rp < 97 || rp > 102 ? 'warn' : 'ok';
      }
      case 'oil': return run ? (value < 1.4 ? 'alarm' : value < 2.0 ? 'warn' : 'ok') : null;
      case 'coolant': return value >= 105 ? 'alarm' : value >= 98 ? 'warn' : 'ok';
      case 'batt': {
        var s = (np.dc || 24) / 24;
        return value < 22 * s || value > 32 * s ? 'alarm' : value < 24 * s || value > 30 * s ? 'warn' : 'ok';
      }
      case 'fuelPct': return value < 10 ? 'alarm' : value < 25 ? 'warn' : 'ok';
      case 'vImb': return run ? (value > 2 ? 'alarm' : value > 1 ? 'warn' : 'ok') : null;
      case 'iImb': return run && snap.kwPct != null && snap.kwPct > 10 ? (value > 15 ? 'alarm' : value > 10 ? 'warn' : 'ok') : null;
      case 'serviceLeft': return value < 0 ? 'alarm' : value < 50 ? 'warn' : 'ok';
      case 'hoursLeft': return value < 1 ? 'alarm' : value < 4 ? 'warn' : 'ok';
      default: return null;
    }
  }

  /** Text for the normal range, shown under a value. */
  function rangeText(snap, key) {
    var np = snap.np;
    function r1(x) { return Math.round(x * 10) / 10; }
    switch (key) {
      case 'hz': return np.hz ? r1(np.hz - 1) + ' – ' + r1(np.hz + 1) + ' Hz' : '';
      case 'rpm': return np.rpm ? Math.round(np.rpm * 0.97) + ' – ' + Math.round(np.rpm * 1.02) : '';
      case 'oil': return '≥ 2.0 bar';
      case 'coolant': return '< 98 °C';
      case 'batt': { var s = (np.dc || 24) / 24; return r1(24 * s) + ' – ' + r1(30 * s) + ' V'; }
      default: return '';
    }
  }

  // ---------- suggestions from sensor names ----------
  /** sensors: [{id, name, type, unit, value}] -> { m, run, notes } */
  function suggest(sensors) {
    var used = {};
    var m = {};
    ROLES.forEach(function (role) {
      var pick = null;
      if (role.type) {
        pick = sensors.filter(function (s) { return !used[s.id] && String(s.type).toLowerCase() === role.type; })[0] || null;
      }
      for (var i = 0; !pick && i < role.re.length; i++) {
        pick = sensors.filter(function (s) {
          if (used[s.id]) return false;
          var isPct = String(s.unit || '').trim() === '%';
          if (isPct && role.unit !== '%') return false; // "Total Load kW" in % is not kW
          return role.re[i].test(String(s.name || ''));
        })[0] || null;
      }
      if (!pick) return;
      used[pick.id] = true;
      var factor = 1;
      var unitText = String(pick.unit || '').toLowerCase();
      if (role.key === 'oil') {
        if (unitText.indexOf('kpa') >= 0 || /kpa/i.test(pick.name) || (pick.value != null && pick.value > 20)) factor = 0.01;
        else if (unitText.indexOf('psi') >= 0) factor = 0.0689476;
      }
      if (role.key === 'pf' && pick.value != null && pick.value > 1.5) factor = 0.01;
      m[role.key] = [[pick.id], factor];
    });

    var run = null;
    var ign = sensors.filter(function (s) { return String(s.type).toLowerCase() === 'engine operation'; })[0];
    if (ign) run = { s: [ign.id], op: '>', x: 0 };
    else if (m.rpm) run = { s: [m.rpm[0][0]], op: '>', x: 300 };
    else if (m.kw) run = { s: [m.kw[0][0]], op: '>', x: 1 };
    return { m: m, run: run };
  }

  // ---------- sites ----------
  function siteTotals(snaps) {
    var t = { count: snaps.length, running: 0, kw: 0, kwRated: 0, kva: 0, kvaRated: 0, fuelRate: 0, kwh: 0, hasKw: false, hasKva: false, hasFuel: false, hasKwh: false };
    snaps.forEach(function (s) {
      if (s.running === true) t.running++;
      if (s.roles.kw != null) { t.kw += s.roles.kw; t.hasKw = true; }
      if (s.np.kw) t.kwRated += s.np.kw;
      if (s.roles.kva != null) { t.kva += s.roles.kva; t.hasKva = true; }
      if (s.np.kva) t.kvaRated += s.np.kva;
      if (s.roles.fuelRate != null) { t.fuelRate += s.roles.fuelRate; t.hasFuel = true; }
      if (s.roles.kwh != null) { t.kwh += s.roles.kwh; t.hasKwh = true; }
    });
    t.loadPct = t.hasKw && t.kwRated ? t.kw / t.kwRated * 100 : null;
    t.kvaPct = t.hasKva && t.kvaRated ? t.kva / t.kvaRated * 100 : null;
    return t;
  }

  /** First day of the week for "This week" (0 = Sunday … 6 = Saturday), saved with the generators' setups. */
  function weekStart(units) {
    for (var i = 0; i < (units || []).length; i++) {
      var s = units[i].setup;
      if (s && isDay(s.ws)) return s.ws;
    }
    var d = window.EPOWER_CONFIG && window.EPOWER_CONFIG.WEEK_START;
    return isDay(d) ? d : 1;
  }

  /** Company name printed on reports, saved with the generators' setups (Configuration → Report settings). */
  function reportCompany(units) {
    for (var i = 0; i < (units || []).length; i++) {
      var s = units[i].setup;
      if (s && s.co) return s.co;
    }
    return (window.EPOWER_CONFIG && window.EPOWER_CONFIG.REPORT_COMPANY) || '';
  }

  window.Model = {
    ROLES: ROLES, ROLE: ROLE, GROUPS: GROUPS, NAMEPLATE_FIELDS: NAMEPLATE_FIELDS, INVALID: INVALID,
    emptySetup: emptySetup, parseSetup: parseSetup, serializeSetup: serializeSetup,
    nameplate: nameplate, snapshot: snapshot, level: level, rangeText: rangeText,
    suggest: suggest, siteTotals: siteTotals, weekStart: weekStart, reportCompany: reportCompany, sensorValue: sensorValue, isRunning: isRunning
  };
})();
