import { ApiError, json, readBody, requireAdmin, route, withTimeout } from "@/lib/server";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { dynamo, TABLES } from "@/lib/aws";
import { normalizeHours, validateHours } from "@/lib/utils";

export const POST = route(async (request) => {
  await requireAdmin(request);
  const { operatingHours } = await readBody(request);
  const errors = validateHours(operatingHours);
  if (errors) throw new ApiError(400, Object.values(errors)[0]);
  await withTimeout(dynamo().send(new UpdateCommand({
    TableName: TABLES.settings,
    Key: { id: "settings" },
    UpdateExpression: "SET operatingHours = :h",
    ExpressionAttributeValues: { ":h": normalizeHours(operatingHours) },
  })));
  return json({ ok: true });
});
