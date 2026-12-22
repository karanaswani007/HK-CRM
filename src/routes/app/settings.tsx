import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listAudit, listCatalog, saveCustomField } from "@/lib/crm/api-rest";
import { updateOrganization } from "@/lib/crm/api";
import { saveStages } from "@/lib/crm/api-actions";
import { when } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Field, PageTitle } from "@/components/crm/bits";
import type { Stage } from "@/lib/crm/types";

export const Route = createFileRoute("/app/settings")({ component: SettingsPage });

const TONES = ["slate", "sky", "blue", "violet", "teal", "emerald", "amber", "orange", "green", "rose", "stone", "red"];

function SettingsPage() {
  const { workspace, refresh } = useCrm();
  const role = workspace?.me.role ?? "executive";
  const canConfigure = role === "owner" || role === "admin";
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [slots, setSlots] = useState("");
  const [stages, setStages] = useState<Stage[]>([]);
  const [fields, setFields] = useState<{ id: string; label: string; field_type: string }[]>([]);
  const [label, setLabel] = useState("");
  const [fieldType, setFieldType] = useState("text");
  const [audit, setAudit] = useState<{ action: string; entity: string; detail: string; at: string }[]>([]);

  useEffect(() => {
    if (!workspace) return;
    setName(workspace.org.name);
    setIndustry(workspace.org.industry);
    setTimezone(workspace.org.timezone);
    setSlots(workspace.org.webinarSlots.join(", "));
    setStages(workspace.stages);
  }, [workspace]);

  useEffect(() => {
    listCatalog().then((catalog) => setFields(catalog.fields)).catch(() => {});
    if (canConfigure) listAudit().then(setAudit).catch(() => {});
  }, [canConfigure, workspace?.org.id]);

  if (!workspace) return null;

  return (
    <div className="space-y-4">
      <PageTitle title="Settings" subtitle={`${workspace.org.name} · ${workspace.org.plan === "pro" ? "Pro flag" : "Free"}. Billing is not connected.`} />
      <Card className="p-4">
        <h2 className="text-lg font-bold">Workspace</h2>
        {canConfigure ? (
          <form
            className="mt-3 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              updateOrganization({ data: { name, industry, timezone, slots, plan: "" } })
                .then(() => { toast.success("Workspace updated"); refresh(); })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
            }}
          >
            <Field label="Name"><input className={controlClass} value={name} onChange={(event) => setName(event.target.value)} required /></Field>
            <Field label="What you sell"><input className={controlClass} value={industry} onChange={(event) => setIndustry(event.target.value)} /></Field>
            <Field label="Timezone"><input className={controlClass} value={timezone} onChange={(event) => setTimezone(event.target.value)} /></Field>
            <Field label="Webinar slots"><input className={controlClass} value={slots} onChange={(event) => setSlots(event.target.value)} placeholder="2:00 PM, 8:00 PM" /></Field>
            <Button type="submit" className="sm:col-span-2 sm:w-fit">Save workspace</Button>
          </form>
        ) : (
          <p className="mt-2 text-sm text-muted">Only an owner or admin can change workspace settings.</p>
        )}
        {role === "owner" ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <p className="text-sm text-muted">Plan flag only raises the custom-field cap. No card is charged.</p>
            <Button
              variant="soft"
              onClick={() => {
                updateOrganization({
                  data: { name: workspace.org.name, industry: workspace.org.industry, timezone: workspace.org.timezone, slots: workspace.org.webinarSlots.join(","), plan: workspace.org.plan === "pro" ? "free" : "pro" },
                })
                  .then(() => { toast.success("Plan flag updated"); refresh(); })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not update the flag."));
              }}
            >
              {workspace.org.plan === "pro" ? "Switch back to Free" : "Set Pro flag"}
            </Button>
          </div>
        ) : null}
      </Card>

      <Card className="p-4">
        <h2 className="text-lg font-bold">Pipeline stages</h2>
        <p className="mt-1 text-sm text-muted">Keep at least one open stage. A stage with leads cannot be removed.</p>
        <div className="mt-3 space-y-2">
          {stages.map((stage, index) => (
            <div key={stage.id || index} className="grid gap-2 sm:grid-cols-[1fr_8rem_8rem_auto]">
              <input className={controlClass} value={stage.name} disabled={!canConfigure} onChange={(event) => setStages(stages.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} />
              <select className={controlClass} value={stage.outcome} disabled={!canConfigure} onChange={(event) => setStages(stages.map((item, i) => i === index ? { ...item, outcome: event.target.value } : item))}>
                <option value="open">Open</option>
                <option value="won">Won</option>
                <option value="lost">Lost</option>
              </select>
              <select className={controlClass} value={stage.tone} disabled={!canConfigure} onChange={(event) => setStages(stages.map((item, i) => i === index ? { ...item, tone: event.target.value } : item))}>
                {TONES.map((tone) => <option key={tone} value={tone}>{tone}</option>)}
              </select>
              {canConfigure ? (
                <Button variant="ghost" onClick={() => setStages(stages.filter((_, i) => i !== index))}>Remove</Button>
              ) : null}
            </div>
          ))}
        </div>
        {canConfigure ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="soft" onClick={() => setStages([...stages, { id: "", name: "New stage", position: stages.length, tone: "slate", outcome: "open" }])}>Add stage</Button>
            <Button
              onClick={() => {
                saveStages({ data: { stages: stages.map((stage) => ({ id: stage.id, name: stage.name, tone: stage.tone, outcome: stage.outcome })) } })
                  .then(() => { toast.success("Pipeline saved"); refresh(); })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save stages."));
              }}
            >
              Save stages
            </Button>
          </div>
        ) : null}
      </Card>

      <Card className="p-4">
        <h2 className="text-lg font-bold">Custom fields</h2>
        <p className="mt-1 text-sm text-muted">Free workspaces keep 3 fields. The Pro flag removes the cap. There is no payment integration.</p>
        <ul className="mt-3 space-y-1 text-sm">
          {fields.map((field) => <li key={field.id}>{field.label} <span className="text-muted">· {field.field_type}</span></li>)}
          {fields.length === 0 ? <li className="text-muted">None yet.</li> : null}
        </ul>
        {canConfigure ? (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveCustomField({ data: { label, fieldType } })
                .then(() => { toast.success("Field added"); setLabel(""); listCatalog().then((catalog) => setFields(catalog.fields)); })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not add the field."));
            }}
          >
            <Field label="Label"><input className={controlClass} value={label} onChange={(event) => setLabel(event.target.value)} /></Field>
            <Field label="Type">
              <select className={controlClass} value={fieldType} onChange={(event) => setFieldType(event.target.value)}>
                <option value="text">Text</option>
                <option value="number">Number</option>
              </select>
            </Field>
            <Button type="submit">Add field</Button>
          </form>
        ) : null}
      </Card>

      {canConfigure ? (
        <Card className="p-4">
          <h2 className="text-lg font-bold">Audit log</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {audit.map((row, index) => (
              <li key={`${row.at}-${index}`} className="flex flex-wrap justify-between gap-2 border-t border-line py-2">
                <span><span className="font-semibold">{row.action}</span> {row.entity} {row.detail}</span>
                <span className="text-muted">{when(row.at)}</span>
              </li>
            ))}
            {audit.length === 0 ? <li className="text-muted">No audit rows yet.</li> : null}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
