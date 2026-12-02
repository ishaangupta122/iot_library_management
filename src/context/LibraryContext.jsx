"use client";

// All library data for every page: seats, reservations, sessions and opening hours.
// Live mode: seat sensors from Firebase Realtime Database (instant), everything else
// polled from DynamoDB through /api/feed/*. Demo mode (no Firebase keys): generated data.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { CONFIG, DEFAULT_HOURS, FLOORS, LIBRARY_NAME, SEATS } from "@/config";
import { Toasts } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { createDemoState, MOCK_NOW, students as demoStudents } from "@/lib/demo";
import { getFirebaseAuth, getRtdb, useLiveData } from "@/lib/firebase";
import { countByStatus, readSensors, reservationStatus, SEAT_STATUS, seatStatus } from "@/lib/seats";
import { libraryStatus, MIN, normalizeHours, normalizeRoll } from "@/lib/utils";

const LibraryContext = createContext(null);
const POLL_MS = { live: 5_000, sessions: 60_000, reservations: 10_000 };
const newestFirst = (a, b) => b.createdAt.localeCompare(a.createdAt);
const ok = (extra) => ({ ok: true, ...extra });
const fail = (error) => ({ ok: false, error });

/** Bearer header for admin-only API calls. */
export const adminHeaders = async () => ({ authorization: `Bearer ${await getFirebaseAuth().currentUser.getIdToken()}` });

async function getJson(url, headers) {
  const res = await fetch(url, { headers, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body;
}

/** Call load() now and every `ms` while the tab is visible; pass its result to onData. */
function poll(load, onData, ms, onError) {
  let stopped = false;
  const tick = async () => {
    if (document.hidden) return;
    try {
      const data = await load();
      if (!stopped && data) onData(data);
    } catch (error) {
      if (!stopped) onError(error);
    }
  };
  tick();
  const id = setInterval(tick, ms);
  const onVisible = () => !document.hidden && tick();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    stopped = true;
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Live data. `null` fields are still loading. Reservations (with student names) load for admins only. */
function useLiveFeed(enabled, isAdmin) {
  const [state, setState] = useState({ config: null, sensors: null, holds: null, sessions: null });
  const [reservations, setReservations] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const rtdb = getRtdb();
    const set = (patch) => {
      setError(null);
      setState((s) => ({ ...s, ...patch }));
    };
    const needsHistory = !window.location.pathname.startsWith("/kiosk");
    const stops = [
      rtdb ? onValue(ref(rtdb, "sensors"), (snap) => set({ sensors: readSensors(snap.val()) }), setError) : (setError(new Error("NEXT_PUBLIC_FIREBASE_DATABASE_URL is not set.")), () => {}),
      poll(() => getJson("/api/feed/live"), ({ holds, config }) => set({ holds, config }), POLL_MS.live, setError),
      needsHistory ? poll(() => getJson("/api/feed/sessions"), ({ sessions }) => set({ sessions }), POLL_MS.sessions, setError) : (set({ sessions: [] }), () => {}),
    ];
    return () => stops.forEach((stop) => stop());
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !isAdmin) return undefined;
    const load = async () => (getFirebaseAuth()?.currentUser ? getJson("/api/feed/reservations", await adminHeaders()) : null);
    return poll(load, (body) => setReservations(body.reservations), POLL_MS.reservations, setError);
  }, [enabled, isAdmin]);

  const ready = enabled && Object.values(state).every((v) => v !== null) && (!isAdmin || reservations !== null);
  return { ...state, reservations, ready, error };
}

