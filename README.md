# LAYAG — SAMA DILAUT Digital Heritage Discovery and Preservation System

LAYAG is a digital heritage discovery and preservation platform dedicated to documenting, exploring, and preserving the language, culture, traditions, stories, and maritime heritage of the Sama Dilaut people.

A single-page web application built with plain HTML5, CSS3, and Vanilla JavaScript (ES6+). It uses no frameworks, requires no build step, and does not require a dedicated server for its demonstration version.

The application currently stores data, accounts, sessions, community contributions, and analytics in the browser's `localStorage`. Seed data loads on the first run.

## Run

Open `index.html` in a modern web browser. Double-clicking the file works (`file://`) because the scripts use ordinary JavaScript files rather than ES modules.

You can also serve the project folder using:

- `npx serve .`
- VS Code Live Server.

## Demo Accounts

| Role | Email | Password |
|---|---|---|
| Registered User | `user@layag.ph` | `User@123` |
| Administrator | `admin@layag.ph` | `Admin@123` |

The login page may include quick-fill buttons for the demonstration accounts, depending on the current implementation.

To restore the original demonstration data, navigate to **Admin → Users → Reset demo data**.

## Main Features

- **Wika / Language Preservation** – Documents Sama Dilaut vocabulary, meanings, and Filipino and English translations.
- **Cultural Heritage Gallery** – Showcases traditional clothing, accessories, food, musical instruments, dances, arts, crafts, weaving, and maritime traditions.
- **History** – Presents historical documentation, important events, cultural milestones, and the heritage of the Sama Dilaut people.
- **Community Contributions** – Allows users to share cultural knowledge, words, photographs, and stories.
- **User Management** – Provides account and user management features.
- **Dashboard and Analytics** – Presents system information and usage statistics.

## Project Structure

| Path | Purpose |
|---|---|
| `index.html` | Application shell containing the header, side navigation, main content, modal dialog, and toast notification region. |
| `styles.css` | Design tokens, global styles, responsive layouts, and mobile-first styling. |
| `js/data.js` | Seed content, including vocabulary, gallery entries, historical records, timeline, demo users, and category lists. |
| `js/storage.js` | LocalStorage wrapper, CRUD helpers, data seeding and resetting, and analytics recording. |
| `js/auth.js` | Registration, login, logout, password hashing, session management, and role checks. |
| `js/ui.js` | UI utilities, notifications, accessible modals, confirmation dialogs, forms, image resizing, and placeholder artwork. |
| `js/app.js` | Hash-based routing, role-based navigation, and user and administrator views. |

## Notes

### Security

The current application uses browser-based authentication and localStorage for demonstration purposes. It is not suitable for production deployment because users can inspect and modify browser storage using developer tools.

A production implementation should use a secure backend, server-side authentication, proper password hashing, and database-based storage.

### Images

Uploaded images are processed using the FileReader API. Files larger than 5 MB are rejected, while large images are resized to a maximum dimension of 900px and converted to JPEG to reduce storage usage.

If browser storage becomes full, the application displays an error message.

### Cultural Accuracy and Documentation

The cultural and historical entries are intended for documentation and educational purposes.

Vocabulary, translations, spellings, historical accounts, cultural practices, and traditional knowledge should be reviewed and verified with Sama Dilaut elders, native speakers, cultural knowledge holders, researchers, and relevant institutions before publication.

The platform aims to support cultural preservation while respecting the identity, knowledge, and traditions of the Sama Dilaut community.

---

**LAYAG — Keeping Our Heritage.**
