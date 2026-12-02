import { AdminShell } from "./AdminShell";

export const metadata = { title: "Admin Dashboard · SmartLib" };

export default function AdminLayout({ children }) {
  return <AdminShell>{children}</AdminShell>;
}
