/*
 * Figures for a chosen period (today, this week, this month...), read from Wialon's
 * message history:
 *   1. messages/load_interval loads the period's messages into the session (nothing is downloaded)
 *   2. unit/calc_sensors returns a thinned-out series per sensor: buckets of
 *      { left:[t,v], right:[t,v], bottom:[t,min], top:[t,max] }
 *   3. messages/unload frees the session again
 * Counters (kWh, fuel, hours) are added up from real increases only, so a glitch
 * (a message reading 0, or a jump) does not distort the total.
 * Wialon keeps one message layer per session, so loads run one at a time (queue).
 */
(function () {
  var M = window.Model;
  var INVALID = -348201.3876;

  // ---------- periods ----------
  var KEYS = ['today', 'yesterday', 'week', 'month', 'lastMonth', 'custom'];

  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

  /** { from, to } in unix seconds, local time. weekStart: 0 = Sunday … 6 = Saturday. */
  function range(key, weekStart, custom) {
    var now = new Date();
    var from, to = now;
    if (key === 'yesterday') {
      to = startOfDay(now);
      from = new Date(to); from.setDate(from.getDate() - 1);
    } else if (key === 'week') {
      from = startOfDay(now);
      var back = (from.getDay() - (weekStart == null ? 1 : weekStart) + 7) % 7;
      from.setDate(from.getDate() - back);
    } else if (key === 'month') {
      from = startOfDay(now); from.setDate(1);
    } else if (key === 'lastMonth') {
      to = startOfDay(now); to.setDate(1);
      from = new Date(to); from.setMonth(from.getMonth() - 1);
    } else if (key === 'custom' && custom && custom.from && custom.to) {
      from = new Date(custom.from + 'T00:00:00');
      to = new Date(custom.to + 'T00:00:00'); to.setDate(to.getDate() + 1);
      if (to > now) to = now;
    } else {
      from = startOfDay(now);
    }
    return { from: Math.floor(from / 1000), to: Math.floor(to / 1000) };
  }

  // ---------- series helpers ----------
  function valid(v) { return typeof v === 'number' && isFinite(v) && v !== INVALID; }

  /** All readings the buckets give (first, lowest, highest, last), in time order. */
  function edgePoints(buckets) {
    var pts = [];
    (buckets || []).forEach(function (b) {
      var seen = {};
      [b.left, b.bottom, b.top, b.right].filter(function (p) { return p && valid(p[1]); })
        .sort(function (x, y) { return x[0] - y[0]; })
        .forEach(function (p) { var k = p[0] + ':' + p[1]; if (!seen[k]) { seen[k] = 1; pts.push(p); } });
    });
    return pts;
  }

  /**
   * Increases of a counter, counting only plausible ones: a list of [fromTime, toTime, increase].
   * maxPerSec: the fastest the counter can really grow; anything faster, any drop, and
   * zero readings are treated as glitches. A new level is accepted if the next reading confirms it.
   * Returns null when there are no readings at all.
   */
  function counterSteps(buckets, maxPerSec, tol) {
    var pts = edgePoints(buckets).filter(function (p) { return p[1] > 0; });
    if (!pts.length) return null;
    tol = tol || 0;
    var base = pts[0], pending = null, steps = [];
    function ok(from, to) {
      var d = to[1] - from[1];
      return d >= 0 && d <= maxPerSec * Math.max(1, to[0] - from[0]) + tol;
    }
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i];
      if (ok(base, p)) { if (p[1] > base[1]) steps.push([base[0], p[0], p[1] - base[1]]); base = p; pending = null; continue; }
      if (pending && ok(pending, p)) { if (p[1] > pending[1]) steps.push([pending[0], p[0], p[1] - pending[1]]); base = p; pending = null; continue; } // new level confirmed (meter reset or replaced)
      pending = p;
    }
    return steps;
  }

  function counterDelta(buckets, maxPerSec, tol) {
    var steps = counterSteps(buckets, maxPerSec, tol);
    return steps == null ? null : steps.reduce(function (a, x) { return a + x[2]; }, 0);
  }

  /** Chart points: time in the middle of each bucket, with min, max and average. */
  function chartPoints(buckets) {
    return (buckets || []).filter(function (b) {
      return b.left && b.right && valid(b.left[1]) && valid(b.right[1]) && valid(b.top[1]) && valid(b.bottom[1]);
    }).map(function (b) {
      return { t: (b.left[0] + b.right[0]) / 2, t0: b.left[0], t1: b.right[0], min: b.bottom[1], max: b.top[1], avg: (b.left[1] + b.right[1]) / 2 };
    });
  }

  /**
   * Running time and starts from the running-status sensor.
   * Inside a bucket we know the first and last state and whether both states occurred (min/max);
   * a partly-running stretch counts as half. Gaps over an hour without messages are not counted.
   */
  function runStats(buckets, rule, onSpan, onStart) {
    var x = Number(rule.x) || 0;
    function on(v) { return rule.op === '=' ? Math.abs(v - x) < 1e-9 : v > x; }
    var secs = 0, starts = 0, prev = null;
    function span(a, b, sa, sb, mixed) {
      var d = b - a, w = 0;
      if (d <= 0) return;
      if (sa && sb && !mixed) w = 1;
      else if (sa || sb || mixed) w = 0.5;
      if (!w) return;
      secs += d * w;
      if (onSpan) onSpan(a, b, w);
    }
    function start(t) { starts++; if (onStart) onStart(t); }
    (buckets || []).forEach(function (b) {
      if (!b.left || !b.right || !valid(b.left[1]) || !valid(b.right[1])) return;
      var l = on(b.left[1]), r = on(b.right[1]);
      // lowest/highest can come from the next message when there are fewer messages than steps:
      // only use them when they fall inside this step
      var seenOn = l || r, seenOff = !l || !r;
      [b.bottom, b.top].forEach(function (q) {
        if (q && valid(q[1]) && q[0] >= b.left[0] && q[0] <= b.right[0]) { if (on(q[1])) seenOn = true; else seenOff = true; }
      });
      var mixed = seenOn && seenOff;
      if (prev) {
        if (b.left[0] - prev.t <= 3600) span(prev.t, b.left[0], prev.s, l, false);
        if (!prev.s && l) start(b.left[0]);
      }
      span(b.left[0], b.right[0], l, r, mixed);
      if (!l && r) start((b.left[0] + b.right[0]) / 2);
      else if (mixed && l === r) start((b.left[0] + b.right[0]) / 2); // stopped and started again, or started and stopped again
      prev = { t: b.right[0], s: r };
    });
    return { hours: secs / 3600, starts: starts };
  }

  /** Integrate a rate (kW or L/h) over time: Σ average × hours. */
  function integrate(points) {
    var s = 0;
    for (var i = 1; i < points.length; i++) {
      var dt = (points[i].t - points[i - 1].t) / 3600;
      if (dt > 0 && dt < 6) s += (points[i].avg + points[i - 1].avg) / 2 * dt; // skip long gaps (offline)
    }
    return s;
  }

  // ---------- loading ----------
  var queue = Promise.resolve();
  var cache = {};

  function enqueue(job) {
    var p = queue.then(job, job);
    queue = p.catch(function () {});
    return p;
  }

  function sensorsOf(setup, key) {
    var e = setup && setup.m && setup.m[key];
    return e && e[0] && e[0].length ? { ids: e[0], f: Number(e[1]) || 1 } : null;
  }

  /** Load the period's messages and get thinned-out series for the wanted sensors ({ sensorId: width }). */
  function fetchRaw(api, unit, r, want) {
    var ids = Object.keys(want).map(Number);
    return enqueue(function () {
      return api.call('messages/load_interval', { itemId: unit.id, timeFrom: r.from, timeTo: r.to, flags: 0, flagsMask: 0xFF00, loadCount: 0 })
        .then(function (li) {
          var count = (li && li.count) || 0;
          if (!count || !ids.length) return { count: count, series: {} };
          return api.call('core/batch', {
            params: ids.map(function (id) {
              return { svc: 'unit/calc_sensors', params: { source: '', indexFrom: 0, indexTo: count - 1, unitId: unit.id, sensorId: id, width: want[id] } };
            }),
            flags: 0
          }).then(function (res) {
            var series = {};
            (res || []).forEach(function (x, i) {
              var d = Array.isArray(x) && x[0] && x[0][0] ? x[0][0].data : null;
              if (d) series[ids[i]] = d;
            });
            return { count: count, series: series };
          });
        })
        .then(function (raw) {
          return api.call('messages/unload', {}).catch(function () {}).then(function () { return raw; });
        }, function (e) {
          return api.call('messages/unload', {}).catch(function () {}).then(function () { throw e; });
        });
    });
  }

  function rolesOf(setup) {
    return {
      kwh: sensorsOf(setup, 'kwh'), fuelTotal: sensorsOf(setup, 'fuelTotal'), hours: sensorsOf(setup, 'hours'),
      kw: sensorsOf(setup, 'kw'), kva: sensorsOf(setup, 'kva'), fuelRate: sensorsOf(setup, 'fuelRate')
    };
  }

  // ---------- day-by-day (or hour-by-hour) rows for reports ----------
  /** Row boundaries: hours when the period is one day or less, otherwise local days. */
  function bins(r) {
    var hourly = r.to - r.from <= 86400 + 3600;
    var out = [], d = new Date(r.from * 1000);
    if (hourly) d.setMinutes(0, 0, 0); else d.setHours(0, 0, 0, 0);
    while (d.getTime() / 1000 < r.to && out.length < 400) {
      var a = Math.max(r.from, d.getTime() / 1000);
      if (hourly) d.setHours(d.getHours() + 1); else d.setDate(d.getDate() + 1);
      out.push({ from: a, to: Math.min(r.to, d.getTime() / 1000) });
    }
    return { hourly: hourly, list: out };
  }

  function loadBreakdown(api, unit, r) {
    var key = unit.id + ':' + r.from + ':' + r.to + ':rows';
    var hit = cache[key];
    if (hit && (Date.now() / 1000 - r.to > 3600 || Date.now() - hit.at < 5 * 60 * 1000)) return Promise.resolve(hit.res);
    var setup = unit.setup, np = M.nameplate(setup), roles = rolesOf(setup);
    var run = setup && setup.run && setup.run.s && setup.run.s.length ? setup.run : null;
    var B = bins(r);
    var span = r.to - r.from;
    var w = B.hourly ? Math.min(1500, Math.max(300, Math.ceil(span / 120))) : Math.min(4000, Math.max(300, Math.ceil(span / 900)));
    var want = {};
    ['kwh', 'fuelTotal', 'hours', 'kw', 'kva', 'fuelRate'].forEach(function (k) {
      if (roles[k]) roles[k].ids.forEach(function (id) { want[id] = w; });
    });
    if (run) want[run.s[0]] = w;
    return fetchRaw(api, unit, r, want).then(function (raw) {
      var res = computeRows(raw, roles, run, np, r, B);
      cache[key] = { at: Date.now(), res: res };
      return res;
    });
  }

  function computeRows(raw, roles, run, np, r, B) {
    var S = raw.series, rows = B.list.map(function (b) {
      return { from: b.from, to: b.to, kwh: null, fuel: null, hours: null, starts: null, peakKw: null, peakKva: null, peakLph: null };
    });
    function binOf(t) {
      for (var i = 0; i < rows.length; i++) if (t >= rows[i].from && t < rows[i].to) return i;
      return t >= r.to ? rows.length - 1 : 0;
    }
    function add(field, i, v) { rows[i][field] = (rows[i][field] || 0) + v; }
    /** Spread an amount over the rows in proportion to how much of [a, b] falls in each. */
    function spread(field, a, b, v) {
      if (b <= a) { add(field, binOf(b), v); return; }
      for (var i = 0; i < rows.length; i++) {
        var o = Math.min(b, rows[i].to) - Math.max(a, rows[i].from);
        if (o > 0) add(field, i, v * o / (b - a));
      }
    }
    function zero(field) { rows.forEach(function (x) { if (x[field] == null) x[field] = 0; }); }
    var ratedKw = np.kw || (np.kva ? np.kva * 0.8 : 5000);
    function counter(role, field, maxPerSec, tol) {
      if (!role) return false;
      var f = Math.abs(role.f) || 1, all = [];
      for (var i = 0; i < role.ids.length; i++) {
        var st = counterSteps(S[role.ids[i]], maxPerSec / f, tol / f);
        if (st == null) return false;
        all = all.concat(st);
      }
      zero(field);
      all.forEach(function (x) { spread(field, x[0], x[1], x[2] * role.f); });
      return true;
    }
    function series(role) {
      if (!role) return null;
      var parts = role.ids.map(function (id) { return chartPoints(S[id] || []); });
      if (parts.some(function (p) { return !p.length; })) return null;
      if (parts.length === 1) return parts[0].map(function (p) { return { t: p.t, t0: p.t0, t1: p.t1, min: p.min * role.f, max: p.max * role.f, avg: p.avg * role.f }; });
      var n = parts[0].length;
      if (parts.some(function (p) { return p.length !== n; })) return null;
      return parts[0].map(function (p, i) {
        var q = { t: p.t, t0: p.t0, t1: p.t1, min: 0, max: 0, avg: 0 };
        parts.forEach(function (pp) { q.min += pp[i].min; q.max += pp[i].max; q.avg += pp[i].avg; });
        q.min *= role.f; q.max *= role.f; q.avg *= role.f;
        return q;
      });
    }
    function integrateInto(points, field) {
      zero(field);
      for (var i = 1; i < points.length; i++) {
        var dt = (points[i].t - points[i - 1].t) / 3600;
        if (dt > 0 && dt < 6) spread(field, points[i - 1].t, points[i].t, (points[i].avg + points[i - 1].avg) / 2 * dt);
      }
    }
    var kwS = series(roles.kw), kvaS = series(roles.kva), fuelS = series(roles.fuelRate);
    var out = { count: raw.count, from: r.from, to: r.to, hourly: B.hourly, rows: rows, np: np, kwChart: kwS, kvaChart: kvaS, fuelChart: fuelS };

    out.kwhSource = counter(roles.kwh, 'kwh', ratedKw * 1.6 / 3600, 1) ? 'counter' : null;
    if (!out.kwhSource && kwS && kwS.length > 1) { integrateInto(kwS, 'kwh'); out.kwhSource = 'estimate'; }
    out.fuelSource = counter(roles.fuelTotal, 'fuel', ratedKw * 0.6 * 1.6 / 3600, 0.5) ? 'counter' : null;
    if (!out.fuelSource && fuelS && fuelS.length > 1) { integrateInto(fuelS, 'fuel'); out.fuelSource = 'estimate'; }

    var hoursCounted = counter(roles.hours, 'hours', 1.2 / 3600, 0.05);
    var hoursTotal = rows.reduce(function (a, x) { return a + (x.hours || 0); }, 0);
    if (hoursCounted && hoursTotal > 0) out.hoursSource = 'counter';
    if (run && S[run.s[0]]) {
      var useState = !(hoursCounted && hoursTotal > 0);
      if (useState) rows.forEach(function (x) { x.hours = 0; });
      zero('starts');
      runStats(S[run.s[0]], run,
        useState ? function (a, b, wt) { spread('hours', a, b, (b - a) * wt / 3600); } : null,
        function (t) { add('starts', binOf(t), 1); });
      if (useState) out.hoursSource = 'state';
    }
    function peaks(points, field) {
      if (!points) return;
      points.forEach(function (p) { var i = binOf(p.t); if (rows[i][field] == null || p.max > rows[i][field]) rows[i][field] = p.max; });
    }
    peaks(kwS, 'peakKw');
    peaks(kvaS, 'peakKva');
    peaks(fuelS, 'peakLph');
    rows.forEach(function (x) { finish(x, np); });
    // totals = sum of the rows, so the report always adds up
    var tot = { from: r.from, to: r.to, kwh: null, fuel: null, hours: null, starts: null, peakKw: null, peakKva: null, peakLph: null };
    rows.forEach(function (x) {
      ['kwh', 'fuel', 'hours', 'starts'].forEach(function (k) { if (x[k] != null) tot[k] = (tot[k] || 0) + x[k]; });
      ['peakKw', 'peakKva', 'peakLph'].forEach(function (k) { if (x[k] != null && (tot[k] == null || x[k] > tot[k])) tot[k] = x[k]; });
    });
    out.total = finish(tot, np);
    return out;
  }

  function finish(x, np) {
    x.avgKw = x.kwh != null && x.hours > 0.05 ? x.kwh / x.hours : null;
    x.avgKwPct = x.avgKw != null && np.kw ? x.avgKw / np.kw * 100 : null;
    x.peakKwPct = x.peakKw != null && np.kw ? x.peakKw / np.kw * 100 : null;
    x.peakKvaPct = x.peakKva != null && np.kva ? x.peakKva / np.kva * 100 : null;
    x.lPerKwh = x.fuel != null && x.kwh > 1 ? x.fuel / x.kwh : null;
    x.lph = x.fuel != null && x.hours > 0.05 ? x.fuel / x.hours : null; // average L/h while running
    return x;
  }

  /**
   * Period figures for one generator.
   * mode 'totals' (lists): counters + running only.  mode 'full' (dashboard): also chart series.
   */
  function load(api, unit, r, mode) {
    var setup = unit.setup;
    var key = unit.id + ':' + r.from + ':' + r.to + ':' + mode;
    var hit = cache[key];
    var fresh = Date.now() / 1000 - r.to > 3600; // a closed period never changes
    if (hit && (fresh || Date.now() - hit.at < 5 * 60 * 1000)) return Promise.resolve(hit.res);
    if (!hit && mode === 'totals') {
      // a full result for the same period also has the totals
      var full = cache[unit.id + ':' + r.from + ':' + r.to + ':full'];
      if (full && (fresh || Date.now() - full.at < 5 * 60 * 1000)) return Promise.resolve(full.res);
    }

    var np = M.nameplate(setup);
    var roles = rolesOf(setup);
    var run = setup && setup.run && setup.run.s && setup.run.s.length ? setup.run : null;
    var full = mode === 'full';
    var want = {}; // sensorId -> width
    function need(role, w) { if (role) role.ids.forEach(function (id) { want[id] = Math.max(want[id] || 0, w); }); }
    // counters: finer steps, because a counter that reads 0 while stopped hides the running time inside a step
    need(roles.kwh, full ? 1000 : 600);
    need(roles.fuelTotal, full ? 1000 : 600);
    need(roles.hours, full ? 1000 : 600);
    need(roles.kw, 300);
    need(roles.kva, full ? 300 : 150);
    if (full || !roles.fuelTotal) need(roles.fuelRate, 300);
    if (run) want[run.s[0]] = Math.max(want[run.s[0]] || 0, full ? 1500 : 600);
    return fetchRaw(api, unit, r, want).then(function (raw) {
      var res = compute(raw, roles, run, np, r);
      cache[key] = { at: Date.now(), res: res };
      return res;
    });
  }

  function compute(raw, roles, run, np, r) {
    var S = raw.series;
    var out = { count: raw.count, from: r.from, to: r.to };
    function counter(role, maxPerSec, tol) {
      if (!role) return null;
      var sum = 0;
      for (var i = 0; i < role.ids.length; i++) {
        var f = Math.abs(role.f) || 1; // limits are in real units; the sensor reads value ÷ factor
        var d = counterDelta(S[role.ids[i]], maxPerSec / f, tol / f);
        if (d == null) return null;
        sum += d;
      }
      return sum * role.f;
    }
    function chart(role) {
      if (!role) return null;
      var raws = role.ids.map(function (id) { return S[id]; });
      if (raws.some(function (r) { return !r || !r.length; })) return null;
      if (raws.length === 1) return scale(chartPoints(raws[0]), role.f);
      // several sensors: add bucket by bucket (same messages, same buckets)
      var n = raws[0].length;
      if (raws.some(function (r) { return r.length !== n; })) return null;
      var merged = [];
      for (var i = 0; i < n; i++) {
        var b = raws[0][i], ok = true;
        var m = { left: [b.left[0], 0], right: [b.right[0], 0], top: [b.top[0], 0], bottom: [b.bottom[0], 0] };
        raws.forEach(function (r) {
          var q = r[i];
          ['left', 'right', 'top', 'bottom'].forEach(function (k) { if (q[k] && valid(q[k][1])) m[k][1] += q[k][1]; else ok = false; });
        });
        if (ok) merged.push(m);
      }
      return scale(chartPoints(merged), role.f);
    }
    function scale(points, f) {
      if (f === 1) return points;
      return points.map(function (p) {
        var lo = p.min * f, hi = p.max * f;
        return { t: p.t, t0: p.t0, t1: p.t1, min: Math.min(lo, hi), max: Math.max(lo, hi), avg: p.avg * f };
      });
    }
    var ratedKw = np.kw || (np.kva ? np.kva * 0.8 : 5000);
    out.kwChart = chart(roles.kw);
    out.kvaChart = chart(roles.kva);
    out.fuelChart = chart(roles.fuelRate);

    // Energy: counter, else integrate kW
    out.kwh = counter(roles.kwh, ratedKw * 1.6 / 3600, 1);
    out.kwhSource = out.kwh != null ? 'counter' : null;
    if (out.kwh == null && out.kwChart && out.kwChart.length > 1) { out.kwh = integrate(out.kwChart); out.kwhSource = 'estimate'; }

    // Fuel: counter, else integrate L/h
    out.fuel = counter(roles.fuelTotal, ratedKw * 0.6 * 1.6 / 3600, 0.5);
    out.fuelSource = out.fuel != null ? 'counter' : null;
    if (out.fuel == null && out.fuelChart && out.fuelChart.length > 1) { out.fuel = integrate(out.fuelChart); out.fuelSource = 'estimate'; }

    // Running hours and starts
    var rs = run && S[run.s[0]] ? runStats(S[run.s[0]], run) : null;
    out.starts = rs ? rs.starts : null;
    out.hours = counter(roles.hours, 1.2 / 3600, 0.05);
    out.hoursSource = out.hours != null ? 'counter' : null;
    if ((out.hours == null || out.hours === 0) && rs) { out.hours = rs.hours; out.hoursSource = 'state'; }

    // Load
    function peak(c) { return c && c.length ? Math.max.apply(null, c.map(function (p) { return p.max; })) : null; }
    out.peakKw = peak(out.kwChart);
    out.peakKva = peak(out.kvaChart);
    out.avgKw = out.kwh != null && out.hours > 0.05 ? out.kwh / out.hours : null;
    out.avgKwPct = out.avgKw != null && np.kw ? out.avgKw / np.kw * 100 : null;
    out.peakKwPct = out.peakKw != null && np.kw ? out.peakKw / np.kw * 100 : null;
    out.peakKvaPct = out.peakKva != null && np.kva ? out.peakKva / np.kva * 100 : null;
    out.lPerKwh = out.fuel != null && out.kwh > 1 ? out.fuel / out.kwh : null;
    out.kwhPerL = out.fuel > 1 && out.kwh != null ? out.kwh / out.fuel : null;
    out.lph = out.fuel != null && out.hours > 0.05 ? out.fuel / out.hours : null;
    out.peakLph = peak(out.fuelChart);
    return out;
  }

  /** Totals across several generators (a site). */
  function sum(results) {
    var t = { kwh: null, fuel: null, hours: null, starts: null, count: 0 };
    results.forEach(function (r) {
      if (!r) return;
      t.count++;
      ['kwh', 'fuel', 'hours', 'starts'].forEach(function (k) { if (r[k] != null) t[k] = (t[k] || 0) + r[k]; });
    });
    t.lPerKwh = t.fuel != null && t.kwh > 1 ? t.fuel / t.kwh : null;
    return t;
  }

  // ---------- chart (SVG) ----------
  function fmtTick(t, spanDays) {
    var d = new Date(t * 1000);
    var lang = window.I18N ? I18N.lang : 'en';
    return spanDays <= 2
      ? new Intl.DateTimeFormat(lang, { hour: 'numeric' }).format(d)
      : new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(d);
  }

  /** Line (average) with a min–max band. Optional dashed reference line (for example the rating). */
  function chartSvg(points, opts) {
    opts = opts || {};
    var W = Math.max(300, Math.round(opts.width || 760)), H = opts.height || 200, pl = 48, pr = 12, pt = 12, pb = 26;
    if (!points || points.length < 2) return '';
    var lo = Math.min.apply(null, points.map(function (p) { return p.min; }));
    var hi = Math.max.apply(null, points.map(function (p) { return p.max; }));
    if (opts.ref != null) hi = Math.max(hi, opts.ref);
    if (lo > -Math.abs(hi) * 0.03) lo = 0; // tiny negative readings (sensor noise) do not move the axis
    if (hi <= lo) hi = lo + 1;
    // round steps: 1, 2, 2.5, 5 × 10^n
    var raw = (hi - lo) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).filter(function (x) { return x >= raw; })[0];
    hi = Math.ceil(hi / step) * step;
    lo = Math.floor(lo / step) * step;
    if (opts.ref != null && hi - opts.ref < step * 0.15) hi += step; // room for the rated label
    var t0 = opts.from || points[0].t, t1 = opts.to || points[points.length - 1].t;
    if (t1 <= t0) t1 = t0 + 1;
    function X(t) { return pl + (t - t0) / (t1 - t0) * (W - pl - pr); }
    function Y(v) { return pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb); }
    var grid = '';
    for (var v = lo; v <= hi + step / 1000; v += step) {
      var y = Y(v);
      grid += '<line x1="' + pl + '" y1="' + y.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + y.toFixed(1) + '" class="cg"/>' +
        '<text x="' + (pl - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" class="ct">' + new Intl.NumberFormat(window.I18N ? I18N.lang : 'en', { maximumFractionDigits: step < 1 ? 2 : step < 10 ? 1 : 0 }).format(Math.abs(v) < step / 1000 ? 0 : v) + '</text>';
    }
    // time ticks on whole hours (short periods) or at midnight (longer ones)
    var span = (t1 - t0) / 86400, maxTicks = Math.max(3, Math.floor((W - pl - pr) / 64));
    var unit = span <= 2 ? 3600 : 86400;
    var choices = unit === 3600 ? [1, 2, 3, 4, 6, 12, 24] : [1, 2, 3, 7, 14];
    var every = choices.filter(function (c) { return (t1 - t0) / (c * unit) <= maxTicks; })[0] || choices[choices.length - 1];
    var d = new Date(t0 * 1000);
    if (unit === 3600) d.setMinutes(0, 0, 0); else d.setHours(0, 0, 0, 0);
    for (var guard = 0; guard < 500 && d.getTime() / 1000 <= t1; guard++) {
      var tt = d.getTime() / 1000;
      var okTick = unit === 3600 ? d.getHours() % every === 0 : Math.round((tt - t0) / 86400) % every === 0;
      if (tt >= t0 && okTick) {
        var x = X(tt);
        grid += '<line x1="' + x.toFixed(1) + '" y1="' + (H - pb) + '" x2="' + x.toFixed(1) + '" y2="' + (H - pb + 4) + '" class="cg"/>' +
          '<text x="' + x.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (x < pl + 20 ? 'start' : x > W - pr - 20 ? 'end' : 'middle') + '" class="ct">' + fmtTick(tt, span) + '</text>';
      }
      if (unit === 3600) d.setHours(d.getHours() + 1); else d.setDate(d.getDate() + 1);
    }
    // break the line over long gaps (no data)
    var gap = Math.max(3 * 3600, (t1 - t0) / 40);
    var line = '', band = '', seg = [];
    function flush() {
      if (seg.length > 1) {
        line += '<path d="' + seg.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.avg).toFixed(1); }).join(' ') + '" class="cl"/>';
        band += '<path d="' + seg.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.max).toFixed(1); }).join(' ') + ' ' +
          seg.slice().reverse().map(function (p) { return 'L' + X(p.t).toFixed(1) + ' ' + Y(p.min).toFixed(1); }).join(' ') + ' Z" class="cb"/>';
      }
      seg = [];
    }
    points.forEach(function (p, i) {
      if (i && p.t - points[i - 1].t > gap) flush();
      seg.push(p);
    });
    flush();
    var ref = opts.ref != null ? '<line x1="' + pl + '" y1="' + Y(opts.ref).toFixed(1) + '" x2="' + (W - pr) + '" y2="' + Y(opts.ref).toFixed(1) + '" class="cr"/>' +
      '<text x="' + (W - pr) + '" y="' + (Y(opts.ref) - 5).toFixed(1) + '" text-anchor="end" class="ct">' + (opts.refLabel || '') + '</text>' : '';
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (opts.label || '') + '">' + grid + band + line + ref + '</svg>';
  }

  window.Period = { loadBreakdown: loadBreakdown, bins: bins, clear: function () { cache = {}; }, KEYS: KEYS, range: range, load: load, sum: sum, chartSvg: chartSvg, counterDelta: counterDelta, runStats: runStats };
})();
