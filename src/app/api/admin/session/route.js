import { json, requireAdmin, route, syncAdmins, withTimeout } from "@/lib/server";

export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  await requireAdmin(request);
  await withTimeout(syncAdmins({ force: true }));
  return json({ ok: true });
});