/** Browser online/offline. */
function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export function LibraryProvider({ children }) {
  const { user } = useAuth();
  const live = useLiveFeed(useLiveData, Boolean(user));
  const [demo, setDemo] = useState(() => (useLiveData ? null : createDemoState()));
  const [toasts, setToasts] = useState([]);
  const online = useOnline();
  // Hours just saved by this admin, shown until the next poll returns them from the server.
  const [savedHours, setSavedHours] = useState(null);
  const serverHours = live.config?.operatingHours;
  useEffect(() => {
    if (savedHours && JSON.stringify(serverHours) === JSON.stringify(savedHours)) setSavedHours(null);
  }, [serverHours, savedHours]);

  // The clock: real time when live, a fixed demo morning otherwise. Ticks every second on the kiosk/student pages.
  const [clockRunning, setClockRunning] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.parse(MOCK_NOW));
  useEffect(() => {
    const startedAt = Date.now();
    const tick = () => setNowMs(useLiveData ? Date.now() : Date.parse(MOCK_NOW) + (Date.now() - startedAt));
    tick();
    const id = setInterval(tick, clockRunning ? 1000 : 15_000);
    return () => clearInterval(id);
  }, [clockRunning]);
  const now = new Date(nowMs).toISOString();

  // Demo mode shows a short loading state too, so the skeletons can be seen.
  const [demoLoaded, setDemoLoaded] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemoLoaded(true), 600);
    return () => clearTimeout(t);
  }, []);
  const feedStatus = !online ? "offline" : useLiveData ? (live.error ? "error" : live.ready ? "ready" : "loading") : demoLoaded ? "ready" : "loading";
  const retryFeed = useCallback(() => window.location.reload(), []);

  const notify = useCallback((message, tone = "success") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((list) => [...list, { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4000);
  }, []);
  const dismissToast = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const data = useMemo(() => {
    if (!useLiveData) return demo;
    const hours = savedHours ?? serverHours;
    return {
      operatingHours: Array.isArray(hours) && hours.length === 7 ? hours : DEFAULT_HOURS,
      sensors: live.sensors ?? {},
      // Admins get full reservations; everyone else only the anonymous seat holds.
      reservations: live.reservations ?? live.holds ?? [],
      sessions: live.sessions ?? [],
    };
  }, [demo, savedHours, serverHours, live.sensors, live.holds, live.reservations, live.sessions]);

  const derived = useMemo(() => {
    const floorById = new Map(FLOORS.map((f) => [f.id, f]));
    const hours = libraryStatus(data.operatingHours, nowMs);
    const liveViews = SEATS.map((seat) => ({
      ...seat,
      floor: floorById.get(seat.floorId),
      ...seatStatus(seat, seat.sensor ? data.sensors[seat.sensor] ?? null : null, data.reservations, now),
    }));
    // After hours every seat shows as closed, for staff too (admins still see the sensor state in the seat details).
    const closed = (s) => ({ ...s, status: SEAT_STATUS.CLOSED, reason: "Library closed", reservation: null });
    const seatViews = hours.open ? liveViews : liveViews.map(closed);
    const seatById = new Map(seatViews.map((s) => [s.id, s]));
    const toReservationView = (r) => ({ ...r, status: reservationStatus(r, now), seat: seatById.get(r.seatId) ?? null });
    const reservationViews = data.reservations.map(toReservationView).sort(newestFirst);
    // Students and the kiosk don't see seats whose sensor isn't reporting.
    const publicSeatViews = seatViews.filter((_, i) => liveViews[i].status !== SEAT_STATUS.UNAVAILABLE);
    return {
      seatViews,
      seatById,
      toReservationView,
      reservationViews,
      seatCounts: countByStatus(seatViews),
      publicSeatViews,
      publicSeatCounts: countByStatus(publicSeatViews),
      monitoredSeats: seatViews.filter((s) => s.sensor),
      libraryOpen: hours.open,
      libraryHoursText: hours.text,
    };
  }, [data, now, nowMs]);

  // When a reserved seat becomes occupied, mark the reservation checked in (the recorder does this too).
  const checkedIn = useRef(new Set());
  useEffect(() => {
    if (!useLiveData) return;
    for (const seat of derived.seatViews) {
      const held = seat.reservation;
      if (seat.status !== SEAT_STATUS.OCCUPIED || !held || checkedIn.current.has(held.id)) continue;
      checkedIn.current.add(held.id);
      fetch("/api/checkin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seatId: seat.id }) }).catch(() => checkedIn.current.delete(held.id));
    }
  }, [derived.seatViews]);

  const reserveWithCard = useCallback(
    async (seatId, scanned) => {
      if (useLiveData) {
        try {
          const res = await fetch("/api/reserve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seatId, roll: scanned }), signal: AbortSignal.timeout(20_000) });
          const body = await res.json().catch(() => ({}));
          if (res.ok) return ok({ reservation: body.reservation });
          return fail(body.error ?? "The library system had a problem. Please try again or ask the library desk.");
        } catch (error) {
          if (error?.name === "TimeoutError") return fail("The library system is taking too long to respond. Please try again or ask the library desk.");
          return fail("Can't reach the library system. Please try again.");
        }
      }
      // Demo mode: the same checks as /api/reserve, against the demo data.
      if (!derived.libraryOpen) return fail(`The library is closed. ${derived.libraryHoursText.replace(/^Closed · o/, "O")}.`);
      const seat = derived.seatById.get(seatId);
      const student = demoStudents.find((s) => s.id === normalizeRoll(scanned));
      if (!student) return fail(`We don't recognise this card (${String(scanned).trim() || "nothing scanned"}). Please try again or ask the library desk.`);
      if (!seat || seat.status !== SEAT_STATUS.AVAILABLE) return fail("This seat is no longer available. Please choose another.");
      const mine = data.reservations.filter((r) => r.studentId === student.id && reservationStatus(r, now) === "active");
      if (mine.length >= CONFIG.reservation.maxActivePerStudent) return fail("You already hold a seat. Only one seat can be reserved at a time.");
      const durationMinutes = CONFIG.reservation.holdMinutes;
      const reservation = {
        id: `RSV-${Date.now()}`, seatId, studentId: student.id, studentName: student.name, source: "kiosk",
        createdAt: now, expiresAt: new Date(nowMs + durationMinutes * MIN).toISOString(), durationMinutes,
        status: "active", closedAt: null, closeReason: null,
      };
      setDemo((d) => ({ ...d, reservations: [...d.reservations, reservation] }));
      return ok({ reservation });
    },
    [derived, data.reservations, now, nowMs],
  );

  const updateOperatingHours = useCallback(async (hours) => {
    if (!useLiveData) {
      setDemo((d) => ({ ...d, operatingHours: hours }));
      return ok();
    }
    try {
      const res = await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json", ...(await adminHeaders()) }, body: JSON.stringify({ operatingHours: hours }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return fail(body.error ?? "Couldn't save the opening hours.");
      setSavedHours(normalizeHours(hours));
      return ok();
    } catch {
      return fail("Can't reach the server. Please try again.");
    }
  }, []);

  const value = {
    isLive: useLiveData,
    feedStatus,
    retryFeed,
    now,
    nowMs,
    libraryName: LIBRARY_NAME,
    floors: FLOORS,
    operatingHours: data.operatingHours,
    sessions: data.sessions,
    ...derived,
    setClockRunning,
    reserveWithCard,
    updateOperatingHours,
    notify,
  };

  return (
    <LibraryContext.Provider value={value}>
      {children}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside <LibraryProvider>");
  return ctx;
}

// Records older than the live window, per period, kept for a few minutes so switching periods doesn't reload them.
const olderCache = new Map();
const OLDER_CACHE_MS = 10 * 60_000;
const cachedOlder = (key) => {
  const hit = olderCache.get(key);
  return hit && Date.now() - hit.at < OLDER_CACHE_MS ? hit : null;
};
const mergeById = (older, recent) => [...new Map([...older, ...recent].map((x) => [x.id, x])).values()];

/**
 * Sessions and reservation views for the last `days` days (Infinity = all time), for admin pages.
 * Up to the live window (30 days) this is the live data. Beyond it, older records are loaded once
 * from /api/feed/history and merged with the live data, so today's numbers stay current.
 */
export function useHistory(days) {
  const { isLive, sessions, reservationViews, toReservationView } = useLibrary();
  const needsOlder = isLive && days > CONFIG.history.loadDays;
  const key = Number.isFinite(days) ? String(days) : "all";
  const [older, setOlder] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!needsOlder) return undefined;
    let stopped = false;
    const hit = cachedOlder(key);
    setError(null);
    setOlder(hit);
    if (!hit) {
      (async () => {
        try {
          const body = await getJson(`/api/feed/history?days=${key}`, await adminHeaders());
          const entry = { key, at: Date.now(), sessions: body.sessions, reservations: body.reservations };
          olderCache.set(key, entry);
          if (!stopped) setOlder(entry);
        } catch (e) {
          if (!stopped) setError(e);
        }
      })();
    }
    return () => {
      stopped = true;
    };
  }, [needsOlder, key, attempt]);

  return useMemo(() => {
    const current = older?.key === key ? older : null;
    if (!needsOlder) return { sessions, reservations: reservationViews, loading: false, error: null };
    if (!current) return { sessions: [], reservations: [], loading: !error, error, retry: () => setAttempt((n) => n + 1) };
    return {
      sessions: mergeById(current.sessions, sessions),
      reservations: mergeById(current.reservations.map(toReservationView), reservationViews).sort(newestFirst),
      loading: false,
      error: null,
    };
  }, [needsOlder, key, older, error, sessions, reservationViews, toReservationView]);
}
