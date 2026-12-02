"use client";

import { useMemo, useState } from "react";
import { Card, FilterSelect, PageHeader, SearchInput, StatCard } from "@/components/ui";
import { SeatDetails, SeatFloors } from "@/components/seats";
import { ClosedNotice } from "@/components/hours";
import { useLibrary } from "@/context/LibraryContext";
import { usePersistentState } from "@/lib/hooks";

const STATUSES = ["available", "occupied", "reserved", "unavailable", "closed"];

export default function MonitoringPage() {
  const { seatViews, seatCounts, floors } = useLibrary();
  const [search, setSearch] = usePersistentState("monitoring:search", "", (v) => typeof v === "string");
  const [floorId, setFloorId] = usePersistentState("monitoring:floor", "all", (v) => v === "all" || floors.some((f) => f.id === v));
  const [status, setStatus] = usePersistentState("monitoring:status", "all", (v) => v === "all" || STATUSES.includes(v));
  const [selectedId, setSelectedId] = useState(null);

  const seats = useMemo(
    () =>
      seatViews.filter(
        (s) =>
          (floorId === "all" || s.floorId === floorId) &&
          (status === "all" || s.status === status) &&
          (!search.trim() || s.number.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [seatViews, floorId, status, search],
  );

  return (
    <>
      <PageHeader title="Live Monitoring" description="Seat status in real time." />
      <ClosedNotice className="mb-4" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div className="col-span-2 lg:col-span-1"><StatCard label="Total seats" value={seatCounts.total} suffix="seats" /></div>
        <StatCard label="Available" value={seatCounts.available} total={seatCounts.total} tone="ok" />
        <StatCard label="Occupied" value={seatCounts.occupied} total={seatCounts.total} tone="brand" />
        <StatCard label="Reserved" value={seatCounts.reserved} total={seatCounts.total} tone="warn" />
        <StatCard label="Unavailable" value={seatCounts.unavailable} total={seatCounts.total} />
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-2 p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search seat, e.g. A" label="Search by seat number" className="sm:min-w-56 sm:flex-1" />
          <FilterSelect label="Filter by floor" value={floorId} onChange={setFloorId} allLabel="All floors" options={floors.map((f) => ({ value: f.id, label: f.name }))} />
          <FilterSelect label="Filter by status" value={status} onChange={setStatus} allLabel="All statuses" options={STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />
        </div>
      </Card>
      <div className="mt-6"><SeatFloors seats={seats} showCount onSelect={(s) => setSelectedId(s.id)} /></div>

      <SeatDetails admin seatId={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
}
