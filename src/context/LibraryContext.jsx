"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { onValue, ref } from "firebase/database";
import { adminFetch, getDb, getRtdb, useLiveData } from "@/lib/firebase";
import { countByStatus, deriveSeatStatus, getReservationStatus, readSensors, RESERVATION_STATUS, SEAT_STATUS } from "@/lib/seats";
import { CONFIG, FLOORS, LIBRARY_NAME, SEATS } from "@/config";
import { createInitialState, MOCK_NOW } from "@/lib/demo";
import { useAuth } from "@/context/AuthContext";
import { addHoursChange, dateKeyOf, libraryStatus, MIN, normalizeRoll, savedHistory, savedHours } from "@/lib/utils";
import { Toasts } from "@/components/ui";

const HISTORY_DAYS = CONFIG.history.days;
const docsOf = (snapshot) => snapshot.docs.map((d) => d.data());

function useLiveFeed(enabled, isAdmin) {
  const [state, setState] = useState({ config: null, sensors: null, holds: null, sessions: null });
  const [reservations, setReservations] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const db = getDb();
    const rtdb = getRtdb();
    const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
    const needsHistory = !window.location.pathname.startsWith("/kiosk");
    const fail = (e) => setError(e);
    const set = (key) => (value) => {
      setError(null);
      setState((s) => ({ ...s, [key]: value }));
    };
    const stops = [
      onSnapshot(doc(db, "config/settings"), (snap) => set("config")(snap.data() ?? {}), fail),
      rtdb
        ? onValue(ref(rtdb, "sensors"), (snap) => set("sensors")(readSensors(snap.val())), fail)
        : (fail(new Error("NEXT_PUBLIC_FIREBASE_DATABASE_URL is not set.")), () => {}),
      onSnapshot(collection(db, "holds"), (snap) => set("holds")(docsOf(snap)), fail),
      needsHistory
        ? onSnapshot(query(collection(db, "sessions"), where("startedAt", ">=", since)), (snap) => set("sessions")(docsOf(snap)), fail)
        : (set("sessions")([]), () => {}),
    ];
    return () => stops.forEach((stop) => stop());
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !isAdmin) return undefined;
    let stop = () => {};
    let stopped = false;
    (async () => {
      try {
        await adminFetch("/api/admin/session");
        if (stopped) return;
        const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
        stop = onSnapshot(query(collection(getDb(), "reservations"), where("createdAt", ">=", since)), (snap) => setReservations(docsOf(snap)), (e) => setError(e));
      } catch (e) {
        if (!stopped) setError(e);
      }
    })();
    return () => {
      stopped = true;
      stop();
    };
  }, [enabled, isAdmin]);

  const ready = enabled && Object.values(state).every((v) => v !== null) && (!isAdmin || reservations !== null);
  return { ...state, reservations, ready, error };
}

const LibraryContext = createContext(null);
const newestFirst = (a, b) => b.createdAt.localeCompare(a.createdAt);

const DEMO_LOAD_MS = 600;
const ok = (extra) => ({ ok: true, ...extra });
const fail = (error) => ({ ok: false, error });

