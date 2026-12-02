"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarClock, History } from "lucide-react";
import { Button, Card, EmptyState, FilterSelect, MessageCard, PageHeader, SearchInput, Segmented, StatCard, StatusBadge } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { useHistory, useLibrary } from "@/context/LibraryContext";
import { usePersistentState } from "@/lib/hooks";
import { DAY, dateKeyOf, dayStartMs, formatDateTime, shortId } from "@/lib/utils";

const PERIODS = [
  { value: "today", label: "Today", days: 1, suffix: "today" },
  { value: "30d", label: "30 days", days: 30, suffix: "in the last 30 days" },
  { value: "all", label: "All time", days: Infinity, suffix: "all time" },
];

// useSearchParams needs a Suspense boundary in a page that is prerendered.
export default function ReservationsPage() {
  return (
    <Suspense>
      <Reservations />
    </Suspense>
  );
}

function Reservations() {
  const { nowMs } = useLibrary();
  const [period, setPeriod] = usePersistentState("reservations:period", "30d", (v) => PERIODS.some((p) => p.value === v));
  const { days, suffix } = PERIODS.find((p) => p.value === period);
  const history = useHistory(days);
  const minute = Math.floor(nowMs / 60_000);
  const [search, setSearch] = usePersistentState("reservations:search", "", (v) => typeof v === "string");
  const [status, setStatus] = usePersistentState("reservations:status", "all", (v) => ["all", "active", "completed", "expired"].includes(v));

  // Opened from a notification or the header search (?q=<reservation>): show that reservation.
  // Declared after the remembered filters, so it wins over their saved values.
  const router = useRouter();
  const opened = useSearchParams().get("q");
  useEffect(() => {
    if (!opened) return;
    setSearch(opened);
    setStatus("all");
    setPeriod("30d");
    router.replace("/admin/reservations", { scroll: false });
  }, [opened, setSearch, setStatus, setPeriod, router]);

  const all = useMemo(() => {
    const nowMin = minute * 60_000;
    const fromMs = days === 1 ? dayStartMs(dateKeyOf(nowMin)) : Number.isFinite(days) ? nowMin - days * DAY : null;
    const from = fromMs === null ? "" : new Date(fromMs).toISOString();
    return history.reservations.filter((r) => r.createdAt >= from);
  }, [history.reservations, days, minute]);
  const counts = useMemo(() => {
    const c = { active: 0, completed: 0, expired: 0 };
    all.forEach((r) => (c[r.status] += 1));
    return c;
  }, [all]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => (status === "all" || r.status === status) && (!q || [r.id, r.seat?.number, r.studentName, r.studentId].some((v) => v?.toLowerCase().includes(q))));
  }, [all, search, status]);

  const columns = [
    { key: "id", header: "Reservation", sortable: true, render: (r) => <span className="font-semibold" title={r.id}>{shortId(r.id)}</span> },
    { key: "seat", header: "Seat", sortable: true, sortValue: (r) => r.seat?.number, render: (r) => (r.seat ? `Seat ${r.seat.number}` : "—") },
    { key: "studentName", header: "Student", sortable: true, render: (r) => (<div><p>{r.studentName}</p><p className="text-xs text-muted">{r.studentId}</p></div>) },
    { key: "createdAt", header: "Created", sortable: true, render: (r) => formatDateTime(r.createdAt) },
    { key: "status", header: "Status", sortable: true, render: (r) => <StatusBadge status={r.status} /> },
  ];

  const header = <PageHeader title="Reservations" description="Short seat holds, not proof of occupancy." actions={<Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />} />;
  if (history.loading) {
    return <>{header}<MessageCard icon={History} title="Loading older reservations…" text="Fetching reservations from before the last 30 days. This happens once per period." /></>;
  }
  if (history.error) {
    return <>{header}<MessageCard icon={AlertTriangle} title="Couldn't load older reservations" text={history.error.message} action={<Button variant="primary" onClick={history.retry}>Try again</Button>} /></>;
  }

  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total reservations" value={all.length} suffix={suffix} />
        <StatCard label="Active" value={counts.active} total={all.length} tone="warn" />
        <StatCard label="Completed" value={counts.completed} total={all.length} tone="ok" />
        <StatCard label="Expired" value={counts.expired} total={all.length} tone="brand" />
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search ID, seat or student" label="Search reservations" className="sm:min-w-56 sm:flex-1" />
          <FilterSelect label="Filter by status" value={status} onChange={setStatus} allLabel="All statuses" options={["active", "completed", "expired"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />
        </div>
        {all.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No reservations in this period" description="Reservations made at the kiosk appear here." />
        ) : (
          <DataTable caption="Reservations" columns={columns} rows={rows} initialSort={{ key: "createdAt", dir: "desc" }} />
        )}
      </Card>
    </>
  );
}
