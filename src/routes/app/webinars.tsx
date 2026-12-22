import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listWebinars, saveWebinar, setRegistration } from "@/lib/crm/api-rest";
import { listLeads } from "@/lib/crm/api";
import { when } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Empty, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/webinars")({ component: WebinarsPage });

function WebinarsPage() {
  const { workspace } = useCrm();
  const canManage = workspace?.me.role === "owner" || workspace?.me.role === "admin" || workspace?.me.role === "manager";
  const [data, setData] = useState<Awaited<ReturnType<typeof listWebinars>> | null>(null);
  const [title, setTitle] = useState("");
  const [slot, setSlot] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [notes, setNotes] = useState("");
  const [webinarId, setWebinarId] = useState("");
  const [leadQuery, setLeadQuery] = useState("");
  const [leadId, setLeadId] = useState("");
  const [leadName, setLeadName] = useState("");
  const [hits, setHits] = useState<{ id: string; fullName: string }[]>([]);
  const [attended, setAttended] = useState("registered");
  const [error, setError] = useState("");

  function load() {
    listWebinars()
      .then((result) => {
        setData(result);
        setWebinarId((current) => current || result.events[0]?.id || "");
        setSlot((current) => current || result.slots[0] || "");
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load webinars."));
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (leadQuery.trim().length < 2) {
      setHits([]);
      return;
    }
    const handle = setTimeout(() => {
      listLeads({ data: { q: leadQuery, page: 1 } })
        .then((res) => setHits(res.leads.slice(0, 5).map((lead) => ({ id: lead.id, fullName: lead.fullName }))))
        .catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(handle);
  }, [leadQuery]);

  return (
    <div>
      <PageTitle title="Webinars" subtitle="Registration is stored on the lead. Attendance is marked by your team, not by a video platform." />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          {data && data.events.length === 0 ? <Empty title="No sessions yet" body="Create one if your business uses webinars. The rest of the CRM works without them." /> : null}
          {data?.events.map((event) => (
            <Card key={event.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">{event.title}</h2>
                  <p className="text-sm text-muted">{event.slot || "Custom slot"} · {when(event.startsAt)}</p>
                  {event.notes ? <p className="mt-2 text-sm">{event.notes}</p> : null}
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">{event.regs} registered</p>
                  <p className="text-muted">{event.attended} attended</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
        <div className="space-y-4">
          {canManage ? (
            <Card className="p-4">
              <h2 className="text-lg font-bold">New session</h2>
              <form
                className="mt-3 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveWebinar({ data: { title, slot, startsAt, notes } })
                    .then(() => {
                      toast.success("Webinar saved");
                      setTitle("");
                      setNotes("");
                      setStartsAt("");
                      load();
                    })
                    .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
                }}
              >
                <Field label="Title"><input className={controlClass} value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
                <Field label="Slot label">
                  <input className={controlClass} list="slots" value={slot} onChange={(event) => setSlot(event.target.value)} placeholder="2:00 PM" />
                  <datalist id="slots">{data?.slots.map((item) => <option key={item} value={item} />)}</datalist>
                </Field>
                <Field label="Starts"><input className={controlClass} type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></Field>
                <Field label="Notes"><textarea className={`${controlClass} h-20 py-2`} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
                <Button type="submit" className="w-full">Create webinar</Button>
              </form>
            </Card>
          ) : (
            <Card className="p-4 text-sm text-muted">Managers create sessions. You can still register a lead you can access.</Card>
          )}
          <Card className="p-4">
            <h2 className="text-lg font-bold">Register a lead</h2>
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                setRegistration({
                  data: {
                    webinarId,
                    leadId,
                    attended: attended === "attended" ? true : attended === "noshow" ? false : null,
                  },
                })
                  .then(() => {
                    toast.success("Registration saved");
                    setLeadId("");
                    setLeadName("");
                    setLeadQuery("");
                    load();
                  })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not register."));
              }}
            >
              <Field label="Session">
                <select className={controlClass} value={webinarId} onChange={(event) => setWebinarId(event.target.value)} required>
                  <option value="">Choose</option>
                  {data?.events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
                </select>
              </Field>
              <Field label="Lead">
                <input className={controlClass} value={leadName || leadQuery} onChange={(event) => { setLeadQuery(event.target.value); setLeadName(""); setLeadId(""); }} placeholder="Search" />
              </Field>
              {hits.length > 0 && !leadId ? (
                <ul className="overflow-hidden rounded-xl border border-line">
                  {hits.map((hit) => (
                    <li key={hit.id}>
                      <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-primary-2" onClick={() => { setLeadId(hit.id); setLeadName(hit.fullName); setHits([]); }}>
                        {hit.fullName}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Field label="Status">
                <select className={controlClass} value={attended} onChange={(event) => setAttended(event.target.value)}>
                  <option value="registered">Registered</option>
                  <option value="attended">Attended</option>
                  <option value="noshow">Did not attend</option>
                </select>
              </Field>
              <Button type="submit" className="w-full" disabled={!leadId || !webinarId}>Save registration</Button>
              <p className="text-xs text-muted">Do-not-contact leads are rejected. Open the <Link to="/app/leads" search={{ q: "", page: 1 }} className="font-semibold text-primary">lead list</Link> to see the history.</p>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
