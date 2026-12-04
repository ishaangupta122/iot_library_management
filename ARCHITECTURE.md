# Architecture

IR sensors report each seat's status; a Next.js app shows it live to students, the kiosk and admins.

## System overview

```mermaid
flowchart LR
  subgraph Edge["Edge layer"]
    S["IR Sensors &<br/>Push Buttons"] -- digital signal --> E["ESP32"]
  end
  subgraph Cloud["Cloud layer"]
    R[("Firebase<br/>Realtime Database")]
    REC["Session Recorder<br/>(EC2)"]
    F[("Firestore")]
    R -- seat values --> REC -- sessions --> F
  end
  subgraph Presentation["Presentation layer"]
    W["Next.js Web App<br/>Student · Kiosk · Admin"]
  end
  E -- "0 / 1 / 2 over Wi-Fi" --> R
  R -- live seat values --> W
  W <-- "reservations, settings,<br/>student list" --> F
```

| Layer | Parts | Role |
| --- | --- | --- |
| Edge | IR sensor & button per seat, ESP32 | Writes `0` free / `1` occupied / `2` break |
| Cloud | Realtime Database, Firestore, Recorder (EC2) | Stores seat values and data; records sessions, checks in holds |
| Presentation | Next.js on Vercel | Pages, and API routes for all writes |

## Folder structure

```
smartlib/
├── src/
│   ├── config.js              settings, seats, default hours, demo admin & students
│   ├── app/
│   │   ├── page.jsx           landing page
│   │   ├── login/             admin sign-in
│   │   ├── student/           live seats, hours, trends
│   │   ├── kiosk/             seat reservation
│   │   ├── admin/             dashboard, monitoring, reservations, analytics, settings
│   │   └── api/
│   │       ├── reserve/       reserve a seat
│   │       ├── checkin/       check in a held seat
│   │       ├── settings/      save opening hours
│   │       ├── students/      upload students
│   │       └── admin/session/ register admin
│   ├── components/
│   │   ├── ui.jsx             shared UI
│   │   ├── seats.jsx          seat map and details
│   │   ├── charts.jsx         charts
│   │   ├── hours.jsx          opening hours
│   │   └── DataTable.jsx      tables
│   ├── context/
│   │   ├── AuthContext.jsx    sign-in
│   │   └── LibraryContext.jsx live data
│   └── lib/
│       ├── seats.js           seat status rules
│       ├── analytics.js       occupancy statistics
│       ├── utils.js           dates, hours, admin emails
│       ├── firebase.js        Firebase client
│       ├── server.js          Firebase Admin, auth, CSV import
│       ├── hooks.js           React hooks
│       └── demo.js            demo data
├── public/                  icon, robots.txt
├── scripts/
│   ├── recorder.mjs           session recorder
│   └── sample.mjs             sample data
├── firebase/                  Firestore and Realtime Database rules
└── firmware/main.cpp          ESP32 sketch
```

## Seat states

| Status | When |
| --- | --- |
| Available | Sensor `0`, no hold |
| Occupied | Sensor `1` (seated 3 s) |
| Reserved | Sensor `2` (break, 60 s), or kiosk hold |
| Closed | Outside opening hours |

## Workflows

| Workflow | Flow | Writes |
| --- | --- | --- |
| Live seats | ESP32 → Realtime DB → pages | `sensors` |
| Reservation | Kiosk → `/api/reserve` | `reservations`, `holds` |
| Check-in | Held seat occupied → recorder / `/api/checkin` | `reservations`, `holds` |
| Session | Sensor change → recorder | `sessions` |
| Admin access | Sign-in → `/api/admin/session` | `admins` |
| Student list | CSV → `/api/students` | `students` |
| Opening hours | Settings → `/api/settings` | `config` |

## Data

| Path | Contents | Read by |
| --- | --- | --- |
| `sensors` (Realtime DB) | Seat values | Everyone |
| `sessions` | Seat visits | Everyone |
| `holds` | Active kiosk holds | Everyone |
| `config` | Opening hours, with dated history for analytics | Everyone |
| `reservations` | Reservations | Admins |
| `students` | Roll number → name | Server |
| `admins` | Admin emails | Rules |

## API routes

| Route | Access | Purpose |
| --- | --- | --- |
| `POST /api/reserve` | Public | Reserve a seat |
| `POST /api/checkin` | Public | Check in a held seat |
| `POST /api/admin/session` | Admin | Register admin |
| `POST /api/settings` | Admin | Save opening hours |
| `POST /api/students` | Admin | Upload students |
