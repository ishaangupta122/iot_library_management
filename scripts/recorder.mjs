import { cert, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { randomUUID } from "node:crypto";
import { DeleteCommand, GetCommand, PutCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { byTime, dynamo, PK, TABLES, ttlAfter } from "../src/lib/aws.js";
import { parseSensorValue, SENSORS, SENSOR_VALUE } from "../src/lib/seats.js";
import { CONFIG } from "../src/config.js";

const GRACE_MS = CONFIG.sessions.graceMinutes * 60_000;
const MIN_SESSION_MS = CONFIG.sessions.minSessionMinutes * 60_000;
const EVENTS_KEEP_DAYS = 7;

const { FIREBASE_SERVICE_ACCOUNT, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId, NEXT_PUBLIC_FIREBASE_DATABASE_URL: databaseURL } = process.env;
const account = FIREBASE_SERVICE_ACCOUNT
  ? JSON.parse(FIREBASE_SERVICE_ACCOUNT)
  : { projectId, clientEmail: FIREBASE_CLIENT_EMAIL, privateKey: FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n") };
if (!account.clientEmail || !account.privateKey) throw new Error("Set the service account in .env.local first (see .env.local.example).");
if (!databaseURL) throw new Error("Set NEXT_PUBLIC_FIREBASE_DATABASE_URL in .env.local.");

// Firebase is only used to read the seat sensors; all records go to DynamoDB.
const app = initializeApp({ credential: cert(account), databaseURL });
const rtdb = getDatabase(app);
const db = dynamo();

/** Set some fields of a session. */
const updateSession = (id, fields) => {
  const names = Object.keys(fields);
  return db.send(new UpdateCommand({
    TableName: TABLES.sessions,
    Key: { id },
    UpdateExpression: `SET ${names.map((_, i) => `#f${i} = :v${i}`).join(", ")}`,
    ExpressionAttributeNames: Object.fromEntries(names.map((n, i) => [`#f${i}`, n])),
    ExpressionAttributeValues: Object.fromEntries(names.map((n, i) => [`:v${i}`, fields[n]])),
  }));
};

const iso = (ms) => new Date(ms).toISOString();
const log = (...args) => console.log(new Date().toLocaleTimeString("en-IN", { hour12: false }), ...args);

const seats = new Map(SENSORS.map((s) => [s.key, { ...s, value: null, session: null, closeTimer: null, pendingEnd: null, queue: Promise.resolve() }]));

async function openSession(seat, atMs, approximate = false) {
  seat.session = { id: randomUUID(), seatId: seat.seatId, startedAt: iso(atMs), endedAt: null, breakStartedAt: null, breakMinutes: 0, breaks: 0, ...(approximate && { approximate: true }) };
  await db.send(new PutCommand({ TableName: TABLES.sessions, Item: { ...seat.session, pk: PK } }));
  log(`${seat.key} session opened ${seat.session.id}${approximate ? " (approximate start)" : ""}`);
}

async function checkIn(seat, atMs) {
  const hold = (await db.send(new GetCommand({ TableName: TABLES.holds, Key: { seatId: seat.seatId } }))).Item;
  if (!hold || hold.expiresAt <= iso(atMs)) return;
  try {
    await db.send(new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: TABLES.reservations,
            Key: { id: hold.id },
            UpdateExpression: "SET #s = :done, closedAt = :at, closeReason = :why",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":done": "completed", ":at": iso(atMs), ":why": "checked-in" },
          },
        },
        { Delete: { TableName: TABLES.holds, Key: { seatId: seat.seatId }, ConditionExpression: "id = :id", ExpressionAttributeValues: { ":id": hold.id } } },
      ],
    }));
  } catch (error) {
    if (error?.name === "TransactionCanceledException") return; // the website checked it in first
    throw error;
  }
  log(`${seat.key} kiosk reservation ${hold.id} checked in`);
}

async function closeSession(seat, endMs, approximate = false) {
  const s = seat.session;
  if (!s) return;
  seat.session = null;
  if (endMs - Date.parse(s.startedAt) < MIN_SESSION_MS) {
    await db.send(new DeleteCommand({ TableName: TABLES.sessions, Key: { id: s.id } }));
    log(`${seat.key} session ${s.id} dropped (shorter than ${MIN_SESSION_MS / 60_000} min)`);
    return;
  }
  await updateSession(s.id, { endedAt: iso(endMs), breakStartedAt: null, ...(approximate && { approximate: true }) });
  log(`${seat.key} session ${s.id} closed, ${Math.round((endMs - Date.parse(s.startedAt)) / 60_000)} min`);
}

function cancelPendingClose(seat) {
  clearTimeout(seat.closeTimer);
  seat.closeTimer = null;
  seat.pendingEnd = null;
}

