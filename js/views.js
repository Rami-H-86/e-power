/*
 * Stage 2 screens:
 *   - Generators list grouped by site, with site totals
 *   - Generator dashboard (Overview / Electrical / Engine / Fuel)
 *   - Setup panel for the owner (nameplate, site, running rule, value mapping, copy)
 * app.js calls these with a context object: { api, state, esc, t, toast, errorMessage,
 *   showError, led, go, loadLive }.
 */
(function () {
  var M = window.Model;
  var CONFIG = window.EPOWER_CONFIG;

  var DEC = { kw: 1, kva: 1, kvar: 1, pf: 2, hz: 1, kwh: 0, rpm: 0, oil: 1, coolant: 0, batt: 1, hours: 0, alarm: 0, opstate: 0,
    fuelRate: 1, fuelTotal: 0, fuelPct: 0, fuelL: 0, i1: 0, i2: 0, i3: 0, kw1: 1, kw2: 1, kw3: 1, kva1: 1, kva2: 1, kva3: 1,
    vl12: 0, vl23: 0, vl31: 0, vl1n: 0, vl2n: 0, vl3n: 0 };

  function fmt(v, d) {
    if (v == null || !isFinite(v)) return '—';
    d = d == null ? 1 : d;
    return new Intl.NumberFormat(I18N.lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  }
  function unitById(state, id) { return state.units.filter(function (u) { return u.id === id; })[0]; }
  function snapOf(state, u) { return M.snapshot(u, state.live[u.id]); }

  // ---------- small building blocks ----------
  function dot(level) { return '<span class="lvl ' + (level || 'none') + '" aria-hidden="true"></span>'; }

  function runChip(ctx, snap, comms) {
    var t = ctx.t;
    if (snap.running == null) return '<span class="chip unknown">' + ctx.esc(t('run.unknown')) + '</span>';
    var label = snap.running ? t('run.running') : t('run.stopped');
    if (comms === 'offline' || comms === 'never') label = t('run.lastKnown', { state: label });
    return '<span class="chip ' + (snap.running ? 'running' : 'stopped') + '"><span class="d"></span>' + ctx.esc(label) + '</span>';
  }

  function commsChip(ctx, comms, unit) {
    return '<span class="chip comms ' + comms + '">' + ctx.led(comms) + ctx.esc(ctx.t('status.' + comms)) + '</span>' +
      '<span class="muted small" title="' + ctx.esc(I18N.absoluteTime(unit.lastTime)) + '">' + ctx.esc(ctx.t('detail.updated', { time: I18N.relativeTime(unit.lastTime) })) + '</span>';
  }

  /** A value tile. value undefined = not set up, null = not reported. */
  function tile(ctx, opts) {
    var esc = ctx.esc;
    if (opts.value == null) {
      return '<div class="tile nodata"><div class="k">' + dot('none') + esc(opts.label) + '</div>' +
        '<div class="val"><span class="n">' + esc(opts.emptyText || ctx.t('detail.notReported')) + '</span></div>' +
        (opts.emptyFoot ? '<div class="foot">' + esc(opts.emptyFoot) + '</div>' : '') + '</div>';
    }
    return '<div class="tile"><div class="k">' + dot(opts.level) + esc(opts.label) + '</div>' +
      '<div class="val"><span class="n">' + esc(opts.text != null ? opts.text : fmt(opts.value, opts.dec)) + '</span>' +
      (opts.unit ? '<span class="u">' + esc(opts.unit) + '</span>' : '') + '</div>' +
      (opts.foot ? '<div class="foot">' + esc(opts.foot) + '</div>' : '') + '</div>';
  }

  function roleTile(ctx, snap, key, extra) {
    var r = M.ROLE[key];
    var v = snap.roles[key];
    extra = extra || {};
    return tile(ctx, {
      label: ctx.t('role.' + key), value: v, unit: r.unit, dec: DEC[key],
      level: M.level(snap, key, v), foot: extra.foot != null ? extra.foot : M.rangeText(snap, key)
    });
  }

  function kv(ctx, label, value, unit, dec, level) {
    var esc = ctx.esc;
    var val = value == null
      ? '<span class="v muted-it">' + esc(ctx.t('detail.notReported')) + '</span>'
      : '<span class="v">' + (level ? dot(level) : '') + esc(fmt(value, dec)) + (unit ? ' ' + esc(unit) : '') + '</span>';
    return '<div class="kv"><span class="k">' + esc(label) + '</span>' + val + '</div>';
  }

  function gauge(pct, level) {
    var r = 54, c = 2 * Math.PI * r;
    var p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    var color = level === 'alarm' ? 'var(--alarm)' : level === 'warn' ? 'var(--amber)' : 'var(--run)';
    return '<svg class="gauge-svg" viewBox="0 0 132 132" aria-hidden="true">' +
      '<circle cx="66" cy="66" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="12"/>' +
      '<circle cx="66" cy="66" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="12" stroke-linecap="round"' +
      ' stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - p / 100)).toFixed(1) + '" transform="rotate(-90 66 66)"/></svg>';
  }

  // ---------- generators list, grouped by site ----------
  function renderGeneratorList(list, ctx, gens) {
    var state = ctx.state, esc = ctx.esc, t = ctx.t;
    var groups = {};
    gens.forEach(function (u) {
      var site = (u.setup && u.setup.site) || '';
      (groups[site] = groups[site] || []).push(u);
    });
    var names = Object.keys(groups).sort(function (a, b) {
      if (!a) return 1; if (!b) return -1; return a.localeCompare(b);
    });
    var anySite = names.some(function (n) { return n; });

    list.innerHTML = names.map(function (site) {
      var units = groups[site];
      var snaps = units.map(function (u) { return snapOf(state, u); });
      var head = '';
      if (anySite) {
        var tot = M.siteTotals(snaps);
        var parts = [t('site.running', { n: tot.running, total: tot.count })];
        if (tot.hasKw) parts.push(fmt(tot.kw, 0) + ' kW' + (tot.kwRated ? ' / ' + fmt(tot.kwRated, 0) + ' kW' : '') + (tot.loadPct != null ? ' (' + fmt(tot.loadPct, 0) + '%)' : ''));
        if (tot.hasKva) parts.push(fmt(tot.kva, 0) + ' kVA' + (tot.kvaRated ? ' / ' + fmt(tot.kvaRated, 0) + ' kVA' : '') + (tot.kvaPct != null ? ' (' + fmt(tot.kvaPct, 0) + '%)' : ''));
        if (tot.hasFuel) parts.push(fmt(tot.fuelRate, 1) + ' L/h');
        if (tot.hasKwh) parts.push(t('site.kwh', { kwh: fmt(tot.kwh, 0) }));
        head = '<div class="site-head"><span class="site-name"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-5.8-7-11a7 7 0 0114 0c0 5.2-7 11-7 11z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' +
          esc(site || t('site.none')) + '</span>' +
          (units.length > 1 || site ? '<span class="site-totals">' + parts.map(esc).join('<span class="sep">·</span>') + '</span>' : '') + '</div>';
      }
      return '<section class="site-group">' + head + '<ul class="unit-list gen-list">' + units.map(function (u, i) {
        var snap = snaps[i];
        var comms = window.Units.status(u);
        var load = snap.kwPct;
        var loadLevel = M.level(snap, 'kwPct', load);
        function bar(val, pct, lv, unit, title) {
          return '<span class="loadbar" title="' + esc(title) + '"><span class="bar"><span class="fill ' + (lv || '') + '" style="width:' + Math.max(0, Math.min(100, pct || 0)).toFixed(0) + '%"></span></span>' +
            '<span class="num">' + esc(fmt(val, 0)) + ' ' + unit + (pct != null ? ' · ' + esc(fmt(pct, 0)) + '%' : '') + '</span></span>';
        }
        var loadCell = snap.roles.kw != null || snap.roles.kva != null
          ? (snap.roles.kw != null ? bar(snap.roles.kw, load, loadLevel, 'kW', t('detail.kwLoad')) : '') +
            (snap.roles.kva != null ? bar(snap.roles.kva, snap.kvaPct, M.level(snap, 'kvaPct', snap.kvaPct), 'kVA', t('detail.kvaLoad')) : '')
          : '<span class="muted small">' + esc(snap.configured ? t('detail.noLoad') : t('list.notSetUp')) + '</span>';
        var fuel = snap.roles.fuelPct != null
          ? '<span class="num">' + esc(fmt(snap.roles.fuelPct, 0)) + '% ' + esc(t('list.fuelLevel')) + '</span>'
          : snap.roles.fuelRate != null ? '<span class="num">' + esc(fmt(snap.roles.fuelRate, 1)) + ' L/h</span>' : '<span></span>';
        return '<li><button class="gen-row" data-open="' + u.id + '">' + ctx.led(comms) +
          '<span class="gen-name">' + esc(u.name) + '</span>' +
          '<span class="gen-run">' + runChip(ctx, snap, comms) + '</span>' +
          '<span class="gen-load">' + loadCell + '</span>' +
          '<span class="gen-fuel">' + fuel + '</span>' +
          '<span class="unit-time" title="' + esc(I18N.absoluteTime(u.lastTime)) + '">' + esc(I18N.relativeTime(u.lastTime)) + '</span>' +
          '</button></li>';
      }).join('') + '</ul></section>';
    }).join('');

    list.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () { ctx.go('#gen-' + b.dataset.open); });
    });
  }

  // ---------- generator dashboard ----------
  var TABS = ['overview', 'electrical', 'engine', 'fuel'];
  var detailTimer = null;

  function stopDetail() { clearInterval(detailTimer); detailTimer = null; }

  function renderDetail(page, ctx, unitId) {
    stopDetail();
    var u = unitById(ctx.state, unitId);
    if (!u) { ctx.go('#generators'); return; }
    var tab = ctx.state.detailTab && TABS.indexOf(ctx.state.detailTab) >= 0 ? ctx.state.detailTab : 'overview';
    page.innerHTML = '<div id="detail"></div>';
    function draw() {
      var box = document.getElementById('detail');
      if (!box) { stopDetail(); return; }
      box.innerHTML = detailHtml(ctx, u, tab);
      box.querySelectorAll('[data-tab]').forEach(function (b) {
        b.addEventListener('click', function () {
          tab = b.dataset.tab; ctx.state.detailTab = tab; draw();
          var nb = document.querySelector('[data-tab="' + tab + '"]'); if (nb) nb.focus();
        });
      });
      var back = box.querySelector('[data-act="back"]');
      if (back) back.addEventListener('click', function () { ctx.go('#generators'); });
      box.querySelectorAll('[data-act="setup"]').forEach(function (b) {
        b.addEventListener('click', function () { ctx.go('#setup-' + u.id); });
      });
    }
    draw();
    function refresh() {
      if (document.hidden) return;
      ctx.loadLive([u.id]).then(draw).catch(function (e) { if (e && e.kind === 'session') ctx.showError(e); });
    }
    refresh();
    detailTimer = setInterval(refresh, (CONFIG.DETAIL_REFRESH_SECONDS || 30) * 1000);
  }

  function detailHtml(ctx, u, tab) {
    var esc = ctx.esc, t = ctx.t;
    var snap = snapOf(ctx.state, u);
    var np = snap.np, v = snap.roles;
    var comms = window.Units.status(u);
    var haveLive = !!ctx.state.live[u.id];

    var np_items = [];
    if (np.kva) np_items.push([t('strip.kva'), fmt(np.kva, 0) + ' kVA']);
    if (np.kw) np_items.push([t('strip.kw'), fmt(np.kw, 0) + ' kW']);
    if (np.hz) np_items.push([t('strip.hz'), np.hz + ' Hz']);
    if (np.v) np_items.push([t('strip.v'), fmt(np.v, 0) + ' V']);
    if (np.i) np_items.push([t('strip.i'), fmt(np.i, 0) + ' A']);
    if (np.model) np_items.push([t('strip.model'), np.model]);

    var head =
      '<button class="crumb" data-act="back">← ' + esc(t('nav.customer')) + '</button>' +
      '<div class="assethead"><div class="idblock"><h1>' + esc(u.name) + '</h1>' +
      '<div class="sub">' + (snap.setup && snap.setup.site ? '<span>' + esc(snap.setup.site) + '</span><span class="sep">·</span>' : '') +
      runChip(ctx, snap, comms) + commsChip(ctx, comms, u) + '</div></div>' +
      (np_items.length ? '<div class="nameplate">' + np_items.map(function (x) {
        return '<div class="npitem"><div class="k">' + esc(x[0]) + '</div><div class="v">' + esc(x[1]) + '</div></div>';
      }).join('') + '</div>' : '') + '</div>';

    var notes = '';
    if (!snap.configured) {
      notes += '<div class="notice">' + esc(ctx.state.isOwner ? t('detail.notSetUpOwner') : t('detail.notSetUp')) +
        (ctx.state.isOwner ? ' <button class="btn small" data-act="setup">' + esc(t('setup.open')) + '</button>' : '') + '</div>';
    } else if (!haveLive) {
      notes += '<div class="notice">' + esc(t('detail.noLive')) + '</div>';
    }
    if (comms === 'offline' || comms === 'never') notes += '<div class="notice">' + esc(t('detail.offlineNote')) + '</div>';

    var tabs = '<div class="dtabs" role="tablist">' + TABS.map(function (k) {
      return '<button role="tab" class="dtab' + (k === tab ? ' active' : '') + '" aria-selected="' + (k === tab) + '" data-tab="' + k + '">' + esc(t('tab.' + k)) + '</button>';
    }).join('') + '</div>';

    var body = tab === 'electrical' ? electricalHtml(ctx, snap) : tab === 'engine' ? engineHtml(ctx, snap) : tab === 'fuel' ? fuelHtml(ctx, snap) : overviewHtml(ctx, snap);
    var ownerBar = ctx.state.isOwner && snap.configured
      ? '<div class="ownerbar"><button class="btn small ghost" data-act="setup">' + esc(t('setup.edit')) + '</button></div>' : '';
    return head + notes + tabs + '<div class="dpane' + (comms === 'offline' ? ' stale' : '') + '">' + body + '</div>' + ownerBar;
  }

  function overviewHtml(ctx, snap) {
    var t = ctx.t, v = snap.roles, np = snap.np;
    var tiles = '<div class="tilerow">' +
      roleTile(ctx, snap, 'kw', { foot: loadFoot(ctx, snap.kwPct, np.kw, 'kW') }) +
      roleTile(ctx, snap, 'kva', { foot: loadFoot(ctx, snap.kvaPct, np.kva, 'kVA') }) +
      roleTile(ctx, snap, 'hz') +
      roleTile(ctx, snap, 'pf', { foot: np.pfRated ? t('detail.ratedPf', { pf: fmt(np.pfRated, 2) }) : '' }) +
      roleTile(ctx, snap, 'kwh', { foot: t('detail.lifetimeMeter') }) +
      '</div>';
    var loadLevel = M.level(snap, 'kwPct', snap.kwPct);
    var loadPanel = '<div class="panel"><div class="phead"><h3>' + ctx.esc(t('detail.load')) + '</h3><span class="hint">' + ctx.esc(t('detail.againstRating')) + '</span></div>' +
      '<div class="pbody gaugewrap"><div class="gauge">' + gauge(snap.kwPct, loadLevel) +
      '<div class="mid"><div class="p">' + ctx.esc(snap.kwPct == null ? '—' : fmt(snap.kwPct, 0) + '%') + '</div><div class="l">' + ctx.esc(t('detail.kwLoad')) + '</div></div></div>' +
      '<div class="gaugefacts">' +
      kv(ctx, t('detail.kwLoad'), snap.kwPct, '%', 1, loadLevel) +
      kv(ctx, t('detail.kvaLoad'), snap.kvaPct, '%', 1, M.level(snap, 'kvaPct', snap.kvaPct)) +
      kv(ctx, t('detail.headroom'), snap.headroom, 'kW', 0) +
      (np.kw ? '' : '<p class="hint">' + ctx.esc(t('detail.needRating')) + '</p>') +
      '</div></div></div>';
    var engine = '<div class="panel"><div class="phead"><h3>' + ctx.esc(t('detail.engineSnap')) + '</h3><span class="hint">' + ctx.esc(t('detail.latest')) + '</span></div><div class="pbody">' +
      kv(ctx, t('role.rpm'), v.rpm, 'rpm', 0, M.level(snap, 'rpm', v.rpm)) +
      kv(ctx, t('role.oil'), v.oil, 'bar', 1, M.level(snap, 'oil', v.oil)) +
      kv(ctx, t('role.coolant'), v.coolant, '°C', 0, M.level(snap, 'coolant', v.coolant)) +
      kv(ctx, t('role.batt'), v.batt, 'V', 1, M.level(snap, 'batt', v.batt)) +
      kv(ctx, t('role.hours'), v.hours, 'h', 0) +
      kv(ctx, t('role.fuelRate'), v.fuelRate, 'L/h', 1) +
      (v.fuelPct != null ? kv(ctx, t('role.fuelPct'), v.fuelPct, '%', 0, M.level(snap, 'fuelPct', v.fuelPct)) : '') +
      '</div></div>';
    return tiles + '<div class="cols2">' + loadPanel + engine + '</div>';
  }

  /** "26% of 366 kW rated" under a power tile. */
  function loadFoot(ctx, pct, rated, unit) {
    if (!rated) return '';
    var r = fmt(rated, 0) + ' ' + unit;
    return pct != null ? ctx.t('detail.pctOfRated', { pct: fmt(pct, 1), x: r }) : ctx.t('detail.ofRated', { x: r });
  }

  /** kW and kVA load against the rating, with headroom. */
  function loadPanel(ctx, snap) {
    var t = ctx.t, esc = ctx.esc, np = snap.np, v = snap.roles;
    function row(label, pct, val, rated, unit) {
      if (val == null) return '';
      var lv = M.level(snap, 'kwPct', pct);
      var w = Math.max(0, Math.min(100, pct || 0)).toFixed(0);
      return '<div class="lrow"><span class="lk">' + esc(label) + '</span>' +
        '<span class="lbar"><span class="fill ' + (lv || '') + '" style="width:' + w + '%"></span></span>' +
        '<span class="lv">' + (pct != null ? esc(fmt(pct, 1)) + '%' : '—') + '</span>' +
        '<span class="lx">' + esc(fmt(val, 1) + ' / ' + (rated ? fmt(rated, 0) : '—') + ' ' + unit) +
        (rated ? ' · ' + esc(t('detail.headroomShort', { x: fmt(rated - val, 0) + ' ' + unit })) : '') + '</span></div>';
    }
    var rows = row(t('detail.kwLoad'), snap.kwPct, v.kw, np.kw, 'kW') + row(t('detail.kvaLoad'), snap.kvaPct, v.kva, np.kva, 'kVA');
    if (!rows) return '';
    return '<div class="panel"><div class="phead"><h3>' + esc(t('detail.load')) + '</h3><span class="hint">' + esc(t('detail.againstRating')) + '</span></div>' +
      '<div class="pbody loadrows">' + rows + (np.kw && np.kva ? '' : '<p class="hint">' + esc(t('detail.needRating')) + '</p>') + '</div></div>';
  }

  function electricalHtml(ctx, snap) {
    var t = ctx.t, esc = ctx.esc, v = snap.roles;
    var np = snap.np;
    var tiles = '<div class="tilerow">' + roleTile(ctx, snap, 'kw', { foot: loadFoot(ctx, snap.kwPct, np.kw, 'kW') }) +
      roleTile(ctx, snap, 'kva', { foot: loadFoot(ctx, snap.kvaPct, np.kva, 'kVA') }) + roleTile(ctx, snap, 'kvar', { foot: '' }) +
      roleTile(ctx, snap, 'hz') + roleTile(ctx, snap, 'pf', { foot: '' }) + '</div>' + loadPanel(ctx, snap);
    var rows = [
      { label: t('phase.vll'), keys: ['vl12', 'vl23', 'vl31'], unit: 'V', imb: snap.vImbLL, imbKey: 'vImb' },
      { label: t('phase.vln'), keys: ['vl1n', 'vl2n', 'vl3n'], unit: 'V', imb: snap.vImbLN, imbKey: 'vImb' },
      { label: t('phase.current'), keys: ['i1', 'i2', 'i3'], unit: 'A', imb: snap.iImb, imbKey: 'iImb' },
      { label: t('phase.kw'), keys: ['kw1', 'kw2', 'kw3'], unit: 'kW', imb: snap.kwPhase },
      { label: t('phase.kva'), keys: ['kva1', 'kva2', 'kva3'], unit: 'kVA', imb: snap.kvaPhase }
    ].filter(function (r) { return r.keys.some(function (k) { return v[k] !== undefined; }); });

    var table = rows.length
      ? '<div class="table-wrap"><table class="phase"><thead><tr><th>' + esc(t('phase.measure')) + '</th><th>L1 <span class="phcol">/ L1–L2</span></th><th>L2 <span class="phcol">/ L2–L3</span></th><th>L3 <span class="phcol">/ L3–L1</span></th><th>' + esc(t('phase.avg')) + '</th><th>' + esc(t('phase.imbalance')) + '</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + esc(r.label) + ' <span class="phcol">' + esc(r.unit) + '</span></td>' + r.keys.map(function (k) {
            var lv = M.level(snap, k, v[k]);
            return '<td class="' + (lv === 'alarm' ? 'badc' : lv === 'warn' ? 'warnc' : '') + '">' + (v[k] == null ? '<span class="muted">—</span>' : esc(fmt(v[k], DEC[k]))) + '</td>';
          }).join('') +
          '<td>' + esc(r.imb ? fmt(r.imb.avg, r.unit === 'V' || r.unit === 'A' ? 0 : 1) : '—') + '</td>' +
          '<td class="bal">' + (r.imb ? (function () {
            var lv = r.imbKey ? M.level(snap, r.imbKey, r.imb.pct) : null;
            return '<span class="' + (lv === 'alarm' ? 'badc' : lv === 'warn' ? 'warnc' : lv === 'ok' ? 'okc' : '') + '">' + esc(fmt(r.imb.pct, 1)) + '%</span>';
          })() : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="tablenote">' + esc(t('phase.note')) + '</p>'
      : '<div class="pbody muted">' + esc(t('phase.none')) + '</div>';
    return tiles + '<div class="panel"><div class="phead"><h3>' + esc(t('phase.title')) + '</h3><span class="hint">' + esc(t('detail.latest')) + '</span></div>' + table + '</div>';
  }

  function engineHtml(ctx, snap) {
    var t = ctx.t, esc = ctx.esc, v = snap.roles, np = snap.np;
    var tiles = '<div class="tilerow">' + roleTile(ctx, snap, 'rpm') + roleTile(ctx, snap, 'oil') + roleTile(ctx, snap, 'coolant') +
      roleTile(ctx, snap, 'batt') + roleTile(ctx, snap, 'hours', { foot: t('detail.counter') }) +
      tile(ctx, { label: t('role.alarm'), value: v.alarm, dec: 0, level: null, foot: v.alarm ? t('detail.alarmMeaning') : t('detail.noAlarm') }) +
      '</div>';
    var svc;
    if (snap.service) {
      var lv = M.level(snap, 'serviceLeft', snap.service.left);
      svc = kv(ctx, t('svc.total'), v.hours, 'h', 0) +
        kv(ctx, t('svc.since'), snap.service.since, 'h', 0) +
        kv(ctx, t('svc.interval'), np.svc, 'h', 0) +
        kv(ctx, t('svc.left'), snap.service.left, 'h', 0, lv) +
        '<div class="svc"><div class="svcbar"><div class="f ' + (lv || '') + '" style="width:' + snap.service.pct.toFixed(0) + '%"></div></div><span class="num">' + esc(fmt(snap.service.pct, 0)) + '%</span></div>' +
        (np.svcAt == null ? '<p class="hint">' + esc(t('svc.noLast')) + '</p>' : '');
    } else {
      svc = '<p class="muted">' + esc(np.svc ? t('svc.noHours') : t('svc.noInterval')) + '</p>';
    }
    return tiles + '<div class="panel"><div class="phead"><h3>' + esc(t('svc.title')) + '</h3></div><div class="pbody">' + svc + '</div></div>';
  }

  function fuelHtml(ctx, snap) {
    var t = ctx.t, v = snap.roles, np = snap.np;
    var hasLevel = v.fuelPct !== undefined || v.fuelL !== undefined;
    var tiles = '<div class="tilerow">';
    if (hasLevel) {
      tiles += tile(ctx, { label: t('role.fuelPct'), value: v.fuelPct, unit: '%', dec: 0, level: M.level(snap, 'fuelPct', v.fuelPct),
        foot: v.fuelL != null ? fmt(v.fuelL, 0) + ' L' + (np.tank ? ' / ' + fmt(np.tank, 0) + ' L' : '') : (np.tank ? '' : t('fuel.needTank')) });
      tiles += tile(ctx, { label: t('fuel.hoursLeft'), value: snap.hoursLeft, unit: 'h', dec: 1, level: M.level(snap, 'hoursLeft', snap.hoursLeft),
        foot: t('fuel.atRate'), emptyText: snap.running ? t('detail.notReported') : t('fuel.notRunning') });
    } else {
      tiles += tile(ctx, { label: t('role.fuelPct'), value: null, emptyText: t('fuel.noSensor'), emptyFoot: t('fuel.noSensorFoot') });
    }
    tiles += roleTile(ctx, snap, 'fuelRate', { foot: snap.kwPct != null ? t('fuel.atLoad', { pct: fmt(snap.kwPct, 0) }) : '' });
    tiles += roleTile(ctx, snap, 'fuelTotal', { foot: t('detail.counter') });
    tiles += tile(ctx, { label: t('fuel.perKwh'), value: snap.lPerKwh, unit: 'L/kWh', dec: 3, foot: t('fuel.perKwhFoot'),
      emptyText: t('fuel.needLoad') });
    tiles += '</div>';
    return tiles + '<div class="notice">' + ctx.esc(t('fuel.periodLater')) + '</div>';
  }

  // ---------- setup panel (owner) ----------
  function renderSetup(page, ctx, unitId) {
    stopDetail();
    var esc = ctx.esc, t = ctx.t, state = ctx.state;
    var u = unitById(state, unitId);
    if (!u) { ctx.go('#configuration'); return; }
    page.innerHTML = '<button class="crumb" data-act="back">← ' + esc(t('nav.config')) + '</button>' +
      '<h1 class="setup-title">' + esc(t('setup.title', { name: u.name })) + '</h1>' +
      '<p class="loading-text"><span class="spinner" aria-hidden="true"></span>' + esc(t('setup.loading')) + '</p>';
    page.querySelector('[data-act="back"]').addEventListener('click', function () { ctx.go('#configuration'); });

    window.Units.loadSensors(ctx.api, u.id).then(function (data) {
      var setup = u.setup ? JSON.parse(JSON.stringify(u.setup)) : M.emptySetup();
      var isNew = !u.setup;
      if (isNew) setup.np = JSON.parse(JSON.stringify(CONFIG.DEFAULT_NAMEPLATE || {}));
      setupForm(page, ctx, u, setup, data, isNew);
    }).catch(function (e) {
      if (e && e.kind === 'session') return ctx.showError(e);
      page.querySelector('.loading-text').outerHTML = '<p class="inline-error">' + esc(ctx.errorMessage(e)) + '</p>';
    });
  }

  function setupForm(page, ctx, u, setup, data, isNew) {
    var esc = ctx.esc, t = ctx.t, state = ctx.state;
    var sensors = data.sensors, values = data.values;
    var byId = {};
    sensors.forEach(function (s) { byId[s.id] = s; });

    function sensorOptions(selected) {
      return '<option value="">' + esc(t('setup.none')) + '</option>' + sensors.map(function (s) {
        var val = s.value == null ? '—' : fmt(s.value, Math.abs(s.value) < 10 ? 2 : 1) + (s.unit ? ' ' + s.unit : '');
        return '<option value="' + s.id + '"' + (String(selected) === String(s.id) ? ' selected' : '') + '>' + esc(s.name + '  (' + val + ')') + '</option>';
      }).join('');
    }

    var sites = {};
    state.units.forEach(function (x) { if (x.setup && x.setup.site) sites[x.setup.site] = true; });

    function npInput(key, type, extra) {
      var val = setup.np[key] == null ? '' : setup.np[key];
      return '<label class="field"><span>' + esc(t('np.' + key)) + '</span>' +
        (type === 'select'
          ? '<select data-np="' + key + '">' + extra.map(function (o) { return '<option value="' + o + '"' + (String(val) === String(o) ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>'
          : '<input data-np="' + key + '" type="' + type + '" value="' + esc(val) + '"' + (extra ? ' placeholder="' + esc(extra) + '"' : '') + (type === 'number' ? ' step="any" min="0"' : '') + '>') +
        '</label>';
    }

    var npDerived = M.nameplate(setup);
    var html =
      '<button class="crumb" data-act="back">← ' + esc(t('nav.config')) + '</button>' +
      '<div class="setup-head"><h1 class="setup-title">' + esc(t('setup.title', { name: u.name })) + '</h1>' +
      '<div class="setup-actions"><button class="btn" data-act="suggest">' + esc(t('setup.suggest')) + '</button>' +
      '<button class="btn primary" data-act="save">' + esc(t('setup.save')) + '</button></div></div>' +
      '<p class="hint">' + esc(t('setup.intro', { n: sensors.length })) + '</p>' +
      (isNew ? '<div class="notice">' + esc(t('setup.newNote')) + '</div>' : '') +

      '<section class="panel"><div class="phead"><h3>' + esc(t('setup.nameplate')) + '</h3><span class="hint">' + esc(t('setup.nameplateHint')) + '</span></div><div class="pbody grid-fields">' +
      npInput('kva', 'number') + npInput('kw', 'number') + npInput('hz', 'select', ['', 50, 60]) +
      npInput('rpm', 'number', npDerived.rpm ? String(npDerived.rpm) : '') + npInput('v', 'number') +
      npInput('i', 'number', npDerived.i ? String(npDerived.i) : '') + npInput('dc', 'select', [24, 12]) +
      npInput('tank', 'number') + npInput('svc', 'number') + npInput('svcAt', 'number') + npInput('model', 'text', 'DSE 7320') +
      '<label class="field"><span>' + esc(t('np.site')) + '</span><input data-site type="text" list="site-list" value="' + esc(setup.site || '') + '" placeholder="' + esc(t('setup.sitePlaceholder')) + '">' +
      '<datalist id="site-list">' + Object.keys(sites).map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></label>' +
      '</div></section>' +

      '<section class="panel"><div class="phead"><h3>' + esc(t('setup.running')) + '</h3><span class="hint">' + esc(t('setup.runningHint')) + '</span></div><div class="pbody run-rule">' +
      '<label class="field wide"><span>' + esc(t('setup.runSensor')) + '</span><select data-run="s">' + sensorOptions(setup.run ? setup.run.s[0] : '') + '</select></label>' +
      '<label class="field"><span>' + esc(t('setup.runOp')) + '</span><select data-run="op"><option value=">"' + (!setup.run || setup.run.op !== '=' ? ' selected' : '') + '>' + esc(t('setup.opGt')) + '</option><option value="="' + (setup.run && setup.run.op === '=' ? ' selected' : '') + '>' + esc(t('setup.opEq')) + '</option></select></label>' +
      '<label class="field"><span>' + esc(t('setup.runValue')) + '</span><input data-run="x" type="number" step="any" value="' + esc(setup.run ? setup.run.x : 0) + '"></label>' +
      '<p class="run-now" id="run-now"></p></div></section>' +

      M.GROUPS.map(function (g) {
        return '<section class="panel"><div class="phead"><h3>' + esc(t('group.' + g)) + '</h3><span class="hint">' + esc(t('setup.mapHint')) + '</span></div>' +
          '<div class="map-table">' + M.ROLES.filter(function (r) { return r.group === g; }).map(function (r) {
            var e = setup.m[r.key] || [[], 1];
            var ids = e[0].length ? e[0] : [''];
            return '<div class="map-row" data-role="' + r.key + '"><div class="map-label">' + esc(t('role.' + r.key)) +
              (r.unit ? ' <span class="muted">(' + esc(r.unit) + ')</span>' : '') + (r.kind === 'counter' ? '<span class="tag">' + esc(t('setup.counter')) + '</span>' : '') + '</div>' +
              '<div class="map-sensors">' + ids.map(function (id) { return '<select data-sensor>' + sensorOptions(id) + '</select>'; }).join('') +
              '<button class="link small" data-act="add-sensor">' + esc(t('setup.addSensor')) + '</button></div>' +
              '<label class="map-factor"><span>×</span><input data-factor type="number" step="any" value="' + esc(e[1] == null ? 1 : e[1]) + '" aria-label="' + esc(t('setup.factor')) + '"></label>' +
              '<div class="map-preview" data-preview></div></div>';
          }).join('') + '</div></section>';
      }).join('') +

      copySection(ctx, u) +
      '<div class="setup-foot"><button class="btn primary" data-act="save">' + esc(t('setup.save')) + '</button></div>';
    page.innerHTML = '<div id="setup-root">' + html + '</div>';
    var root = page.querySelector('#setup-root');

    // ----- read the form back -----
    function readForm() {
      var s = M.emptySetup();
      root.querySelectorAll('[data-np]').forEach(function (inp) { s.np[inp.dataset.np] = inp.value.trim(); });
      s.site = root.querySelector('[data-site]').value.trim();
      var runS = root.querySelector('[data-run="s"]').value;
      s.run = runS ? { s: [Number(runS)], op: root.querySelector('[data-run="op"]').value, x: root.querySelector('[data-run="x"]').value } : null;
      root.querySelectorAll('.map-row').forEach(function (row) {
        var ids = [];
        row.querySelectorAll('[data-sensor]').forEach(function (sel) { if (sel.value) ids.push(Number(sel.value)); });
        if (ids.length) s.m[row.dataset.role] = [ids, row.querySelector('[data-factor]').value];
      });
      return s;
    }

    function preview() {
      var s = M.parseSetup(M.serializeSetup(readForm()));
      var snap = M.snapshot({ setup: s }, values);
      root.querySelectorAll('.map-row').forEach(function (row) {
        var k = row.dataset.role;
        var val = snap.roles[k];
        var out = row.querySelector('[data-preview]');
        if (val === undefined) { out.textContent = ''; out.className = 'map-preview'; return; }
        var lv = M.level(snap, k, val);
        out.className = 'map-preview ' + (lv || '');
        out.textContent = val == null ? t('detail.notReported') : fmt(val, DEC[k]) + (M.ROLE[k].unit ? ' ' + M.ROLE[k].unit : '');
      });
      var rn = root.querySelector('#run-now');
      rn.textContent = snap.running == null ? t('setup.runNowUnknown') : t('setup.runNow', { state: snap.running ? t('run.running') : t('run.stopped') });
    }

    root.addEventListener('input', preview);
    root.addEventListener('change', preview);
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'back') ctx.go('#configuration');
      if (act === 'add-sensor') {
        e.preventDefault();
        var sel = document.createElement('select');
        sel.setAttribute('data-sensor', '');
        sel.innerHTML = sensorOptions('');
        b.parentNode.insertBefore(sel, b);
        sel.focus();
      }
      if (act === 'suggest') {
        var sg = M.suggest(sensors);
        var filled = 0;
        root.querySelectorAll('.map-row').forEach(function (row) {
          var cur = Array.prototype.some.call(row.querySelectorAll('[data-sensor]'), function (s) { return s.value; });
          var e2 = sg.m[row.dataset.role];
          if (cur || !e2) return;
          row.querySelector('[data-sensor]').value = String(e2[0][0]);
          row.querySelector('[data-factor]').value = e2[1];
          filled++;
        });
        var runSel = root.querySelector('[data-run="s"]');
        if (!runSel.value && sg.run) {
          runSel.value = String(sg.run.s[0]);
          root.querySelector('[data-run="op"]').value = sg.run.op;
          root.querySelector('[data-run="x"]').value = sg.run.x;
          filled++;
        }
        preview();
        ctx.toast(t('setup.suggested', { n: filled }));
      }
      if (act === 'save') save(b);
      if (act === 'copy') copyTo(b);
    });

    function save(btn) {
      var s = readForm();
      btn.disabled = true;
      return window.Units.saveSetup(ctx.api, u, s).then(function () {
        ctx.toast(t('setup.saved', { name: u.name }));
      }).catch(function (e) {
        if (e && e.kind === 'session') return ctx.showError(e);
        ctx.toast(t('setup.saveFailed', { reason: ctx.errorMessage(e) }), 'error');
        throw e;
      }).then(function () { btn.disabled = false; }, function () { btn.disabled = false; });
    }

    function copyTo(btn) {
      var targets = Array.prototype.filter.call(root.querySelectorAll('[data-copy-to]'), function (c) { return c.checked; })
        .map(function (c) { return unitById(state, Number(c.value)); });
      var withNp = root.querySelector('[data-copy-np]').checked;
      var out = root.querySelector('#copy-result');
      if (!targets.length) { out.textContent = t('copy.pick'); return; }
      var src = M.parseSetup(M.serializeSetup(readForm()));
      btn.disabled = true;
      out.textContent = t('copy.working');
      var lines = [];
      targets.reduce(function (p, target) {
        return p.then(function () {
          return window.Units.loadSensors(ctx.api, target.id).then(function (td) {
            var byName = {};
            td.sensors.forEach(function (s) { byName[String(s.name).trim().toLowerCase()] = s.id; });
            function mapId(id) { var s = byId[id]; return s ? byName[String(s.name).trim().toLowerCase()] : undefined; }
            var next = target.setup ? JSON.parse(JSON.stringify(target.setup)) : M.emptySetup();
            if (withNp || !target.setup) next.np = JSON.parse(JSON.stringify(src.np));
            next.m = {};
            var missing = [];
            Object.keys(src.m).forEach(function (k) {
              var ids = src.m[k][0].map(mapId);
              if (ids.some(function (x) { return x == null; })) missing.push(t('role.' + k));
              else next.m[k] = [ids, src.m[k][1]];
            });
            next.run = null;
            if (src.run) {
              var rid = mapId(src.run.s[0]);
              if (rid != null) next.run = { s: [rid], op: src.run.op, x: src.run.x };
              else missing.push(t('setup.running'));
            }
            return window.Units.saveSetup(ctx.api, target, next).then(function () {
              lines.push(missing.length ? t('copy.partial', { name: target.name, list: missing.join(', ') }) : t('copy.done', { name: target.name }));
            });
          }).catch(function (e) {
            if (e && e.kind === 'session') throw e;
            lines.push(t('copy.failed', { name: target.name, reason: ctx.errorMessage(e) }));
          });
        });
      }, Promise.resolve()).then(function () {
        out.innerHTML = lines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('');
      }).catch(function (e) { ctx.showError(e); }).then(function () { btn.disabled = false; });
    }

    preview();
  }

  function copySection(ctx, u) {
    var esc = ctx.esc, t = ctx.t;
    var others = ctx.state.units.filter(function (x) { return x.isGenerator && x.id !== u.id && x.canEditFields; });
    if (!others.length) return '';
    return '<section class="panel"><div class="phead"><h3>' + esc(t('copy.title')) + '</h3><span class="hint">' + esc(t('copy.hint')) + '</span></div><div class="pbody">' +
      '<div class="copy-list">' + others.map(function (x) {
        return '<label class="check"><input type="checkbox" data-copy-to value="' + x.id + '"> ' + esc(x.name) +
          (x.setup ? ' <span class="tag">' + esc(t('list.setUp')) + '</span>' : '') + '</label>';
      }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" data-copy-np checked> ' + esc(t('copy.withNp')) + '</label>' +
      '<div class="copy-actions"><button class="btn" data-act="copy">' + esc(t('copy.button')) + '</button></div>' +
      '<p class="hint">' + esc(t('copy.note')) + '</p><div id="copy-result" class="copy-result" role="status"></div></div></section>';
  }

  window.Views = {
    renderGeneratorList: renderGeneratorList,
    renderDetail: renderDetail,
    renderSetup: renderSetup,
    stopDetail: stopDetail,
    fmt: fmt
  };
})();
