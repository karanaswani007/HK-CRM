import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { CalendarCheck, Phone, Sparkles, Star, UserRound, Users } from "lucide-react";
import { getDashboard } from "@/lib/crm/api";
import type { DashboardData } from "@/lib/crm/types";
import { dayLabel, inr, num, priorityTone } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { useRange } from "@/components/crm/shell";
import { Avatar, Card, Spark } from "@/components/crm/bits";
import { RANGES } from "@/lib/crm/constants";

export const Route = createFileRoute("/app/")({ component: DashboardPage });

const KPI_STYLE = [
  { icon: Users, tone: "text-series-a" },
  { icon: Phone, tone: "text-good" },
  { icon: Star, tone: "text-series-b" },
  { icon: CalendarCheck, tone: "text-series-d" },
  { icon: UserRound, tone: "text-good" },
];

const SOURCE_COLOR = ["var(--color-series-a)", "var(--color-series-b)", "var(--color-series-c)", "var(--color-series-d)"];
const ChartSlot = lazy(() => import("@/components/crm/chart-slot"));

function DashboardPage() {
  const { workspace } = useCrm();
  const range = useRange();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    getDashboard({ data: { range } })
      .then((result) => {
        if (live) setData(result);
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof Error ? err.message : "Dashboard failed.");
      });
    return () => {
      live = false;
    };
  }, [range]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!data || !workspace) return <p className="text-sm text-muted">Calculating from your leads…</p>;
  const label = RANGES.find((item) => item.id === range)?.label ?? "Selected period";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Welcome back, {workspace.displayName.split(" ")[0]}!</h1>
          <p className="mt-1 text-sm text-muted">Here’s what’s happening with your sales. Figures are {label.toLowerCase()} and only include leads you can access.</p>
        </div>
        <Link to="/app/copilot" className="copilot-banner flex items-center justify-between gap-4 rounded-3xl px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold"><Sparkles className="size-4" /> AI Sales Copilot</p>
            <p className="mt-1 max-w-sm text-sm text-white/85">Ask about your leads. Scores and counts come from the database. The copilot cannot change records.</p>
            <span className="mt-3 inline-flex h-10 items-center rounded-full bg-card px-4 text-sm font-semibold text-ink">Open Copilot</span>
          </div>
          <Robot />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {data.kpis.map((kpi, index) => {
          const style = KPI_STYLE[index] ?? KPI_STYLE[0];
          const Icon = style.icon;
          return (
            <Card key={kpi.key} className="p-4">
              <div className="flex items-start justify-between">
                <span className={`grid size-9 place-items-center rounded-xl bg-canvas ${style.tone}`}>
                  <Icon className="size-4" />
                </span>
                {kpi.delta != null ? (
                  <span className={kpi.delta >= 0 ? "text-xs font-semibold text-good" : "text-xs font-semibold text-danger"}>
                    {kpi.delta >= 0 ? "↑" : "↓"} {Math.abs(kpi.delta)}%
                  </span>
                ) : null}
              </div>
              <p className="mt-3 text-2xl font-extrabold tabular-nums">{num(kpi.value)}</p>
              <p className="text-xs text-muted">{kpi.label}</p>
              <div className={`mt-2 ${style.tone}`}>
                <Spark data={kpi.series} />
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.9fr]">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Sales Pipeline</h2>
            <Link to="/app/pipeline" className="text-sm font-semibold text-primary">View details</Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {data.pipeline.map((col) => (
              <div key={col.stageId} className="rounded-2xl bg-canvas p-2">
                <div className="flex items-center justify-between px-1 py-1">
                  <p className="text-sm font-semibold">{col.name}</p>
                  <span className="text-xs text-muted">{col.count}</span>
                </div>
                <div className="space-y-2">
                  {col.leads.map((lead) => (
                    <Link key={lead.id} to="/app/leads/$leadId" params={{ leadId: lead.id }} className="block rounded-xl bg-card p-2 shadow-card">
                      <span className="flex items-center gap-2">
                        <Avatar name={lead.fullName} className="size-8" />
                        <span>
                          <span className="block text-sm font-semibold">{lead.fullName}</span>
                          <span className="block text-xs text-muted">{lead.city || "—"}</span>
                        </span>
                      </span>
                      <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${priorityTone(lead.priority)}`}>{lead.priority}</span>
                    </Link>
                  ))}
                  {col.count > col.leads.length ? <p className="px-1 text-xs text-muted">+ {col.count - col.leads.length} more</p> : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold">Sales Analytics</h2>
            <span className="text-xs text-muted">{label}</span>
          </div>
          <div className="mb-2 flex gap-4 text-xs text-muted">
            <span className="text-series-a">● Leads</span>
            <span className="text-series-b">● Conversions</span>
          </div>
          <Suspense fallback={<div className="grid h-56 place-items-center text-sm text-muted">Drawing the chart…</div>}>
            <ChartSlot kind="line" chart={data.chart} sources={data.sources} />
          </Suspense>
          <p className="mt-2 text-xs text-muted">Collected {inr(data.totals.collected)} · Open pipeline {inr(data.totals.pipelineValue)} · Conversion {data.totals.conversionRate}%</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <h2 className="text-lg font-bold">Lead Sources</h2>
          <div className="mt-2 flex items-center gap-3">
            <Suspense fallback={<div className="grid h-36 w-36 place-items-center text-xs text-muted">…</div>}>
              <ChartSlot kind="pie" chart={data.chart} sources={data.sources} />
            </Suspense>
            <ul className="space-y-1 text-sm">
              {data.sources.map((source, index) => (
                <li key={source.name} className="flex items-center gap-2">
                  <span className="size-2 rounded-full" style={{ background: SOURCE_COLOR[index % SOURCE_COLOR.length] }} />
                  {source.name}
                  <span className="ml-auto tabular-nums text-muted">{source.pct}%</span>
                </li>
              ))}
              {data.sources.length === 0 ? <li className="text-muted">No leads in this period.</li> : null}
            </ul>
          </div>
        </Card>
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Team Performance</h2>
            <Link to="/app/team" className="text-sm font-semibold text-primary">View all</Link>
          </div>
          <ul className="space-y-3">
            {data.team.map((member, index) => (
              <li key={member.id} className="flex items-center gap-3">
                <Avatar name={member.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-sm">
                    <span className="truncate font-semibold">{member.name}</span>
                    <span className="tabular-nums">{member.rate}%</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-canvas">
                    <div className="h-2 rounded-full" style={{ width: `${member.rate}%`, background: SOURCE_COLOR[index % SOURCE_COLOR.length] }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Upcoming Follow-ups</h2>
            <Link to="/app/follow-ups" className="text-sm font-semibold text-primary">View all</Link>
          </div>
          <ul className="space-y-3">
            {data.followups.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
                <span>
                  <span className="block font-medium">{dayLabel(item.dueAt)}</span>
                  <span className="text-muted">{item.label} · {item.leadName}</span>
                </span>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${priorityTone(item.priority)}`}>{item.priority}</span>
              </li>
            ))}
            {data.followups.length === 0 ? <li className="text-sm text-muted">No open follow-ups.</li> : null}
          </ul>
          {data.totals.overdue > 0 ? <p className="mt-3 text-xs font-semibold text-danger">{data.totals.overdue} overdue</p> : null}
        </Card>
      </div>
    </div>
  );
}

function Robot() {
  return (
    <svg viewBox="0 0 88 88" className="hidden size-20 shrink-0 sm:block" aria-hidden>
      <rect x="18" y="24" width="52" height="42" rx="16" fill="white" />
      <circle cx="36" cy="44" r="5" fill="var(--color-primary)" />
      <circle cx="52" cy="44" r="5" fill="var(--color-primary)" />
      <rect x="34" y="54" width="20" height="4" rx="2" fill="var(--color-navy)" />
      <rect x="40" y="14" width="8" height="12" rx="3" fill="white" />
      <circle cx="44" cy="12" r="4" fill="white" />
    </svg>
  );
}
