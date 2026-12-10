/*
 * Sample data for previewing the app without Wialon.
 * Open index.html?demo=owner or index.html?demo=customer.
 * Nothing here talks to Wialon; it answers the same Remote API calls with made-up data.
 * The generators use the same sensor names as the real Modbus + fuel meter genset.
 */
(function () {
  var now = function () { return Math.floor(Date.now() / 1000); };
  var FULL = -1;
  var VIEW_ONLY = 0x1 | 0x2 | 0x20 | 0x200;

  // Sensor template shared by all sample generators (id, name, type, unit)
  var SENSORS = [
    [1, 'Ignition', 'engine operation', 'On/Off'],
    [2, 'Battery Voltage Of Generator', 'custom', 'V'],
    [3, 'COMMON ALARM', 'custom', 'Alarm'],
    [4, 'Coolant Temp.', 'custom', ''],
    [5, 'FREQUENCY', 'custom', 'HZ'],
    [6, 'Load kW-L1', 'custom', 'kW'], [7, 'Load kW-L2', 'custom', 'kW'], [8, 'Load kW-L3', 'custom', 'kW'],
    [9, 'CURRENT L1', 'custom', 'AMP'], [10, 'CURRENT L2', 'custom', 'AMP'], [11, 'CURRENT L3', 'custom', 'AMP'],
    [12, 'VOLTAGE L1-L2', 'custom', 'V'], [13, 'VOLTAGE L2-L3', 'custom', 'V'], [14, 'VOLTAGE L3-L1', 'custom', 'V'],
    [15, 'VOLTAGE L1-N', 'custom', 'V'], [16, 'VOLTAGE L2-N', 'custom', 'V'], [17, 'VOLTAGE L3-N', 'custom', 'V'],
    [18, 'Engine RPM', 'custom', ''],
    [19, 'Apparent Power, L1', 'custom', 'kVA'], [20, 'Apparent Power, L2', 'custom', 'kVA'], [21, 'Apparent Power, L3', 'custom', 'kVA'],
    [22, 'Total-PF', 'custom', ''],
    [23, 'Total Apparent Power', 'custom', 'kVA'],
    [24, 'TOTAL-KW', 'custom', 'kW'],
    [25, 'Total Load kW', 'custom', '%'],
    [26, 'OIL Pressure (kpa)', 'custom', ''],
    [27, 'Engine operating hour', 'custom', ''],
    [28, 'Instant fuel consumption (FCM)', 'custom', ''],
    [29, 'Total fuel consumption (FCM)', 'custom', ''],
    [30, 'Time of engine operation in the mode NOMINAL (FCM)', 'custom', 'hour'],
    [31, 'Time of engine operation in the mode IDLING (FCM)', 'custom', 'hour'],
    [32, 'Generator Load energy (KWH)', 'custom', ''],
    [33, 'Battery Voltage', 'voltage', 'V'],
    [34, 'GSM strength', 'custom', ''],
    [35, 'TOTAL-KVAR', 'custom', ''],
    [36, 'Fuel level', 'fuel level', '%']
  ];

  // name, generator?, minutes since data (0 = never), profile (null = no setup)
  function makeList() {
    return [
      ['GEN-101 Riyadh Warehouse 500 kVA', true, 1, { site: 'Riyadh Warehouse', kva: 500, kw: 400, run: true, load: 0.66, coolant: 82, oil: 4.4, hours: 3801, svcAt: 3613, alarm: 0 }],
      ['GEN-102 Riyadh Warehouse standby', true, 2, { site: 'Riyadh Warehouse', kva: 500, kw: 400, run: false, hours: 1204, svcAt: 1000, alarm: 0 }],
      ['GEN-103 Riyadh Warehouse 500 kVA', true, 1, { site: 'Riyadh Warehouse', kva: 500, kw: 400, run: true, load: 0.48, coolant: 79, oil: 4.6, hours: 2650, svcAt: 2500, alarm: 0, level: 62, tank: 1200 }],
      ['GEN-205 Jeddah Port 800 kVA', true, 240, { site: 'Jeddah Port', kva: 800, kw: 640, run: true, load: 0.71, coolant: 99, oil: 3.9, hours: 6120, svcAt: 5900, alarm: 0 }],
      ['GEN-206 Jeddah Port 250 kVA', true, 1, { site: 'Jeddah Port', kva: 250, kw: 200, run: true, load: 0.95, coolant: 91, oil: 3.6, hours: 980, svcAt: 750, alarm: 600, level: 18, tank: 600 }],
      ['GEN-310 Dammam Camp 400 kVA', true, 3 * 1440, { site: 'Dammam Camp', kva: 400, kw: 320, run: false, hours: 4410, svcAt: 4250, alarm: 0 }],
      ['GEN-311 Dammam Camp 100 kVA', false, 0, null],
      ['GEN-412 Site office', true, 90, null],
      ['GEN-413 Batching plant', false, 40, null],
      ['Pickup 2041', false, 30, null],
      ['Fuel tanker 7', false, 5, null],
      ['Light tower LT-03', false, 9 * 1440, null]
    ];
  }

  function jitter(x, pct) { return x * (1 + (Math.random() - 0.5) * pct); }
  function r(x, d) { var f = Math.pow(10, d || 0); return Math.round(x * f) / f; }

  function values(p, isGen) {
    if (!isGen) return { 33: 13.1, 34: 4 };
    var v = {};
    var hz = 60;
    if (p && p.run) {
      var kw = p.kw * p.load;
      var pf = 0.9;
      var shares = [0.31, 0.33, 0.36];
      v[1] = 1; v[5] = r(jitter(hz, 0.002), 2); v[18] = r(jitter(hz * 30, 0.003));
      [6, 7, 8].forEach(function (id, i) { v[id] = r(jitter(kw * shares[i], 0.01), 2); });
      v[24] = r(v[6] + v[7] + v[8], 2);
      v[23] = r(v[24] / pf, 2);
      [19, 20, 21].forEach(function (id, i) { v[id] = r(v[6 + i] / pf, 2); });
      [9, 10, 11].forEach(function (id, i) { v[id] = r(v[19 + i] * 1000 / (231 * 1)); });
      v[12] = r(jitter(402, 0.004), 1); v[13] = r(jitter(405, 0.004), 1); v[14] = r(jitter(401, 0.004), 1);
      v[15] = r(jitter(232, 0.004), 1); v[16] = r(jitter(233.5, 0.004), 1); v[17] = r(jitter(231, 0.004), 1);
      v[22] = 90; v[25] = r(v[24] / p.kw * 100, 1); v[35] = r(v[23] * 0.43, 1);
      v[26] = r(jitter(p.oil * 100, 0.02)); v[4] = r(jitter(p.coolant, 0.01), 1); v[2] = r(jitter(28.1, 0.005), 2);
      v[28] = r(jitter(0.21 * kw + 4, 0.03), 1);
    } else {
      [5, 18, 6, 7, 8, 24, 23, 19, 20, 21, 9, 10, 11, 12, 13, 14, 15, 16, 17, 25, 35, 26, 28].forEach(function (id) { v[id] = 0; });
      v[1] = 0; v[22] = 0; v[4] = 38; v[2] = 25.4;
    }
    v[3] = p ? p.alarm : 0;
    v[27] = 0; // the real controller's hour counter reads 0, so setups use the fuel meter instead
    v[30] = p ? r(p.hours * 0.87, 1) : 0;
    v[31] = p ? r(p.hours * 0.13, 1) : 0;
    v[29] = p ? r(p.hours * (0.21 * p.kw * 0.6 + 4), 0) : 0;
    v[32] = p ? r(p.hours * p.kw * 0.6, 0) : 0;
    v[33] = 28.0; v[34] = 4;
    if (p && p.level != null) v[36] = p.level;
    return v;
  }

  function sensorDict(p) {
    var d = {};
    SENSORS.forEach(function (s) {
      if (s[0] === 36 && !(p && p.level != null)) return;
      d[s[0]] = { id: s[0], n: s[1], t: s[2], m: s[3], p: 'param' + s[0], d: '' };
    });
    return d;
  }

  function setupFor(p) {
    var M = window.Model;
    var sens = SENSORS.filter(function (s) { return s[0] !== 36 || p.level != null; }).map(function (s) {
      return { id: s[0], name: s[1], type: s[2], unit: s[3], value: values(p, true)[s[0]] };
    });
    var sg = M.suggest(sens);
    sg.m.hours = [[30, 31], 1]; // running hours from the fuel meter mode times
    var setup = M.emptySetup();
    setup.m = sg.m; setup.run = sg.run; setup.site = p.site;
    setup.np = { kva: p.kva, kw: p.kw, hz: 60, v: 400, dc: 24, svc: 250, svcAt: p.svcAt, model: 'DSE 7320', tank: p.tank };
    return M.serializeSetup(setup);
  }

  function makeUnits(role) {
    var units = makeList().map(function (row, i) {
      var id = 1000 + i;
      var flds = {};
      if (row[1]) flds[1] = { id: 1, n: 'E-POWER', v: 'Generator' };
      flds[2] = { id: 2, n: 'Site contact', v: '+966 5x xxx xxxx' };
      var prp = { use_sensor_color: '0' };
      if (row[1] && row[3]) prp.epower_setup = setupFor(row[3]);
      return {
        id: id, nm: row[0], uacl: FULL, flds: flds, prp: prp,
        uid: '86' + String(4700000000000 + id),
        hw: row[1] ? 9001 : 9002,
        lmsg: row[2] ? { t: now() - row[2] * 60, p: { pwr_ext: 28.0, adc1: row[3] && row[3].run ? 27.9 : 0 } } : null,
        sens: row[1] ? sensorDict(row[3]) : {},
        _profile: row[3], _gen: row[1]
      };
    });
    if (role === 'customer') {
      units = units.filter(function (u) { return /^GEN-(1|2)/.test(u.nm); });
      units.forEach(function (u) { u.uacl = VIEW_ONLY; });
    }
    return units;
  }

  function delay(ms, value) {
    return new Promise(function (res) { setTimeout(function () { res(value); }, ms); });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function create(role) {
    var units = makeUnits(role);
    var nextFieldId = 50;
    function find(id) { return units.filter(function (u) { return u.id === id; })[0]; }
    function strip(u) { var c = clone(u); delete c._profile; delete c._gen; return c; }
    function calc(unitId) {
      var u = find(unitId);
      if (!u) return { error: 7 };
      return u.lmsg ? values(u._profile, u._gen) : {};
    }

    var api = {
      isDemo: true,
      role: role,
      init: function () { return delay(250); },
      currentUser: function () {
        return { id: 1, name: role === 'customer' ? 'client_demo' : 'epower_admin' };
      },
      logout: function () { return delay(100); },
      call: function (svc, params) {
        if (svc === 'core/search_items') {
          return delay(350, { items: units.map(function (u) { var c = strip(u); delete c.sens; delete c.uid; delete c.hw; return c; }) });
        }
        if (svc === 'core/search_item') {
          var u = find(params.id);
          return u ? delay(300, { item: strip(u) }) : Promise.reject(window.ApiError('access', 7));
        }
        if (svc === 'core/get_hw_types') {
          return delay(120, [{ id: params.filterValue[0], name: params.filterValue[0] === 9001 ? 'Sample genset controller' : 'Sample vehicle tracker' }]);
        }
        if (svc === 'unit/calc_last_message') {
          var res = calc(params.unitId);
          return res.error ? Promise.reject(window.ApiError('access', 7)) : delay(150, res);
        }
        if (svc === 'core/batch') {
          return delay(250, params.params.map(function (p) {
            return p.svc === 'unit/calc_last_message' ? calc(p.params.unitId) : { error: 4 };
          }));
        }
        if (svc === 'item/update_custom_property') {
          var pu = find(params.itemId);
          if (!pu || !(pu.uacl === -1 || (pu.uacl & 0x80))) return delay(300).then(function () { throw window.ApiError('access', 7); });
          return delay(400).then(function () { pu.prp[params.name] = params.value; return { n: params.name, v: params.value }; });
        }
        if (svc === 'item/update_custom_field') {
          var t = find(params.itemId);
          if (!t || !(t.uacl === -1 || (t.uacl & 0x40))) return delay(300).then(function () { throw window.ApiError('access', 7); });
          return delay(400).then(function () {
            if (params.callMode === 'delete') { delete t.flds[params.id]; return [params.id, null]; }
            var id = params.callMode === 'create' ? nextFieldId++ : params.id;
            t.flds[id] = { id: id, n: params.n, v: params.v };
            return [id, t.flds[id]];
          });
        }
        return Promise.reject(window.ApiError('api', 4));
      }
    };
    return api;
  }

  window.DemoApi = { create: create };
})();
