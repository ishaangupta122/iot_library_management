"use client";

import { useRef, useState } from "react";
import { Button, Card, CardBody, CardHeader, Input, PageHeader } from "@/components/ui";
import { adminHeaders, useLibrary } from "@/context/LibraryContext";
import { ALL_DAY, DEFAULT_DAY, is24h, validateHours } from "@/lib/utils";

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Library configuration." />
      <div className="space-y-6">
        <OpeningHours />
        <StudentUpload />
      </div>
    </>
  );
}

function useDraft(saved) {
  const [draft, setDraft] = useState(saved);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  return { draft, setDraft, dirty, reset: () => setDraft(saved) };
}

function SettingsSection({ title, description, dirty, onSave, onCancel, children }) {
  return (
    <Card>
      <form onSubmit={(e) => { e.preventDefault(); onSave(); }} noValidate>
        <CardHeader title={title} description={description} />
        <CardBody className="space-y-5">{children}</CardBody>
        <div className="flex items-center justify-end gap-2 border-t border-line bg-cream-50 px-5 py-3 rounded-b-xl">
          {dirty && <span className="mr-auto text-xs font-medium text-warn-700">Unsaved changes</span>}
          <Button type="button" onClick={onCancel} disabled={!dirty}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!dirty}>Save changes</Button>
        </div>
      </form>
    </Card>
  );
}

const WEEK = [1, 2, 3, 4, 5, 6, 0];

const Check = ({ checked, disabled, onChange, children }) => (
  <label className={`inline-flex items-center gap-2 text-sm ${disabled ? "text-muted" : "text-ink"}`}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-brand-600" />
    {children}
  </label>
);

function OpeningHours() {
  const { operatingHours, updateOperatingHours, notify } = useLibrary();
  const { draft, setDraft, dirty, reset } = useDraft(operatingHours);
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const previousTimes = useRef({});
  const toggleAllDay = (h, on) => {
    if (on) {
      previousTimes.current[h.day] = { open: h.open, close: h.close };
      setDay(h.day, ALL_DAY);
    } else {
      setDay(h.day, previousTimes.current[h.day] ?? DEFAULT_DAY);
    }
  };

  const setDay = (day, change) => {
    setErrors((e) => ({ ...e, [day]: undefined }));
    setDraft((d) => d.map((h) => (h.day === day ? { ...h, ...change } : h)));
  };
  const copyMonday = () => {
    const mon = draft.find((h) => h.day === 1);
    setErrors({});
    setDraft((d) => d.map((h) => (h.day >= 1 && h.day <= 5 ? { ...h, open: mon.open, close: mon.close, closed: mon.closed } : h)));
  };
  const save = async () => {
    const found = validateHours(draft);
    if (found) return setErrors(found);
    setSaveError("");
    const result = await updateOperatingHours(draft);
    if (result?.ok === false) return setSaveError(result.error);
    notify("Opening hours saved.");
  };

  return (
    <SettingsSection
      title="Opening hours"
      description="Analytics and the student page only count time when the library is open."
      dirty={dirty}
      onSave={save}
      onCancel={() => { reset(); setErrors({}); setSaveError(""); }}
    >
      <div className="divide-y divide-line">
        {WEEK.map((day) => {
          const h = draft.find((x) => x.day === day);
          if (!h) return null;
          const allDay = is24h(h);
          return (
            <div key={day} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3.5 first:pt-1 last:pb-1 sm:grid sm:grid-cols-[8rem_6.5rem_7.5rem_1fr]">
              <span className="w-full text-sm font-semibold text-ink sm:w-auto">{h.label}</span>
              <Check checked={h.closed} onChange={(v) => setDay(day, { closed: v })}>Closed</Check>
              <Check checked={allDay} disabled={h.closed} onChange={(v) => toggleAllDay(h, v)}>24 hours</Check>
              {h.closed ? (
                <span className="text-sm text-muted">Closed all day</span>
              ) : allDay ? (
                <span className="text-sm text-muted">Open all day</span>
              ) : (
                <span className="flex items-center gap-3">
                  <Input type="time" aria-label={`${h.label} opening time`} value={h.open} error={errors[day]} className="w-32" onChange={(e) => setDay(day, { open: e.target.value })} />
                  <span className="text-sm text-muted">to</span>
                  <Input type="time" aria-label={`${h.label} closing time`} value={h.close === "24:00" ? "23:59" : h.close} error={errors[day]} className="w-32" onChange={(e) => setDay(day, { close: e.target.value })} />
                </span>
              )}
              {errors[day] && <p role="alert" className="basis-full text-xs font-medium text-brand-700 sm:col-start-4">{errors[day]}</p>}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Button type="button" size="sm" onClick={copyMonday}>Copy Monday to weekdays</Button>
        {(saveError || errors.all) && <p role="alert" className="text-xs font-medium text-brand-700">{saveError || errors.all}</p>}
      </div>
    </SettingsSection>
  );
}

function StudentUpload() {
  const { isLive, notify } = useLibrary();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      if (!isLive) {
        setResult({ ok: false, text: "Uploading students needs live data (demo mode is on)." });
        return;
      }
      const res = await fetch("/api/students", { method: "POST", headers: { "content-type": "text/csv", ...(await adminHeaders()) }, body: await file.text() });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResult({ ok: false, text: body.error ?? "Upload failed. Please try again." });
        return;
      }
      const skipped = body.skipped ? `, ${body.skipped} row(s) skipped` : "";
      setResult({ ok: true, text: `${body.imported} student(s) imported${skipped}.` });
      notify("Student list uploaded");
      setFile(null);
      if (input.current) input.current.value = "";
    } catch {
      setResult({ ok: false, text: "Can't reach the server. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Students" description="Upload a CSV with one student per line: roll number, name. New students are added and existing ones updated." />
      <CardBody className="divide-y divide-line">
        <div className="flex flex-col gap-2 py-3.5 pt-1 sm:grid sm:grid-cols-[8rem_1fr] sm:items-center sm:gap-6">
          <span className="text-sm font-semibold text-ink">File</span>
          <input
            ref={input}
            type="file"
            accept=".csv,text/csv"
            aria-label="Student list CSV file"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }}
            className="block w-full text-sm text-ink file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-cream-100 file:px-4 file:py-2 file:text-sm file:font-medium"
          />
        </div>
        <div className="flex flex-col gap-2 py-3.5 pb-1 sm:grid sm:grid-cols-[8rem_1fr] sm:items-start sm:gap-6">
          <span className="text-sm font-semibold text-ink sm:pt-2">Format</span>
          <pre className="rounded-lg bg-cream-50 px-4 py-3 text-xs leading-relaxed text-muted">roll,name{"\n"}1024031118,Ishaan Gupta{"\n"}1024031135,Saksham Kansal</pre>
        </div>
      </CardBody>
      <div className="flex items-center justify-end gap-2 rounded-b-xl border-t border-line bg-cream-50 px-5 py-3">
        {result && <span role="status" className={`mr-auto text-xs font-medium ${result.ok ? "text-ok-700" : "text-warn-700"}`}>{result.text}</span>}
        <Button variant="primary" onClick={upload} disabled={!file || busy}>{busy ? "Uploading…" : "Upload list"}</Button>
      </div>
    </Card>
  );
}
