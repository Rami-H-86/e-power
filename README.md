# E-POWER — generator monitoring app for Wialon Hosting

Stage 2c: generator setup, live dashboard, generators grouped by site, figures for a chosen period, and report download (Excel and PDF).

## What it does now

| Page | Who sees it | What it shows |
|---|---|---|
| **Generators** | Everyone | The generator units the signed-in user can see, with Online / Delayed / Offline status and the time of the last data. |
| **Configuration** | Owner only | All units, with a switch to mark each one as a generator, plus a unit inspector that lists the unit's sensors (with current values) and every raw parameter from its last message. |

**Who counts as owner:** any user who can *manage custom fields* on at least one unit. You can also limit this to named users with `ADMIN_USERS` in `js/config.js`.

**How generators are marked:** a unit custom field named `E-POWER` with the value `Generator`. The switch on the Configuration page creates or removes it. You can also add it by hand in Wialon: Unit properties → Custom fields.

## Generator setup (Stage 2a)

On **Configuration**, each generator has a **Set up** button. The Setup panel has:
- **Nameplate and site:** rated kVA and kW, frequency, rated RPM, voltage, rated current, battery system, tank size, service interval, hours at last service, controller and site. Warning limits are worked out from these. Generators with the same site are shown together, with site totals.
- **Running status:** which sensor shows that the generator is running, for example Ignition greater than 0, or Engine RPM greater than 300.
- **Values:** for each value (power, voltages, currents, engine, fuel), the Wialon sensor that supplies it. If you choose several sensors, their values are added together (for example running hours from the fuel meter's mode times). "Multiply by" converts units, for example 0.01 for kPa to bar.
- **Suggest from sensor names:** fills in the empty values automatically. Check them before saving.
- **Copy to other generators:** applies the same setup to generators that use the same sensor names.

The setup is saved inside the unit as a hidden Wialon custom property called `epower_setup`. Wialon doesn't show custom properties on screen, so customers never see it. Saving needs the owner user to have the right to edit the unit's other properties ("Edit not mentioned properties").

Customers see a generator's dashboard when they click it on the Generators page. To read live values, customer users need **Query reports or messages** on their units, as well as **View custom fields**.

## Period figures (Stage 2b)

Pick a period: **Today, Yesterday, This week, This month, Last month** or **custom dates**.
- **Generators page:** each generator shows its kWh, litres and running hours for the period. Each site with more than one generator shows the site total (kWh, litres, running hours, starts, L/kWh). One period picker applies to the whole page.
- **Generator page → Period tab:** energy, fuel used, running hours, starts, fuel per kWh, average load while running, peak kW and kVA (with % of rated), and charts of kW, kVA and fuel consumption (line = average, band = lowest to highest).

How the figures are worked out, from the messages Wialon stores:
- **Energy and fuel:** from the meter readings (kWh and total fuel sensors). Readings that drop to 0 or jump impossibly are ignored. With no meter, they're estimated from the kW or L/h readings.
- **Running hours:** from the hour meter if it counts up, otherwise from the running status in Setup.
- **Starts:** how many times the running status went from stopped to running.

**"This week"** starts on the day chosen in **Configuration → Report settings** (Monday unless changed). The setting is saved with every generator's setup, so customers get the same week.

Customer users need **Query reports or messages** on their units to see period figures.

## Report download (Stage 2c)

Next to the period picker there are **Excel** and **PDF** buttons ("Download report").
- **On the Generators page** the report covers the generators shown (all of them, or those matching the search).
- **On a generator's Period tab** it covers that generator only.
- Customers and the owner can both download, each for the generators they can see.

| | Excel | PDF |
|---|---|---|
| Summary | Sheet "Summary": one row per generator with rated kW/kVA, kWh, fuel, running hours, starts, L/kWh, average and peak L/h, average and peak load (kW and %), site totals and a total for all generators | Page 1: the same summary |
| Day by day | Sheet "Daily": one row per generator per day (real dates, ready for filters and pivot tables) | One page per generator: key figures, load and fuel-consumption charts, and the daily table with totals |
| Sites | Sheet "Site daily" for sites with several generators | One page per site with daily site totals |

When the period is one day (Today, Yesterday, or one custom day), rows are **per hour** instead of per day.

**Average L/h** = fuel used ÷ running hours. **Peak L/h** = the highest fuel rate reading.

The company name at the top is set per account in **Configuration → Report settings** (saved with that account's generators). `REPORT_COMPANY` in `js/config.js` is only a fallback until it's set. Report files are made in the browser: nothing is sent anywhere. The PDF library (jsPDF, in `js/lib/`) loads only when someone downloads a PDF.

## Publishing an update

In `index.html`, raise the `?v=` number on every script and stylesheet link (for example `?v=2d0` → `?v=2d1`) each time you publish. GitHub Pages lets browsers keep files for about 10 minutes; the new number makes them load the new files together.

## Files

```
index.html          the page
css/app.css         styles
js/config.js        settings: the only file you normally edit
js/i18n.js          all text shown in the app (Arabic goes here later)
js/wialon-api.js    sign-in and requests to Wialon
js/model.js         values, nameplate, warning limits (the generator model)
js/views.js         generator list by site, dashboard, period tab, setup panel
js/period.js        period figures, day/hour rows and charts from Wialon message history
js/reports.js       Excel and PDF reports
js/xlsx.js          small Excel file writer
js/lib/             jsPDF and jsPDF-AutoTable (MIT licence), used for PDF reports
js/units.js         unit list, generator field, setup storage, live values
js/demo-api.js      sample data for previewing without Wialon
js/app.js           pages and behaviour
```

There's no backend, no build step and no token in the code.

## 1. Preview with sample data

On any computer with Python installed, open a terminal in this folder and run:

```
python -m http.server 8000
```

Then open:
- http://localhost:8000/?demo=owner (owner view, with Configuration)
- http://localhost:8000/?demo=customer (customer view)

## 2. Test with your Wialon account

The live app is at **https://rami-h-86.github.io/e-power/**. You can also test locally at http://localhost:8000 (section 1).

1. Open the app and click **Sign in with Wialon**. Your login page (gps.creationfms.net) opens in a small window. Sign in there.
   - Normally the window closes by itself and the app signs you in with a one-day test token.
   - If the window shows **"Authorized successfully"** and stays open, click its address bar, select the whole address (Ctrl+A), copy it (Ctrl+C), close that window, and paste the address into the app's token box. Then click **Sign in with token**.
   - If your browser blocks pop-ups, the login page opens in the same tab instead and returns to the app by itself.
2. The token stays only in the open page. Refreshing the page signs you out.

Test once with **your owner user** (you should see Configuration) and once with **a customer user** (Generators only, showing just that customer's generator units). For the customer test, use a private/incognito window.

> Don't change the `referrer` line in `index.html` to `no-referrer`. Wialon's connection needs it, and with `no-referrer` every sign-in fails with error 5.

## 3. Host it (HTTPS required)

Copy the whole folder, as it is, to any web host that serves HTTPS. The app is currently hosted on GitHub Pages: repository **Rami-H-86/e-power**, address **https://rami-h-86.github.io/e-power/**. To publish a new version, open the repository, click **Add file → Upload files**, drag in the changed files (into the right folder) and commit. For example, other hosts:
- **Your own server:** put the folder at e.g. `https://apps.yourdomain.com/epower/`.
- **GitHub Pages:** create a repository, upload the files, then turn on Settings → Pages. The app will be at `https://<account>.github.io/<repo>/`.

## 4. Register the app in Wialon

1. In **CMS Manager**, open **Applications** and create a new application.
2. **Name:** E-POWER. **URL:** the hosted address of `index.html`, e.g. `https://apps.yourdomain.com/epower/index.html`.
3. Choose to pass the **authorization hash** (recommended) or the **session ID**. The app accepts both. Wialon adds them to the link together with `baseUrl` and `lang`.
4. Make the application available to your account and to the customer accounts or billing plans that should see it.
5. Open Wialon as the owner and start E-POWER from the apps menu.

> The exact labels in CMS Manager may differ slightly between Wialon versions. We'll check them together during the live session.

## 5. User rights in Wialon

| User | Rights needed on their units |
|---|---|
| Customer | **View custom fields** (so the app can tell which units are generators) and **Query reports or messages** (live values and period figures). |
| Owner / staff | **Manage custom fields**, to mark units on the Configuration page. |

Don't give customers *Manage custom fields*. If you do, they'll see the Configuration page for their own units. To prevent that whatever rights they have, list your staff user names in `ADMIN_USERS`.

## Settings (`js/config.js`)

| Setting | What it does | Default |
|---|---|---|
| `GENERATOR_FIELD_NAME` / `GENERATOR_FIELD_VALUE` | The custom field that marks a generator. Matched without regard to capitals or extra spaces. | `E-POWER` / `Generator` |
| `ADMIN_USERS` | User names allowed to open Configuration (each customer account's main team user). Leave empty to allow anyone with Manage custom fields. | ALBAWANI, UNIMAC |
| `SETUP_PROPERTY` | Hidden custom property that stores each generator's setup. | `epower_setup` |
| `DEFAULT_NAMEPLATE` | Values filled into a new generator's nameplate. | 450 kVA, 360 kW, 60 Hz, 400 V, 24 V, 250 h |
| `DETAIL_REFRESH_SECONDS` | How often an open generator page refreshes. | 30 |
| `REPORT_COMPANY` | Fallback report heading for accounts that haven't set one in Configuration → Report settings. | (empty) |
| `WEEK_START` | First day of "This week" until it's chosen in Configuration → Report settings. 0 = Sunday, 1 = Monday, 6 = Saturday. | 1 |
| `ONLINE_MINUTES` / `OFFLINE_HOURS` | Status colours: last data newer than ONLINE_MINUTES is Online, older than OFFLINE_HOURS is Offline, anything between is Delayed. | 10 / 24 |
| `REFRESH_SECONDS` | Reload the list in the background. 0 turns it off. | 60 |
| `ALLOWED_API_HOSTS` | Wialon servers the app may connect to. Protects customers from links that point at a fake server. | hst-api.wialon.com, gps.creationfms.net |
| `OAUTH_URL` | Login page used by "Sign in with Wialon" when testing. | https://gps.creationfms.net/login.html |
| `OAUTH_DURATION_SECONDS` | Lifetime of test tokens from "Sign in with Wialon". | 1 day |

If you change `GENERATOR_FIELD_NAME` after marking units, units with the old field name stop counting as generators.

## Messages you may see

| Message | Meaning |
|---|---|
| *Your Wialon session has expired* | Close and reopen the app from Wialon, or sign in again when testing. |
| *Unknown Wialon server* | The link's `baseUrl` isn't in `ALLOWED_API_HOSTS`. |
| *Could not load the Wialon library* | The Wialon server couldn't be reached, or the network blocked it. |
| *Your user cannot read unit custom fields* | The customer user needs the View custom fields right. |
| *No edit rights* next to a switch | Your user can't manage custom fields on that unit. |
| *No right to read message history* | The user needs Query reports or messages on that unit for period figures. |

## Next stages

- Scheduled reports by email would need a server (Wialon's own report scheduler is an option).
- Alarms (needs the controller's alarm code list) and maintenance.
- Arabic (right-to-left). The layout already supports it; only translations need adding in `js/i18n.js`.
