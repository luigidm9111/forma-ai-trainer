# Forma AI Trainer

**Personal trainer personale con AI — web app / PWA mobile-first & desktop**

[🇮🇹 Italiano](#italiano) · [🇬🇧 English](#english)

> **Avvertenza / Disclaimer:** Forma AI Trainer è uno strumento personale di supporto informativo e organizzazione degli allenamenti. **Non costituisce consulenza medica, sanitaria o fisioterapica.** Prima di iniziare o modificare un programma di attività fisica, consultare un professionista qualificato.

---

## Italiano

**Forma AI Trainer** è un'app personale progettata per allenarsi con un **assistente AI conversazionale sempre a portata di mano**: invece di sfogliare menu complessi o fogli sparsi, apri la chat in-app, discuti come ti stai sentendo, controlli la settimana, adatti i carichi di oggi, chiedi varianti rapide per gli esercizi e generi proposte di scheda che confermi sempre tu prima del salvataggio.

L'interfaccia è pensata per l'uso individuale su smartphone (PWA) e desktop, con dati demo **100% fittizi**.

### Funzionalità principali

#### 🤖 AI Trainer conversazionale in-app
- **Drawer chat sempre accessibile** dalla barra di navigazione (`AI Trainer`) e dalla card rapida in home (`Parla con l'AI Trainer` / `Adatta i carichi`).
- **Discussione naturale sui tuoi dati reali:** sedute degli ultimi 7 giorni e del mese, *streak*, ultimo check-in, andamento peso/BIA, progressioni di carico e record personali.
- **Velocizza ogni sessione:** chiedi una variante immediata se un macchinario è occupato, adatta serie/carichi/recuperi in base alla fatica o genera una bozza di scheda dal catalogo esercizi.
- **Controllo esplicito (`human-in-the-loop`):** nessuna modifica viene applicata al database senza la tua conferma sulla card di proposta (`POST /api/agent/confirm`).
- **Doppia modalità trasparente (badge visibile in chat):**
  - `AI live` — quando sono configurati `HERMES_API_BASE` e `HERMES_API_KEY` (o `OPENAI_API_BASE` / `OPENAI_API_KEY`), collega un profilo Hermes dedicato o qualsiasi endpoint OpenAI-compatible.
  - `Modalità demo locale` — senza provider esterno, usa un motore deterministico locale (`localPersonalCoach` in `server.mjs`) che legge il database SQLite reale dell'utente demo.

#### 📱 Esperienza personale (mobile-first PWA & desktop)
- **Schede e sessioni:** visualizzazione pulita dei giorni di allenamento, dettagli esercizio, foto/illustrazioni, timer di recupero integrato e registrazione rapida della seduta.
- **Progressi e costanza:** storico allenamenti, progressione carichi, *streak* settimanale, peso corporeo, check-in e vista esami BIA.
- **Calendario e guida:** pianificazione delle sessioni personali, note rapide, guida agli esercizi e gestione profilo.
- **Database cifrato locale:** persistenza su SQLite cifrato tramite SQLCipher (`better-sqlite3-multiple-ciphers`, chiave in variabile d'ambiente o file `0600`).

### Architettura e pattern AI isolato

L'integrazione AI segue il pattern **«un profilo Hermes dedicato per singola app, API in loopback con chiave»**: l'applicazione espone solo endpoint locali autenticati e delega l'intelligenza a un profilo isolato, evitando di mischiare contesto personale, prompt e dati di altre app.

```mermaid
flowchart LR
  U[Utente · Browser / PWA] --> A[Forma AI Trainer<br/>Node.js + HTML/CSS/JS]
  A --> DB[(SQLCipher<br/>data/forma.db)]
  A --> AG{Endpoint AI configurato?}
  AG -- Sì --> H[Profilo Hermes dedicato<br/>OpenAI-compatible loopback<br/>127.0.0.1 + Bearer key]
  AG -- No --> L[Motore locale deterministico<br/>localPersonalCoach su DB SQLite]
  H --> C[Card proposta in chat<br/>Conferma esplicita utente]
  L --> C
  C --> DB
```

### Galleria Screenshot

Tutte le schermate sono state acquisite su dati demo **100% fittizi** (`elena.rossi`, password demo). La modalità mostrata in chat è esplicitamente etichettata `Modalità demo locale` (nessuna risposta LLM remota simulata).

#### AI Trainer in chat (desktop & mobile)

| Chat AI Desktop — Riepilogo e card proposta | Chat AI Mobile — Progressi e adattamento carichi |
| :---: | :---: |
| ![AI Trainer Chat Desktop](docs/img/07-ai-coach-chat-desktop.png) | ![AI Trainer Chat Mobile](docs/img/05-ai-coach-chat-mobile.png) |

#### Esperienza personale (desktop & mobile)

| Home Personale Desktop | Home Personale Mobile |
| :---: | :---: |
| ![Home Personale Desktop](docs/img/06-personal-home-desktop.png) | ![Home Personale Mobile](docs/img/02-athlete-home-mobile.png) |

| Dettaglio Scheda (Mobile) | Dettaglio Esercizio & Timer (Mobile) | Login (Mobile) |
| :---: | :---: | :---: |
| ![Dettaglio Scheda](docs/img/03-workout-detail-mobile.png) | ![Dettaglio Esercizio](docs/img/04-exercise-detail-mobile.png) | ![Login](docs/img/01-login-mobile.png) |

### Avvio rapido in modalità Demo

Requisiti: **Node.js 22+** (`.npmrc` imposta `ignore-scripts=true` per il binario precompilato di `better-sqlite3-multiple-ciphers`). Opzionali per parsing documenti in `ai.mjs`: `unzip` e `pdftoppm`.

1. **Installa le dipendenze**:
   ```bash
   npm ci
   ```

2. **Popola il database demo con dati fittizi**:
   ```bash
   npm run seed
   # per azzerare e rigenerare:
   node seed-demo.mjs --reset
   ```

3. **Avvia il server demo** (in ascolto solo su loopback `127.0.0.1:9188`):
   ```bash
   npm run demo
   # equivalente a: FORMA_DEMO=1 node server.mjs
   ```
   Apri `http://127.0.0.1:9188` ed effettua il login con l'utente demo (`elena.rossi` / `DemoAtleta2026!`).

#### Variabili d'ambiente principali

| Variabile | Default | Descrizione |
|---|---|---|
| `HOST` | `127.0.0.1` | Indirizzo di ascolto HTTP |
| `PORT` | `9188` | Porta HTTP del server |
| `DB` | `./data/forma.db` | Percorso del database SQLCipher |
| `FORMA_DB_KEY` / `FORMA_DBKEY_FILE` | `./data/forma-db.key` | Chiave esadecimale 64 char (256-bit) per SQLCipher |
| `FORMA_DEMO` | `unset` | Se `1`, al primo avvio senza utenti esegue `seedDemo` |
| `HERMES_API_BASE` *(o `OPENAI_API_BASE`)* | `none` | URL base OpenAI-compatible (es. `http://127.0.0.1:9173/v1`) |
| `HERMES_API_KEY` *(o `OPENAI_API_KEY`)* | `none` | Chiave Bearer per l'endpoint AI |
| `HERMES_MODEL` *(o `OPENAI_MODEL`)* | `forma-coach` | Nome del modello AI configurato |
| `VAPID_FILE` / `VAPID_SUBJECT` | `./data/forma-vapid.json` | Configurazione opzionale chiavi Web Push VAPID |

#### Verifiche rapide

```bash
node --check server.mjs public/app.js ai.mjs seed-demo.mjs
# Smoke test UI opzionale (richiede Playwright installato):
PORT=9191 FORMA_DEMO=1 node server.mjs &
npm run test:smoke
```

### Licenza e risorse di terze parti

Codice rilasciato sotto licenza **MIT** ([LICENSE](LICENSE)). Le 112 immagini degli esercizi in `img/` provengono da **`free-exercise-db` (yuhonas, Unlicense / dominio pubblico)** e sono escluse dal copyright MIT — vedi [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

### Contatti

Per maggiori informazioni: [luigidm91@gmail.com](mailto:luigidm91@gmail.com)

---

## English

**Forma AI Trainer** is a personal, AI-assisted workout companion built as a **mobile-first PWA and desktop web app**. Instead of digging through static menus or spreadsheets, you open the in-app chat to review your week, adapt today's weights, request quick exercise swaps, and draft new routines — confirming every change before anything is saved.

The interface is designed purely for **individual use** and ships with **100% synthetic demo data**.

### Key Features

#### 🤖 In-app Conversational AI Trainer
- **Always-on chat drawer** reachable from the navigation bar (`AI Trainer`) and the home quick-action card (`Parla con l'AI Trainer` / `Adatta i carichi`).
- **Natural conversation over your real database:** last 7 days and monthly workouts, active streak, latest check-in, weight/BIA trends, and load progressions.
- **Faster training sessions:** ask for instant exercise substitutions when equipment is busy, tune sets/weights/rest timers, or draft a routine from the exercise catalog.
- **Human-in-the-loop confirmation:** nothing is persisted without explicit user approval on the proposal card (`POST /api/agent/confirm`).
- **Transparent dual mode (badge shown inside the chat):**
  - `AI live` — connects to a dedicated Hermes profile or any OpenAI-compatible API when `HERMES_API_BASE` and `HERMES_API_KEY` (or `OPENAI_*`) are set.
  - `Modalità demo locale` — runs a deterministic local engine (`localPersonalCoach` in `server.mjs`) against the demo SQLite database when no external LLM is configured.

#### 📱 Personal Experience (Mobile-first PWA & Desktop)
- **Workouts & session tracking:** clean day-by-day plans, exercise details, built-in rest timer, and quick completion logging.
- **Progress & consistency:** workout history, load progression, weekly streak, body weight, check-ins, and BIA snapshots.
- **Calendar & guide:** personal scheduling, quick notes, exercise guide, and profile settings.
- **Encrypted local storage:** SQLite encrypted with SQLCipher (`better-sqlite3-multiple-ciphers`).

### Architecture

Forma follows the **dedicated Hermes profile per app** pattern: each application talks over loopback with a Bearer key to an isolated AI profile, keeping prompts, memory, and personal data strictly separated.

```mermaid
flowchart LR
  U[User · Browser / PWA] --> A[Forma AI Trainer<br/>Node.js + HTML/CSS/JS]
  A --> DB[(SQLCipher<br/>data/forma.db)]
  A --> AG{AI endpoint configured?}
  AG -- Yes --> H[Dedicated Hermes profile<br/>OpenAI-compatible loopback<br/>127.0.0.1 + Bearer key]
  AG -- No --> L[Local deterministic engine<br/>localPersonalCoach on SQLite]
  H --> C[In-chat proposal card<br/>Explicit user approval]
  L --> C
  C --> DB
```

### Screenshots

All screenshots use **100% synthetic demo data** (`elena.rossi`). The chat screenshots explicitly display the `Modalità demo locale` badge (no fabricated remote LLM responses).

- **Desktop AI Trainer chat:** [`docs/img/07-ai-coach-chat-desktop.png`](docs/img/07-ai-coach-chat-desktop.png)
- **Mobile AI Trainer chat:** [`docs/img/05-ai-coach-chat-mobile.png`](docs/img/05-ai-coach-chat-mobile.png)
- **Desktop personal home:** [`docs/img/06-personal-home-desktop.png`](docs/img/06-personal-home-desktop.png)
- **Mobile personal home:** [`docs/img/02-athlete-home-mobile.png`](docs/img/02-athlete-home-mobile.png)
- **Workout detail (mobile):** [`docs/img/03-workout-detail-mobile.png`](docs/img/03-workout-detail-mobile.png)
- **Exercise detail & timer (mobile):** [`docs/img/04-exercise-detail-mobile.png`](docs/img/04-exercise-detail-mobile.png)
- **Login (mobile):** [`docs/img/01-login-mobile.png`](docs/img/01-login-mobile.png)

### Quick Demo Start

Requires **Node.js 22+**.

```bash
npm ci
npm run seed   # seeds synthetic demo database
npm run demo   # starts server on http://127.0.0.1:9188
```

Demo login: `elena.rossi` / `DemoAtleta2026!`.  
See the environment variables table above to connect an optional `HERMES_API_BASE` / `HERMES_API_KEY` (or `OPENAI_*`) endpoint.

### Contact

For more information: [luigidm91@gmail.com](mailto:luigidm91@gmail.com)

### Licenza / License

Rilasciato sotto licenza **MIT** — vedi [LICENSE](LICENSE).  
Le 112 immagini degli esercizi in `img/` provengono da **`free-exercise-db` (yuhonas, Unlicense / dominio pubblico)** e sono escluse dal copyright MIT del codice: vedi [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Released under the **MIT License** — see [LICENSE](LICENSE).  
The 112 exercise images in `img/` originate from **`free-exercise-db` (yuhonas, Unlicense / public domain)** and are excluded from the MIT copyright of the application code: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).  
Forma AI Trainer is an independent personal project and does not provide medical advice.
