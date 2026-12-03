import { NextResponse } from "next/server";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { ApiError, json, requireAdmin, route, withTimeout } from "@/lib/server";
import { byTime, dynamo, readAll, TABLES } from "@/lib/aws";
import { CONFIG } from "@/config";

export const dynamic = "force-dynamic";

const LIVE_DAYS = CONFIG.history.loadDays;
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
const since = () => daysAgo(LIVE_DAYS);
const withoutPk = (items) => items.map(({ pk, ...rest }) => rest);

const PARTS = {
  async live() {
    const [holds, settings] = await Promise.all([
      readAll({ TableName: TABLES.holds }, "scan"),
      dynamo().send(new GetCommand({ TableName: TABLES.settings, Key: { id: "settings" } })),
    ]);
    const now = new Date().toISOString();
    return json({
      holds: holds.filter((h) => h.expiresAt > now).map(({ id, seatId, createdAt, expiresAt, durationMinutes, status }) => ({ id, seatId, createdAt, expiresAt, durationMinutes, status })),
      config: { operatingHours: settings.Item?.operatingHours },
    });
  },

  async sessions() {
    const sessions = withoutPk(await byTime(TABLES.sessions, "startedAt", { from: since() }));
    return NextResponse.json({ sessions }, { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=60" } });
  },

  async reservations(request) {
    await requireAdmin(request);
    return json({ reservations: withoutPk(await byTime(TABLES.reservations, "createdAt", { from: since() })) });
  },

  async history(request) {
    await requireAdmin(request);
    const param = new URL(request.url).searchParams.get("days");
    const days = Number(param);
    if (param !== "all" && !(Number.isInteger(days) && days > LIVE_DAYS && days <= 3660)) throw new ApiError(400, "Unknown period.");
    const range = { from: param === "all" ? "0" : daysAgo(days), to: since() };
    const [sessions, reservations] = await Promise.all([
      byTime(TABLES.sessions, "startedAt", range),
      byTime(TABLES.reservations, "createdAt", range),
    ]);
    return json({ sessions: withoutPk(sessions), reservations: withoutPk(reservations) });
  },
};

export const GET = route(async (request, { params }) => {
  const load = PARTS[(await params).part];
  if (!load) throw new ApiError(404, "Unknown feed.");
  return withTimeout(load(request), 20_000);
});
