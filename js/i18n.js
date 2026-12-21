/*
 * All text shown in the app. To add Arabic later, copy the "en" block to "ar",
 * translate the values and add 'ar' to RTL_LANGS (already there).
 */
(function () {
  var STRINGS = {
    en: {
      'app.tagline': 'Generator monitoring',

      'login.title': 'Sign in to test the app',
      'login.intro': 'Inside Wialon the app signs you in automatically. Outside Wialon, sign in here to test it.',
      'login.oauth': 'Sign in with Wialon',
      'login.oauthWaiting': 'Sign in in the Wialon window. If it shows “Authorized successfully” and stays open, copy its whole address and paste it below.',
      'login.doneWindow': 'Signed in. You can close this window.',
      'login.or': 'or paste an access token',
      'login.tokenLabel': 'Access token, or the address from the Wialon window',
      'login.tokenHint': 'The token is kept only while this page is open.',
      'login.submit': 'Sign in with token',
      'login.demo': 'Preview with sample data',
      'login.busy': 'Signing in…',

      'loading.connect': 'Connecting to Wialon…',
      'loading.units': 'Loading units…',

      'nav.customer': 'Generators',
      'nav.config': 'Configuration',
      'nav.refresh': 'Refresh',
      'nav.signOut': 'Sign out',
      'nav.demo': 'Sample data',

      'customer.search': 'Search generators',
      'customer.count': '{n} generators',
      'customer.count1': '1 generator',
      'customer.online': '{n} online',
      'customer.emptyOwner': 'No units are marked as generators yet. Open Configuration and switch on the units that are generators.',
      'customer.emptyClient': 'No generators are linked to your account yet. Contact your service provider.',
      'customer.noFieldsRight': 'Your user cannot read unit custom fields, so generators cannot be identified. Ask your service provider to give you the “View custom fields” right on your units.',
      'why.title': 'Details for your service provider',
      'why.user': 'Signed in as {user}. This user can see {n} units in Wialon.',
      'why.noUnits': 'This user cannot see any units. In Wialon, give the user access to the generator units (at least “View item and its basic properties”).',
      'why.noRight': 'the user has no “View custom fields” right on this unit',
      'why.otherValue': 'the E-POWER field says “{v}” (should be “{want}”)',
      'why.noField': 'has {n} custom fields, none named “{name}”',
      'why.noFields': 'no custom fields visible (no “{name}” field)',
      'why.more': 'and {n} more units.',
      'why.hint': 'A unit shows here when it has the custom field “{name}” = “{v}” (a normal custom field, not an admin field) and the user has “View custom fields” on it. Reopen E-POWER from the Apps menu after changing rights.',
      'customer.noMatch': 'No generators match “{q}”.',

      'config.intro': 'Switch on the units that are generators. They appear on the Generators page for every user who can see them.',
      'config.fieldNote': 'Saved in each unit’s custom field “{name}”.',
      'config.search': 'Search units',
      'config.filterAll': 'All units',
      'config.filterGen': 'Generators',
      'config.filterOther': 'Other units',
      'config.count': '{shown} of {total} units',
      'config.colUnit': 'Unit',
      'config.colData': 'Last data',
      'config.colGen': 'Generator',
      'config.noRights': 'No edit rights',
      'config.empty': 'Your user cannot see any units.',
      'config.noMatch': 'No units match.',
      'config.saved.on': '{name} is now a generator.',
      'config.saved.off': '{name} is no longer a generator.',
      'config.saveFailed': 'Could not save {name}: {reason}',

      'inspect.loading': 'Reading sensors and parameters…',
      'inspect.close': 'Close',
      'inspect.uniqueId': 'Unique ID',
      'inspect.copy': 'Copy all as text',
      'inspect.copied': 'Copied. Paste it into the chat or a document.',
      'inspect.sensors': 'Sensors ({n})',
      'inspect.params': 'Raw parameters ({n})',
      'inspect.lastMessage': 'From the last message, {time}',
      'inspect.sensor': 'Sensor',
      'inspect.param': 'Parameter',
      'inspect.value': 'Value',
      'inspect.noSensors': 'This unit has no sensors set up in Wialon.',
      'inspect.noParams': 'No message has been received from this unit yet.',

      'customer.running': '{n} running',
      'config.colSetup': 'Setup',

      'run.running': 'Running',
      'run.stopped': 'Stopped',
      'run.unknown': 'State not set up',
      'run.lastKnown': 'Last known: {state}',

      'site.running': '{n} of {total} running',
      'site.load': '{pct}% site load',
      'site.none': 'Other generators',
      'site.kwh': '{kwh} kWh total energy',

      'list.notSetUp': 'Not set up yet',
      'list.setUp': 'Set up',
      'list.fuelLevel': 'fuel',

      'tab.overview': 'Overview',
      'tab.electrical': 'Electrical',
      'tab.engine': 'Engine',
      'tab.fuel': 'Fuel',
      'tab.period': 'Period',

      'period.label': 'Period',
      'period.today': 'Today',
      'period.yesterday': 'Yesterday',
      'period.week': 'This week',
      'period.month': 'This month',
      'period.lastMonth': 'Last month',
      'period.custom': 'Custom dates',
      'period.from': 'From',
      'period.to': 'To',
      'period.apply': 'Show',
      'period.loading': 'Calculating…',
      'period.failed': 'Could not calculate this period',
      'period.noRight': 'No right to read message history',
      'period.noData': 'No messages in this period',
      'period.notSetUp': 'Not set up',
      'period.energy': 'Energy',
      'period.fuel': 'Fuel used',
      'period.hours': 'Running hours',
      'period.starts': 'Starts',
      'period.eff': 'Fuel per kWh',
      'period.lph': 'Fuel rate while running',
      'period.peakLph': 'highest {x} L/h',
      'period.avgLoad': 'Average load while running',
      'period.peakKw': 'Peak active power',
      'period.peakKva': 'Peak apparent power',
      'period.fromCounter': 'from the meter reading',
      'period.estimated': 'estimated from the readings',
      'period.fromHourMeter': 'from the hour meter',
      'period.fromState': 'from the running status',
      'period.startsFoot': 'times it started',
      'period.kwhPerL': '{x} kWh per litre',
      'period.ofRated': '{pct}% of rated',
      'period.chartLoad': 'Load (kW)',
      'period.chartKva': 'Apparent power (kVA)',
      'period.chartFuel': 'Fuel consumption (L/h)',
      'period.chartLegend': 'Line: average · band: lowest to highest',
      'period.rated': 'rated {x}',
      'period.note': 'Calculated from the messages stored in Wialon for this period. Meter readings that jump or drop to zero are ignored.',
      'period.messages': '{n} messages',
      'period.short': '{kwh} kWh · {fuel} L · {hours} h',
      'period.siteLine': '{kwh} kWh · {fuel} L · {hours} h running · {starts} starts',
      'period.eff2': '{x} L/kWh',

      'report.settingsTitle': 'Report settings',
      'report.title': 'Generator report',
      'report.download': 'Download report',
      'report.excel': 'Excel',
      'report.pdf': 'PDF',
      'report.forShown': 'For the {n} generators shown',
      'report.preparing': 'Preparing report',
      'report.progress': 'Reading {name} ({n} of {of})…',
      'report.building': 'Making the file…',
      'report.ready': 'Report ready',
      'report.again': 'Download again',
      'report.close': 'Close',
      'report.cancel': 'Cancel',
      'report.failedFile': 'Could not make the report',
      'report.generated': 'Generated {time} by {user}',
      'report.colSite': 'Site',
      'report.colGenerator': 'Generator',
      'report.colRatedKw': 'Rated kW',
      'report.colRatedKva': 'Rated kVA',
      'report.colKwh': 'Energy (kWh)',
      'report.colFuel': 'Fuel used (L)',
      'report.colHours': 'Running hours',
      'report.colStarts': 'Starts',
      'report.colLkwh': 'Fuel per kWh (L)',
      'report.colLph': 'Average L/h',
      'report.colPeakLph': 'Peak L/h',
      'report.colAvgKw': 'Average load (kW)',
      'report.colAvgPct': 'Average load (% of rated)',
      'report.colAvgLoad': 'Average load',
      'report.colPeakKw': 'Peak kW',
      'report.colPeakKwPct': 'Peak kW (% of rated)',
      'report.colPeakKva': 'Peak kVA',
      'report.colPeakKvaPct': 'Peak kVA (% of rated)',
      'report.colNotes': 'Notes',
      'report.colDate': 'Date',
      'report.colHour': 'Hour',
      'report.siteTotal': 'Site total',
      'report.allTotal': 'All generators',
      'report.total': 'Total',
      'report.sheetSummary': 'Summary',
      'report.sheetDaily': 'Daily',
      'report.sheetHourly': 'Hourly',
      'report.sheetSiteDaily': 'Site daily',
      'report.sheetSiteHourly': 'Site hourly',
      'report.noteKwhEst': 'energy estimated from kW readings',
      'report.noteFuelEst': 'fuel estimated from L/h readings',
      'report.noteHoursState': 'running hours from the running status',
      'report.method': 'Calculated from the messages stored in Wialon. Energy and fuel come from the meter readings; readings that jump or drop to zero are ignored. Average load = energy ÷ running hours. Average L/h = fuel used ÷ running hours.',
      'report.page': 'Page {n} of {of}',
      'report.weekStart': '“This week” starts on',
      'report.save': 'Save',
      'report.saved': 'Saved to {n} generators',
      'report.savedNone': 'Set up a generator first. The setting is saved with the generators’ setups.',
      'report.failed': 'Saved to {ok} of {n} generators. Try again for the rest.',
      'report.hint': 'Saved with this account’s generators: “This week” on every page, and the company name at the top of Excel and PDF reports.',
      'report.company': 'Company name on reports',
      'report.companyPh': 'e.g. AL BAWANI COMPANY',

      'detail.updated': 'Updated {time}',
      'detail.notReported': 'Not reported',
      'detail.notSetUp': 'This generator is not set up yet, so only its online status is shown. Contact your service provider.',
      'detail.notSetUpOwner': 'This generator is not set up yet. Set up its nameplate and choose which sensors to show.',
      'detail.noLive': 'Live values could not be read. Your user may need the “Query reports or messages” right on this unit.',
      'detail.alarmCode': 'The controller reports alarm code {code}.',
      'detail.alarmMeaning': 'code meanings not added yet',
      'detail.noAlarm': 'no alarm',
      'detail.offlineNote': 'No recent data: the values below are the last ones received.',
      'detail.ofRated': 'of {x} rated',
      'detail.pctOfRated': '{pct}% of {x} rated',
      'detail.headroomShort': '{x} spare',
      'detail.ratedPf': 'rated {pf}',
      'detail.lifetimeMeter': 'lifetime meter',
      'detail.counter': 'counter',
      'detail.load': 'Generator load',
      'detail.againstRating': 'against rating',
      'detail.kwLoad': 'kW load',
      'detail.kvaLoad': 'kVA load',
      'detail.headroom': 'Spare capacity',
      'detail.needRating': 'Enter the rated kW and kVA in Setup to see load %.',
      'detail.noLoad': 'No load value',
      'detail.engineSnap': 'Engine and fuel',
      'detail.latest': 'latest reading',

      'strip.kva': 'Rating',
      'strip.kw': 'Rated kW',
      'strip.hz': 'Frequency',
      'strip.v': 'Voltage',
      'strip.i': 'Rated current',
      'strip.model': 'Controller',
      'np.kva': 'Rated kVA',
      'np.kw': 'Rated kW',
      'np.hz': 'Frequency (Hz)',
      'np.rpm': 'Rated RPM',
      'np.v': 'Voltage L-L (V)',
      'np.i': 'Rated current (A)',
      'np.dc': 'Battery system (V)',
      'np.tank': 'Tank size (L)',
      'np.svc': 'Service interval (h)',
      'np.svcAt': 'Hours at last service',
      'np.model': 'Controller',
      'np.site': 'Site',

      'group.electrical': 'Electrical',
      'group.engine': 'Engine',
      'group.fuel': 'Fuel',

      'role.kw': 'Active power',
      'role.kva': 'Apparent power',
      'role.kvar': 'Reactive power',
      'role.pf': 'Power factor',
      'role.hz': 'Frequency',
      'role.vl12': 'Voltage L1–L2',
      'role.vl23': 'Voltage L2–L3',
      'role.vl31': 'Voltage L3–L1',
      'role.vl1n': 'Voltage L1–N',
      'role.vl2n': 'Voltage L2–N',
      'role.vl3n': 'Voltage L3–N',
      'role.i1': 'Current L1',
      'role.i2': 'Current L2',
      'role.i3': 'Current L3',
      'role.kw1': 'Active power L1',
      'role.kw2': 'Active power L2',
      'role.kw3': 'Active power L3',
      'role.kva1': 'Apparent power L1',
      'role.kva2': 'Apparent power L2',
      'role.kva3': 'Apparent power L3',
      'role.kwh': 'Total energy',
      'role.rpm': 'Engine speed',
      'role.oil': 'Oil pressure',
      'role.coolant': 'Coolant temperature',
      'role.batt': 'Engine battery',
      'role.hours': 'Running hours',
      'role.alarm': 'Controller alarm code',
      'role.opstate': 'Controller operating state',
      'role.fuelRate': 'Fuel consumption',
      'role.fuelTotal': 'Total fuel used',
      'role.fuelPct': 'Fuel level',
      'role.fuelL': 'Fuel in tank',

      'phase.title': 'Three-phase readings',
      'phase.measure': 'Measurement',
      'phase.avg': 'Average',
      'phase.imbalance': 'Imbalance',
      'phase.vll': 'Voltage L-L',
      'phase.vln': 'Voltage L-N',
      'phase.current': 'Current',
      'phase.kw': 'Active power',
      'phase.kva': 'Apparent power',
      'phase.note': 'Imbalance is the largest difference from the average of the three phases. Voltage warns above 1%, current above 10%.',
      'phase.none': 'No phase values are set up for this generator.',

      'svc.title': 'Running hours and service',
      'svc.total': 'Running hours',
      'svc.since': 'Since last service',
      'svc.interval': 'Service interval',
      'svc.left': 'Hours to next service',
      'svc.noLast': 'Hours at last service is not set, so the countdown assumes services at every interval.',
      'svc.noHours': 'Running hours are not set up, so the service countdown is not available.',
      'svc.noInterval': 'Enter a service interval in Setup to see the service countdown.',

      'fuel.noSensor': 'No level sensor',
      'fuel.noSensorFoot': 'not fitted on this generator',
      'fuel.needTank': 'enter the tank size in Setup for litres',
      'fuel.hoursLeft': 'Fuel remaining',
      'fuel.atRate': 'at the current consumption',
      'fuel.notRunning': 'Not running',
      'fuel.atLoad': 'at {pct}% load',
      'fuel.perKwh': 'Fuel per kWh now',
      'fuel.perKwhFoot': 'current consumption ÷ current load',
      'fuel.needLoad': 'Needs load',
      'fuel.periodLater': 'Fuel used, energy and efficiency for a chosen period: see the Period tab.',

      'setup.open': 'Set up',
      'setup.edit': 'Edit setup',
      'setup.title': 'Setup · {name}',
      'setup.loading': 'Reading this unit’s sensors…',
      'setup.intro': 'This unit has {n} sensors in Wialon. Choose which sensor supplies each value. The setup is saved inside the unit in Wialon, hidden from customers.',
      'setup.newNote': 'New setup: the nameplate shows default values. Check them against the generator’s nameplate, then click “Suggest from sensor names”.',
      'setup.suggest': 'Suggest from sensor names',
      'setup.suggested': '{n} values filled in. Check them before saving.',
      'setup.save': 'Save setup',
      'setup.saved': 'Setup saved for {name}.',
      'setup.saveFailed': 'Could not save the setup: {reason}',
      'setup.nameplate': 'Nameplate and site',
      'setup.nameplateHint': 'Warning limits are worked out from these values',
      'setup.sitePlaceholder': 'Generators with the same site are shown together',
      'setup.running': 'Running status',
      'setup.runningHint': 'How this generator tells us it is running',
      'setup.runSensor': 'Sensor',
      'setup.runOp': 'Running when value is',
      'setup.opGt': 'greater than',
      'setup.opEq': 'equal to',
      'setup.runValue': 'Value',
      'setup.runNow': 'Right now this means: {state}',
      'setup.runNowUnknown': 'Choose a sensor to see the current state.',
      'setup.mapHint': 'Choose a sensor, or leave “Not available”. With several sensors, their values are added together.',
      'setup.none': 'Not available on this generator',
      'setup.addSensor': '+ add sensor',
      'setup.factor': 'Multiply by',
      'setup.counter': 'counter',

      'copy.title': 'Copy this setup to other generators',
      'copy.hint': 'Sensors are matched by name',
      'copy.withNp': 'Also copy the nameplate (same generator model)',
      'copy.button': 'Copy to selected generators',
      'copy.note': 'Save this setup first. Each generator keeps its own site.',
      'copy.pick': 'Select at least one generator.',
      'copy.working': 'Copying…',
      'copy.done': '{name}: copied.',
      'copy.partial': '{name}: copied, but these were not found by name: {list}.',
      'copy.failed': '{name}: could not copy ({reason}).',

      'status.online': 'Online',
      'status.delayed': 'Delayed',
      'status.offline': 'Offline',
      'status.never': 'No data yet',
      'time.never': 'Never',

      'error.title': 'The app could not open',
      'error.retry': 'Try again',
      'error.signIn': 'Sign in again',
      'error.sdk': 'Could not load the Wialon library from {url}. Check the internet connection and try again.',
      'error.host': 'The app was opened with an unknown Wialon server ({host}). If this server is yours, add it to ALLOWED_API_HOSTS in js/config.js.',
      'error.session': 'Your Wialon session has expired.',
      'error.sessionWialon': 'Your Wialon session has expired. Close the app and open it again from Wialon.',
      'error.access': 'Your Wialon user does not have the rights for this action.',
      'error.token': 'The access token is not valid or has expired. Create a new one and try again.',
      'error.network': 'Wialon could not be reached. Check the internet connection and try again.',
      'error.oauth': 'Wialon sign-in was cancelled or failed ({reason}).',
      'error.generic': 'Wialon returned error {code}.',
      'error.unknown': 'Something went wrong: {reason}',
      'error.detailStep': 'Step: {step}',
      'error.detailRequest': 'Request: {svc}',
      'error.detailCode': 'Wialon error code: {code}',
      'error.detailReason': 'Wialon says: {reason}',

      'step.library': 'Loading the Wialon library',
      'step.signin': 'Signing in',
      'step.user': 'Reading the signed-in user',
      'step.units': 'Loading units'
    }
  };

  function weekdayName(d) {
    var base = new Date(2024, 0, 7 + d); // 7 Jan 2024 was a Sunday
    return new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(base);
  }

  var RTL_LANGS = ['ar', 'he', 'fa', 'ur'];
  var lang = 'en';

  function setLang(requested) {
    var code = String(requested || '').toLowerCase().slice(0, 2);
    lang = STRINGS[code] ? code : (STRINGS[window.EPOWER_CONFIG.DEFAULT_LANG] ? window.EPOWER_CONFIG.DEFAULT_LANG : 'en');
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGS.indexOf(lang) >= 0 ? 'rtl' : 'ltr';
    return lang;
  }

  function t(key, vars) {
    var dict = STRINGS[lang] || STRINGS.en;
    var text = dict[key] != null ? dict[key] : (STRINGS.en[key] != null ? STRINGS.en[key] : key);
    if (vars) {
      text = text.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    }
    return text;
  }

  function relativeTime(unixSeconds) {
    if (!unixSeconds) return t('time.never');
    var diff = unixSeconds - Date.now() / 1000;
    var abs = Math.abs(diff);
    var rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    if (abs < 60) return rtf.format(Math.round(diff), 'second');
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
    if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
    return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(unixSeconds * 1000));
  }

  function absoluteTime(unixSeconds) {
    if (!unixSeconds) return '';
    return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(unixSeconds * 1000));
  }

  /** "8 Dec – 10 Dec 2026" for a period (to is exclusive). */
  function rangeText(from, to) {
    var a = new Date(from * 1000), b = new Date(to * 1000 - 1000);
    var sameDay = a.toDateString() === b.toDateString();
    var f = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' });
    var fy = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' });
    return sameDay ? fy.format(a) : f.format(a) + ' – ' + fy.format(b);
  }

  window.I18N = { t: t, setLang: setLang, relativeTime: relativeTime, absoluteTime: absoluteTime, weekdayName: weekdayName, rangeText: rangeText, get lang() { return lang; } };
})();
