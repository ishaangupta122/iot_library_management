// Add (or with --remove, delete) generated sample sessions and reservations for the last 21 days,
// so the analytics charts have something to show. Records are marked sample: true.
// Uses the saved opening hours and uploaded students; skips today and any day with real data.
import { randomUUID } from "node:crypto";
import { BatchWriteCommand, GetCommand } from "@aws-sdk/lib-dynamodb";
import { byTime, dynamo, PK, readAll, TABLES } from "../src/lib/aws.js";
import { reservationHistory, sessionHistory } from "../src/lib/demo.js";
import { DEFAULT_HOURS } from "../src/config.js";
import { addDays, dateKeyOf } from "../src/lib/utils.js";

const DAYS = 21;
const remove = process.argv.includes("--remove");
const TIME_FIELD = { sessions: "startedAt", reservations: "createdAt" };
const dayOf = (iso) => dateKeyOf(Date.parse(iso));

async function writeInBatches(table, requests) {
  for (let i = 0; i < requests.length; i += 25) {
    let RequestItems = { [table]: requests.slice(i, i + 25) };
    while (Object.keys(RequestItems).length) {
      RequestItems = (await dynamo().send(new BatchWriteCommand({ RequestItems }))).UnprocessedItems ?? {};
    }
  }
}

const all = Object.fromEntries(await Promise.all(Object.entries(TIME_FIELD).map(async ([c, f]) => [c, await byTime(TABLES[c], f)])));

if (remove) {
  for (const c of Object.keys(TIME_FIELD)) {
    const sample = all[c].filter((r) => r.sample);
    await writeInBatches(TABLES[c], sample.map((r) => ({ DeleteRequest: { Key: { id: r.id } } })));
    console.log(`Removed ${sample.length} sample ${c}.`);
  }
  process.exit(0);
}

if (Object.values(all).some((list) => list.some((r) => r.sample))) {
  console.log(`Sample data already exists. Run "npm run sample:remove" first.`);
  process.exit(1);
}

const [settings, people] = await Promise.all([
  dynamo().send(new GetCommand({ TableName: TABLES.settings, Key: { id: "settings" } })),
  readAll({ TableName: TABLES.students }, "scan"),
]);
const saved = settings.Item?.operatingHours;
const hours = Array.isArray(saved) && saved.length === 7 ? saved : DEFAULT_HOURS;

const now = Date.now();
const options = { nowMs: now, days: DAYS, hours, includeToday: false };
const generated = {
  sessions: sessionHistory({ ...options, seed: now % 100000 }),
  reservations: reservationHistory({ ...options, seed: (now + 7) % 100000, ...(people.length && { people }) }),
};

// A day with any real session or reservation keeps only its real data.
const realDays = new Set(Object.entries(TIME_FIELD).flatMap(([c, field]) => all[c].map((r) => dayOf(r[field]))));
const from = addDays(dateKeyOf(now), -(DAYS - 1));
const to = addDays(dateKeyOf(now), -1);
for (const [c, field] of Object.entries(TIME_FIELD)) {
  const items = generated[c].filter((item) => !realDays.has(dayOf(item[field])));
  await writeInBatches(TABLES[c], items.map((item) => ({ PutRequest: { Item: { ...item, id: randomUUID(), pk: PK, sample: true } } })));
  console.log(`Added ${items.length} sample ${c} from ${from} to ${to}.`);
}
const skipped = [...realDays].filter((d) => d >= from && d <= to).length;
console.log(`Opening hours: ${saved ? "saved" : "defaults"}. Students: ${people.length ? "uploaded list" : "demo names"}. Skipped ${skipped} day(s) with real data, and today.`);
console.log(`Remove them any time with: npm run sample:remove`);
