import { CONFIG, DEFAULT_HOURS } from "@/config";
import { adminDb, ApiError, json, readBody, requireAdmin, route, withTimeout } from "@/lib/server";
import { addHoursChange, dateKeyOf, normalizeHours, savedHistory, savedHours, validateHours } from "@/lib/utils";

export const POST = route(async (request) => {
  await requireAdmin(request);
  const { operatingHours } = await readBody(request);
  const errors = validateHours(operatingHours);
  if (errors) throw new ApiError(400, Object.values(errors)[0]);
  const hours = normalizeHours(operatingHours);
  const db = adminDb();
  const ref = db.doc("config/settings");
  await withTimeout(
    db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).data() ?? {};
      const history = savedHistory(current.hoursHistory);
      const past = history.length ? history : [{ from: "", hours: savedHours(current.operatingHours) ?? DEFAULT_HOURS }];
      tx.set(ref, { operatingHours: hours, hoursHistory: addHoursChange(past, hours, dateKeyOf(Date.now()), CONFIG.history.days) }, { merge: true });
    }),
  );
  return json({ ok: true });
});
