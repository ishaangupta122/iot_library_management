import { ApiError, json, readBody, readSensor, route, withTimeout } from "@/lib/server";
import { dateKeyOf, libraryStatus, MIN, normalizeRoll, openWindow } from "@/lib/utils";
import { CONFIG, DEFAULT_HOURS } from "@/config";
import { GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";
import { dynamo, PK, readAll, TABLES, ttlAfter } from "@/lib/aws";
import { sensorForSeat, SENSOR_VALUE } from "@/lib/seats";

export const POST = route(async (request) => {
  const { seatId, roll: scanned } = await readBody(request);
  const roll = normalizeRoll(scanned);
  if (typeof seatId !== "string" || !/^[\w-]{1,40}$/.test(seatId) || !roll) throw new ApiError(400, "We couldn't read that card. Please try again.");

  const sensor = sensorForSeat(seatId);
  if (!sensor) throw new ApiError(404, "This seat isn't available for reservation.");
  const value = await readSensor(sensor.key);
  if (value === null) throw new ApiError(409, "This seat's sensor isn't reporting, so it can't be reserved right now.");
  if (value === SENSOR_VALUE.OCCUPIED) throw new ApiError(409, "Someone is already sitting here. Please choose another seat.");
  if (value === SENSOR_VALUE.BREAK) throw new ApiError(409, "This seat is held for a student on a break. Please choose another.");

  const db = dynamo();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  const [settings, student, holds] = await withTimeout(Promise.all([
    db.send(new GetCommand({ TableName: TABLES.settings, Key: { id: "settings" } })),
    db.send(new GetCommand({ TableName: TABLES.students, Key: { id: roll } })),
    readAll({ TableName: TABLES.holds }, "scan"),
  ]));

  const saved = settings.Item?.operatingHours;
  const hours = Array.isArray(saved) && saved.length === 7 ? saved : DEFAULT_HOURS;
  const status = libraryStatus(hours, nowMs);
  if (!status.open) throw new ApiError(409, `The library is closed. ${status.text.replace(/^Closed · o/, "O")}.`);
  const today = openWindow(hours, dateKeyOf(nowMs));
  if (today && today.closeMs - nowMs < CONFIG.reservation.holdMinutes * MIN) throw new ApiError(409, "The library is about to close, so reservations are paused.");

  if (!student.Item) throw new ApiError(404, "We don't recognise this card. Please try again or ask the library desk.");

  const live = holds.filter((h) => h.expiresAt > now);
  if (live.some((h) => h.seatId === seatId)) throw new ApiError(409, "This seat was just reserved. Please choose another.");
  const active = live.filter((h) => h.studentId === roll);
  if (active.length >= CONFIG.reservation.maxActivePerStudent) {
    const until = new Date(active[0].expiresAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
    throw new ApiError(409, `You already hold a seat until ${until}. Please use it or wait for it to expire.`);
  }

  const durationMinutes = CONFIG.reservation.holdMinutes;
  const reservation = {
    id: randomUUID(),
    seatId,
    studentId: roll,
    studentName: student.Item.name,
    source: "kiosk",
    createdAt: now,
    expiresAt: new Date(nowMs + durationMinutes * 60_000).toISOString(),
    durationMinutes,
    status: "active",
    closedAt: null,
    closeReason: null,
  };

  try {
    await withTimeout(db.send(new TransactWriteCommand({
      TransactItems: [
        { Put: { TableName: TABLES.reservations, Item: { ...reservation, pk: PK } } },
        {
          // Only one live hold per seat: fails if another kiosk reserved it a moment ago.
          Put: {
            TableName: TABLES.holds,
            Item: { id: reservation.id, seatId, studentId: roll, createdAt: now, expiresAt: reservation.expiresAt, durationMinutes, status: "active", ttl: ttlAfter(reservation.expiresAt, 1) },
            ConditionExpression: "attribute_not_exists(seatId) OR expiresAt <= :now",
            ExpressionAttributeValues: { ":now": now },
          },
        },
      ],
    })));
  } catch (error) {
    if (error?.name === "TransactionCanceledException") throw new ApiError(409, "This seat was just reserved. Please choose another.");
    throw error;
  }

  return json({ ok: true, id: reservation.id, reservation: { id: reservation.id, seatId, studentName: reservation.studentName, durationMinutes: reservation.durationMinutes, expiresAt: reservation.expiresAt } });
});
