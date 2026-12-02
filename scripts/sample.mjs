// Add (or with --remove, delete) generated sample sessions and reservations,
// so the analytics charts have something to show. Days with real data are skipped.
import { randomUUID } from "node:crypto";
import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { byTime, dynamo, PK, TABLES } from "../src/lib/aws.js";
import { reservationHistory, sessionHistory } from "../src/lib/demo.js";
import { DEFAULT_HOURS as operatingHours } from "../src/config.js";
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

const now = Date.now();
const options = { nowMs: now, days: DAYS, hours: operatingHours, includeToday: true };
const generated = {
  sessions: sessionHistory({ ...options, seed: now % 100000 }),
  reservations: reservationHistory({ ...options, seed: (now + 7) % 100000 }),
};

for (const [c, field] of Object.entries(TIME_FIELD)) {
  const realDays = new Set(all[c].map((r) => dayOf(r[field])));
  const items = generated[c].filter((item) => !realDays.has(dayOf(item[field])));
  await writeInBatches(TABLES[c], items.map((item) => ({ PutRequest: { Item: { ...item, id: randomUUID(), pk: PK, sample: true } } })));
  const skipped = realDays.size ? ` (skipped ${realDays.size} day(s) with real data)` : "";
  console.log(`Added ${items.length} sample ${c} from ${addDays(dateKeyOf(now), -(DAYS - 1))} to ${dateKeyOf(now)}${skipped}.`);
}
console.log(`Remove them any time with: npm run sample:remove`);
