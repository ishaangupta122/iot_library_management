import { CONFIG, DEFAULT_HOURS, DEMO_STUDENTS as students, SEATS } from "../config.js";
import { addDays, dateKeyOf, hourOfDay, MIN, openWindow, weekdayOf } from "./utils.js";

export const MOCK_NOW = "2026-11-03T09:30:00.000Z";

const [OCCUPIED_SEAT, RESERVED_SEAT, FREE_SEAT] = SEATS;

const sensors = { [OCCUPIED_SEAT.sensor]: 1, [RESERVED_SEAT.sensor]: 0, [FREE_SEAT.sensor]: 0 };

const HISTORY_DAYS = 90;
const HOUR_WEIGHT = { 8: 0.12, 9: 0.45, 10: 0.8, 11: 0.85, 12: 0.45, 13: 0.25, 14: 0.6, 15: 0.9, 16: 1, 17: 0.7, 18: 0.35, 19: 0.22, 20: 0.12, 21: 0.04 };
const WEEKDAY_DEMAND = [0.85, 1, 1, 0.9, 0.6, 0.4, 0.3];
const SEAT_POPULARITY = SEATS.map((seat, i) => [seat.id, [1, 0.9, 0.8][i % 3]]);
const TODAY_CUTOFF_MIN = { [OCCUPIED_SEAT.id]: 60, [RESERVED_SEAT.id]: 10, [FREE_SEAT.id]: 60 };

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

function openDays(nowMs = NOW_MS, days = HISTORY_DAYS, hours = DEFAULT_HOURS) {
  const today = dateKeyOf(nowMs);
  return Array.from({ length: days }, (_, i) => days - 1 - i)
    .map((daysAgo) => ({ daysAgo, window: openWindow(hours, addDays(today, -daysAgo)) }))
    .filter((d) => d.window)
    .map((d) => ({ ...d, weekday: weekdayOf(d.window.openMs) }));
}

export function sessionHistory({ nowMs = NOW_MS, days = HISTORY_DAYS, hours = DEFAULT_HOURS, seed = 20261103, includeToday = true } = {}) {
  const rng = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const list = [];
  for (const { daysAgo, window, weekday } of openDays(nowMs, days, hours)) {
    if (daysAgo === 0 && !includeToday) continue;
    const dayBusyness = rng() < 0.08 ? 0.15 : Math.min(1.4, Math.max(0.35, 0.9 + normal() * 0.3));
    const peakShift = Math.round(normal() * 0.8);
    for (const [seatId, popularity] of SEAT_POPULARITY) {
      const seatToday = popularity * Math.min(1.3, Math.max(0.3, 1 + normal() * 0.3));
      if (rng() < 0.12) continue;
      const limit = daysAgo === 0 ? Math.min(window.closeMs, nowMs - (TODAY_CUTOFF_MIN[seatId] ?? 60) * MIN) : window.closeMs;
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
  list.push({ seatId: OCCUPIED_SEAT.id, startedAt: ago(41), endedAt: null, breakStartedAt: null, breakMinutes: 0, breaks: 0 });
  return withIds(list, "SES", 5);
}

export function reservationHistory({ nowMs = NOW_MS, days = HISTORY_DAYS, hours = DEFAULT_HOURS, seed = 777, includeToday = true } = {}) {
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
    for (const [seatId, popularity] of SEAT_POPULARITY) {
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
        const student = students[Math.floor(rng() * students.length)];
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
    seatId: RESERVED_SEAT.id, studentId: students[3].id, studentName: students[3].name, source: "kiosk",
    createdAt: iso(NOW_MS - 0.2 * hold * MIN), expiresAt: iso(NOW_MS + 0.8 * hold * MIN), durationMinutes: hold,
    status: "active", closedAt: null, closeReason: null,
  });
  return withIds(list, "RSV", 4);
}

const occupancySessions = generateSessions();
const reservations = generateReservations();

export function createInitialState() {
  return structuredClone({ operatingHours: DEFAULT_HOURS, sensors, reservations, occupancySessions, students });
}
