import { AdminGuard, AdminShell } from "@/app/admin/AdminShell";

export const metadata = { title: "Admin Dashboard · SmartLib" };

export default function AdminLayout({ children }) {
  return (
    <AdminGuard>
      <AdminShell>{children}</AdminShell>
    </AdminGuard>
  );
}
