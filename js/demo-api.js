/*
 * Sample data for previewing the app without Wialon.
 * Open index.html?demo=owner or index.html?demo=customer.
 * Nothing here talks to Wialon; it answers the same Remote API calls with made-up data.
 */
(function () {
  var now = function () { return Math.floor(Date.now() / 1000); };
  var FULL = -1;
  var VIEW_ONLY = 0x1 | 0x2 | 0x20 | 0x200;

  function genParams() {
    return {
      pwr_ext: 26.4, ign: 1, gen_run: 1,
      gen_l1_v: 231.2, gen_l2_v: 229.8, gen_l3_v: 232.5,
      gen_l1_a: 118.4, gen_l2_a: 121.0, gen_l3_a: 116.7,
      gen_freq: 50.02, gen_kw: 82.6, gen_pf: 0.91,
      coolant_temp: 84, oil_press: 4.2, batt_v: 26.4,
      fuel_lvl: 63, eng_hours: 12458.5, mains_fail: 0, alarm_code: 0
    };
  }
  function genSensors() {
    return {
      1: { id: 1, n: 'Generator running', t: 'engine operation', p: 'gen_run', m: 'On/Off', d: '' },
      2: { id: 2, n: 'Engine hours', t: 'engine hours', p: 'eng_hours', m: 'h', d: '' },
      3: { id: 3, n: 'Fuel level', t: 'fuel level', p: 'fuel_lvl', m: '%', d: '' },
      4: { id: 4, n: 'Load', t: 'custom', p: 'gen_kw', m: 'kW', d: '' },
      5: { id: 5, n: 'Voltage L1', t: 'voltage', p: 'gen_l1_v', m: 'V', d: '' },
      6: { id: 6, n: 'Frequency', t: 'custom', p: 'gen_freq', m: 'Hz', d: '' },
      7: { id: 7, n: 'Coolant temperature', t: 'temperature', p: 'coolant_temp', m: '°C', d: '' },
      8: { id: 8, n: 'Oil pressure', t: 'custom', p: 'oil_press', m: 'bar', d: '' }
    };
  }
  function genValues() {
    return { 1: 1, 2: 12458.5, 3: 63, 4: 82.6, 5: 231.2, 6: 50.02, 7: 84, 8: 4.2 };
  }

  function makeUnits(role) {
    var list = [
      // [name, marked as generator, minutes since last data (0 = never)]
      ['GEN-101 Riyadh Warehouse 500 kVA', true, 2],
      ['GEN-102 Riyadh Warehouse standby', true, 7],
      ['GEN-205 Jeddah Port 800 kVA', true, 240],
      ['GEN-206 Jeddah Port 250 kVA', true, 1],
      ['GEN-310 Dammam Camp 400 kVA', true, 3 * 1440],
      ['GEN-311 Dammam Camp 100 kVA', false, 0],
      ['GEN-412 Site office', true, 90],
      ['GEN-413 Batching plant', false, 40],
      ['Pickup 2041', false, 30],
      ['Pickup 2044', false, 360],
      ['Fuel tanker 7', false, 5],
      ['Light tower LT-03', false, 9 * 1440],
      ['Water truck 12', false, 55]
    ];
    var units = list.map(function (row, i) {
      var id = 1000 + i;
      var flds = {};
      if (row[1]) flds[1] = { id: 1, n: 'E-POWER', v: 'Generator' };
      flds[2] = { id: 2, n: 'Site contact', v: '+966 5x xxx xxxx' };
      var isGen = /^GEN-/.test(row[0]);
      return {
        id: id,
        nm: row[0],
        uacl: FULL,
        flds: flds,
        uid: '86' + String(4700000000000 + id),
        hw: isGen ? 9001 : 9002,
        lmsg: row[2] ? { t: now() - row[2] * 60, p: isGen ? genParams() : { pwr_ext: 13.1, ign: 0, gsm: 4 } } : null,
        sens: isGen ? genSensors() : {}
      };
    });
    if (role === 'customer') {
      units = units.filter(function (u) { return /^GEN-(1|2)/.test(u.nm); });
      units.forEach(function (u) { u.uacl = VIEW_ONLY; });
    }
    return units;
  }

  function delay(ms, value) {
    return new Promise(function (r) { setTimeout(function () { r(value); }, ms); });
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function create(role) {
    var units = makeUnits(role);
    var nextFieldId = 50;
    function find(id) { return units.filter(function (u) { return u.id === id; })[0]; }

    return {
      isDemo: true,
      role: role,
      init: function () { return delay(250); },
      currentUser: function () {
        return { id: 1, name: role === 'customer' ? 'client_demo' : 'epower_admin' };
      },
      logout: function () { return delay(100); },
      call: function (svc, params) {
        if (svc === 'core/search_items') {
          return delay(400, { items: clone(units).map(function (u) { delete u.sens; delete u.uid; delete u.hw; return u; }) });
        }
        if (svc === 'core/search_item') {
          var u = find(params.id);
          return u ? delay(350, { item: clone(u) }) : Promise.reject(window.ApiError('access', 7));
        }
        if (svc === 'core/get_hw_types') {
          return delay(150, [{ id: params.filterValue[0], name: params.filterValue[0] === 9001 ? 'Sample genset controller' : 'Sample vehicle tracker' }]);
        }
        if (svc === 'unit/calc_last_message') {
          var unit = find(params.unitId);
          return delay(150, unit && /^GEN-/.test(unit.nm) ? genValues() : {});
        }
        if (svc === 'item/update_custom_field') {
          var t = find(params.itemId);
          if (!t || !(t.uacl === -1 || (t.uacl & 0x40))) return delay(300).then(function () { throw window.ApiError('access', 7); });
          return delay(450).then(function () {
            if (params.callMode === 'delete') { delete t.flds[params.id]; return [params.id, null]; }
            var id = params.callMode === 'create' ? nextFieldId++ : params.id;
            t.flds[id] = { id: id, n: params.n, v: params.v };
            return [id, t.flds[id]];
          });
        }
        return Promise.reject(window.ApiError('api', 4));
      }
    };
  }

  window.DemoApi = { create: create };
})();
