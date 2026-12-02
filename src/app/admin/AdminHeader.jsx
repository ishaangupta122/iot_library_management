"use client";

// Admin top bar: breadcrumb, live-feed state, library hours, search and reservation notifications.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Armchair, BarChart3, Bell, CalendarCheck, CalendarClock, CalendarX, FileText, LayoutDashboard, Menu, Radio, Search, Settings } from "lucide-react";
import { Popover } from "@/components/ui";
import { LibraryHours } from "@/components/hours";
import { useLibrary } from "@/context/LibraryContext";
import { CONFIG } from "@/config";
import { cn, relativeTime, shortId } from "@/lib/utils";
export const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/monitoring", label: "Live Monitoring", icon: Radio },
  { href: "/admin/reservations", label: "Reservations", icon: CalendarClock },
  { href: "/admin/analytics", label: "Usage Analytics", icon: BarChart3 },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminHeader({ onOpenMenu }) {
  const pathname = usePathname();
  const page = NAV_ITEMS.find((item) => item.href === pathname) ?? NAV_ITEMS[0];
  const { feedStatus } = useLibrary();
  const TAG = { loading: ["Loading", "bg-muted"], offline: ["Offline", "bg-brand-600"], error: ["Error", "bg-brand-600"] }[feedStatus];
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 text-ink sm:px-6 print:hidden">
      <button type="button" onClick={onOpenMenu} aria-label="Open navigation" className="rounded-lg border border-line-strong p-2.5 text-ink-soft hover:bg-cream-100 lg:hidden">
        <Menu size={18} aria-hidden="true" />
      </button>
      <nav aria-label="Breadcrumb" className="hidden min-w-0 text-sm md:block">
        <ol className="flex items-center gap-2 whitespace-nowrap">
          <li className="text-muted">Admin</li>
          <li aria-hidden="true" className="text-line-strong">/</li>
          <li aria-current="page" className="font-semibold text-ink">{page.label}</li>
        </ol>
      </nav>
      {TAG && (
        <span className="hidden items-center gap-2 rounded-full border border-line-strong bg-cream-100 px-3 py-1 text-xs font-medium text-ink-soft md:inline-flex">
          <span className={`h-2 w-2 rounded-full ${TAG[1]}`} aria-hidden="true" />{TAG[0]}
        </span>
      )}
      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-3">
        {feedStatus === "ready" && <LibraryHours variant="admin" />}
        <div className="min-w-0 flex-1 sm:max-w-[22rem] xl:max-w-[30rem]"><GlobalSearch /></div>
        <NotificationsMenu />
      </div>
    </header>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const { seatViews, reservationViews } = useLibrary();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const blurTimer = useRef(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const match = (...fields) => fields.some((f) => f?.toLowerCase().includes(q));
    return [
      ...NAV_ITEMS.filter((n) => match(n.label)).map((n) => ({ key: n.href, label: n.label, meta: "Page", href: n.href, icon: FileText })),
      ...seatViews.filter((s) => match(s.number, s.id, s.floor?.name)).map((s) => ({ key: s.id, label: `Seat ${s.number}`, meta: `${s.floor?.name} · ${s.status}`, href: "/admin/monitoring", icon: Armchair })),
      ...reservationViews.filter((r) => match(r.id, r.studentName, r.studentId)).slice(0, 4).map((r) => ({ key: r.id, label: shortId(r.id), meta: `${r.studentName} · ${r.seat ? `Seat ${r.seat.number}` : "Unknown seat"}`, href: reservationHref(r.id), icon: CalendarClock })),
    ].slice(0, 8);
  }, [query, seatViews, reservationViews]);

  const go = (href) => {
    setQuery("");
    setFocused(false);
    router.push(href);
  };

  return (
    <div className="group relative w-full" onFocus={() => { clearTimeout(blurTimer.current); setFocused(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setFocused(false), 120); }}>
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && results[0]) go(results[0].href); if (e.key === "Escape") setFocused(false); }}
        placeholder="Search seats and reservations…"
        aria-label="Global search"
        className="h-10 w-full rounded-lg border border-line-strong bg-cream-100 pr-3 pl-9 text-sm text-ink placeholder:text-muted"
      />
      {focused && query.trim() && (
        <ul className="reset-focus absolute top-full z-40 text-ink mt-2 w-full overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-pop">
          {results.length === 0 && <li className="px-4 py-3 text-sm text-muted">No matches for “{query}”.</li>}
          {results.map((r) => (
            <li key={r.key + r.meta}>
              <button type="button" onClick={() => go(r.href)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-cream-100">
                <r.icon size={16} aria-hidden="true" className="shrink-0 text-muted" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{r.label}</span>
                  <span className="block truncate text-xs text-muted capitalize">{r.meta}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Reservations page, searched for one reservation. */
const reservationHref = (id) => `/admin/reservations?q=${encodeURIComponent(shortId(id))}`;

const MAX_ITEMS = 30;
const WINDOW_DAYS = CONFIG.history.notificationDays;
const WINDOW_MS = WINDOW_DAYS * 86_400_000;

function reservationEvents(reservations, nowMs) {
  const events = [];
  const seat = (r) => (r.seat ? `Seat ${r.seat.number}` : "a seat");
  const who = (r) => r.studentName || "A student";
  for (const r of reservations) {
    events.push({ id: `${r.id}:new`, reservationId: r.id, kind: "new", at: r.createdAt, title: "New reservation", body: `${who(r)} reserved ${seat(r)} at the kiosk for ${r.durationMinutes} min.` });
    if (r.status === "completed") events.push({ id: `${r.id}:in`, reservationId: r.id, kind: "in", at: r.closedAt ?? r.createdAt, title: "Checked in", body: `${who(r)} arrived at ${seat(r)}.` });
    if (r.status === "expired") events.push({ id: `${r.id}:exp`, reservationId: r.id, kind: "exp", at: r.closedAt ?? r.expiresAt, title: "Reservation expired", body: `${who(r)} didn't arrive at ${seat(r)} within ${r.durationMinutes} min, so the hold ended.` });
  }
  return events
    .filter((e) => e.at && Date.parse(e.at) <= nowMs && nowMs - Date.parse(e.at) <= WINDOW_MS)
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, MAX_ITEMS);
}

const KIND_ICON = { new: CalendarClock, in: CalendarCheck, exp: CalendarX };

const READ_KEY = "smartlib:notifications:read";
const OLD_READ_KEY = "smartlib:notifications:lastReadAt";

/**
 * Which notifications this browser has read: everything up to `since`, plus the ids in `ids`.
 * Ids (not a time) for "Mark all as read", because reservations arrive up to 10 s after they happen
 * and would otherwise count as read without ever being seen. On the first visit everything already
 * there counts as read, so a new browser doesn't start with a week of old activity as unread.
 */
function useReadState(events) {
  const { feedStatus, nowMs } = useLibrary();
  const [read, setRead] = useState(null);

  useEffect(() => {
    if (read || feedStatus !== "ready") return; // wait for the real clock and data
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(READ_KEY));
      if (!saved) {
        const old = JSON.parse(localStorage.getItem(OLD_READ_KEY) ?? "null");
        saved = { since: typeof old === "string" && old ? old : new Date(nowMs).toISOString(), ids: [] };
        localStorage.removeItem(OLD_READ_KEY);
      }
    } catch {}
    setRead(saved && typeof saved.since === "string" && Array.isArray(saved.ids) ? saved : { since: new Date(nowMs).toISOString(), ids: [] });
  }, [read, feedStatus, nowMs]);

  const save = useCallback((next) => {
    setRead(next);
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const ids = useMemo(() => new Set(read?.ids), [read]);
  const isUnread = (e) => Boolean(read) && e.at > read.since && !ids.has(e.id);
  // Keep only ids still listed, so the stored list stays small.
  const markRead = (toMark) => read && save({ since: read.since, ids: [...new Set([...read.ids.filter((id) => events.some((e) => e.id === id)), ...toMark.map((e) => e.id)])] });
  return { isUnread, markRead };
}

function NotificationsMenu() {
  const { reservationViews, now, nowMs } = useLibrary();
  const sorted = useMemo(() => reservationEvents(reservationViews, nowMs), [reservationViews, nowMs]);
  const { isUnread, markRead } = useReadState(sorted);
  const unread = sorted.filter(isUnread).length;
  const markNotificationsRead = () => markRead(sorted);

  return (
    <Popover
      label="Notifications"
      width="w-96"
      trigger={({ toggle, props }) => (
        <button type="button" onClick={toggle} {...props} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-line-strong bg-cream-100 text-ink-soft hover:bg-cream-200">
          <Bell size={18} aria-hidden="true" />
          {unread > 0 && <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Reservation activity</p>
            <button type="button" onClick={markNotificationsRead} disabled={unread === 0} className="text-xs font-medium text-brand-700 hover:underline disabled:text-muted disabled:no-underline">
              Mark all as read
            </button>
          </div>
          {sorted.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">No reservations in the last {WINDOW_DAYS} days.</p>}
          <ul className="max-h-96 divide-y divide-line overflow-y-auto">
            {sorted.map((n) => {
              const Icon = KIND_ICON[n.kind];
              const unreadItem = isUnread(n);
              return (
                <li key={n.id}>
                  <Link href={reservationHref(n.reservationId)} onClick={() => { markRead([n]); close(); }} className={cn("flex gap-3 px-4 py-3 hover:bg-cream-50", unreadItem && "bg-brand-50/50")}>
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream-200 text-ink-soft">
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                        {n.title}
                        {unreadItem && <span className="h-2 w-2 rounded-full bg-brand-600" aria-label="Unread" />}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted">{n.body}</span>
                      <span className="mt-1 block text-[11px] text-muted">{relativeTime(n.at, now)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Popover>
  );
}
