/*
 * Report download: Excel (.xlsx) and PDF for the chosen period.
 * Figures come from Period.loadBreakdown, so the day (or hour) rows always add up to the totals.
 */
(function () {
  var CONFIG = window.EPOWER_CONFIG;
  var P = window.Period, M = window.Model;
  function t(k, v) { return I18N.t(k, v); }

  // ---------- helpers ----------
  function num(v, d) { return v == null || !isFinite(v) ? null : Math.round(v * Math.pow(10, d)) / Math.pow(10, d); }
  function fmt(v, d) {
    if (v == null || !isFinite(v)) return '—';
    return new Intl.NumberFormat('en', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function isoDay(sec) { var d = new Date(sec * 1000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function rowLabel(row, hourly) {
    var d = new Date(row.from * 1000);
    return hourly ? isoDay(row.from) + ' ' + pad(d.getHours()) + ':00' : isoDay(row.from) + ' ' + new Intl.DateTimeFormat('en', { weekday: 'short' }).format(d);
  }
  function safeName(s) { return String(s).replace(/[^A-Za-z0-9À-ɏ؀-ۿ ._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
  function siteName(u) { return (u.setup && u.setup.site) || ''; }

  function sourceNote(res) {
    var n = [];
    if (res.kwhSource === 'estimate') n.push(t('report.noteKwhEst'));
    if (res.fuelSource === 'estimate') n.push(t('report.noteFuelEst'));
    if (res.hoursSource === 'state') n.push(t('report.noteHoursState'));
    return n.join('; ');
  }

  /** Totals for several generators (site or whole report). */
  function addUp(list) {
    var tot = { kwh: null, fuel: null, hours: null, starts: null };
    list.forEach(function (x) { ['kwh', 'fuel', 'hours', 'starts'].forEach(function (k) { if (x[k] != null) tot[k] = (tot[k] || 0) + x[k]; }); });
    tot.lPerKwh = tot.fuel != null && tot.kwh > 1 ? tot.fuel / tot.kwh : null;
    return tot;
  }

  /** Group results by site, keeping the list order. */
  function bySite(items) {
    var groups = [], idx = {};
    items.forEach(function (it) {
      var s = siteName(it.unit);
      if (!(s in idx)) { idx[s] = groups.length; groups.push({ site: s, items: [] }); }
      groups[idx[s]].items.push(it);
    });
    groups.sort(function (a, b) { return !a.site ? 1 : !b.site ? -1 : a.site.localeCompare(b.site); });
    return groups;
  }

  /** Same day rows added up across a site's generators. */
  function siteRows(items) {
    var ok = items.filter(function (it) { return it.res; });
    if (!ok.length) return [];
    return ok[0].res.rows.map(function (row, i) {
      var r = addUp(ok.map(function (it) { return it.res.rows[i] || {}; }));
      r.from = row.from; r.to = row.to;
      return r;
    });
  }

  // ---------- Excel ----------
  function buildExcel(info, items) {
    var hourly = items.some(function (it) { return it.res && it.res.hourly; });
    var head = [
      [{ v: info.company || t('report.title'), s: 'title' }],
      [{ v: t('report.title') + ' · ' + info.periodLabel + ': ' + info.rangeText, s: 'bold' }],
      [{ v: t('report.generated', { time: info.generated, user: info.user }), s: 'sub' }],
      []
    ];
    // Summary
    var rows = head.slice();
    rows.push([t('report.colSite'), t('report.colGenerator'), t('report.colRatedKw'), t('report.colRatedKva'), t('report.colKwh'), t('report.colFuel'), t('report.colHours'),
      t('report.colStarts'), t('report.colLkwh'), t('report.colLph'), t('report.colPeakLph'), t('report.colAvgKw'), t('report.colAvgPct'), t('report.colPeakKw'), t('report.colPeakKwPct'), t('report.colPeakKva'), t('report.colPeakKvaPct'), t('report.colNotes')]
      .map(function (h) { return { v: h, s: 'hdr' }; }));
    var groups = bySite(items);
    groups.forEach(function (g) {
      g.items.forEach(function (it) {
        var np = M.nameplate(it.unit.setup), x = it.res && it.res.total;
        if (!x) { rows.push([g.site || '—', it.unit.name, num(np.kw, 0), num(np.kva, 0), null, null, null, null, null, null, null, null, null, null, null, null, null, it.error]); return; }
        rows.push([g.site || '—', it.unit.name, { v: num(np.kw, 0), s: 'n0' }, { v: num(np.kva, 0), s: 'n0' },
          { v: num(x.kwh, 1), s: 'n1' }, { v: num(x.fuel, 1), s: 'n1' }, { v: num(x.hours, 2), s: 'n2' }, { v: x.starts, s: 'n0' },
          { v: num(x.lPerKwh, 3), s: 'n3' }, { v: num(x.lph, 1), s: 'n1' }, { v: num(x.peakLph, 1), s: 'n1' }, { v: num(x.avgKw, 1), s: 'n1' }, { v: num(x.avgKwPct, 1), s: 'n1' },
          { v: num(x.peakKw, 1), s: 'n1' }, { v: num(x.peakKwPct, 1), s: 'n1' }, { v: num(x.peakKva, 1), s: 'n1' }, { v: num(x.peakKvaPct, 1), s: 'n1' },
          sourceNote(it.res) + (it.res.count ? '' : t('period.noData'))]);
      });
      if (g.items.length > 1) {
        var st = addUp(g.items.filter(function (it) { return it.res; }).map(function (it) { return it.res.total; }));
        rows.push([{ v: g.site || '—', s: 'bold' }, { v: t('report.siteTotal'), s: 'bold' }, null, null,
          { v: num(st.kwh, 1), s: 'b1' }, { v: num(st.fuel, 1), s: 'b1' }, { v: num(st.hours, 2), s: 'b2' }, { v: st.starts, s: 'b0' }, { v: num(st.lPerKwh, 3), s: 'b3' }]);
      }
    });
    if (items.length > 1 && groups.length > 1) {
      var all = addUp(items.filter(function (it) { return it.res; }).map(function (it) { return it.res.total; }));
      rows.push([{ v: t('report.allTotal'), s: 'bold' }, null, null, null,
        { v: num(all.kwh, 1), s: 'b1' }, { v: num(all.fuel, 1), s: 'b1' }, { v: num(all.hours, 2), s: 'b2' }, { v: all.starts, s: 'b0' }, { v: num(all.lPerKwh, 3), s: 'b3' }]);
    }
    rows.push([], [{ v: t('report.method'), s: 'sub' }]);
    var sheets = [{ name: t('report.sheetSummary'), cols: [18, 34, 9, 9, 12, 11, 11, 8, 10, 10, 10, 11, 10, 10, 10, 10, 10, 40], rows: rows, freeze: 5 }];

    // Day (or hour) rows per generator
    var dateStyle = hourly ? 'dt' : 'date';
    var d = [[t('report.colSite'), t('report.colGenerator'), hourly ? t('report.colHour') : t('report.colDate'), t('report.colKwh'), t('report.colFuel'), t('report.colHours'),
      t('report.colStarts'), t('report.colLkwh'), t('report.colLph'), t('report.colPeakLph'), t('report.colAvgKw'), t('report.colPeakKw'), t('report.colPeakKva')].map(function (h) { return { v: h, s: 'hdr' }; })];
    groups.forEach(function (g) {
      g.items.forEach(function (it) {
        if (!it.res) return;
        it.res.rows.forEach(function (r) {
          d.push([g.site || '—', it.unit.name, { v: new Date(r.from * 1000), s: dateStyle }, { v: num(r.kwh, 1), s: 'n1' }, { v: num(r.fuel, 1), s: 'n1' },
            { v: num(r.hours, 2), s: 'n2' }, { v: r.starts, s: 'n0' }, { v: num(r.lPerKwh, 3), s: 'n3' }, { v: num(r.lph, 1), s: 'n1' }, { v: num(r.peakLph, 1), s: 'n1' }, { v: num(r.avgKw, 1), s: 'n1' },
            { v: num(r.peakKw, 1), s: 'n1' }, { v: num(r.peakKva, 1), s: 'n1' }]);
        });
      });
    });
    sheets.push({ name: hourly ? t('report.sheetHourly') : t('report.sheetDaily'), cols: [18, 34, hourly ? 17 : 12, 11, 11, 11, 8, 10, 10, 10, 11, 10, 10], rows: d, freeze: 1, filter: { row: 0, cols: 13 } });

    // Site rows, for sites with several generators
    var multi = groups.filter(function (g) { return g.site && g.items.length > 1; });
    if (multi.length) {
      var s = [[t('report.colSite'), hourly ? t('report.colHour') : t('report.colDate'), t('report.colKwh'), t('report.colFuel'), t('report.colHours'), t('report.colStarts'), t('report.colLkwh')]
        .map(function (h) { return { v: h, s: 'hdr' }; })];
      multi.forEach(function (g) {
        siteRows(g.items).forEach(function (r) {
          s.push([g.site, { v: new Date(r.from * 1000), s: dateStyle }, { v: num(r.kwh, 1), s: 'n1' }, { v: num(r.fuel, 1), s: 'n1' }, { v: num(r.hours, 2), s: 'n2' }, { v: r.starts, s: 'n0' }, { v: num(r.lPerKwh, 3), s: 'n3' }]);
        });
      });
      sheets.push({ name: hourly ? t('report.sheetSiteHourly') : t('report.sheetSiteDaily'), cols: [22, hourly ? 17 : 12, 11, 11, 11, 8, 10], rows: s, freeze: 1, filter: { row: 0, cols: 7 } });
    }
    return Xlsx.build(sheets, { title: t('report.title') + ' ' + info.rangeText, author: info.company || 'E-POWER' });
  }

  // ---------- PDF ----------
  var INK = [27, 35, 43], MUTED = [96, 108, 120], LINE = [214, 220, 226], HEAD = [232, 237, 242], BLUE = [31, 111, 209], RED = [196, 52, 44];

  function loadPdfLib() {
    if (window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable) return Promise.resolve();
    function load(src) {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src; s.onload = resolve;
        s.onerror = function () { var e = new Error('Could not load ' + src); e.kind = 'lib'; reject(e); };
        document.head.appendChild(s);
      });
    }
    return load('js/lib/jspdf.umd.min.js').then(function () { return load('js/lib/jspdf.plugin.autotable.min.js'); });
  }

  /** Thin a long series to about n points (keeping lowest and highest of each group). */
  function thin(points, n) {
    if (!points || points.length <= n) return points || [];
    var k = Math.ceil(points.length / n), out = [];
    for (var i = 0; i < points.length; i += k) {
      var g = points.slice(i, i + k);
      out.push({ t: (g[0].t + g[g.length - 1].t) / 2, min: Math.min.apply(null, g.map(function (p) { return p.min; })),
        max: Math.max.apply(null, g.map(function (p) { return p.max; })), avg: g.reduce(function (a, p) { return a + p.avg; }, 0) / g.length });
    }
    return out;
  }

  function pdfChart(doc, x, y, w, h, title, points, from, to, ref, refLabel) {
    doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.2);
    doc.roundedRect(x, y, w, h, 1.5, 1.5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor.apply(doc, INK);
    doc.text(title, x + 3, y + 5);
    var px = x + 14, py = y + 9, pw = w - 18, ph = h - 16;
    points = thin(points, 260);
    if (points.length < 2) { doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, MUTED); doc.text(t('period.noData'), px, py + ph / 2); return; }
    var hi = Math.max.apply(null, points.map(function (p) { return p.max; }));
    if (ref != null) hi = Math.max(hi, ref);
    var raw = (hi || 1) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).filter(function (v) { return v >= raw; })[0];
    hi = Math.max(step, Math.ceil(hi / step) * step);
    if (ref != null && hi - ref < step * 0.2) hi += step;
    function X(tt) { return px + (tt - from) / Math.max(1, to - from) * pw; }
    function Y(v) { return py + (1 - Math.max(0, v) / hi) * ph; }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor.apply(doc, MUTED);
    for (var v = 0; v <= hi + step / 1000; v += step) {
      doc.setDrawColor(235, 238, 241); doc.line(px, Y(v), px + pw, Y(v));
      doc.text(fmt(v, step < 1 ? 1 : 0), px - 1.5, Y(v) + 1, { align: 'right' });
    }
    // time labels
    var span = to - from, days = span / 86400, n = 6;
    for (var i = 0; i <= n; i++) {
      var tt = from + span * i / n, dd = new Date(tt * 1000);
      var lab = days <= 1.05 ? pad(dd.getHours()) + ':' + pad(dd.getMinutes()) : new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(dd);
      doc.text(lab, X(tt), py + ph + 4, { align: i === 0 ? 'left' : i === n ? 'right' : 'center' });
    }
    // band (lowest to highest) and average line; break over gaps
    var gap = Math.max(3 * 3600, span / 40);
    doc.setDrawColor(200, 218, 242); doc.setLineWidth(0.5);
    points.forEach(function (p) { if (p.max > p.min) doc.line(X(p.t), Y(p.max), X(p.t), Y(p.min)); });
    doc.setDrawColor.apply(doc, BLUE); doc.setLineWidth(0.35);
    for (var j = 1; j < points.length; j++) {
      if (points[j].t - points[j - 1].t > gap) continue;
      doc.line(X(points[j - 1].t), Y(points[j - 1].avg), X(points[j].t), Y(points[j].avg));
    }
    if (ref != null) {
      doc.setDrawColor.apply(doc, RED); doc.setLineWidth(0.25); doc.setLineDashPattern([1.2, 1], 0);
      doc.line(px, Y(ref), px + pw, Y(ref)); doc.setLineDashPattern([], 0);
      doc.setTextColor.apply(doc, RED); doc.text(refLabel, px + pw, Y(ref) - 1, { align: 'right' });
    }
  }

  function buildPdf(info, items) {
    var doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), L = 12, R = W - 12;
    var hourly = items.some(function (it) { return it.res && it.res.hourly; });
    function header() {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor.apply(doc, INK);
      doc.text(info.company || t('report.title'), L, 14);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor.apply(doc, MUTED);
      doc.text(t('report.title') + ' · ' + info.periodLabel + ': ' + info.rangeText, R, 14, { align: 'right' });
      doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.3); doc.line(L, 17, R, 17);
    }
    var tableStyle = {
      theme: 'grid', margin: { left: L, right: 12, top: 22, bottom: 14 },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.4, textColor: INK, lineColor: LINE, lineWidth: 0.1 },
      headStyles: { fillColor: HEAD, textColor: INK, fontStyle: 'bold', valign: 'middle' },
      footStyles: { fillColor: [246, 248, 250], textColor: INK, fontStyle: 'bold' },
      didDrawPage: header
    };
    var right = { halign: 'right' };
    /** Right-align number columns in the header and total rows too. */
    function alignFrom(first) {
      return function (data) { if (data.column.index >= first && data.section !== 'body') data.cell.styles.halign = 'right'; };
    }

    // page 1: summary
    header();
    doc.setFontSize(8.5); doc.setTextColor.apply(doc, MUTED);
    doc.text(t('report.generated', { time: info.generated, user: info.user }), L, 22);
    var groups = bySite(items), body = [];
    groups.forEach(function (g) {
      g.items.forEach(function (it) {
        var x = it.res && it.res.total;
        if (!x) { body.push([g.site || '—', it.unit.name, { content: it.error, colSpan: 9, styles: { textColor: MUTED } }]); return; }
        body.push([g.site || '—', it.unit.name, fmt(x.kwh, 0), fmt(x.fuel, 0), fmt(x.hours, 1), fmt(x.starts, 0), fmt(x.lPerKwh, 3), fmt(x.lph, 1),
          x.avgKw != null ? fmt(x.avgKw, 0) + ' (' + fmt(x.avgKwPct, 0) + '%)' : '—',
          x.peakKw != null ? fmt(x.peakKw, 0) + ' (' + fmt(x.peakKwPct, 0) + '%)' : '—',
          x.peakKva != null ? fmt(x.peakKva, 0) + ' (' + fmt(x.peakKvaPct, 0) + '%)' : '—']);
      });
      if (g.items.length > 1) {
        var st = addUp(g.items.filter(function (it) { return it.res; }).map(function (it) { return it.res.total; }));
        body.push([{ content: (g.site || '—') + ' · ' + t('report.siteTotal'), colSpan: 2, styles: { fontStyle: 'bold', fillColor: [246, 248, 250] } },
          { content: fmt(st.kwh, 0), styles: { fontStyle: 'bold', fillColor: [246, 248, 250] } }, { content: fmt(st.fuel, 0), styles: { fontStyle: 'bold', fillColor: [246, 248, 250] } },
          { content: fmt(st.hours, 1), styles: { fontStyle: 'bold', fillColor: [246, 248, 250] } }, { content: fmt(st.starts, 0), styles: { fontStyle: 'bold', fillColor: [246, 248, 250] } },
          { content: fmt(st.lPerKwh, 3), styles: { fontStyle: 'bold', fillColor: [246, 248, 250] } }, { content: '', colSpan: 4, styles: { fillColor: [246, 248, 250] } }]);
      }
    });
    var foot = null;
    if (items.length > 1) {
      var all = addUp(items.filter(function (it) { return it.res; }).map(function (it) { return it.res.total; }));
      foot = [[{ content: t('report.allTotal'), colSpan: 2 }, fmt(all.kwh, 0), fmt(all.fuel, 0), fmt(all.hours, 1), fmt(all.starts, 0), fmt(all.lPerKwh, 3), '', '', '', '']];
    }
    doc.autoTable(Object.assign({}, tableStyle, {
      startY: 26,
      head: [[t('report.colSite'), t('report.colGenerator'), t('report.colKwh'), t('report.colFuel'), t('report.colHours'), t('report.colStarts'), t('report.colLkwh'),
        t('report.colLph'), t('report.colAvgLoad'), t('report.colPeakKw'), t('report.colPeakKva')]],
      body: body, foot: foot, showFoot: 'lastPage', didParseCell: alignFrom(2),
      columnStyles: { 0: { cellWidth: 34 }, 1: { cellWidth: 56 }, 2: right, 3: right, 4: right, 5: right, 6: right, 7: right, 8: right, 9: right, 10: right }
    }));
    var y = doc.lastAutoTable.finalY + 6;
    doc.setFontSize(7.5); doc.setTextColor.apply(doc, MUTED);
    doc.text(doc.splitTextToSize(t('report.method'), R - L), L, Math.min(y, H - 22));

    // one section per generator
    groups.forEach(function (g) {
      g.items.forEach(function (it) {
        if (!it.res) return;
        doc.addPage(); header();
        var res = it.res, np = res.np, x = res.total;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor.apply(doc, INK);
        doc.text(it.unit.name, L, 25);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, MUTED);
        var plate = [g.site, np.kva ? np.kva + ' kVA' : '', np.kw ? np.kw + ' kW' : '', np.model || ''].filter(Boolean).join(' · ');
        doc.text(plate, L, 30);
        // key figures
        var figs = [[t('period.energy'), fmt(x.kwh, 0) + ' kWh'], [t('period.fuel'), fmt(x.fuel, 0) + ' L'], [t('period.hours'), fmt(x.hours, 1) + ' h'],
          [t('period.starts'), fmt(x.starts, 0)], [t('period.eff'), fmt(x.lPerKwh, 3) + ' L/kWh'], [t('report.colLph'), fmt(x.lph, 1) + ' L/h'],
          [t('report.colAvgLoad'), x.avgKw != null ? fmt(x.avgKw, 0) + ' kW (' + fmt(x.avgKwPct, 0) + '%)' : '—'],
          [t('report.colPeakKw'), x.peakKw != null ? fmt(x.peakKw, 0) + ' kW (' + fmt(x.peakKwPct, 0) + '%)' : '—']];
        var bw = (R - L - (figs.length - 1) * 2) / figs.length;
        figs.forEach(function (f, i) {
          var bx = L + i * (bw + 2);
          doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.2); doc.roundedRect(bx, 33, bw, 14, 1.2, 1.2);
          doc.setFontSize(7); doc.setTextColor.apply(doc, MUTED); doc.setFont('helvetica', 'normal'); doc.text(f[0], bx + 2, 37.5);
          doc.setFontSize(10.5); doc.setTextColor.apply(doc, INK); doc.setFont('helvetica', 'bold'); doc.text(f[1], bx + 2, 43.5);
        });
        var cw = (R - L - 4) / 2;
        pdfChart(doc, L, 50, cw, 58, t('period.chartLoad'), res.kwChart, res.from, res.to, np.kw, t('period.rated', { x: np.kw + ' kW' }));
        pdfChart(doc, L + cw + 4, 50, cw, 58, t('period.chartFuel'), res.fuelChart, res.from, res.to, null, '');
        var note = sourceNote(res);
        var rowsBody = res.rows.map(function (r) {
          return [rowLabel(r, res.hourly), fmt(r.kwh, 1), fmt(r.fuel, 1), fmt(r.hours, 2), fmt(r.starts, 0), fmt(r.lPerKwh, 3), fmt(r.lph, 1), fmt(r.peakLph, 1), fmt(r.avgKw, 0), fmt(r.peakKw, 0), fmt(r.peakKva, 0)];
        });
        doc.autoTable(Object.assign({}, tableStyle, {
          startY: 112,
          head: [[res.hourly ? t('report.colHour') : t('report.colDate'), t('report.colKwh'), t('report.colFuel'), t('report.colHours'), t('report.colStarts'),
            t('report.colLkwh'), t('report.colLph'), t('report.colPeakLph'), t('report.colAvgKw'), t('report.colPeakKw'), t('report.colPeakKva')]],
          body: rowsBody,
          foot: [[t('report.total'), fmt(x.kwh, 1), fmt(x.fuel, 1), fmt(x.hours, 2), fmt(x.starts, 0), fmt(x.lPerKwh, 3), fmt(x.lph, 1), fmt(x.peakLph, 1), fmt(x.avgKw, 0), fmt(x.peakKw, 0), fmt(x.peakKva, 0)]],
          showFoot: 'lastPage', didParseCell: alignFrom(1),
          columnStyles: { 0: { cellWidth: 36 }, 1: right, 2: right, 3: right, 4: right, 5: right, 6: right, 7: right, 8: right, 9: right, 10: right }
        }));
        if (note) {
          var ny = doc.lastAutoTable.finalY + 5;
          if (ny > H - 18) { doc.addPage(); header(); ny = 26; }
          doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, MUTED); doc.text(note, L, ny);
        }
      });
    });

    // site day rows (sites with several generators)
    groups.filter(function (g) { return g.site && g.items.length > 1; }).forEach(function (g) {
      doc.addPage(); header();
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor.apply(doc, INK);
      doc.text(g.site + ' · ' + t('report.siteTotal'), L, 25);
      var srows = siteRows(g.items), st = addUp(srows);
      doc.autoTable(Object.assign({}, tableStyle, {
        startY: 29,
        head: [[hourly ? t('report.colHour') : t('report.colDate'), t('report.colKwh'), t('report.colFuel'), t('report.colHours'), t('report.colStarts'), t('report.colLkwh')]],
        body: srows.map(function (r) { return [rowLabel(r, hourly), fmt(r.kwh, 1), fmt(r.fuel, 1), fmt(r.hours, 2), fmt(r.starts, 0), fmt(r.lPerKwh, 3)]; }),
        foot: [[t('report.total'), fmt(st.kwh, 1), fmt(st.fuel, 1), fmt(st.hours, 2), fmt(st.starts, 0), fmt(st.lPerKwh, 3)]], showFoot: 'lastPage', didParseCell: alignFrom(1),
        columnStyles: { 0: { cellWidth: 45 }, 1: right, 2: right, 3: right, 4: right, 5: right }
      }));
    });

    // page numbers
    var pages = doc.internal.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, MUTED);
      doc.text('E-POWER', L, H - 7);
      doc.text(t('report.page', { n: p, of: pages }), R, H - 7, { align: 'right' });
    }
    return doc.output('blob');
  }

  // ---------- download and progress ----------
  function save(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); }, 1000);
    return url;
  }

  function overlay() {
    var el = document.createElement('div');
    el.className = 'modal-back';
    el.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="rep-title"><h3 id="rep-title"></h3><p class="rep-msg"></p>' +
      '<div class="rep-bar"><span></span></div><div class="modal-actions"></div></div>';
    document.body.appendChild(el);
    return el;
  }

  var running = false;
  /**
   * Make and download a report.
   * opts: { api, units, range: {from,to}, periodLabel, format: 'xlsx'|'pdf', user, fileLabel }
   */
  function run(opts) {
    if (running) return;
    var units = opts.units.filter(function (u) { return u.isGenerator; });
    if (!units.length) return;
    running = true;
    var box = overlay(), cancelled = false;
    var title = box.querySelector('h3'), msg = box.querySelector('.rep-msg'), bar = box.querySelector('.rep-bar span'), actions = box.querySelector('.modal-actions');
    title.textContent = t('report.preparing');
    actions.innerHTML = '<button class="btn" data-cancel>' + t('report.cancel') + '</button>';
    function close() { running = false; box.remove(); }
    actions.querySelector('[data-cancel]').addEventListener('click', function () { cancelled = true; close(); });
    var items = units.map(function (u) { return { unit: u }; });
    var done = 0;
    function step(it) {
      if (cancelled) return Promise.resolve();
      msg.textContent = t('report.progress', { name: it.unit.name, n: done + 1, of: items.length });
      if (!it.unit.setup) { it.error = t('period.notSetUp'); done++; return Promise.resolve(); }
      return P.loadBreakdown(opts.api, it.unit, opts.range).then(function (res) { it.res = res; }, function (e) {
        if (e && e.kind === 'session') throw e;
        it.error = e && e.kind === 'access' ? t('period.noRight') : t('period.failed');
      }).then(function () { done++; bar.style.width = Math.round(done / items.length * 100) + '%'; });
    }
    var info = {
      periodLabel: opts.periodLabel,
      rangeText: I18N.rangeText(opts.range.from, opts.range.to),
      generated: new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()),
      user: opts.user || '',
      company: opts.company || ''
    };
    var chain = items.reduce(function (p, it) { return p.then(function () { return step(it); }); }, Promise.resolve());
    return chain.then(function () {
      if (cancelled) return;
      msg.textContent = t('report.building');
      return (opts.format === 'pdf' ? loadPdfLib().then(function () { return buildPdf(info, items); }) : Promise.resolve(buildExcel(info, items)));
    }).then(function (blob) {
      if (cancelled || !blob) return;
      var name = safeName('E-POWER ' + (opts.fileLabel || 'report') + ' ' + isoDay(opts.range.from) + ' to ' + isoDay(opts.range.to - 1)) + (opts.format === 'pdf' ? '.pdf' : '.xlsx');
      var url = save(blob, name);
      title.textContent = t('report.ready');
      msg.textContent = name;
      bar.parentNode.hidden = true;
      actions.innerHTML = '<a class="btn" href="' + url + '" download="' + name.replace(/"/g, '') + '" target="_blank" rel="noopener">' + t('report.again') + '</a>' +
        '<button class="btn primary" data-close>' + t('report.close') + '</button>';
      actions.querySelector('[data-close]').addEventListener('click', function () { close(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); });
    }).catch(function (e) {
      close();
      if (opts.onError) opts.onError(e);
    });
  }

  window.Reports = { run: run, buildExcel: buildExcel, buildPdf: buildPdf, loadPdfLib: loadPdfLib };
})();
