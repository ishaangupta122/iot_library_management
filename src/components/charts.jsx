"use client";

import { BarChart3 } from "lucide-react";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useEffect, useRef, useState } from "react";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui";

export const CHART_COLORS = {
  brand: "#bb3c37",
  brandSoft: "rgba(156, 48, 43, 0.24)",
  brandDark: "#9c302b",
  ok: "#2f9e5f",
  warn: "#d98b0b",
  neutral: "#8a8278",
  sand: "#c3c2ba",
  grid: "#d6d5cf",
  axis: "#5f5a53",
};

const AXIS_PROPS = {
  tick: { fill: CHART_COLORS.axis, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: CHART_COLORS.grid },
};

function ChartTooltip({ active, payload, label, unit = "", formatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      <ul className="space-y-0.5">
        {payload.map((p) => (
          <li key={p.dataKey} className="flex items-center justify-between gap-4 text-ink-soft">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} aria-hidden="true" />
              {p.name}
            </span>
            <span className="font-semibold text-ink">{formatter ? formatter(p.value, p) : `${p.value}${unit}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChartCard({ title, description, insight, action, empty, emptyText = "Charts appear once seats have been used during opening hours.", height = 240, children, className }) {
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} action={action} />
      <CardBody className="pt-4">
        {empty ? (
          <div style={{ minHeight: height }} className="flex items-center justify-center">
            <EmptyState icon={BarChart3} title="No usage recorded yet" description={emptyText} />
          </div>
        ) : children}
        {insight && <p className="mt-3 border-t border-line pt-3 text-[13px] text-ink-soft">{insight}</p>}
      </CardBody>
    </Card>
  );
}

export function TrendChart({ data, xKey = "label", series, height = 260, yMax = 100, yTicks, axisUnit = "%", tooltipUnit = "%" }) {
  return (
    <div style={{ height }} role="img" aria-label={`Chart of ${series.map((s) => s.name).join(" and ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
          <defs>
            {series.filter((s) => s.type !== "line").map((s) => (
              <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
          <XAxis dataKey={xKey} {...AXIS_PROPS} minTickGap={24} />
          <YAxis {...AXIS_PROPS} domain={[0, yMax]} ticks={yTicks} allowDecimals={false} tickFormatter={(v) => `${v}${axisUnit}`} width={48} />
          <Tooltip content={<ChartTooltip unit={tooltipUnit} />} />
          {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s) =>
            s.type === "line" ? (
              <Line isAnimationActive={false} key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray="5 4" dot={false} type="monotone" connectNulls />
            ) : (
              <Area isAnimationActive={false} key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} fill={`url(#fill-${s.key})`} type="monotone" connectNulls />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

const MIN_LABEL_WIDTH = 44;

export function BarsChart({ data, xKey = "label", bars, height = 260, unit = "", stacked = false, horizontal = false, yMax, highlightMax = false, highlightColor }) {
  const [wrapRef, width] = useWidth();
  const plotWidth = Math.max(0, width - 56);
  const step = plotWidth > 0 ? Math.max(1, Math.ceil(MIN_LABEL_WIDTH / (plotWidth / data.length))) : 1;
  const labelTicks = data.filter((_, i) => (data.length - 1 - i) % step === 0).map((d) => d[xKey]);
  const maxValue = highlightMax ? Math.max(...data.map((d) => d[bars[0].key])) : null;
  const tickFormatter = unit ? (v) => `${v}${unit}` : undefined;
  return (
    <div ref={wrapRef} style={{ height }} role="img" aria-label={`Bar chart of ${bars.map((b) => b.name).join(" and ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, bottom: 0, left: horizontal ? 0 : 4 }}>
          <CartesianGrid stroke={CHART_COLORS.grid} vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...AXIS_PROPS} domain={[0, yMax ?? "auto"]} tickFormatter={tickFormatter} />
              <YAxis type="category" dataKey={xKey} {...AXIS_PROPS} width={56} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...AXIS_PROPS} interval={0} ticks={labelTicks} />
              <YAxis {...AXIS_PROPS} domain={[0, yMax ?? "auto"]} tickFormatter={tickFormatter} width={44} allowDecimals={false} />
            </>
          )}
          <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "rgba(187,60,55,0.08)" }} />
          {bars.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
          {bars.map((b, i) => (
            <Bar isAnimationActive={false} key={b.key} dataKey={b.key} name={b.name} fill={b.color} stackId={stacked ? "a" : undefined} radius={stacked ? (i === bars.length - 1 ? [4, 4, 0, 0] : 0) : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={36}>
              {highlightMax && data.map((d, idx) => <Cell key={idx} fill={d[b.key] === maxValue ? (highlightColor ?? CHART_COLORS.brandDark) : b.color} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
