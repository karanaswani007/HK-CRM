import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listLeads } from "@/lib/crm/api";
import { bulkLeads, exportLeads, saveLead } from "@/lib/crm/api-actions";
import type { LeadRow } from "@/lib/crm/types";
import { num, priorityTone, when } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, controlClass, Empty, Field, Modal, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/leads/")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
    page: Number(search.page) || 1,
  }),
  component: LeadsPage,
});

function LeadsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { workspace, refresh } = useCrm();
  const [rows, setRows] = useState<LeadRow[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState(search.q);
  const [stageId, setStageId] = useState("");
  const [priority, setPriority] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  function load(page = search.page) {
    listLeads({ data: { q, stageId, priority, page } })
      .then((res) => {
        setRows(res.leads);
        setTotal(res.total);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load leads."));
  }

  useEffect(() => {
    load(search.page);
  }, [search.page, search.q]);

  const pages = Math.max(1, Math.ceil(total / 12));

  return (
    <div>
      <PageTitle
        title="All leads"
        subtitle={`${num(total)} in your access`}
        action={<Button onClick={() => setOpen(true)}>Add lead</Button>}
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <input className={`${controlClass} max-w-xs`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, email" />
        <select className={`${controlClass} max-w-48`} value={stageId} onChange={(e) => setStageId(e.target.value)}>
          <option value="">All stages</option>
          {workspace?.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
        </select>
        <select className={`${controlClass} max-w-36`} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">Any priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <Button variant="soft" onClick={() => { navigate({ to: "/app/leads", search: { q, page: 1 } }); load(1); }}>Filter</Button>
        <Link to="/app/import" className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold text-primary">Import</Link>
      </div>
      {selected.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-primary-2 px-3 py-2 text-sm">
          <span>{selected.length} selected</span>
          <select className="h-9 rounded-lg bg-card px-2" id="bulk-stage" defaultValue="">
            <option value="">Move stage</option>
            {workspace?.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
          </select>
          <Button variant="soft" onClick={() => {
            const stageIdValue = (document.getElementById("bulk-stage") as HTMLSelectElement).value;
            if (!stageIdValue) return;
            bulkLeads({ data: { ids: selected, stageId: stageIdValue } }).then(() => { toast.success("Stages updated"); setSelected([]); load(); refresh(); }).catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Failed"));
          }}>Apply</Button>
          <Button variant="ghost" onClick={() => {
            exportLeads({ data: { ids: selected } }).then((csv) => download("leads.csv", csv));
          }}>Export</Button>
        </div>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {rows.length === 0 ? <Empty title="No leads yet" body="Add one or import a spreadsheet. Empty filters also land here." /> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="p-3" />
                <th className="p-3">Lead</th>
                <th className="p-3">Stage</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Score</th>
                <th className="p-3">Owner</th>
                <th className="p-3">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((lead) => (
                <tr key={lead.id} className="border-t border-line">
                  <td className="p-3">
                    <input type="checkbox" checked={selected.includes(lead.id)} onChange={(e) => setSelected((curr) => e.target.checked ? [...curr, lead.id] : curr.filter((id) => id !== lead.id))} />
                  </td>
                  <td className="p-3">
                    <Link to="/app/leads/$leadId" params={{ leadId: lead.id }} className="font-semibold">{lead.fullName}</Link>
                    <p className="text-xs text-muted">{lead.phone || lead.email} · {lead.city}</p>
                  </td>
                  <td className="p-3">{lead.stageName}</td>
                  <td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${priorityTone(lead.priority)}`}>{lead.priority}</span></td>
                  <td className="p-3 tabular-nums">{lead.score}</td>
                  <td className="p-3">{lead.assignedName}</td>
                  <td className="p-3 text-muted">{when(lead.updatedAt, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-sm">
        <button type="button" className="h-10 px-3 disabled:opacity-40" disabled={search.page <= 1} onClick={() => navigate({ to: "/app/leads", search: { q, page: search.page - 1 } })}>Previous</button>
        <span className="text-muted">Page {search.page} of {pages}</span>
        <button type="button" className="h-10 px-3 disabled:opacity-40" disabled={search.page >= pages} onClick={() => navigate({ to: "/app/leads", search: { q, page: search.page + 1 } })}>Next</button>
      </div>
      <LeadDialog open={open} onOpenChange={setOpen} onSaved={() => { setOpen(false); load(); refresh(); }} />
    </div>
  );
}

export function download(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function LeadDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => void }) {
  const { workspace } = useCrm();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [source, setSource] = useState("");
  const [priority, setPriority] = useState("medium");
  const [stageId, setStageId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (workspace && !stageId) setStageId(workspace.stages[0]?.id ?? "");
  }, [workspace, stageId]);

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="New lead">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        saveLead({ data: { fullName, phone, email, city, source, priority, stageId, assignedMembershipId: workspace?.me.id } })
          .then(() => { toast.success("Lead saved"); onSaved(); })
          .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save."));
      }}>
        <Field label="Full name"><input className={controlClass} value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
        <Field label="Phone"><input className={controlClass} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="Email"><input className={controlClass} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="City"><input className={controlClass} value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="Source"><input className={controlClass} value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        <Field label="Priority">
          <select className={controlClass} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </Field>
        <Field label="Stage">
          <select className={controlClass} value={stageId} onChange={(e) => setStageId(e.target.value)}>
            {workspace?.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
          </select>
        </Field>
        {error ? <p className="text-sm text-danger sm:col-span-2">{error}</p> : null}
        <Button type="submit" className="sm:col-span-2">Save lead</Button>
      </form>
    </Modal>
  );
}
