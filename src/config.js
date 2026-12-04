export const CONFIG = {
  admin: {
    sessionDays: 7, // admins must sign in again after this many days
  },

  reservation: {
    holdMinutes: 1, // how long a kiosk reservation holds a seat
  },

  sessions: {
    graceMinutes: 2, // a seat left empty for less than this keeps the same session
    minSessionMinutes: 2, // shorter visits are not recorded
  },

  history: {
    days: 30, // data loaded for dashboards and student trends
    notificationDays: 7, // reservation activity shown in admin notifications
  },
};

export const LIBRARY_NAME = "Central Library";

export const FLOORS = [{ id: "FLR-1", name: "Ground Floor" }];

// sensor: the ESP32 key in Realtime Database (sensors/ir1 …)
export const SEATS = [
  { id: "SEAT-001", number: "A", floorId: "FLR-1", sensor: "ir1" },
  { id: "SEAT-002", number: "B", floorId: "FLR-1", sensor: "ir2" },
  { id: "SEAT-003", number: "C", floorId: "FLR-1", sensor: "ir3" },
];

// Used until hours are saved in Admin > Settings. day: 0 = Monday … 6 = Sunday
export const DEFAULT_HOURS = [
  { day: 0, label: "Monday", open: "08:00", close: "22:00", closed: false },
  { day: 1, label: "Tuesday", open: "08:00", close: "22:00", closed: false },
  { day: 2, label: "Wednesday", open: "08:00", close: "22:00", closed: false },
  { day: 3, label: "Thursday", open: "08:00", close: "22:00", closed: false },
  { day: 4, label: "Friday", open: "08:00", close: "22:00", closed: false },
  { day: 5, label: "Saturday", open: "09:00", close: "20:00", closed: false },
  { day: 6, label: "Sunday", open: "09:00", close: "20:00", closed: false },
];

// Admin sign-in for demo mode only.
export const DEMO_ADMIN = { name: "Admin", email: "admin@smartlib.demo", password: "admin123" };

// Students for demo mode only. Live students come from Admin > Settings > Students.
export const DEMO_STUDENTS = [
  { id: "1001", name: "Student 1" },
  { id: "1002", name: "Student 2" },
  { id: "1003", name: "Student 3" },
  { id: "1004", name: "Student 4" },
  { id: "1005", name: "Student 5" },
];
