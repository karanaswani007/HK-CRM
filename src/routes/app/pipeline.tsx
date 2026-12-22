import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listPipeline, moveLead } from "@/lib/crm/api-actions";
import { priorityTone } from "@/lib/crm/format";
import { Avatar, Button, Card, controlClass, Field, Modal, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/pipeline")({ component: PipelinePage });

type PipeLead = {
  id: string;
  fullName: string;
  city: string;
  priority: string;
  score: number;
  phone: string;
  collectedAmount: number;
  doNotContact: boolean;
};

type PipeCol = {
  id: string;
  name: string;
  tone: string;
  outcome: string;
  count: number;
  leads: PipeLead[];
};

const TONE: Record<string, string> = {
  slate: "bg-muted",
  sky: "bg-series-a",
  blue: "bg-series-a",
  violet: "bg-series-b",
  teal: "bg-series-c",
  emerald: "bg-good",
  amber: "bg-warn",
  orange: "bg-series-d",
  green: "bg-good",
  rose: "bg-danger",
  stone: "bg-muted",
  red: "bg-danger",
};

function PipelinePage() {
  const [cols, setCols] = useState<PipeCol[]>([]);
  const [error, setError] = useState("");
  const [over, setOver] = useState("");
  const [pending, setPending] = useState<{ id: string; stageId: string; stageName: string; amount: string } | null>(null);

  function load() {
    listPipeline()
      .then((rows) => {
        setCols(rows);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the pipeline."));
  }

  useEffect(() => {
    load();
  }, []);

  function requestMove(leadId: string, stageId: string) {
    const stage = cols.find((col) => col.id === stageId);
    const lead = cols.flatMap((col) => col.leads).find((item) => item.id === leadId);
    if (!stage || !lead || lead && cols.find((col) => col.leads.some((item) => item.id === leadId))?.id === stageId) return;
    if (stage.outcome === "won") {
      setPending({ id: leadId, stageId, stageName: stage.name, amount: String(lead.collectedAmount || "") });
      return;
    }
    moveLead({ data: { id: leadId, stageId } })
      .then(() => {
        toast.success(`Moved to ${stage.name}`);
        load();
      })
      .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not move the lead."));
  }

  return (
    <div>
      <PageTitle
        title="Sales pipeline"
        subtitle="Drag a card, or use the stage menu. Moving into Converted asks for the amount you actually collected."
        action={<Link to="/app/settings" className="text-sm font-semibold text-primary">Edit stages</Link>}
      />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <div className="flex gap-3 overflow-x-auto pb-3">
        {cols.map((col) => (
          <div
            key={col.id}
            className={`w-72 shrink-0 rounded-2xl bg-canvas p-2 ${over === col.id ? "ring-2 ring-primary" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(col.id);
            }}
            onDragLeave={() => setOver((current) => (current === col.id ? "" : current))}
            onDrop={(event) => {
              event.preventDefault();
              setOver("");
              const id = event.dataTransfer.getData("text/plain");
              if (id) requestMove(id, col.id);
            }}
          >
            <div className="flex items-center justify-between px-1 py-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span className={`size-2 rounded-full ${TONE[col.tone] ?? "bg-primary"}`} />
                {col.name}
              </p>
              <span className="text-xs text-muted">{col.count}</span>
            </div>
            <div className="space-y-2">
              {col.leads.map((lead) => (
                <article
                  key={lead.id}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData("text/plain", lead.id)}
                  className="cursor-grab rounded-xl border border-line bg-card p-3 shadow-card active:cursor-grabbing"
                >
                  <Link to="/app/leads/$leadId" params={{ leadId: lead.id }} className="flex items-center gap-2">
                    <Avatar name={lead.fullName} className="size-8" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{lead.fullName}</span>
                      <span className="block truncate text-xs text-muted">{lead.city || lead.phone || "No city"}</span>
                    </span>
                  </Link>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${priorityTone(lead.priority)}`}>{lead.priority}</span>
                    <span className="text-xs font-semibold text-muted">Score {lead.score}</span>
                  </div>
                  {lead.doNotContact ? <p className="mt-2 text-xs font-semibold text-danger">Do not contact</p> : null}
                  <label className="mt-2 block text-xs text-muted">
                    Move
                    <select
                      className="mt-1 h-9 w-full rounded-lg border border-line bg-canvas px-2 text-sm text-ink"
                      value={col.id}
                      onChange={(event) => requestMove(lead.id, event.target.value)}
                    >
                      {cols.map((option) => (
                        <option key={option.id} value={option.id}>{option.name}</option>
                      ))}
                    </select>
                  </label>
                </article>
              ))}
              {col.leads.length === 0 ? <p className="px-2 py-6 text-center text-xs text-muted">Empty stage</p> : null}
              {col.count > col.leads.length ? (
                <p className="px-1 text-xs text-muted">Showing {col.leads.length} of {col.count}. Filter them in All leads.</p>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <Modal open={Boolean(pending)} onOpenChange={(open) => { if (!open) setPending(null); }} title="Record the conversion">
        {pending ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              moveLead({ data: { id: pending.id, stageId: pending.stageId, collectedAmount: Number(pending.amount) || 0 } })
                .then(() => {
                  toast.success("Marked converted");
                  setPending(null);
                  load();
                })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not convert."));
            }}
          >
            <p className="text-sm text-muted">This sets the stage to {pending.stageName} and stores the amount collected. It does not send a receipt.</p>
            <Field label="Amount collected (INR)">
              <input className={controlClass} inputMode="decimal" value={pending.amount} onChange={(event) => setPending({ ...pending, amount: event.target.value })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
              <Button type="submit">Save conversion</Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