async function onChange(seat, from, to, atMs) {
  // Raw change log, deleted automatically by DynamoDB TTL after EVENTS_KEEP_DAYS.
  await db.send(new PutCommand({ TableName: TABLES.events, Item: { id: randomUUID(), seatId: seat.seatId, sensor: seat.key, from, to, at: iso(atMs), ttl: ttlAfter(iso(atMs), EVENTS_KEEP_DAYS) } }));
  log(`${seat.key} ${from} -> ${to}`);

  if (to === SENSOR_VALUE.OCCUPIED) {
    await checkIn(seat, atMs);
    if (seat.pendingEnd !== null) {
      cancelPendingClose(seat);
    } else if (seat.session?.breakStartedAt) {
      const breakMinutes = seat.session.breakMinutes + Math.round((atMs - Date.parse(seat.session.breakStartedAt)) / 60_000);
      seat.session = { ...seat.session, breakStartedAt: null, breakMinutes };
      await updateSession(seat.session.id, { breakStartedAt: null, breakMinutes });
    } else if (!seat.session) {
      await openSession(seat, atMs);
    }
  }

  if (to === SENSOR_VALUE.BREAK) {
    if (seat.pendingEnd !== null) cancelPendingClose(seat);
    if (seat.session && !seat.session.breakStartedAt) {
      const breaks = seat.session.breaks + 1;
      seat.session = { ...seat.session, breakStartedAt: iso(atMs), breaks };
      await updateSession(seat.session.id, { breakStartedAt: iso(atMs), breaks });
    }
  }

  if (to === SENSOR_VALUE.FREE && seat.session) {
    if (seat.session.breakStartedAt) {
      await closeSession(seat, Date.parse(seat.session.breakStartedAt));
    } else {
      seat.pendingEnd = atMs;
      seat.closeTimer = setTimeout(() => {
        const end = seat.pendingEnd;
        cancelPendingClose(seat);
        enqueue(seat, () => closeSession(seat, end));
      }, GRACE_MS);
    }
  }
}

function enqueue(seat, job) {
  seat.queue = seat.queue.then(job).catch((e) => log(`${seat.key} error:`, e.message));
  return seat.queue;
}

async function reconcile(seat, value, atMs) {
  const docs = (await byTime(TABLES.sessions, "startedAt")).filter((d) => d.seatId === seat.seatId && d.endedAt == null).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const extra of docs.slice(0, -1)) await updateSession(extra.id, { endedAt: iso(atMs), approximate: true });
  if (docs.length) delete docs.at(-1).pk;
  seat.session = docs.at(-1) ?? null;

  if (value === null) {
    log(`${seat.key} (${seat.seatId}) has no valid value in the database; skipped`);
    return;
  }
  if (value === SENSOR_VALUE.OCCUPIED) await checkIn(seat, atMs);
  const inUse = value === SENSOR_VALUE.OCCUPIED || value === SENSOR_VALUE.BREAK;
  if (inUse && !seat.session) await openSession(seat, atMs, true);
  else if (!inUse && seat.session) await closeSession(seat, seat.session.breakStartedAt ? Date.parse(seat.session.breakStartedAt) : atMs, true);
  else if (value === SENSOR_VALUE.BREAK && !seat.session.breakStartedAt) {
    seat.session = { ...seat.session, breakStartedAt: iso(atMs), breaks: seat.session.breaks + 1 };
    await updateSession(seat.session.id, { breakStartedAt: seat.session.breakStartedAt, breaks: seat.session.breaks });
  } else if (value === SENSOR_VALUE.OCCUPIED && seat.session?.breakStartedAt) {
    const breakMinutes = seat.session.breakMinutes + Math.round((atMs - Date.parse(seat.session.breakStartedAt)) / 60_000);
    seat.session = { ...seat.session, breakStartedAt: null, breakMinutes };
    await updateSession(seat.session.id, { breakStartedAt: null, breakMinutes });
  }
  log(`${seat.key} (${seat.seatId}) is ${value ?? "missing"}, ${seat.session ? `session ${seat.session.id} open` : "no open session"}`);
}

let first = true;
rtdb.ref("sensors").on(
  "value",
  (snap) => {
    const node = snap.val() ?? {};
    const atMs = Date.now();
    for (const seat of seats.values()) {
      const value = parseSensorValue(node[seat.key]);
      const prev = seat.value;
      seat.value = value;
      if (first) enqueue(seat, () => reconcile(seat, value, atMs));
      else if (value !== prev && value !== null && prev !== null) enqueue(seat, () => onChange(seat, prev, value, atMs));
      else if (value !== prev) log(`${seat.key} ${prev} -> ${value} (ignored: missing or invalid value)`);
    }
    first = false;
  },
  (e) => log("Realtime Database error:", e.message),
);
log(`Recording ${SENSORS.map((s) => s.key).join(", ")}. Press Ctrl+C to stop.`);

async function shutdown() {
  log("Stopping…");
  rtdb.ref("sensors").off();
  await Promise.all([...seats.values()].map((seat) => {
    if (seat.pendingEnd === null) return seat.queue;
    const end = seat.pendingEnd;
    cancelPendingClose(seat);
    return enqueue(seat, () => closeSession(seat, end));
  }));
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
