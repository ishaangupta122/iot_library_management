# SmartLib

Smart library seat management. ESP32 IR sensors report each seat's status; a Next.js app shows live seats, kiosk reservations and usage analytics.

| Page | For |
| --- | --- |
| `/student` | Live seats, opening hours, best time to visit |
| `/kiosk` | Reserve a seat by ID card or roll number |
| `/admin` | Monitoring, reservations, analytics, settings |

**Stack:** Next.js · Firebase · ESP32 · Vercel. How it works: [ARCHITECTURE.md](ARCHITECTURE.md).

## Demo mode

Runs on built-in data. Leave `NEXT_PUBLIC_DATA_SOURCE` empty (or skip `.env.local`), then:

```bash
npm install
npm run dev
```

- Admin: `admin@smartlib.demo` / `admin123`
- Kiosk roll numbers: `1001`–`1005`

Change the demo admin and students in `src/config.js` (`DEMO_ADMIN`, `DEMO_STUDENTS`).

## Setup

**Requires:** Node.js 24, a Firebase project (Realtime Database, Firestore, Authentication).

1. **Install:** `npm install`
2. **Environment:** copy `.env.local.example` to `.env.local`:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_FIREBASE_*` | Firebase > Project settings > Your apps |
   | `NEXT_PUBLIC_ADMIN_EMAILS` | Admin emails, comma separated |
   | `NEXT_PUBLIC_DATA_SOURCE` | `firestore` |
   | `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase > Project settings > Service accounts |

3. **Rules:** in the Firebase console, paste each file into its Rules tab and publish:
   - `firebase/firestore.rules` → Firestore Database > Rules
   - `firebase/database.rules.json` → Realtime Database > Rules
4. **Admins:** add them in Firebase > Authentication (or use Google sign-in).
5. **Run:**
   ```bash
   npm run dev        # http://localhost:3000
   npm run recorder   # session recorder
   ```
6. **Students:** in `/admin` > Settings > Students, upload a CSV (`roll no,name`).
7. **Firmware:** fill in the settings at the top of `firmware/main.cpp` and upload to the ESP32. No hardware? Set `sensors/ir1` to `0`, `1` or `2` in the Firebase console.

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Start the website |
| `npm run build` / `start` | Production build / run |
| `npm run recorder` | Record sessions from sensors |
| `npm run sample` / `sample:remove` | Add / remove sample analytics (sessions) |
