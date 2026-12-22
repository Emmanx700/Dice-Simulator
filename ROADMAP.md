# Dice Simulator – Implementation Roadmap

Audit summary (start of upgrade): plain HTML/CSS/JS front end in `www/`, Node + Express + Socket.IO
server in `server/`, Capacitor wrapper for Android/iOS. Existing features kept working at every phase:
Solo Free Roll, Target Challenge, Online 2-player with coins, Quick Match, friend rooms.

Rules for every phase: preserve existing features, no paid services, test before moving on.

| Phase | Scope (feature numbers) | Main files | Status |
|---|---|---|---|
| **1. Core dice engine** | 1-10 (3D dice d4-d20, quantities, sound, crits, exploding, advantage, modifiers, weighted) + light/dark theme, new navigation, automated tests (start of 72) | `www/js/dicemath.js`, `engine.js`, `sound.js`, `lab.js`, `www/lib/three.min.js`, `tests/` | **DONE** |
| 2. Analytics & probability lab | 21-30, 78 (distribution, Monte Carlo in a Web Worker, EV, std-dev, frequency vs theory, combinations, heatmap, chi-square fairness, speed 10..1M, CSV + PDF export) | `www/js/analytics.js`, `worker.js` | next |
| 3. Game modes | 11-20, 82 (Dice Battle, Higher/Lower, Lucky Number, Target, Sum, Survival, Tournament, Quick Match, Best of Five, vs Computer, Custom Rule Builder) | `www/js/games.js` | **DONE** |
| 4. Personalisation, UX, PWA | 31-45, 73, 74, 76, 77, 79 (colours, textures, themes, speed, camera, sounds, fullscreen, haptics, accessibility, shortcuts, presets/favourites, dashboard, languages, PWA + offline, cinematic mode, replays, achievements) | `www/js/settings.js`, `i18n.js`, `sw.js`, `manifest.webmanifest` | |
| 5. Accounts & backend | 61-71, 74 (registration/login, email verification, password reset, roles, admin dashboard, REST API + docs, database, logging, rate limiting, audit logs) | `server/` (auth, db, routes, admin) | needs decisions: database host + email provider (free tiers) |
| 6. Social & multiplayer | 46-60, 75, 81 (rooms with passwords, public/private lists, share links + QR, spectators, chat, reactions, teams, brackets, leaderboards, profiles, history, friend challenges) | `server/`, `www/js/social.js` | depends on phase 5 |
| 7. Physics & polish | 80 (physics playground), final performance pass, browser/responsive test matrix | `www/js/physics.js` | |

Known constraints
- Email verification and password recovery need an email sender. Free options exist (e.g. Resend/Brevo free tier)
  but you must create the account and give the server its key as an environment variable (never in frontend code).
- Real persistence needs a hosted database. Render's free disk is wiped on redeploy, so use a free external
  database (Neon/Supabase Postgres or MongoDB Atlas) in phase 5.
- Coins are fake currency only. Never connect them to real money (store gambling policies).
