import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { completeFollowUp, listFollowUps, saveFollowUp } from "@/lib/crm/api-actions";
import { listLeads } from "@/lib/crm/api";
import { FOLLOW_KINDS } from "@/lib/crm/constants";
import { dayLabel, priorityTone } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Empty, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/follow-ups")({ component: FollowUpsPage });

const FILTERS = [
  { id: "open", label: "Open" },
  { id: "overdue", label: "Overdue" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
] as const;

function FollowUpsPage() {
  const { refresh } = useCrm();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("open");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listFollowUps>>>([]);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const [leadQuery, setLeadQuery] = useState("");
  const [leadId, setLeadId] = useState("");
  const [leadName, setLeadName] = useState("");
  const [hits, setHits] = useState<{ id: string; fullName: string; phone: string }[]>([]);
  const [kind, setKind] = useState("phone");
  const [dueAt, setDueAt] = useState("");
  const [notes, setNotes] = useState("");

  function load(next = filter) {
    listFollowUps({ data: { filter: next } })
      .then((items) => {
        setRows(items);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load follow-ups."));
  }

  useEffect(() => {
    load(filter);
  }, [filter]);

  useEffect(() => {
    if (leadQuery.trim().length < 2) {
      setHits([]);
      return;
    }
    const handle = setTimeout(() => {
      listLeads({ data: { q: leadQuery, page: 1 } })
        .then((res) => setHits(res.leads.slice(0, 5)))
        .catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(handle);
  }, [leadQuery]);

  return (
    <div>
      <PageTitle title="Follow-ups" subtitle="Open items stay on the lead until you confirm they are done." />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`h-10 rounded-full px-4 text-sm font-semibold ${filter === item.id ? "bg-primary text-on-primary" : "bg-card text-muted"}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {rows.length === 0 ? <Empty title="Nothing in this list" body="Schedule a follow-up, or switch the filter." /> : (
            <ul className="space-y-2">
              {rows.map((item) => (
                <li key={item.id} className="rounded-2xl border border-line bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{dayLabel(item.dueAt)}</p>
                      <p className="text-sm text-muted">
                        {FOLLOW_KINDS.find((kindItem) => kindItem.id === item.kind)?.label ?? item.kind}
                        {" · "}
                        {item.leadId ? (
                          <Link to="/app/leads/$leadId" params={{ leadId: item.leadId }} className="font-semibold text-primary">{item.leadName}</Link>
                        ) : item.leadName}
                        {" · "}
                        {item.assignee}
                      </p>
                      {item.notes ? <p className="mt-2 text-sm">{item.notes}</p> : null}
                    </div>
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${priorityTone(item.priority)}`}>{item.priority}</span>
                  </div>
                  {item.status === "open" ? (
                    <div className="mt-3 flex gap-2">
                      {confirmId === item.id ? (
                        <>
                          <Button
                            variant="soft"
                            onClick={() => {
                              completeFollowUp({ data: { id: item.id, confirm: true } })
                                .then(() => {
                                  toast.success("Follow-up completed");
                                  setConfirmId("");
                                  load();
                                  refresh();
                                })
                                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not complete."));
                            }}
                          >
                            Yes, mark complete
                          </Button>
                          <Button variant="ghost" onClick={() => setConfirmId("")}>Cancel</Button>
                        </>
                      ) : (
                        <Button variant="soft" onClick={() => setConfirmId(item.id)}>Complete</Button>
                      )}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs font-semibold text-good">Completed</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Card className="h-fit p-4">
          <h2 className="text-lg font-bold">Schedule</h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              saveFollowUp({ data: { leadId, kind, dueAt, notes } })
                .then(() => {
                  toast.success("Follow-up saved");
                  setNotes("");
                  setDueAt("");
                  setLeadId("");
                  setLeadName("");
                  setLeadQuery("");
                  setFilter("open");
                  load("open");
                  refresh();
                })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
            }}
          >
            <Field label="Lead (optional)">
              <input className={controlClass} value={leadName || leadQuery} onChange={(event) => { setLeadQuery(event.target.value); setLeadName(""); setLeadId(""); }} placeholder="Search name or phone" />
            </Field>
            {hits.length > 0 && !leadId ? (
              <ul className="overflow-hidden rounded-xl border border-line">
                {hits.map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-primary-2"
                      onClick={() => {
                        setLeadId(hit.id);
                        setLeadName(hit.fullName);
                        setHits([]);
                      }}
                    >
                      {hit.fullName} <span className="text-muted">{hit.phone}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <Field label="Type">
              <select className={controlClass} value={kind} onChange={(event) => setKind(event.target.value)}>
                {FOLLOW_KINDS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="Due">
              <input className={controlClass} type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} required />
            </Field>
            <Field label="Notes">
              <textarea className={`${controlClass} h-24 py-2`} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Field>
            <Button type="submit" className="w-full">Save follow-up</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
