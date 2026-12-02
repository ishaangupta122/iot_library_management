// Student list: CSV parsing and writing to DynamoDB for the admin upload (Settings > Students).
import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { dynamo, TABLES } from "./aws.js";
import { normalizeRoll } from "./utils.js";

/** One student per line, "roll number, name". A header row containing "roll" is skipped. */
export function parseStudentsCsv(text) {
  const students = new Map();
  let skipped = 0;
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  lines.forEach((line, i) => {
    const [first, ...rest] = line.split(",").map((c) => c.trim().replace(/^"|"$/g, "").trim());
    if (i === 0 && /roll/i.test(first)) return;
    const id = normalizeRoll(first);
    const name = rest.join(", ").trim();
    if (!id || !name) skipped += 1;
    else students.set(id, { id, name });
  });
  return { students: [...students.values()], skipped };
}

/** Add or update students, 25 at a time (the BatchWrite limit), retrying throttled items. */
export async function putStudents(students) {
  for (let i = 0; i < students.length; i += 25) {
    let RequestItems = { [TABLES.students]: students.slice(i, i + 25).map((s) => ({ PutRequest: { Item: s } })) };
    for (let attempt = 0; Object.keys(RequestItems).length && attempt < 5; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
      RequestItems = (await dynamo().send(new BatchWriteCommand({ RequestItems }))).UnprocessedItems ?? {};
    }
    if (Object.keys(RequestItems).length) throw new Error("DynamoDB did not accept every student. Please try again.");
  }
}
