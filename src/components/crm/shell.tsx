import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  CalendarClock,
  ChartColumn,
  CheckSquare,
  Filter,
  House,
  LayoutGrid,
  Menu,
  MessageSquareText,
  Package,
  Settings,
  Sparkles,
  Users,
  UserRound,
  Workflow,
  X,
} from "lucide-react";
import { UserButton } from "@/lib/auth/gates";
import { RANGES, ROLE_LABEL } from "@/lib/crm/constants";
import { listLeads } from "@/lib/crm/api";
import { cn } from "@/lib/utils";
import { BrandMark, SoftTech } from "./bits";
import { useCrm } from "./provider";
import { updateOrganization } from "@/lib/crm/api";
import { Modal, Button } from "./bits";

const NAV = [
  { to: "/app", label: "Dashboard", icon: House, exact: true },
  { to: "/app/leads", label: "All Leads", icon: Users },
  { to: "/app/pipeline", label: "Sales Pipeline", icon: Filter },
  { to: "/app/follow-ups", label: "Follow-ups", icon: CalendarClock, badge: "followups" as const },
  { to: "/app/tasks", label: "Tasks", icon: CheckSquare, badge: "tasks" as const },
  { to: "/app/webinars", label: "Webinars", icon: Workflow },
  { to: "/app/copilot", label: "AI Sales Copilot", icon: Sparkles },
  { to: "/app/analytics", label: "Analytics", icon: ChartColumn },
  { to: "/app/team", label: "Team Management", icon: UserRound },
  { to: "/app/products", label: "Products / Packages", icon: Package },
  { to: "/app/templates", label: "Message Templates", icon: MessageSquareText },
  { to: "/app/notifications", label: "Notifications", icon: Bell, badge: "notifications" as const },
  { to: "/app/settings", label: "Settings", icon: Settings },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const { workspace, refresh } = useCrm();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ id: string; fullName: string; phone: string; city: string }[]>([]);
  const [range, setRange] = useState("30d");

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (query.trim().length < 2 || !workspace) {
      setHits([]);
      return;
    }
    const handle = setTimeout(() => {
      listLeads({ data: { q: query, page: 1 } })
        .then((res) => setHits(res.leads.slice(0, 6)))
        .catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(handle);
  }, [query, workspace]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("lead-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const badges = workspace?.badges;

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[16.5rem_1fr]">
      <aside className={cn("fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-sidebar text-sidebar-fg transition lg:static lg:w-auto", open ? "translate-x-0" : "-translate-x-full lg:translate-x-0")}>
        <div className="flex items-center justify-between px-4 py-5">
          <BrandMark light />
          <button type="button" className="grid size-10 place-items-center lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
        <p className="px-5 pb-4 text-xs leading-5 text-sidebar-muted">Manage Leads. Build Relationships. Maximize Conversions.</p>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {NAV.map((item) => {
            const active = "exact" in item && item.exact ? path === "/app" || path === "/app/" : path.startsWith(item.to);
            const Icon = item.icon;
            const badgeKey = "badge" in item ? item.badge : undefined;
            const count = badgeKey && badges ? badges[badgeKey] : 0;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-sidebar-muted hover:bg-white/5 hover:text-sidebar-fg",
                  active && "nav-active text-on-primary",
                )}
              >
                <Icon className="size-4" />
                <span className="flex-1">{item.label}</span>
                {count > 0 ? (
                  <span className={cn("grid min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold", active ? "bg-white/20" : "bg-danger text-on-primary")}>
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-2xl bg-navy-2 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="size-4 text-primary" />
            {workspace?.org.plan === "pro" ? "Pro workspace" : "Upgrade to Pro"}
          </p>
          <p className="mt-1 text-xs leading-5 text-sidebar-muted">
            {workspace?.org.plan === "pro"
              ? "Custom-field cap is lifted. Billing is not connected."
              : "Unlock a higher custom-field cap. This flag does not charge a card."}
          </p>
          {workspace?.me.role === "owner" && workspace.org.plan !== "pro" ? (
            <button type="button" className="nav-active mt-3 h-10 w-full rounded-full text-sm font-semibold" onClick={() => setUpgrade(true)}>
              Upgrade Now
            </button>
          ) : null}
          <SoftTech light className="mt-4" />
        </div>
      </aside>
      {open ? <button type="button" className="fixed inset-0 z-20 bg-navy/40 lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)} /> : null}
      <div className="min-w-0">
        <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur lg:px-6">
          <button type="button" className="grid size-11 place-items-center rounded-xl border border-line bg-card lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="relative min-w-[12rem] flex-1">
            <input
              id="lead-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search leads, phone, or email…"
              className="h-11 w-full rounded-full border border-line bg-card px-4 text-sm outline-none focus:border-primary"
            />
            {hits.length > 0 ? (
              <div className="absolute top-12 right-0 left-0 z-20 overflow-hidden rounded-2xl border border-line bg-card shadow-card">
                {hits.map((hit) => (
                  <Link key={hit.id} to="/app/leads/$leadId" params={{ leadId: hit.id }} className="block px-4 py-3 text-sm hover:bg-primary-2" onClick={() => setQuery("")}>
                    <span className="font-semibold">{hit.fullName}</span>
                    <span className="ml-2 text-muted">{hit.city} · {hit.phone}</span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
          <label className="hidden items-center gap-2 rounded-full border border-line bg-card px-3 text-sm sm:flex">
            <LayoutGrid className="size-4 text-muted" />
            <select value={range} onChange={(event) => { setRange(event.target.value); window.dispatchEvent(new CustomEvent("hk-range", { detail: event.target.value })); }} className="h-11 bg-transparent pr-2 outline-none">
              {RANGES.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          <Link to="/app/notifications" className="relative grid size-11 place-items-center rounded-full border border-line bg-card" aria-label="Notifications">
            <Bell className="size-4" />
            {badges && badges.notifications > 0 ? (
              <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-danger text-xs font-bold text-on-primary">{badges.notifications}</span>
            ) : null}
          </Link>
          <Link to="/app/profile" className="hidden items-center gap-2 rounded-full border border-line bg-card py-1 pr-3 pl-1 sm:flex">
            <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-bold text-on-primary">
              {(workspace?.displayName ?? "U").slice(0, 1)}
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-semibold">{workspace?.displayName}</span>
              <span className="block text-xs text-muted">{ROLE_LABEL[workspace?.me.role ?? ""] ?? "Member"}</span>
            </span>
          </Link>
          <UserButton />
        </header>
        <main className="px-4 py-5 lg:px-6">{children}</main>
      </div>
      <Modal open={upgrade} onOpenChange={setUpgrade} title="Mark this workspace Pro">
        <p className="text-sm text-muted">
          This only sets a plan flag so the custom-field cap lifts. HK CRM does not collect payment and does not claim a billing integration.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setUpgrade(false)}>Cancel</Button>
          <Button
            onClick={() => {
              if (!workspace) return;
              void updateOrganization({
                data: {
                  name: workspace.org.name,
                  industry: workspace.org.industry,
                  timezone: workspace.org.timezone,
                  slots: workspace.org.webinarSlots.join(","),
                  plan: "pro",
                },
              }).then(() => {
                setUpgrade(false);
                refresh();
              });
            }}
          >
            Set Pro flag
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export function useRange() {
  const [range, setRange] = useState("30d");
  useEffect(() => {
    const onRange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setRange(detail);
    };
    window.addEventListener("hk-range", onRange);
    return () => window.removeEventListener("hk-range", onRange);
  }, []);
  return range;
}
