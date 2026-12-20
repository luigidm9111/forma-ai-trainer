# Third-Party Notices

This file documents third-party assets and components included in or optionally used by **Forma AI Trainer**.

## Exercise Images (`img/*.jpg`) and Catalog Metadata (`seed-exercises.json`)

The **112 exercise illustration images** in `img/` (two frames per exercise for 56 exercises) and the exercise catalog seed metadata referenced in `seed-exercises.json` originate from:

- **Project:** [`free-exercise-db`](https://github.com/yuhonas/free-exercise-db) by **yuhonas**
- **License:** **The Unlicense** (public domain dedication)

These third-party images and their upstream dataset are **excluded from the MIT License copyright** that covers the original Forma AI Trainer application source code in this repository. They remain distributed under the terms of the Unlicense from their original author.

## Optional Local IP Geolocation Database

If a user optionally places a local `geoip.db` file alongside the SQLite database (used by `geo.mjs` when present; not bundled in this repository), the recommended format is DB-IP Lite (CC BY 4.0).

## Runtime Dependencies

- `better-sqlite3-multiple-ciphers` (MIT License) — see `package.json` and `package-lock.json`.
