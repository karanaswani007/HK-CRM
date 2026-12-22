import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { askCopilot } from "@/lib/crm/api-rest";
import { listLeads } from "@/lib/crm/api";
import { inr } from "@/lib/crm/format";
import { Button, Card, controlClass, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/copilot")({ component: CopilotPage });

type Snap = {
  stageCounts: { stage: string; count: number }[];
  collectedRevenue: number;
  openPipelineValue: number;
  leadsInView: number;
  overdueFollowUps: number;
  recentLeads: { name: string; stage: string; priority: string; score: number; city: string }[];
};

const PROMPTS = [
  "Which leads in the snapshot should I contact first, and why?",
  "Where is this funnel stuck? Use only the stage counts.",
  "Write a short daily briefing from the snapshot. Do not invent numbers.",
];

function CopilotPage() {
  const [question, setQuestion] = useState("");
  const [leadQuery, setLeadQuery] = useState("");
  const [leadId, setLeadId] = useState("");
  const [hits, setHits] = useState<{ id: string; fullName: string }[]>([]);
  const [turns, setTurns] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [pending, setPending] = useState(false);

  function ask(text: string) {
    const q = text.trim();
    if (!q || pending) return;
    setPending(true);
    setTurns((current) => [...current, { role: "user", text: q }]);
    setQuestion("");
    askCopilot({ data: { question: q, leadId } })
      .then((result) => {
        if (result.snapshot) setSnap(result.snapshot as Snap);
        const answer = result.ok
          ? result.text
          : `${result.error} Nothing in the CRM was changed.`;
        setTurns((current) => [...current, { role: "assistant", text: answer }]);
      })
      .catch((err: unknown) => {
        setTurns((current) => [...current, { role: "assistant", text: err instanceof Error ? err.message : "The copilot could not answer." }]);
      })
      .finally(() => setPending(false));
  }

  return (
    <div>
      <PageTitle
        title="AI Sales Copilot"
        subtitle="Answers use the leads you can see. If a number is not in the snapshot, the copilot should say so. It cannot move stages or send messages."
      />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_0.9fr]">
        <Card className="flex min-h-[28rem] flex-col p-4">
          <div className="flex-1 space-y-3">
            {turns.length === 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-muted">Try a question grounded in your book.</p>
                {PROMPTS.map((prompt) => (
                  <button key={prompt} type="button" className="block w-full rounded-2xl bg-canvas px-4 py-3 text-left text-sm font-medium hover:bg-primary-2" onClick={() => ask(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}
            {turns.map((turn, index) => (
              <div key={`${turn.role}-${index}`} className={turn.role === "user" ? "ml-8 rounded-2xl bg-primary-2 px-4 py-3 text-sm" : "mr-8 rounded-2xl bg-canvas px-4 py-3 text-sm leading-6"}>
                {turn.text}
              </div>
            ))}
            {pending ? <p className="text-sm text-muted">Reading your snapshot…</p> : null}
          </div>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask(question);
            }}
          >
            <input className={controlClass} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about these leads" />
            <Button type="submit" disabled={pending || question.trim().length < 2}>Ask</Button>
          </form>
          <div className="relative mt-3">
            <input
              className={controlClass}
              value={leadQuery}
              onChange={(event) => {
                const value = event.target.value;
                setLeadQuery(value);
                setLeadId("");
                if (value.trim().length < 2) {
                  setHits([]);
                  return;
                }
                listLeads({ data: { q: value, page: 1 } })
                  .then((res) => setHits(res.leads.slice(0, 5).map((lead) => ({ id: lead.id, fullName: lead.fullName }))))
                  .catch(() => setHits([]));
              }}
              placeholder="Optional: focus one lead"
            />
            {hits.length > 0 && !leadId ? (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-card shadow-card">
                {hits.map((hit) => (
                  <li key={hit.id}>
                    <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-primary-2" onClick={() => { setLeadId(hit.id); setLeadQuery(hit.fullName); setHits([]); }}>
                      {hit.fullName}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="text-lg font-bold">Snapshot the model sees</h2>
          <p className="mt-1 text-xs text-muted">These figures are queried when you ask. They are not estimated.</p>
          {!snap ? <p className="mt-4 text-sm text-muted">Ask a question to load the current counts.</p> : (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <Stat label="Leads in view" value={String(snap.leadsInView)} />
                <Stat label="Overdue follow-ups" value={String(snap.overdueFollowUps)} />
                <Stat label="Collected" value={inr(snap.collectedRevenue)} />
                <Stat label="Open pipeline" value={inr(snap.openPipelineValue)} />
              </div>
              <ul className="space-y-1 text-sm">
                {snap.stageCounts.map((stage) => (
                  <li key={stage.stage} className="flex justify-between gap-3">
                    <span>{stage.stage}</span>
                    <span className="tabular-nums text-muted">{stage.count}</span>
                  </li>
                ))}
              </ul>
              <div>
                <p className="text-sm font-semibold">Recent leads and scores</p>
                <ul className="mt-2 space-y-2">
                  {snap.recentLeads.slice(0, 6).map((lead) => (
                    <li key={`${lead.name}-${lead.stage}`} className="text-sm">
                      <span className="font-medium">{lead.name}</span>
                      <span className="text-muted"> · {lead.stage} · score {lead.score}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-canvas p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-bold">{value}</p>
    </div>
  );
}
