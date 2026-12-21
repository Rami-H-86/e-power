/*
 * E-POWER settings.
 * This is the only file you normally need to change. See README.md for details.
 * Never put an access token or password in this file.
 */
window.EPOWER_CONFIG = {
  APP_NAME: 'E-POWER',

  // Wialon server used when the app is opened outside Wialon (local testing).
  // Inside Wialon, the server comes from the "baseUrl" link parameter.
  DEFAULT_API_URL: 'https://hst-api.wialon.com',

  // The app only connects to these Wialon servers. This stops someone from
  // sending your customers a link that points the app at a fake server.
  ALLOWED_API_HOSTS: ['hst-api.wialon.com', 'gps.creationfms.net'],
  ALLOWED_API_HOST_SUFFIXES: ['.wialon.com'],

  // "Sign in with Wialon" for local testing: your own Wialon login page.
  OAUTH_URL: 'https://gps.creationfms.net/login.html',
  OAUTH_ACCESS_TYPE: -1,          // -1 = full access of the signed-in user
  OAUTH_DURATION_SECONDS: 86400,  // test tokens expire after 1 day

  // The unit custom field that marks a unit as a generator.
  // The Configuration page creates or removes it for you.
  GENERATOR_FIELD_NAME: 'E-POWER',
  GENERATOR_FIELD_VALUE: 'Generator',

  // Hidden unit custom property that holds a generator's setup (nameplate, site, sensor mapping).
  // Written by the Setup panel. Wialon does not show custom properties on screen, so customers
  // never see it, but the app can read it for them.
  SETUP_PROPERTY: 'epower_setup',

  // Defaults filled into a new generator's nameplate. Correct them in Setup.
  DEFAULT_NAMEPLATE: { kva: 450, kw: 360, hz: 60, v: 400, dc: 24, svc: 250 },

  // How often an open generator page refreshes its live values, in seconds.
  DETAIL_REFRESH_SECONDS: 30,

  // Name printed at the top of downloaded reports (Excel and PDF).
  // Each account sets its own name in Configuration → Report settings; this is only used until it does ('' = none).
  REPORT_COMPANY: '',

  // First day of "This week" until the owner chooses one in Configuration → Report settings.
  // 0 = Sunday, 1 = Monday, 6 = Saturday.
  WEEK_START: 1,

  // Optional: Wialon user names allowed to open the Configuration page.
  // Leave empty to show it to any user who can manage custom fields on a unit.
  // Example: ['epower_admin', 'support']
  ADMIN_USERS: ['ALBAWANI', 'UNIMAC'],

  // Status colours in the unit lists.
  ONLINE_MINUTES: 10,   // last data newer than this = Online
  OFFLINE_HOURS: 24,    // last data older than this = Offline (between = Delayed)

  // How often the lists reload in the background. 0 turns it off.
  REFRESH_SECONDS: 60,

  // Language used when Wialon does not pass one. Only 'en' exists for now.
  DEFAULT_LANG: 'en'
};
