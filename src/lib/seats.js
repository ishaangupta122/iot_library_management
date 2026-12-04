import { SEATS } from "../config.js";

export const SENSOR_VALUE = { FREE: 0, OCCUPIED: 1, BREAK: 2 };

export const sensorOf = (seatId) => SEATS.find((s) => s.id === seatId)?.sensor ?? null;

export function parseSensorValue(raw) {
  const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return value === 0 || value === 1 || value === 2 ? value : null;
}

export function readSensors(node) {
  const out = {};
  for (const { sensor } of SEATS) {
    const value = parseSensorValue(node?.[sensor]);
    if (sensor && value !== null) out[sensor] = value;
  }
  return out;
}

export const SEAT_STATUS = {
  AVAILABLE: "available",
  RESERVED: "reserved",
  OCCUPIED: "occupied",
  CLOSED: "closed",
};

export const RESERVATION_STATUS = {
  ACTIVE: "active",
  COMPLETED: "completed",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
};

const toMs = (value) => (typeof value === "number" ? value : Date.parse(value));

export function getReservationStatus(reservation, now) {
  if (reservation.status === RESERVATION_STATUS.ACTIVE && toMs(reservation.expiresAt) <= toMs(now)) return RESERVATION_STATUS.EXPIRED;
  return reservation.status;
}

function findActiveReservation(reservations, seatId, now) {
  return reservations.find((r) => r.seatId === seatId && getReservationStatus(r, now) === RESERVATION_STATUS.ACTIVE) ?? null;
}

export function deriveSeatStatus({ seat, value, reservations, now }) {
  const reservation = findActiveReservation(reservations, seat.id, now);
  const occupied = value === SENSOR_VALUE.OCCUPIED;
  const result = (status, reason) => ({ status, reason, occupied, reservation });

  if (occupied) return result(SEAT_STATUS.OCCUPIED, "Someone is seated");
  if (value === SENSOR_VALUE.BREAK) return result(SEAT_STATUS.RESERVED, "On a break, seat held");
  if (reservation) return result(SEAT_STATUS.RESERVED, "Empty, held by a kiosk reservation");
  return result(SEAT_STATUS.AVAILABLE, "Empty and free to use");
}

export function countByStatus(seatViews) {
  const counts = { available: 0, reserved: 0, occupied: 0, closed: 0 };
  for (const seat of seatViews) counts[seat.status] += 1;
  const total = seatViews.length;
  return { ...counts, total, occupancyRate: total > 0 ? Math.round((counts.occupied / total) * 100) : null };
}