export function LibraryProvider({ children }) {
  const [mock, setMock] = useState(createInitialState);
  const { user } = useAuth();
  const live = useLiveFeed(useLiveData, Boolean(user));
  const [toasts, setToasts] = useState([]);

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

  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  const [demoLoaded, setDemoLoaded] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemoLoaded(true), DEMO_LOAD_MS);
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
    if (!useLiveData) return { ...mock, hoursHistory: mock.hoursHistory ?? [{ from: "", hours: mock.operatingHours }] };
    const operatingHours = savedHours(live.config?.operatingHours) ?? mock.operatingHours;
    const history = savedHistory(live.config?.hoursHistory);
    const holds = (live.holds ?? []).map((h) => ({ ...h, studentId: "", studentName: "", source: "kiosk", closedAt: null, closeReason: null }));
    return {
      operatingHours,
      hoursHistory: history.length ? history : [{ from: "", hours: operatingHours }],
      sensors: live.sensors ?? {},
      reservations: live.reservations ?? holds,
      occupancySessions: live.sessions ?? [],
      students: [],
    };
  }, [mock, live.config, live.sensors, live.holds, live.reservations, live.sessions]);

  const { sensors, reservations, occupancySessions } = data;

  const derived = useMemo(() => {
    const floorById = new Map(FLOORS.map((f) => [f.id, f]));
    const hours = libraryStatus(data.operatingHours, nowMs);
    const liveViews = SEATS.map((seat) => ({
      ...seat,
      floor: floorById.get(seat.floorId),
      ...deriveSeatStatus({ seat, value: sensors[seat.sensor], reservations, now }),
    }));
    const closed = (s) => ({ ...s, status: SEAT_STATUS.CLOSED, reason: "Library closed", reservation: null });
    const seatViews = hours.open ? liveViews : liveViews.map(closed);
    const seatById = new Map(seatViews.map((s) => [s.id, s]));
    const toReservationView = (r) => ({ ...r, status: getReservationStatus(r, now), seat: seatById.get(r.seatId) ?? null });
    const reservationViews = reservations.map(toReservationView).sort(newestFirst);
    return { seatViews, seatById, reservationViews, seatCounts: countByStatus(seatViews), libraryOpen: hours.open, libraryHoursText: hours.text };
  }, [sensors, reservations, now, nowMs, data.operatingHours]);

  const checkedIn = useRef(new Set());
  useEffect(() => {
    if (!useLiveData) return;
    for (const seat of derived.seatViews) {
      const held = seat.reservation;
      if (seat.status !== SEAT_STATUS.OCCUPIED || !held || checkedIn.current.has(held.id)) continue;
      checkedIn.current.add(held.id);
      fetch("/api/checkin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seatId: seat.id }) })
        .catch(() => checkedIn.current.delete(held.id));
    }
  }, [derived.seatViews]);

  const reserveWithCard = useCallback(
    async (seatId, scanned) => {
      if (useLiveData) {
        try {
          const res = await fetch("/api/reserve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seatId, roll: scanned }), signal: AbortSignal.timeout(20_000) });
          const body = await res.json().catch(() => ({}));
          if (res.ok) return ok({ reservation: body.reservation });
          console.error("Reservation failed", res.status, body);
          return fail(body.error ?? "The library system had a problem. Please try again or ask the library desk.");
        } catch (error) {
          if (error?.name === "TimeoutError") return fail("The library system is taking too long to respond. Please try again or ask the library desk.");
          return fail("Can't reach the library system. Please try again.");
        }
      }
      if (!derived.libraryOpen) return fail(`The library is closed. ${derived.libraryHoursText.replace(/^Closed · o/, "O")}.`);
      const seat = derived.seatById.get(seatId);
      const student = data.students.find((s) => normalizeRoll(s.id) === normalizeRoll(scanned));
      if (!student) return fail(`We don't recognise this card (${String(scanned).trim() || "nothing scanned"}). Please try again or ask the library desk.`);
      if (!seat || seat.status !== SEAT_STATUS.AVAILABLE) return fail("This seat is no longer available. Please choose another.");
      const mine = reservations.filter((r) => r.studentId === student.id && getReservationStatus(r, now) === RESERVATION_STATUS.ACTIVE);
      if (mine.length) return fail("You already hold a seat. Only one seat can be reserved at a time.");
      const holdMinutes = CONFIG.reservation.holdMinutes;
      const reservation = {
        id: `RSV-${Date.now()}`, seatId, studentId: student.id, studentName: student.name, source: "kiosk",
        createdAt: now, expiresAt: new Date(nowMs + holdMinutes * MIN).toISOString(), durationMinutes: holdMinutes,
        status: RESERVATION_STATUS.ACTIVE, closedAt: null, closeReason: null,
      };
      setMock((d) => ({ ...d, reservations: [...d.reservations, reservation] }));
      return ok({ reservation: { id: reservation.id, seatId, studentName: student.name, durationMinutes: holdMinutes, expiresAt: reservation.expiresAt } });
    },
    [derived.seatById, derived.libraryOpen, derived.libraryHoursText, data.students, reservations, now, nowMs],
  );

  const updateOperatingHours = useCallback(async (hours) => {
    if (!useLiveData) {
      setMock((d) => ({ ...d, operatingHours: hours, hoursHistory: addHoursChange(d.hoursHistory ?? [{ from: "", hours: d.operatingHours }], hours, dateKeyOf(Date.now()), CONFIG.history.days) }));
      return ok();
    }
    try {
      await adminFetch("/api/settings", { operatingHours: hours });
      return ok();
    } catch (error) {
      return fail(error.message);
    }
  }, []);

  const value = {
    isLive: useLiveData,
    feedStatus,
    retryFeed,
    now,
    nowMs,
    libraryName: LIBRARY_NAME,
    operatingHours: data.operatingHours,
    hoursHistory: data.hoursHistory,
    floors: FLOORS,
    occupancySessions,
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
