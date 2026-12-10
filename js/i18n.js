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
      'login.httpNotice': 'This page is open over http. Wialon only accepts sign-ins from https pages, so signing in here will fail. Use the hosted https address, or preview with sample data.',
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
      'error.httpSignin': 'Wialon refused the sign-in because this page is open over http. Wialon only accepts sign-ins from https pages. Open the app from its hosted https address, or from inside Wialon.',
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

  window.I18N = { t: t, setLang: setLang, relativeTime: relativeTime, absoluteTime: absoluteTime, get lang() { return lang; } };
})();
