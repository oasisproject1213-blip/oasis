# Huddle

Chat, groups, pictures, files, invites and calls for OASIS. An O-Account is required; there are no guests.

- `index.html` loads everything as plain scripts, so it also runs from a double-clicked file.
- `app.js` screens and controls. `data.js` server data, saved copy, offline outbox, uploads. `net.js` + `call.js` voice and video. `scenes.js` + `huddle.css` look. `bridge.js` puts Huddle on the OASIS home screen and in worlds.
- `../../os/js/cloud-config.js` holds the server address and the PUBLISHABLE key only. Never put a secret or service_role key in it.
- `../../os/js/account-cloud.js` signs an O-Account in online.
- The server's rules (who may read what) live in the database migration, not in this folder. The browser is never trusted.
- Messages and files are encrypted on the way and access-controlled on the server, but they are not end-to-end encrypted.
