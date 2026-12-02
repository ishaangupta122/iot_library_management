// Everything a library would change lives here.

export const CONFIG = {
  // Admin login
  admin: {
    sessionDays: 7, // days before sign-in is required again
  },

  // Kiosk
  reservation: {
    holdMinutes: 1, // hold length
    maxActivePerStudent: 1, // holds per student
  },

  // Recorder
  sessions: {
    graceMinutes: 2, // gap still counted as one session
    minSessionMinutes: 2, // shorter sessions are ignored
  },

  // History windows
  history: {
    loadDays: 30, // days the dashboards load (older records stay in DynamoDB)
    studentTrendDays: 30, // student "best time to visit"
    notificationDays: 7, // admin notifications
  },
};

export const LIBRARY_NAME = "Central Library";

export const FLOORS = [{ id: "FLR-1", name: "Ground Floor" }];

// `sensor` is the key the ESP32 writes in Realtime Database (sensors/ir1 ...).
// A seat without a sensor, or under maintenance, is shown as unavailable.
export const SEATS = [
  { id: "SEAT-001", number: "A", floorId: "FLR-1", sensor: "ir1" },
  { id: "SEAT-002", number: "B", floorId: "FLR-1", sensor: "ir2" },
  { id: "SEAT-003", number: "C", floorId: "FLR-1", sensor: "ir3" },
  { id: "SEAT-004", number: "D", floorId: "FLR-1", sensor: null, maintenance: true },
];

// Used until an admin saves opening hours in Settings. day: 0 = Sunday.
export const DEFAULT_HOURS = [
  { day: 0, label: "Sunday", open: "10:00", close: "18:00", closed: false },
  { day: 1, label: "Monday", open: "08:00", close: "22:00", closed: false },
  { day: 2, label: "Tuesday", open: "08:00", close: "22:00", closed: false },
  { day: 3, label: "Wednesday", open: "08:00", close: "22:00", closed: false },
  { day: 4, label: "Thursday", open: "08:00", close: "22:00", closed: false },
  { day: 5, label: "Friday", open: "08:00", close: "22:00", closed: false },
  { day: 6, label: "Saturday", open: "09:00", close: "20:00", closed: false },
];
