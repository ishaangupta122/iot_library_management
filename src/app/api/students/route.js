import { ApiError, json, requireAdmin, route, withTimeout } from "@/lib/server";
import { parseStudentsCsv, putStudents } from "@/lib/students";

export const dynamic = "force-dynamic";
const MAX_BYTES = 2_000_000;

// Admin uploads a CSV of students: each row is added (or updated) in the DynamoDB students table.
export const POST = route(async (request) => {
  await requireAdmin(request);
  const text = await request.text();
  if (!text.trim()) throw new ApiError(400, "The file is empty.");
  if (text.length > MAX_BYTES) throw new ApiError(413, "The file is too large (max 2 MB).");

  const { students, skipped } = parseStudentsCsv(text);
  if (!students.length) throw new ApiError(400, "No students found. Each line should be: roll number, name.");

  await withTimeout(putStudents(students), 25_000);
  return json({ ok: true, imported: students.length, skipped });
});
