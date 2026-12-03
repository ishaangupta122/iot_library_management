
export const CONFIG = {
  admin: {
    sessionDays: 7,
  },

  reservation: {
    holdMinutes: 1,
    maxActivePerStudent: 1,
  },

  sessions: {
    graceMinutes: 2,
    minSessionMinutes: 2,
  },

  history: {
    loadDays: 30,
    studentTrendDays: 30,
    notificationDays: 7,
  },
};

export const LIBRARY_NAME = "Central Library";

export const FLOORS = [{ id: "FLR-1", name: "Ground Floor" }];

export const SEATS = [
  { id: "SEAT-001", number: "A", floorId: "FLR-1", sensor: "ir1" },
  { id: "SEAT-002", number: "B", floorId: "FLR-1", sensor: "ir2" },
  { id: "SEAT-003", number: "C", floorId: "FLR-1", sensor: "ir3" },
];

export const DEFAULT_HOURS = [
  { day: 0, label: "Sunday", open: "10:00", close: "18:00", closed: false },
  { day: 1, label: "Monday", open: "08:00", close: "22:00", closed: false },
  { day: 2, label: "Tuesday", open: "08:00", close: "22:00", closed: false },
  { day: 3, label: "Wednesday", open: "08:00", close: "22:00", closed: false },
  { day: 4, label: "Thursday", open: "08:00", close: "22:00", closed: false },
  { day: 5, label: "Friday", open: "08:00", close: "22:00", closed: false },
  { day: 6, label: "Saturday", open: "09:00", close: "20:00", closed: false },
];
