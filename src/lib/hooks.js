"use client";

import { useCallback, useEffect, useState } from "react";

/** Real clock in ms, updated every `everyMs`; null until mounted (avoids a server/client mismatch). */
export function useNow(everyMs = 15_000) {
  const [ms, setMs] = useState(null);
  useEffect(() => {
    setMs(Date.now());
    const id = setInterval(() => setMs(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return ms;
}

const PREFIX = "smartlib:";

/** useState that is remembered in localStorage under `smartlib:<key>`. */
export function usePersistentState(key, initial, isValid = () => true) {
  const [value, setValue] = useState(initial);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null) return;
      const saved = JSON.parse(raw);
      if (isValid(saved)) setValue(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (next) =>
      setValue((prev) => {
        const v = typeof next === "function" ? next(prev) : next;
        try {
          localStorage.setItem(PREFIX + key, JSON.stringify(v));
        } catch {}
        return v;
      }),
    [key],
  );

  return [value, set];
}
