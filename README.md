# SKAMI — MARANAO Digital Heritage Discovery and Preservation System

A single-page web app built with plain HTML5, CSS3 and vanilla JavaScript (ES6+). It has no frameworks, no build step and no server. All data, including accounts, sessions, contributions and analytics, is saved in the browser's `localStorage`. Seed data loads on first run.

## Run

Open `index.html` in a modern browser. A double-click works (`file://`) because the scripts are ordinary script files, not ES modules.
You can also serve the folder, e.g. `npx serve .` or VS Code Live Server.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Registered User | `user@skami.ph` | `User@123` |
| Administrator | `admin@skami.ph` | `Admin@123` |

The login page has quick-fill buttons for both accounts. To restore the original data, go to **Admin → Users → Reset demo data**.

## Files

| Path | Purpose |
|---|---|
| `index.html` | App shell: header, side navigation, `<main>`, `<dialog>` modal, toast region |
| `styles.css` | Design tokens (`:root`) and mobile-first layout (breakpoints at 640px and 1024px) |
| `js/data.js` | Seed content (vocabulary, gallery, history, timeline, demo users) and category lists |
| `js/storage.js` | `localStorage` wrapper, CRUD helpers, seeding/reset, analytics recording |
| `js/auth.js` | Register/login/logout, salted SHA-256 password hashing, session and role checks |
| `js/ui.js` | Escaping, toasts, accessible modal/confirm, schema-driven forms, image resizing, placeholder art |
| `js/app.js` | Hash router with role guards, navigation, and all user/admin views |

## Notes

- **Security:** authentication that runs only in the browser is for demonstration. Anyone with dev tools can read or change `localStorage`.
- **Images:** uploads are read with `FileReader`. Files over 5 MB are rejected, and large images are scaled down to 900px JPEG so they fit in storage. If storage fills up, the app shows an error message instead of failing.
- **Content accuracy:** seed entries are for demonstration only. Timeline events are labeled *Widely documented* or *Needs local verification*. Spellings, translations, dates and recipes should be checked with Maranao elders, cultural workers and institutions before public use.
