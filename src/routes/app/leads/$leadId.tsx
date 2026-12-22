import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getLead } from "@/lib/crm/api";
import { draftMessage, listTeam } from "@/lib/crm/api-rest";
import { logTouch, saveFollowUp, saveLead } from "@/lib/crm/api-actions";
import { FOLLOW_KINDS } from "@/lib/crm/constants";
import { inr, priorityTone, when } from "@/lib/crm/format";
import { whatsappHref } from "@/lib/crm/phone";
import { useCrm } from "@/components/crm/provider";
import type { LeadRow } from "@/lib/crm/types";
import { Button, Card, controlClass, Field } from "@/components/crm/bits";

export const Route = createFileRoute("/app/leads/$leadId")({ component: LeadPage });

type Detail = {
  lead: LeadRow & { score: number; band: string; reasons: string[]; nextAction: string };
  activities: { id: string; kind: string; body: string; createdAt: string; actor: string }[];
  followups: { id: string; kind: string; dueAt: string; notes: string; status: string }[];
  webinars: { title: string; slot: string; startsAt: string; attended: boolean | null }[];
  fields: { id: string; label: string; type: string; value: string }[];
  transitions: { at: string; from: string | null; to: string }[];
};

type FormState = {
  fullName: string;
  phone: string;
  whatsapp: string;
  email: string;
  city: string;
  state: string;
  country: string;
  education: string;
  profession: string;
  age: string;
  source: string;
  campaign: string;
  productInterest: string;
  priority: string;
  stageId: string;
  notes: string;
  expectedValue: string;
  collectedAmount: string;
  doNotContact: boolean;
  assignedMembershipId: string;
  custom: { fieldId: string; value: string }[];
};

function fromLead(detail: Detail): FormState {
  const lead = detail.lead;
  return {
    fullName: lead.fullName,
    phone: lead.phone,
    whatsapp: lead.whatsapp,
    email: lead.email,
    city: lead.city,
    state: lead.state,
    country: lead.country,
    education: lead.education,
    profession: lead.profession,
    age: lead.age == null ? "" : String(lead.age),
    source: lead.source,
    campaign: lead.campaign,
    productInterest: lead.productInterest,
    priority: lead.priority,
    stageId: lead.stageId,
    notes: lead.notes,
    expectedValue: String(lead.expectedValue || ""),
    collectedAmount: String(lead.collectedAmount || ""),
    doNotContact: lead.doNotContact,
    assignedMembershipId: lead.assignedMembershipId ?? "",
    custom: detail.fields.map((field) => ({ fieldId: field.id, value: field.value })),
  };
}

