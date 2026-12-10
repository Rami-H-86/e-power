# E-POWER — generator monitoring app for Wialon Hosting

Stage 1: sign-in, list of units, owner configuration page, customer page.

## What it does now

| Page | Who sees it | What it shows |
|---|---|---|
| **Generators** | Everyone | The generator units the signed-in user can see, with Online / Delayed / Offline status and the time of the last data. |
| **Configuration** | Owner only | All units, with a switch to mark each one as a generator, plus a unit inspector that lists the unit's sensors (with current values) and every raw parameter from its last message. |

**Who counts as owner:** any user who can *manage custom fields* on at least one unit. You can also limit this to named users with `ADMIN_USERS` in `js/config.js`.

**How generators are marked:** a unit custom field named `E-POWER` with the value `Generator`. The switch on the Configuration page creates or removes it. You can also add it by hand in Wialon: Unit properties → Custom fields.

## Files

```
index.html          the page
css/app.css         styles
js/config.js        settings: the only file you normally edit
js/i18n.js          all text shown in the app (Arabic goes here later)
js/wialon-api.js    sign-in and requests to Wialon
js/units.js         unit list, generator field, unit inspector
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

## 2. Test with your Wialon account (needs https)

Wialon only accepts sign-ins from pages served over **https**. On http://localhost the sign-in always fails with error 5 (we confirmed this on 10 Dec 2026: the same token works from any https page and is refused from http://localhost). Local testing is therefore for the sample-data preview only.

To test with real data, host the folder on https (section 3), then either:
- open the hosted address, click **Sign in with Wialon**, and sign in on your login page (gps.creationfms.net), or
- register the app in Wialon (section 4) and open it from Wialon's apps menu, which signs you in automatically.

Test once with **your owner user** (you should see Configuration) and once with **a customer user** (Generators only, showing just that customer's generator units). For the customer test, use a private/incognito window.

If your login page shows "Authorized successfully" and stays open instead of returning to the app, copy that window's whole address and paste it into the app's token box.

## 3. Host it (HTTPS required)

Copy the whole folder, as it is, to any web host that serves HTTPS. For example:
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
| Customer | **View custom fields** (so the app can tell which units are generators). Later stages will also need **Query reports or messages**. |
| Owner / staff | **Manage custom fields**, to mark units on the Configuration page. |

Don't give customers *Manage custom fields*. If you do, they'll see the Configuration page for their own units. To prevent that whatever rights they have, list your staff user names in `ADMIN_USERS`.

## Settings (`js/config.js`)

| Setting | What it does | Default |
|---|---|---|
| `GENERATOR_FIELD_NAME` / `GENERATOR_FIELD_VALUE` | The custom field that marks a generator. Matched without regard to capitals or extra spaces. | `E-POWER` / `Generator` |
| `ADMIN_USERS` | User names allowed to open Configuration. Leave empty to allow anyone with Manage custom fields. | empty |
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
| *Wialon refused the sign-in because this page is open over http* | Open the app from its https address. |
| *Your user cannot read unit custom fields* | The customer user needs the View custom fields right. |
| *No edit rights* next to a switch | Your user can't manage custom fields on that unit. |

## Next stages

- Sensor mapping per unit (fuel, engine hours, load, voltages, alarms), saved in Wialon. We'll work this out live on a real generator using the unit inspector.
- Customer dashboard and reports built on that mapping.
- Arabic (right-to-left). The layout already supports it; only translations need adding in `js/i18n.js`.
