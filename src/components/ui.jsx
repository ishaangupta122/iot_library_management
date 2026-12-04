"use client";

import Link from "next/link";
import { AlertCircle, Armchair, Ban, CheckCircle2, Clock, Hourglass, MinusCircle, Search, Wifi, WifiOff, X, XCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useLiveData } from "@/lib/firebase";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-card border border-brand-600 hover:border-brand-700",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-cream-50 hover:border-ink-soft/40",
  ghost: "text-ink-soft hover:bg-cream-200 border border-transparent",
  danger: "bg-surface text-brand-700 border border-brand-200 hover:bg-brand-50",
};
const SIZES = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  icon: "h-9 w-9 justify-center",
  lg: "h-16 px-8 text-xl gap-3 rounded-2xl",
};

export function Button({ variant = "secondary", size = "md", href, className, children, ...props }) {
  const classes = cn(
    "inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={classes} {...props}>
      {children}
    </button>
  );
}

export function Card({ className, children, ...props }) {
  return (
    <section className={cn("rounded-xl border border-line bg-surface shadow-card", className)} {...props}>
      {children}
    </section>
  );
}

export function CardHeader({ title, description, action, className }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] leading-tight font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const VALUE = { ok: "text-ok-700", brand: "text-brand-700", warn: "text-warn-700", neutral: "text-ink" };

export function StatCard({ label, value, total, suffix, tone = "neutral" }) {
  const empty = value == null;
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <p className="mt-3 flex items-baseline gap-2">
        <span className={cn("font-display text-5xl leading-none font-medium tracking-tight", empty ? "text-muted" : VALUE[tone])}>{empty ? "—" : value}</span>
        <span className="text-sm text-muted">{empty ? "No data yet" : suffix ?? `of ${total}`}</span>
      </p>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-cream-200 text-muted">
          <Icon size={20} aria-hidden="true" />
        </span>
      )}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function MessageCard({ icon: Icon, title, text, action }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <Icon size={26} aria-hidden="true" className="text-muted" />
      <p className="mt-3 font-display text-xl font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

const TONES = {
  ok: "bg-ok-50 text-ok-700 border-ok-100",
  warn: "bg-warn-50 text-warn-700 border-warn-100",
  danger: "bg-brand-50 text-brand-700 border-brand-100",
  neutral: "bg-cream-200 text-ink-soft border-line",
  brand: "bg-brand-600 text-white border-brand-600",
};

export const STATUS_META = {
  available: { label: "Available", tone: "ok", icon: CheckCircle2 },
  occupied: { label: "Occupied", tone: "danger", icon: Armchair },
  reserved: { label: "Reserved", tone: "warn", icon: Clock },
  closed: { label: "Closed", tone: "neutral", icon: Ban },
  active: { label: "Active", tone: "warn", icon: Hourglass },
  completed: { label: "Completed", tone: "ok", icon: CheckCircle2 },
  expired: { label: "Expired", tone: "danger", icon: MinusCircle },
  cancelled: { label: "Cancelled", tone: "danger", icon: XCircle },
  online: { label: "Online", tone: "ok", icon: Wifi },
  offline: { label: "Offline", tone: "danger", icon: WifiOff },
  inactive: { label: "Inactive", tone: "neutral", icon: Ban },
  "in-progress": { label: "In progress", tone: "danger", icon: Armchair },
};

const SOLID = {
  ok: "bg-ok-700 text-white",
  warn: "bg-warn-700 text-white",
  danger: "bg-brand-700 text-white",
  neutral: "bg-ink-soft text-white",
};

export function StatusBadge({ status, label, className }) {
  const meta = STATUS_META[status] ?? { label: status, tone: "neutral", icon: AlertCircle };
  const Icon = meta.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold", SOLID[meta.tone], className)}>
      <Icon size={14} aria-hidden="true" />
      {label ?? meta.label}
    </span>
  );
}

export function Pill({ tone = "neutral", children, className }) {
  return <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

const controlClasses =
  "w-full rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-muted/80 transition-colors disabled:bg-cream-100 disabled:text-muted";

export function Field({ label, hint, error, required, className, children }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
        {required && <span className="text-brand-600" aria-hidden="true"> *</span>}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-medium text-brand-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ error, className, ...props }) {
  return <input className={cn(controlClasses, "h-10", error ? "border-brand-500" : "border-line-strong", className)} {...props} />;
}

export function SearchInput({ value, onChange, placeholder, label = "Search", className }) {
  return (
    <div className={cn("relative", className)}>
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-10 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/80"
      />
    </div>
  );
}

export function FilterSelect({ label, value, onChange, options, allLabel }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-lg border border-line-strong bg-surface px-3 pr-8 text-sm text-ink sm:w-auto"
    >
      <option value="all">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Segmented({ value, onChange, options, label, className }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-lg border border-line-strong bg-surface p-0.5", className)}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            "rounded-md px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors",
            value === opt.value ? "bg-brand-50 text-brand-700" : "text-ink-soft hover:text-ink",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Popover({ trigger, children, align = "right", width = "w-80", label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o), props: { "aria-haspopup": "true", "aria-expanded": open } })}
      {open && (
        <div
          role="region"
          aria-label={label}
          className={cn("reset-focus absolute top-full z-40 mt-2 text-ink max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-surface shadow-pop", width, align === "right" ? "right-0" : "left-0")}
        >
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, description, badge, children, footer, size = "md", placement = "center" }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const onKey = (e) => e.key === "Escape" && onCloseRef.current();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const widths = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl" };
  const drawer = placement === "right";

  return (
    <div className={cn("fixed inset-0 z-50 flex print:hidden", drawer ? "justify-end" : "items-center justify-center p-4")}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-full w-full flex-col bg-surface shadow-pop outline-none",
          drawer ? "h-full sm:max-w-md sm:border-l sm:border-line" : cn("max-h-full rounded-2xl", widths[size]),
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-7 sm:py-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl leading-tight font-semibold text-ink">{title}</h2>
              {badge}
            </div>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="-mt-1 -mr-2 rounded-lg p-2 text-muted hover:bg-cream-200 hover:text-ink">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-cream-50 px-5 py-4 sm:px-7 sm:py-5 rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = "Confirm", cancelLabel = "Keep as is", danger = false }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>{cancelLabel}</Button>
          <Button variant={danger ? "primary" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-soft">{description}</p>
    </Modal>
  );
}

export function Toasts({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 left-4 z-60 flex flex-col items-end gap-2 sm:left-auto print:hidden" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = t.tone === "error" ? AlertCircle : CheckCircle2;
        return (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-pop">
            <Icon size={18} aria-hidden="true" className={cn("mt-0.5 shrink-0", t.tone === "error" ? "text-brand-600" : "text-ok-500")} />
            <p className="flex-1 text-sm text-ink">{t.message}</p>
            <button type="button" onClick={() => onDismiss(t.id)} aria-label="Dismiss notification" className="rounded p-0.5 text-muted hover:text-ink">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function DemoBadge() {
  if (useLiveData) return null;
  return (
    <div role="status" className="pointer-events-none fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 rounded-full border border-warn-500/40 bg-surface/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-lg backdrop-blur">
      <span className="h-2 w-2 rounded-full bg-warn-500" aria-hidden="true" />
      Demo mode
    </div>
  );
}
