import { Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const SOURCE_COLOR = ["var(--color-series-a)", "var(--color-series-b)", "var(--color-series-c)", "var(--color-series-d)"];

export default function ChartSlot({
  kind,
  chart,
  sources,
}: {
  kind: "line" | "pie";
  chart: { label: string; leads: number; conversions: number }[];
  sources: { name: string; count: number }[];
}) {
  if (kind === "line") {
    return (
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chart}>
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="leads" stroke="var(--color-series-a)" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="conversions" stroke="var(--color-series-b)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }
  return (
    <div className="h-36 w-36">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={sources} dataKey="count" nameKey="name" innerRadius={38} outerRadius={58} stroke="none">
            {sources.map((entry, index) => (
              <Cell key={entry.name} fill={SOURCE_COLOR[index % SOURCE_COLOR.length]} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
