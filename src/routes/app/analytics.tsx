import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getDashboard } from "@/lib/crm/api";
import { listPipeline } from "@/lib/crm/api-actions";
import type { DashboardData } from "@/lib/crm/types";
import { inr, num } from "@/lib/crm/format";
import { useRange } from "@/components/crm/shell";
import { RANGES } from "@/lib/crm/constants";
import { Card, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/analytics")({ component: AnalyticsPage });

const COLORS = ["var(--color-series-a)", "var(--color-series-b)", "var(--color-series-c)", "var(--color-series-d)"];

function AnalyticsPage() {
  const range = useRange();
  const [data, setData] = useState<DashboardData | null>(null);
  const [stages, setStages] = useState<{ name: string; count: number }[]>([]);
  const [error, setError] = useState("");
  const label = RANGES.find((item) => item.id === range)?.label ?? "Selected period";

  useEffect(() => {
    let live = true;
    getDashboard({ data: { range } })
      .then((result) => { if (live) setData(result); })
      .catch((err: unknown) => { if (live) setError(err instanceof Error ? err.message : "Analytics failed."); });
    listPipeline()
      .then((cols) => { if (live) setStages(cols.map((col) => ({ name: col.name, count: col.count }))); })
      .catch(() => {});
    return () => { live = false; };
  }, [range]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Adding up the book…</p>;

  return (
    <div className="space-y-4">
      <PageTitle title="Analytics" subtitle={`${label}. KPIs and the chart follow the header range. Stage bars are the current book, all dates.`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted">Collected</p><p className="mt-2 text-2xl font-extrabold">{inr(data.totals.collected)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">Open pipeline value</p><p className="mt-2 text-2xl font-extrabold">{inr(data.totals.pipelineValue)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">Conversion rate</p><p className="mt-2 text-2xl font-extrabold">{data.totals.conversionRate}%</p></Card>
        <Card className="p-4"><p className="text-xs text-muted">Overdue follow-ups</p><p className="mt-2 text-2xl font-extrabold">{num(data.totals.overdue)}</p></Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 text-lg font-bold">Leads and conversions</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.chart}>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="leads" stroke="var(--color-series-a)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="conversions" stroke="var(--color-series-b)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="mb-1 text-lg font-bold">Current stage counts</h2>
          <p className="mb-3 text-xs text-muted">Not filtered by {label.toLowerCase()}.</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stages} layout="vertical" margin={{ left: 24 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--color-primary)" radius={6} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-lg font-bold">Sources</h2>
          <div className="mt-2 flex items-center gap-4">
            <div className="h-40 w-40">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={data.sources} dataKey="count" nameKey="name" innerRadius={42} outerRadius={64} stroke="none">
                    {data.sources.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <table className="w-full text-sm">
              <tbody>
                {data.sources.map((source) => (
                  <tr key={source.name} className="border-t border-line">
                    <td className="py-2">{source.name}</td>
                    <td className="py-2 text-right tabular-nums">{source.count}</td>
                    <td className="py-2 text-right text-muted">{source.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="mb-3 text-lg font-bold">Team conversion</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr><th className="pb-2 text-left">Name</th><th className="pb-2 text-right">Leads</th><th className="pb-2 text-right">Won</th><th className="pb-2 text-right">Rate</th></tr>
            </thead>
            <tbody>
              {data.team.map((member) => (
                <tr key={member.id} className="border-t border-line">
                  <td className="py-2 font-medium">{member.name}</td>
                  <td className="py-2 text-right tabular-nums">{member.total}</td>
                  <td className="py-2 text-right tabular-nums">{member.converted}</td>
                  <td className="py-2 text-right tabular-nums">{member.rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
