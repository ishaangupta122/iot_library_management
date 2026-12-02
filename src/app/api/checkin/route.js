import { ApiError, json, readBody, readSensor, route, withTimeout } from "@/lib/server";
import { GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { dynamo, TABLES } from "@/lib/aws";
import { sensorForSeat, SENSOR_VALUE } from "@/lib/seats";

export const POST = route(async (request) => {
  const { seatId } = await readBody(request);
  const sensor = typeof seatId === "string" ? sensorForSeat(seatId) : null;
  if (!sensor) throw new ApiError(400, "Unknown seat.");

  const value = await readSensor(sensor.key);
  if (value !== SENSOR_VALUE.OCCUPIED) return json({ ok: true, checkedIn: false });

  const db = dynamo();
  const now = new Date().toISOString();
  const hold = (await withTimeout(db.send(new GetCommand({ TableName: TABLES.holds, Key: { seatId } })))).Item;
  if (!hold || hold.expiresAt <= now) return json({ ok: true, checkedIn: false });

  let checkedIn = true;
  try {
    await withTimeout(db.send(new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: TABLES.reservations,
            Key: { id: hold.id },
            UpdateExpression: "SET #s = :done, closedAt = :now, closeReason = :why",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":done": "completed", ":now": now, ":why": "checked-in" },
          },
        },
        // The recorder may have checked this hold in already.
        { Delete: { TableName: TABLES.holds, Key: { seatId }, ConditionExpression: "id = :id", ExpressionAttributeValues: { ":id": hold.id } } },
      ],
    })));
  } catch (error) {
    if (error?.name !== "TransactionCanceledException") throw error;
    checkedIn = false;
  }
  return json({ ok: true, checkedIn });
});
