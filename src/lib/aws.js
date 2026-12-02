// AWS clients shared by the API routes (Vercel) and the scripts (EC2 / laptop).
// Vercel reserves the AWS_* variable names, so keys are read from SMARTLIB_AWS_*.
// On EC2 those are left empty and the instance's IAM role is used instead.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";

const env = process.env;
const region = env.SMARTLIB_AWS_REGION || env.AWS_REGION || "ap-south-1";
const credentials = env.SMARTLIB_AWS_ACCESS_KEY_ID
  ? { accessKeyId: env.SMARTLIB_AWS_ACCESS_KEY_ID, secretAccessKey: env.SMARTLIB_AWS_SECRET_ACCESS_KEY }
  : undefined;

const prefix = env.DYNAMODB_TABLE_PREFIX || "smartlib-";
export const TABLES = {
  sessions: `${prefix}sessions`,
  reservations: `${prefix}reservations`,
  holds: `${prefix}holds`,
  students: `${prefix}students`,
  settings: `${prefix}settings`,
  events: `${prefix}events`,
};
// Sessions and reservations have a GSI "byTime": partition key `pk` (always "all"),
// sort key startedAt (sessions) or createdAt (reservations).
export const TIME_INDEX = "byTime";
export const PK = "all";

let ddb;
export const dynamo = () =>
  (ddb ??= DynamoDBDocumentClient.from(new DynamoDBClient({ region, credentials }), {
    marshallOptions: { removeUndefinedValues: true },
  }));

/** Unix seconds, for DynamoDB TTL attributes. */
export const ttlAfter = (iso, days) => Math.floor(Date.parse(iso) / 1000) + days * 86_400;

/** Run a Query/Scan through every page. */
export async function readAll(input, kind = "query") {
  const Command = kind === "scan" ? ScanCommand : QueryCommand;
  const items = [];
  let ExclusiveStartKey;
  do {
    const page = await dynamo().send(new Command({ ...input, ExclusiveStartKey }));
    items.push(...(page.Items ?? []));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

/** Items from the byTime index whose time is between from and to (inclusive). */
export function byTime(table, field, { from = "0", to = "9999" } = {}) {
  return readAll({
    TableName: table,
    IndexName: TIME_INDEX,
    KeyConditionExpression: "pk = :pk AND #t BETWEEN :from AND :to",
    ExpressionAttributeNames: { "#t": field },
    ExpressionAttributeValues: { ":pk": PK, ":from": from, ":to": to },
  });
}
