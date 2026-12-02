"use client";

// Admin frame: sign-in guard, sidebar, header and the loading/error gate around every admin page.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, ChevronsLeft, ChevronsRight, LibraryBig, LogOut, WifiOff, X } from "lucide-react";
import { Bar, Button, Card, ConfirmDialog, MessageCard } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { cn, initialsOf } from "@/lib/utils";
import { AdminHeader, NAV_ITEMS } from "./AdminHeader";

export function AdminShell({ children }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);
  if (!ready || !user) {
    return <div role="status" aria-label="Checking sign-in" className="flex min-h-screen items-center justify-center text-sm text-muted">Checking sign-in…</div>;
  }
  return <SignedInShell>{children}</SignedInShell>;
}

function SignedInShell({ children }) {
  const { signOut } = useAuth();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <div className="tight-corners min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        onLogout={() => setConfirmLogout(true)}
      />
      <div className={cn("transition-[padding] duration-200 print:pl-0", collapsed ? "lg:pl-[72px]" : "lg:pl-64")}>
        <AdminHeader onOpenMenu={() => setMobileOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8 print:p-0">
          <FeedGate>{children}</FeedGate>
        </main>
      </div>
      <ConfirmDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={async () => {
          setConfirmLogout(false);
          await signOut();
          router.replace("/login");
        }}
        title="Log out of SmartLib?"
        description="You will need to sign in again to open the admin dashboard."
        confirmLabel="Log out"
        cancelLabel="Stay signed in"
      />
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <Bar className="h-8 w-56" />
      <Bar className="mt-3 h-4 w-40" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <Bar className="h-3.5 w-24" />
            <Bar className="mt-4 h-10 w-16" />
          </div>
        ))}
      </div>
      <Card className="mt-6 p-5"><Bar className="h-4 w-36" /><Bar className="mt-4 h-3.5 w-full" /><Bar className="mt-4 h-24 w-full" /></Card>
      <Card className="mt-6 p-5"><Bar className="h-4 w-40" /><Bar className="mt-5 h-52 w-full" /></Card>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function FeedGate({ children }) {
  const { feedStatus, retryFeed } = useLibrary();
  if (feedStatus === "ready") return children;
  if (feedStatus === "loading") return <AdminSkeleton />;
  if (feedStatus === "offline") {
    return <MessageCard icon={WifiOff} title="Live data is unavailable" text="We can't reach the sensors and reservations right now. The page will update once the connection is back." />;
  }
  return <MessageCard icon={AlertTriangle} title="Something went wrong" text="We couldn't load the latest data. Please try again." action={<Button variant="primary" onClick={retryFeed}>Try again</Button>} />;
}

function RailTip({ label, show, children }) {
  const [pos, setPos] = useState(null);
  const open = (e) => setPos(e.currentTarget.getBoundingClientRect());
  const close = () => setPos(null);
  return (
    <div onMouseEnter={open} onMouseLeave={close} onFocus={open} onBlur={close}>
      {children}
      {show && pos && (
        <span
          role="tooltip"
          style={{ top: pos.top + pos.height / 2, left: pos.right + 10 }}
          className="pointer-events-none fixed z-[70] hidden -translate-y-1/2 rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-pop lg:block"
        >
          {label}
        </span>
      )}
    </div>
  );
}

function Sidebar({ collapsed, mobileOpen, onClose, onToggleCollapse, onLogout }) {
  const pathname = usePathname();
  const { libraryName } = useLibrary();
  const { user } = useAuth();
  const [photoFailed, setPhotoFailed] = useState(false);
  const rail = collapsed;

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        aria-label="Primary"
        className={cn(
          "on-red fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-brand-800 bg-brand-700 text-white transition-[transform,width] duration-200 print:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          rail ? "lg:w-[72px]" : "lg:w-64",
        )}
      >
        <div className={cn("flex h-16 items-center gap-3 border-b border-white/10 px-4", rail && "lg:justify-center lg:px-0")}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-700" title="SmartLib">
            <LibraryBig size={25} aria-hidden="true" />
          </span>
          <div className={cn("min-w-0 flex-1", rail && "lg:hidden")}>
            <p className="font-display text-xl leading-tight font-semibold tracking-tight text-white">SmartLib</p>
            <p className="text-[11px] leading-tight tracking-wide text-brand-200 uppercase">{libraryName} Admin</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close navigation" className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 lg:hidden">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <RailTip label={item.label} show={rail}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        rail && "lg:justify-center lg:px-0",
                        active ? "bg-surface text-brand-800 shadow-card" : "text-brand-100 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Icon size={18} aria-hidden="true" className="shrink-0" />
                      <span className={cn(rail && "lg:sr-only")}>{item.label}</span>
                    </Link>
                  </RailTip>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-white/10 p-3">
          <RailTip label="Expand sidebar" show={rail}>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
            className="mb-2 hidden w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-brand-200 hover:bg-white/10 hover:text-white lg:flex"
          >
            {rail ? <ChevronsRight size={18} aria-hidden="true" className="mx-auto" /> : <><ChevronsLeft size={18} aria-hidden="true" />Collapse</>}
          </button>
          </RailTip>
          <div className={cn("flex items-center gap-3 rounded-lg bg-white/10 p-2.5", rail && "lg:flex-col lg:bg-transparent lg:p-0")}>
            <RailTip label={`${user?.name} · ${user?.email}`} show={rail}>
              {user?.photo && !photoFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.photo} alt="" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} className="h-9 w-9 shrink-0 rounded-full bg-surface object-cover" />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-[13px] font-semibold text-brand-800">
                  {initialsOf(user?.name ?? "A")}
                </span>
              )}
            </RailTip>
            <div className={cn("min-w-0 flex-1", rail && "lg:hidden")}>
              <p className="truncate text-[13px] font-semibold text-white">{user?.name}</p>
              <p className="truncate text-xs text-brand-200" title={user?.email}>{user?.email}</p>
            </div>
            <RailTip label="Log out" show={rail}>
              <button type="button" onClick={onLogout} aria-label="Log out" className="rounded-lg p-2 text-brand-100 hover:bg-white/15 hover:text-white">
                <LogOut size={17} aria-hidden="true" />
              </button>
            </RailTip>
          </div>
        </div>
      </aside>
    </>
  );
}
