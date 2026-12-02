// Small helpers, dates in library time (IST), and opening hours.

export const cn = (...classes) => classes.flat().filter(Boolean).join(" ");

export const normalizeRoll = (value) => String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Long random ids (DynamoDB) are shown as their first 8 characters. */
export const shortId = (id) => (id && id.length > 12 ? id.slice(0, 8).toUpperCase() : id ?? "—");

export const initialsOf = (name) => name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

export function compareValues(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

// ---------- Time ----------

export const LIBRARY_TIMEZONE = "Asia/Kolkata";
const OFFSET_MS = 330 * 60_000;
export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const formatter = (options) => new Intl.DateTimeFormat("en-US", { timeZone: LIBRARY_TIMEZONE, ...options });
const timeFmt = formatter({ hour: "numeric", minute: "2-digit", hour12: true });
const dateFmt = formatter({ month: "short", day: "numeric", year: "numeric" });
const shortDateFmt = formatter({ month: "short", day: "numeric" });
const dateTimeFmt = formatter({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

export const formatTime = (value) => (value ? timeFmt.format(new Date(value)) : "—");
export const formatDate = (value) => (value ? dateFmt.format(new Date(value)) : "—");
export const formatDateTime = (value) => (value ? dateTimeFmt.format(new Date(value)) : "—");
export const formatDateKey = (key) => shortDateFmt.format(new Date(`${key}T12:00:00.000Z`));
export const formatHourLabel = (hour) => `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? "am" : "pm"}`;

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
    const ahead = -diff;
    if (ahead < 60) return `in ${ahead}s`;
    return ahead < 3600 ? `in ${Math.round(ahead / 60)} min` : `in ${Math.round(ahead / 3600)} h`;
  }
  if (diff < 10) return "Just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  const days = Math.round(diff / 86400);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

// A "date key" is a library-local date, "2026-11-03".
export const dateKeyOf = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
export const weekdayOf = (ms) => new Date(ms + OFFSET_MS).getUTCDay();
export const hourOfDay = (ms) => new Date(ms + OFFSET_MS).getUTCHours();
export const dayStartMs = (key) => Date.parse(`${key}T00:00:00.000Z`) - OFFSET_MS;
export const addDays = (key, days) => new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (startKey, endKey) => Math.round((Date.parse(`${endKey}T00:00:00.000Z`) - Date.parse(`${startKey}T00:00:00.000Z`)) / DAY);
/** Start of the library hour containing `ms`. */
export const hourStartMs = (ms) => Math.floor((ms + OFFSET_MS) / HOUR) * HOUR - OFFSET_MS;

// ---------- Opening hours ----------
// operatingHours: [{ day: 0-6, label, open: "08:00", close: "22:00" | "24:00", closed }]

export const ALL_DAY = { open: "00:00", close: "24:00" };
export const DEFAULT_DAY = { open: "08:00", close: "22:00" };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const is24h = (h) => !h.closed && h.open === ALL_DAY.open && h.close === ALL_DAY.close;

/** The open interval { openMs, closeMs } on a date, or null if closed that day. */
export function openWindow(operatingHours, key) {
  const h = operatingHours.find((x) => x.day === weekdayOf(dayStartMs(key) + 12 * HOUR));
  if (!h || h.closed) return null;
  const start = dayStartMs(key);
  return { openMs: start + toMin(h.open) * MIN, closeMs: start + toMin(h.close) * MIN };
}

/** Minutes of [a, b) that fall inside the window. */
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

export const normalizeHours = (hours) =>
  [...hours]
    .sort((a, b) => a.day - b.day)
    .map((h) => ({ day: h.day, label: WEEKDAY_LONG[h.day], open: h.open, close: h.close, closed: h.closed === true }));

export const clock = (hhmm) => {
  if (hhmm === "24:00") return "midnight";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};

export const hoursText = (h) => (!h || h.closed ? "Closed" : is24h(h) ? "Open 24 hours" : `${clock(h.open)} – ${clock(h.close)}`);

/** { open, text } e.g. { open: true, text: "Open now · closes 10 PM" }. */
export function libraryStatus(operatingHours, nowMs) {
  const today = dateKeyOf(nowMs);
  const w = openWindow(operatingHours, today);
  const todayHours = operatingHours.find((x) => x.day === weekdayOf(nowMs));
  if (w && nowMs >= w.openMs && nowMs < w.closeMs) {
    return { open: true, text: is24h(todayHours) ? "Open 24 hours today" : `Open now · closes ${clock(todayHours.close)}` };
  }
  for (let i = 0; i <= 7; i++) {
    const next = openWindow(operatingHours, addDays(today, i));
    if (next && next.openMs > nowMs) {
      const h = operatingHours.find((x) => x.day === weekdayOf(next.openMs));
      const when = i === 0 ? "" : i === 1 ? " tomorrow" : ` ${WEEKDAY_LONG[h.day]}`;
      return { open: false, text: `Closed · opens ${clock(h.open)}${when}` };
    }
  }
  return { open: false, text: "Closed" };
}
