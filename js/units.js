/*
 * Unit data: loading units, the generator custom field, and the unit inspector.
 * Works with WialonApi (live) or DemoApi (sample data).
 */
(function () {
  var CONFIG = window.EPOWER_CONFIG;

  // Wialon item access rights (Remote API "uacl" bits)
  var RIGHT = {
    VIEW_CUSTOM_FIELDS: 0x20,
    MANAGE_CUSTOM_FIELDS: 0x40
  };

  // Wialon data flags for avl_unit
  var FLAG = {
    BASE: 0x1,
    CUSTOM_PROPS: 0x2,
    CUSTOM_FIELDS: 0x8,
    ADVANCED: 0x100,
    LAST_MESSAGE: 0x400,
    SENSORS: 0x1000
  };
  var LIST_FLAGS = FLAG.BASE | FLAG.CUSTOM_PROPS | FLAG.CUSTOM_FIELDS | FLAG.LAST_MESSAGE;
  var DETAIL_FLAGS = FLAG.BASE | FLAG.CUSTOM_FIELDS | FLAG.ADVANCED | FLAG.LAST_MESSAGE | FLAG.SENSORS;

  // Wialon returns this number when a sensor value cannot be calculated.
  var INVALID_VALUE = -348201.3876;

  function hasRight(uacl, bit) {
    var n = Number(uacl);
    if (n === -1) return true;
    // Rights can exceed 32 bits; the bits used here are in the low word.
    return (n % 4294967296 & bit) !== 0;
  }

  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  /** Letters and digits only: "E-POWER", "E POWER", "E–POWER" and "epower" all match. */
  function loose(s) { return norm(s).replace(/[^a-z0-9\u0600-\u06ff]+/g, ''); }

  function findGeneratorField(fields) {
    var want = loose(CONFIG.GENERATOR_FIELD_NAME);
    for (var i = 0; i < fields.length; i++) {
      if (loose(fields[i].n) === want) return fields[i];
    }
    return null;
  }

  function findField(fields, name) {
    var want = norm(name);
    for (var i = 0; i < fields.length; i++) {
      if (norm(fields[i].n) === want) return fields[i];
    }
    return null;
  }

  function toUnit(item) {
    var fields = item.flds ? Object.keys(item.flds).map(function (k) { return item.flds[k]; }) : [];
    var field = findGeneratorField(fields);
    var prp = item.prp || {};
    var lastTime = (item.lmsg && item.lmsg.t) || (item.pos && item.pos.t) || 0;
    return {
      id: item.id,
      name: item.nm || ('#' + item.id),
      uacl: item.uacl,
      canViewFields: hasRight(item.uacl, RIGHT.VIEW_CUSTOM_FIELDS),
      canEditFields: hasRight(item.uacl, RIGHT.MANAGE_CUSTOM_FIELDS),
      genFieldId: field ? field.id : null,
      genFieldValue: field ? field.v : null,
      isGenerator: !!field && loose(field.v) === loose(CONFIG.GENERATOR_FIELD_VALUE),
      fieldCount: fields.length,
      setup: prp[CONFIG.SETUP_PROPERTY] ? window.Model.parseSetup(prp[CONFIG.SETUP_PROPERTY]) : null,
      lastTime: lastTime
    };
  }

  /** 'online' | 'delayed' | 'offline' | 'never' from the time of the last data. */
  function status(unit) {
    if (!unit.lastTime) return 'never';
    var age = Date.now() / 1000 - unit.lastTime;
    if (age <= CONFIG.ONLINE_MINUTES * 60) return 'online';
    if (age <= CONFIG.OFFLINE_HOURS * 3600) return 'delayed';
    return 'offline';
  }

  function loadUnits(api) {
    return api.call('core/search_items', {
      spec: { itemsType: 'avl_unit', propName: 'sys_name', propValueMask: '*', sortType: 'sys_name' },
      force: 1,
      flags: LIST_FLAGS,
      from: 0,
      to: 0
    }).then(function (res) {
      return ((res && res.items) || []).map(toUnit);
    });
  }

  /** Mark or unmark a unit as a generator by creating, updating or deleting the custom field. */
  function setGenerator(api, unit, on) {
    var p;
    if (on && unit.genFieldId == null) {
      p = api.call('item/update_custom_field', {
        itemId: unit.id, id: 0, callMode: 'create',
        n: CONFIG.GENERATOR_FIELD_NAME, v: CONFIG.GENERATOR_FIELD_VALUE
      });
    } else if (on) {
      p = api.call('item/update_custom_field', {
        itemId: unit.id, id: unit.genFieldId, callMode: 'update',
        n: CONFIG.GENERATOR_FIELD_NAME, v: CONFIG.GENERATOR_FIELD_VALUE
      });
    } else if (unit.genFieldId != null) {
      p = api.call('item/update_custom_field', {
        itemId: unit.id, id: unit.genFieldId, callMode: 'delete'
      });
    } else {
      p = Promise.resolve(null);
    }
    return p.then(function (res) {
      // Response is [fieldId, {id, n, v}] (or [fieldId, null] after delete).
      if (on) {
        unit.genFieldId = Array.isArray(res) ? res[0] : unit.genFieldId;
        unit.genFieldValue = CONFIG.GENERATOR_FIELD_VALUE;
        unit.isGenerator = true;
      } else {
        unit.genFieldId = null;
        unit.genFieldValue = null;
        unit.isGenerator = false;
      }
      return unit;
    });
  }

  function formatValue(v) {
    if (v == null || v === INVALID_VALUE) return null;
    if (typeof v === 'number') return Math.round(v * 100) / 100;
    if (typeof v === 'object') return JSON.stringify(v);
    return v;
  }

  /** Everything the inspector shows: device type, sensors with current values, raw parameters. */
  function loadDetails(api, unitId) {
    return api.call('core/search_item', { id: unitId, flags: DETAIL_FLAGS }).then(function (res) {
      var item = res && res.item;
      if (!item) throw window.ApiError('access', 7);

      var sensors = item.sens ? Object.keys(item.sens).map(function (k) {
        var s = item.sens[k];
        return { id: s.id, name: s.n, type: s.t, param: s.p, unit: s.m, description: s.d, value: null };
      }) : [];
      sensors.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });

      var lmsg = item.lmsg || {};
      var p = lmsg.p || {};
      var rawParams = Object.keys(p).sort().map(function (k) { return { name: k, value: formatValue(p[k]) }; });

      var details = {
        id: item.id,
        name: item.nm,
        uniqueId: item.uid || '',
        hwId: item.hw || null,
        deviceType: '',
        lastTime: lmsg.t || 0,
        sensors: sensors,
        params: rawParams
      };

      var jobs = [];
      if (details.hwId) {
        jobs.push(api.call('core/get_hw_types', { filterType: 'id', filterValue: [details.hwId], includeType: true })
          .then(function (types) {
            if (Array.isArray(types) && types[0]) details.deviceType = types[0].name || '';
          }).catch(function () { /* device type is optional */ }));
      }
      if (sensors.length) {
        jobs.push(api.call('unit/calc_last_message', { unitId: unitId, sensors: [], flags: 0 })
          .then(function (values) {
            sensors.forEach(function (s) {
              if (values && values[s.id] !== undefined) s.value = formatValue(values[s.id]);
            });
          }).catch(function () { /* values are optional */ }));
      }
      return Promise.all(jobs).then(function () { return details; });
    });
  }

  /**
   * Current sensor values for many units at once (one batch request per 25 units).
   * Returns { unitId: { sensorId: value } }. A unit whose values can't be read is left out.
   */
  function loadLive(api, unitIds) {
    var out = {};
    var chunks = [];
    for (var i = 0; i < unitIds.length; i += 25) chunks.push(unitIds.slice(i, i + 25));
    return chunks.reduce(function (p, chunk) {
      return p.then(function () {
        return api.call('core/batch', {
          params: chunk.map(function (id) {
            return { svc: 'unit/calc_last_message', params: { unitId: id, sensors: [], flags: 0 } };
          }),
          flags: 0
        }).then(function (res) {
          (res || []).forEach(function (r, idx) {
            if (r && typeof r === 'object' && !Array.isArray(r) && r.error == null) out[chunk[idx]] = r;
          });
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  /** A unit's sensors with their current values, for the Setup panel. */
  function loadSensors(api, unitId) {
    return api.call('core/search_item', { id: unitId, flags: FLAG.BASE | FLAG.SENSORS }).then(function (res) {
      var item = res && res.item;
      if (!item) throw window.ApiError('access', 7);
      var sensors = item.sens ? Object.keys(item.sens).map(function (k) {
        var s = item.sens[k];
        return { id: s.id, name: s.n, type: s.t, param: s.p, unit: s.m, value: null };
      }) : [];
      sensors.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
      return api.call('unit/calc_last_message', { unitId: unitId, sensors: [], flags: 0 })
        .catch(function () { return {}; })
        .then(function (values) {
          sensors.forEach(function (s) {
            var v = values ? values[s.id] : undefined;
            s.value = typeof v === 'number' && v !== INVALID_VALUE ? v : null;
          });
          return { sensors: sensors, values: values || {} };
        });
    });
  }

  /** Save a generator's setup in its hidden custom property (not shown to customers in Wialon). */
  function saveSetup(api, unit, setup) {
    var text = window.Model.serializeSetup(setup);
    return api.call('item/update_custom_property', {
      itemId: unit.id, name: CONFIG.SETUP_PROPERTY, value: text
    }).then(function () {
      unit.setup = window.Model.parseSetup(text);
      return unit;
    });
  }

  window.Units = {
    loadUnits: loadUnits,
    setGenerator: setGenerator,
    loadDetails: loadDetails,
    loadLive: loadLive,
    loadSensors: loadSensors,
    saveSetup: saveSetup,
    status: status
  };
})();
