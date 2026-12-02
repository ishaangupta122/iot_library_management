// Demo mode (no Firebase keys): a fixed "now", sample students and generated history.
// sessionHistory / reservationHistory are also used by `npm run sample`.
import { CONFIG, DEFAULT_HOURS as operatingHours } from "../config.js";
import { addDays, dateKeyOf, hourOfDay, MIN, openWindow, weekdayOf } from "./utils.js";

export const MOCK_NOW = "2026-11-03T09:30:00.000Z";

/** Demo sensor values: Seat A occupied, B free, C on a break. */
const DEMO_SENSORS = { ir1: 1, ir2: 0, ir3: 2 };

export const students = [
  { id: "1024031118", name: "Ishaan Gupta" },
  { id: "1024031135", name: "Saksham Kansal" },
  { id: "1024031137", name: "Sanshi" },
  { id: "1024031101", name: "Aarav Sharma" },
  { id: "1024031104", name: "Diya Mehta" },
  { id: "1024031109", name: "Kabir Singh" },
  { id: "1024031112", name: "Ananya Verma" },
  { id: "1024031121", name: "Rohan Kapoor" },
  { id: "1024031126", name: "Ishita Bansal" },
  { id: "1024031130", name: "Arjun Malhotra" },
];

const HISTORY_DAYS = 90;
// How likely a student is to arrive at each hour: late-morning and afternoon peaks, a lunch dip, quiet evenings.
const HOUR_WEIGHT = { 8: 0.12, 9: 0.45, 10: 0.8, 11: 0.85, 12: 0.45, 13: 0.25, 14: 0.6, 15: 0.9, 16: 1, 17: 0.7, 18: 0.35, 19: 0.22, 20: 0.12, 21: 0.04 };
// Sun..Sat: midweek busiest, Friday lighter, weekends quiet.
const WEEKDAY_DEMAND = [0.3, 0.85, 1, 1, 0.9, 0.6, 0.4];
const SEAT_POPULARITY = { "SEAT-001": 1, "SEAT-002": 0.9, "SEAT-003": 0.8 };
const TODAY_CUTOFF_MIN = { "SEAT-001": 60, "SEAT-002": 10, "SEAT-003": 60 };

const NOW_MS = Date.parse(MOCK_NOW);
const iso = (ms) => new Date(ms).toISOString();
const ago = (minutes) => iso(NOW_MS - minutes * MIN);
const withIds = (list, prefix, width) => list.map((item, i) => ({ id: `${prefix}-${String(i + 1).padStart(width, "0")}`, ...item }));

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function openDays(nowMs = NOW_MS, days = HISTORY_DAYS, hours = operatingHours) {
  const today = dateKeyOf(nowMs);
  return Array.from({ length: days }, (_, i) => days - 1 - i)
    .map((daysAgo) => ({ daysAgo, window: openWindow(hours, addDays(today, -daysAgo)) }))
    .filter((d) => d.window)
    .map((d) => ({ ...d, weekday: weekdayOf(d.window.openMs) }));
}