function LeadPage() {
  const { leadId } = Route.useParams();
  const { workspace, refresh } = useCrm();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [team, setTeam] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [intent, setIntent] = useState("initial");
  const [language, setLanguage] = useState("english");
  const [draft, setDraft] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [followKind, setFollowKind] = useState("phone");
  const [followNote, setFollowNote] = useState("");

  function load() {
    getLead({ data: { id: leadId } })
      .then((result) => {
        const next = result as Detail;
        setDetail(next);
        setForm(fromLead(next));
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Lead not found."));
  }

  useEffect(() => {
    load();
    listTeam().then((result) => setTeam(result.members.filter((member) => member.active).map((member) => ({ id: member.id, name: member.name })))).catch(() => {});
  }, [leadId]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!detail || !form || !workspace) return <p className="text-sm text-muted">Opening the lead…</p>;

  const blocked = form.doNotContact || detail.lead.stageName === "Do Not Contact";
  const chat = whatsappHref(form.whatsapp || form.phone, draft || `Hi ${form.fullName.split(" ")[0]}`);

  function patch(partial: Partial<FormState>) {
    setForm((current) => current ? { ...current, ...partial } : current);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/app/leads" search={{ q: "", page: 1 }} className="text-sm font-semibold text-primary">All leads</Link>
          <h1 className="mt-1 text-2xl font-extrabold">{detail.lead.fullName}</h1>
          <p className="text-sm text-muted">{detail.lead.stageName} · {detail.lead.city || "No city"} · updated {when(detail.lead.updatedAt, false)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold capitalize ${priorityTone(detail.lead.priority)}`}>{detail.lead.priority}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.8fr]">
        <Card className="p-4">
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveLead({
                data: {
                  id: leadId,
                  ...form,
                  expectedValue: Number(form.expectedValue) || 0,
                  collectedAmount: Number(form.collectedAmount) || 0,
                  assignedMembershipId: form.assignedMembershipId || null,
                },
              })
                .then(() => { toast.success("Lead saved"); load(); refresh(); })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
            }}
          >
            <Field label="Full name"><input className={controlClass} value={form.fullName} onChange={(event) => patch({ fullName: event.target.value })} required /></Field>
            <Field label="Phone"><input className={controlClass} value={form.phone} onChange={(event) => patch({ phone: event.target.value })} /></Field>
            <Field label="WhatsApp"><input className={controlClass} value={form.whatsapp} onChange={(event) => patch({ whatsapp: event.target.value })} /></Field>
            <Field label="Email"><input className={controlClass} value={form.email} onChange={(event) => patch({ email: event.target.value })} /></Field>
            <Field label="City"><input className={controlClass} value={form.city} onChange={(event) => patch({ city: event.target.value })} /></Field>
            <Field label="State"><input className={controlClass} value={form.state} onChange={(event) => patch({ state: event.target.value })} /></Field>
            <Field label="Country"><input className={controlClass} value={form.country} onChange={(event) => patch({ country: event.target.value })} /></Field>
            <Field label="Age"><input className={controlClass} value={form.age} onChange={(event) => patch({ age: event.target.value })} /></Field>
            <Field label="Education"><input className={controlClass} value={form.education} onChange={(event) => patch({ education: event.target.value })} /></Field>
            <Field label="Profession"><input className={controlClass} value={form.profession} onChange={(event) => patch({ profession: event.target.value })} /></Field>
            <Field label="Source"><input className={controlClass} value={form.source} onChange={(event) => patch({ source: event.target.value })} /></Field>
            <Field label="Campaign"><input className={controlClass} value={form.campaign} onChange={(event) => patch({ campaign: event.target.value })} /></Field>
            <Field label="Product interest"><input className={controlClass} value={form.productInterest} onChange={(event) => patch({ productInterest: event.target.value })} /></Field>
            <Field label="Priority">
              <select className={controlClass} value={form.priority} onChange={(event) => patch({ priority: event.target.value })}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </Field>
            <Field label="Stage">
              <select className={controlClass} value={form.stageId} onChange={(event) => patch({ stageId: event.target.value })}>
                {workspace.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
              </select>
            </Field>
            <Field label="Assignee">
              <select className={controlClass} value={form.assignedMembershipId} onChange={(event) => patch({ assignedMembershipId: event.target.value })}>
                <option value="">Unassigned</option>
                {team.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </Field>
            <Field label="Expected value"><input className={controlClass} inputMode="decimal" value={form.expectedValue} onChange={(event) => patch({ expectedValue: event.target.value })} /></Field>
            <Field label="Collected"><input className={controlClass} inputMode="decimal" value={form.collectedAmount} onChange={(event) => patch({ collectedAmount: event.target.value })} /></Field>
            {form.custom.map((field, index) => {
              const meta = detail.fields.find((item) => item.id === field.fieldId);
              return (
                <Field key={field.fieldId} label={meta?.label ?? "Custom"}>
                  <input className={controlClass} value={field.value} onChange={(event) => patch({ custom: form.custom.map((item, i) => i === index ? { ...item, value: event.target.value } : item) })} />
                </Field>
              );
            })}
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={form.doNotContact} onChange={(event) => patch({ doNotContact: event.target.checked })} />
              Do not contact
            </label>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <textarea className={`${controlClass} h-28 py-2`} value={form.notes} onChange={(event) => patch({ notes: event.target.value })} />
              </Field>
            </div>
            <Button type="submit" className="sm:col-span-2 sm:w-fit">Save lead</Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <p className="text-xs font-semibold text-muted">Score {detail.lead.score} · {detail.lead.band}</p>
            <p className="mt-2 text-sm font-semibold">{detail.lead.nextAction}</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {detail.lead.reasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted">Expected {inr(detail.lead.expectedValue)} · Collected {inr(detail.lead.collectedAmount)}</p>
          </Card>

          <Card className="p-4">
            <h2 className="text-lg font-bold">Outreach</h2>
            {blocked ? <p className="mt-2 text-sm text-danger">This lead is do-not-contact. Calls and WhatsApp are blocked.</p> : (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Field label="Intent">
                    <select className={controlClass} value={intent} onChange={(event) => setIntent(event.target.value)}>
                      <option value="initial">Initial</option>
                      <option value="webinar">Webinar</option>
                      <option value="followup">Follow-up</option>
                      <option value="payment">Payment</option>
                    </select>
                  </Field>
                  <Field label="Language">
                    <select className={controlClass} value={language} onChange={(event) => setLanguage(event.target.value)}>
                      <option value="english">English</option>
                      <option value="hinglish">Hinglish</option>
                    </select>
                  </Field>
                </div>
                <Button
                  variant="soft"
                  className="mt-3"
                  onClick={() => {
                    draftMessage({ data: { leadId, intent, language } })
                      .then((result) => {
                        setDraft(result.text);
                        if (!result.ok && result.error) toast.message(result.error);
                      })
                      .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not draft."));
                  }}
                >
                  Draft from template
                </Button>
                <textarea className={`${controlClass} mt-3 h-28 py-2`} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Edit before you open WhatsApp" />
                <div className="mt-3 flex flex-wrap gap-2">
                  {chat ? (
                    <a
                      className="inline-flex h-11 items-center rounded-full bg-good px-4 text-sm font-semibold text-on-primary"
                      href={chat}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        if (!draft.trim()) return;
                        void logTouch({ data: { leadId, kind: "whatsapp", body: draft } }).then(() => load());
                      }}
                    >
                      Open WhatsApp
                    </a>
                  ) : <span className="text-sm text-muted">Add a phone number to open WhatsApp.</span>}
                  {form.phone ? (
                    <a
                      className="inline-flex h-11 items-center rounded-full bg-primary-2 px-4 text-sm font-semibold text-primary"
                      href={`tel:${form.phone}`}
                      onClick={() => {
                        void logTouch({ data: { leadId, kind: "call", body: "Opened the phone dialer" } }).then(() => load());
                      }}
                    >
                      Call
                    </a>
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-muted">WhatsApp opens on this device. Delivery and read receipts are not tracked.</p>
              </>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="text-lg font-bold">Next follow-up</h2>
            <form
              className="mt-3 space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                saveFollowUp({ data: { leadId, kind: followKind, dueAt, notes: followNote } })
                  .then(() => { toast.success("Follow-up scheduled"); setFollowNote(""); setDueAt(""); load(); refresh(); })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not schedule."));
              }}
            >
              <select className={controlClass} value={followKind} onChange={(event) => setFollowKind(event.target.value)}>
                {FOLLOW_KINDS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
              <input className={controlClass} type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} required />
              <input className={controlClass} value={followNote} onChange={(event) => setFollowNote(event.target.value)} placeholder="What should happen" />
              <Button type="submit" variant="soft">Schedule</Button>
            </form>
            <ul className="mt-3 space-y-2 text-sm">
              {detail.followups.map((item) => (
                <li key={item.id}><span className="font-medium">{when(item.dueAt)}</span> · {item.kind} · {item.status}{item.notes ? ` · ${item.notes}` : ""}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-lg font-bold">Activity</h2>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              logTouch({ data: { leadId, kind: "note", body: note } })
                .then(() => { setNote(""); load(); })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save the note."));
            }}
          >
            <input className={controlClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note" />
            <Button type="submit" variant="soft">Add</Button>
          </form>
          <ul className="mt-3 space-y-3">
            {detail.activities.map((item) => (
              <li key={item.id} className="text-sm">
                <p className="text-xs text-muted">{when(item.createdAt)} · {item.actor} · {item.kind}</p>
                <p>{item.body}</p>
              </li>
            ))}
            {detail.activities.length === 0 ? <li className="text-sm text-muted">No activity yet.</li> : null}
          </ul>
        </Card>
        <Card className="p-4">
          <h2 className="text-lg font-bold">Stage history and webinars</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {detail.transitions.map((item, index) => (
              <li key={`${item.at}-${index}`}>{when(item.at)} · {item.from || "Created"} → {item.to}</li>
            ))}
            {detail.transitions.length === 0 ? <li className="text-muted">No stage moves yet.</li> : null}
          </ul>
          <ul className="mt-4 space-y-2 text-sm">
            {detail.webinars.map((item) => (
              <li key={`${item.title}-${item.startsAt}`}>{item.title} · {item.slot} · {item.attended == null ? "Registered" : item.attended ? "Attended" : "Did not attend"}</li>
            ))}
            {detail.webinars.length === 0 ? <li className="text-muted">Not registered for a webinar.</li> : null}
          </ul>
        </Card>
      </div>
    </div>
  );
}
