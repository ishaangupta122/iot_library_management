export const cn = (...classes) => classes.flat().filter(Boolean).join(" ");

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;
const OFFSET_MS = 330 * MIN;

const formatter = (options) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", ...options });
const timeFmt = formatter({ hour: "numeric", minute: "2-digit", hour12: true });
const dateFmt = formatter({ month: "short", day: "numeric", year: "numeric" });
const shortDateFmt = formatter({ month: "short", day: "numeric" });
const dateTimeFmt = formatter({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

export const formatTime = (value) => (value ? timeFmt.format(new Date(value)) : "—");
export const formatDate = (value) => (value ? dateFmt.format(new Date(value)) : "—");
export const formatDateTime = (value) => (value ? dateTimeFmt.format(new Date(value)) : "—");

export function formatDuration(minutes) {
  if (minutes == null || Number.isNaN(minutes)) return "—";
  if (minutes < 1) return "<1m";
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function relativeTime(value, now) {
  if (!value) return "Never";
  const diff = Math.round((Date.parse(now) - Date.parse(value)) / 1000);
  if (diff < 0) {
    const ahead = Math.abs(diff);
    if (ahead < 60) return `in ${ahead}s`;
    if (ahead < 3600) return `in ${Math.round(ahead / 60)} min`;
    return `in ${Math.round(ahead / 3600)} h`;
  }
  if (diff < 10) return "Just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  const days = Math.round(diff / 86400);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const dateKeyOf = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
export const weekdayOf = (ms) => (new Date(ms + OFFSET_MS).getUTCDay() + 6) % 7;
export const hourOfDay = (ms) => new Date(ms + OFFSET_MS).getUTCHours();
export const hourStartMs = (ms) => Math.floor((ms + OFFSET_MS) / HOUR) * HOUR - OFFSET_MS;
export const dayStartMs = (key) => Date.parse(`${key}T00:00:00.000Z`) - OFFSET_MS;
export const addDays = (key, days) => new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (startKey, endKey) =>
  Math.round((Date.parse(`${endKey}T00:00:00.000Z`) - Date.parse(`${startKey}T00:00:00.000Z`)) / DAY);
export const formatDateKey = (key) => shortDateFmt.format(new Date(`${key}T12:00:00.000Z`));

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const formatHourLabel = (hour) => {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}${hour < 12 ? "am" : "pm"}`;
};

export function compareValues(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export const initialsOf = (name) =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export const normalizeRoll = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export const ALL_DAY = { open: "00:00", close: "24:00" };
export const DEFAULT_DAY = { open: "08:00", close: "22:00" };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const is24h = (h) => !h.closed && h.open === ALL_DAY.open && h.close === ALL_DAY.close;

export function openWindow(operatingHours, key) {
  const h = operatingHours.find((x) => x.day === weekdayOf(dayStartMs(key) + 12 * 3_600_000));
  if (!h || h.closed) return null;
  const start = dayStartMs(key);
  return { openMs: start + toMin(h.open) * MIN, closeMs: start + toMin(h.close) * MIN };
}

export const overlapMin = (a, b, w) => Math.max(0, Math.min(b, w.closeMs) - Math.max(a, w.openMs)) / MIN;

export function validateHours(hours) {
  if (!Array.isArray(hours) || hours.length !== 7) return { all: "Send all seven days." };
  const errors = {};
  const seen = new Set();
  for (const h of hours) {
    if (!h || !Number.isInteger(h.day) || h.day < 0 || h.day > 6 || seen.has(h.day)) return { all: "Each weekday must appear once." };
    seen.add(h.day);
    if (h.closed === true) continue;
    if (!TIME.test(h.open ?? "")) errors[h.day] = "Enter an opening time.";
    else if (!(TIME.test(h.close ?? "") || h.close === "24:00")) errors[h.day] = "Enter a closing time.";
    else if (toMin(h.close) <= toMin(h.open)) errors[h.day] = "Closing time must be after opening time.";
  }
  return Object.keys(errors).length ? errors : null;
}

export const savedHours = (hours) => {
  if (!Array.isArray(hours) || hours.length !== 7) return null;
  const byName = hours.map((h) => ({ ...h, day: WEEKDAY_LONG.includes(h.label) ? WEEKDAY_LONG.indexOf(h.label) : h.day }));
  return validateHours(byName) ? null : normalizeHours(byName);
};

export const normalizeHours = (hours) =>
  [...hours]
    .sort((a, b) => a.day - b.day)
    .map((h) => ({ day: h.day, label: WEEKDAY_LONG[h.day], open: h.open, close: h.close, closed: h.closed === true }));

export const clock = (hhmm) => {
  if (hhmm === "24:00") return "midnight";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};

export function libraryStatus(operatingHours, nowMs) {
  const today = dateKeyOf(nowMs);
  const w = openWindow(operatingHours, today);
  const todayHours = operatingHours.find((x) => x.day === weekdayOf(nowMs));
  if (w && nowMs >= w.openMs && nowMs < w.closeMs) {
    return { open: true, text: is24h(todayHours) ? "Open 24 hours today" : `Open now · closes ${clock(todayHours.close)}` };
  }
  for (let i = 0; i <= 7; i++) {
    const key = addDays(today, i);
    const next = openWindow(operatingHours, key);
    if (next && next.openMs > nowMs) {
      const h = operatingHours.find((x) => x.day === weekdayOf(next.openMs));
      const when = i === 0 ? "" : i === 1 ? " tomorrow" : ` ${WEEKDAY_LONG[h.day]}`;
      return { open: false, text: `Closed · opens ${clock(h.open)}${when}` };
    }
  }
  return { open: false, text: "Closed" };
}

export const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export const isAdminEmail = (email) => ADMIN_EMAILS.includes((email ?? "").toLowerCase());

export function hoursOn(history, key) {
  let hours = history[0].hours;
  for (const entry of history) if (entry.from <= key) hours = entry.hours;
  return hours;
}

export function addHoursChange(history, hours, today, keepDays) {
  const cutoff = addDays(today, -keepDays);
  const kept = history.filter((e) => e.from < today);
  const start = Math.max(0, kept.findLastIndex((e) => e.from <= cutoff));
  return [...kept.slice(start), { from: today, hours }];
}

export const savedHistory = (history) => (Array.isArray(history) ? history.map((e) => ({ from: String(e.from ?? ""), hours: savedHours(e.hours) })).filter((e) => e.hours) : []);
