import { SEATS } from "../config.js";

export const SENSOR_VALUE = { FREE: 0, OCCUPIED: 1, BREAK: 2 };

export const SENSORS = SEATS.filter((s) => s.sensor).map((s) => ({ key: s.sensor, seatId: s.id }));
export const sensorForSeat = (seatId) => SENSORS.find((s) => s.seatId === seatId) ?? null;

export function parseSensorValue(raw) {
  const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return value === 0 || value === 1 || value === 2 ? value : null;
}

export function readSensors(node) {
  const out = {};
  for (const { key } of SENSORS) {
    const value = parseSensorValue(node?.[key]);
    if (value !== null) out[key] = value;
  }
  return out;
}

export const SEAT_STATUS = { AVAILABLE: "available", RESERVED: "reserved", OCCUPIED: "occupied", UNAVAILABLE: "unavailable", CLOSED: "closed" };

export function reservationStatus(reservation, now) {
  const toMs = (v) => (typeof v === "number" ? v : Date.parse(v));
  return reservation.status === "active" && toMs(reservation.expiresAt) <= toMs(now) ? "expired" : reservation.status;
}

const SENSOR_STATE = {
  none: { state: "none", label: "No sensor" },
  offline: { state: "offline", label: "No data from sensor" },
  ok: { state: "ok", label: "Reporting" },
};

export function seatStatus(seat, value, reservations, now) {
  const sensorState = !seat.sensor ? SENSOR_STATE.none : value == null ? SENSOR_STATE.offline : SENSOR_STATE.ok;
  const reservation = reservations.find((r) => r.seatId === seat.id && reservationStatus(r, now) === "active") ?? null;
  const result = (status, reason) => ({ status, reason, sensorState, reservation });

  if (sensorState.state !== "ok") return result(SEAT_STATUS.UNAVAILABLE, sensorState.label);
  if (value === SENSOR_VALUE.OCCUPIED) return result(SEAT_STATUS.OCCUPIED, "Someone is seated");
  if (value === SENSOR_VALUE.BREAK) return result(SEAT_STATUS.RESERVED, "On a break, seat held");
  if (reservation) return result(SEAT_STATUS.RESERVED, "Empty, held by a kiosk reservation");
  return result(SEAT_STATUS.AVAILABLE, "Empty and free to use");
}

export function countByStatus(seatViews) {
  const counts = { available: 0, reserved: 0, occupied: 0, unavailable: 0, closed: 0 };
  for (const seat of seatViews) counts[seat.status] += 1;
  const reporting = seatViews.filter((s) => s.status !== SEAT_STATUS.CLOSED && s.sensorState.state === "ok").length;
  return {
    ...counts,
    total: seatViews.length,
    reporting,
    occupancyRate: reporting > 0 ? Math.round((counts.occupied / reporting) * 100) : null,
  };
}
