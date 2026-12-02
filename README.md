# SmartLib

Smart library seat management: IR sensors detect which seats are in use, and the website shows live availability, takes kiosk reservations and gives staff usage analytics.

| Page | For |
| --- | --- |
| `/student` | Live seats, opening hours, best time to visit |
| `/kiosk` | Reserve a seat with a roll number or ID card scan |
| `/admin` | Monitoring, reservations, analytics, opening hours, student list |

**Stack:** Next.js on Vercel · ESP32 + IR sensors · Firebase Realtime Database and Auth · AWS DynamoDB and EC2

## How it works

```
ESP32 ──► Firebase Realtime DB ──► website (live seats)
                  │
                  ▼
          recorder (EC2) ──► DynamoDB ◄── website (kiosk, admin, analytics, student lists)
```

1. The ESP32 writes each seat's state to Realtime Database: `0` free, `1` occupied, `2` on a break.
2. The website listens to it, so seats update the moment someone sits or leaves.
3. A kiosk reservation holds a free seat briefly; sitting down checks the student in.
4. The recorder on EC2 turns sensor changes into sessions and saves them in DynamoDB.
5. Analytics read sessions from DynamoDB: the last 30 days live, and up to all time for admins.

## Setup

**Requirements:** Node.js 24, a Firebase project (Realtime Database + email/password Auth), and AWS set up as in [SETUP.md](SETUP.md).

1. Install packages:
   ```bash
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` and fill it in:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_FIREBASE_*` | Firebase > Project settings > Your apps |
   | `NEXT_PUBLIC_ADMIN_EMAILS` | Admin emails, comma separated |
   | `NEXT_PUBLIC_DATA_SOURCE` | `aws`, or empty for demo mode |
   | `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase > Project settings > Service accounts > Generate new private key |
   | `SMARTLIB_AWS_*`, `DYNAMODB_TABLE_PREFIX` | [SETUP.md](SETUP.md) |

3. In Firebase:
   - Realtime Database rules: `sensors` readable by everyone, writable only when signed in.
   - Authentication > Users: add each admin email.
4. Sign in to `/admin` and upload the student list in Settings > Students (CSV: `roll number, name`).

## Run

```bash
npm run dev        # website at http://localhost:3000
npm run recorder   # recorder (runs on EC2 in production)
```

- **No hardware:** set `sensors/ir1` to `0`, `1` or `2` in the Firebase console.
- **Demo mode:** leave `NEXT_PUBLIC_DATA_SOURCE` empty to run on built-in data. Login: `admin@smartlib.demo` / `admin123`.
- Seats, sensors and timings are set in `src/config.js`.