/** Past sessions in the recorder's format, one list per open day. Today is excluded unless includeToday. */
export function sessionHistory({ nowMs = NOW_MS, days = HISTORY_DAYS, hours = operatingHours, seed = 20261103, includeToday = true } = {}) {
  const rng = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const list = [];
  for (const { daysAgo, window, weekday } of openDays(nowMs, days, hours)) {
    if (daysAgo === 0 && !includeToday) continue;
    // Some days are much quieter than others (tests, holidays, rain), and a few are nearly empty.
    const dayBusyness = rng() < 0.08 ? 0.15 : Math.min(1.4, Math.max(0.35, 0.9 + normal() * 0.3));
    const peakShift = Math.round(normal() * 0.8);
    for (const [seatId, popularity] of Object.entries(SEAT_POPULARITY)) {
      const seatToday = popularity * Math.min(1.3, Math.max(0.3, 1 + normal() * 0.3));
      if (rng() < 0.12) continue;
      const limit = daysAgo === 0 ? Math.min(window.closeMs, nowMs - TODAY_CUTOFF_MIN[seatId] * MIN) : window.closeMs;
      let cursor = window.openMs + rng() * 60 * MIN;
      while (cursor < limit - 15 * MIN) {
        const hourWeight = HOUR_WEIGHT[hourOfDay(cursor) - peakShift] ?? 0.03;
        if (rng() < hourWeight * WEEKDAY_DEMAND[weekday] * dayBusyness * seatToday * 0.32) {
          const lengthMin = Math.min(180, Math.max(12, Math.exp(Math.log(55) + normal() * 0.55)));
          const end = Math.min(cursor + lengthMin * MIN, limit);
          const breaks = lengthMin > 70 && rng() < 0.4 ? 1 + (lengthMin > 150 && rng() < 0.3 ? 1 : 0) : 0;
          const breakMinutes = breaks ? Math.round(breaks * (4 + rng() * 12)) : 0;
          list.push({ seatId, startedAt: iso(cursor), endedAt: iso(end), breakStartedAt: null, breakMinutes, breaks });
          cursor = end + (5 + Math.exp(normal() * 0.9) * 15) * MIN;
        } else {
          cursor += (8 + rng() * 14) * MIN;
        }
      }
    }
  }
  return list.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function generateSessions() {
  const list = sessionHistory();
  list.push({ seatId: "SEAT-001", startedAt: ago(41), endedAt: null, breakStartedAt: null, breakMinutes: 0, breaks: 0 });
  list.push({ seatId: "SEAT-003", startedAt: ago(55), endedAt: null, breakStartedAt: ago(4), breakMinutes: 0, breaks: 1 });
  return withIds(list, "SES", 5);
}

/** Past kiosk reservations in the /api/reserve format: checked in (completed) or no-show (expired). */
export function reservationHistory({ nowMs = NOW_MS, days = HISTORY_DAYS, hours = operatingHours, seed = 777, includeToday = true, people = students } = {}) {
  const rng = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const hold = CONFIG.reservation.holdMinutes;
  const list = [];
  for (const { daysAgo, window, weekday } of openDays(nowMs, days, hours)) {
    if (daysAgo === 0 && !includeToday) continue;
    const limit = daysAgo === 0 ? nowMs - 30 * MIN : window.closeMs - 10 * MIN;
    if (limit <= window.openMs) continue;
    const dayBusyness = Math.min(1.5, Math.max(0.2, 0.8 + normal() * 0.35));
    const noShowRate = Math.min(0.5, Math.max(0.1, 0.27 + normal() * 0.08));
    for (const [seatId, popularity] of Object.entries(SEAT_POPULARITY)) {
      const count = Math.max(0, Math.round(1.1 * WEEKDAY_DEMAND[weekday] * popularity * dayBusyness + normal() * 0.6));
      const times = [];
      while (times.length < count) {
        const t = window.openMs + rng() * (limit - window.openMs);
        if (rng() < (HOUR_WEIGHT[hourOfDay(t)] ?? 0.03) + 0.05) times.push(t);
      }
      times.sort((a, b) => a - b);
      let lastEnd = 0;
      for (const t of times) {
        if (t < lastEnd + 10 * MIN) continue;
        const student = people[Math.floor(rng() * people.length)];
        const expiresMs = t + hold * MIN;
        const base = { seatId, studentId: student.id, studentName: student.name, source: "kiosk", createdAt: iso(t), expiresAt: iso(expiresMs), durationMinutes: hold };
        list.push(
          rng() >= noShowRate
            ? { ...base, status: "completed", closedAt: iso(t + (0.2 + rng() * 0.75) * hold * MIN), closeReason: "checked-in" }
            : { ...base, status: "expired", closedAt: iso(expiresMs), closeReason: "no-show" },
        );
        lastEnd = expiresMs;
      }
    }
  }
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function generateReservations() {
  const hold = CONFIG.reservation.holdMinutes;
  const list = reservationHistory();
  list.push({
    seatId: "SEAT-002", studentId: students[3].id, studentName: students[3].name, source: "kiosk",
    createdAt: iso(NOW_MS - 0.2 * hold * MIN), expiresAt: iso(NOW_MS + 0.8 * hold * MIN), durationMinutes: hold,
    status: "active", closedAt: null, closeReason: null,
  });
  return withIds(list, "RSV", 4);
}

export function createDemoState() {
  return { operatingHours, sensors: { ...DEMO_SENSORS }, reservations: generateReservations(), sessions: generateSessions() };
}
