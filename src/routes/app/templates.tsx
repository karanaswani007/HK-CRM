import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listCatalog, saveTemplate } from "@/lib/crm/api-rest";
import { applyTemplate } from "@/lib/crm/phone";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Empty, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/templates")({ component: TemplatesPage });

type Template = { id: string; name: string; category: string; language: string; body: string };

function TemplatesPage() {
  const { workspace } = useCrm();
  const canEdit = workspace?.me.role === "owner" || workspace?.me.role === "admin" || workspace?.me.role === "manager";
  const [rows, setRows] = useState<Template[]>([]);
  const [draft, setDraft] = useState({ id: "", name: "", category: "initial", language: "english", body: "" });
  const [error, setError] = useState("");

  function load() {
    listCatalog()
      .then((catalog) => { setRows(catalog.templates); setError(""); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load templates."));
  }

  useEffect(() => { load(); }, []);

  const preview = applyTemplate(draft.body || "Hi {{name}}", {
    name: "Asha",
    package: "the program",
    sender: workspace?.displayName || "you",
    org: workspace?.org.name || "your team",
    city: "Pune",
    webinar_time: workspace?.org.webinarSlots[0] || "2:00 PM",
  });

  return (
    <div>
      <PageTitle title="Message templates" subtitle="Tokens: {{name}} {{package}} {{sender}} {{org}} {{city}} {{webinar_time}}. Sending still happens in WhatsApp on your phone." />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-3">
          {rows.length === 0 ? <Empty title="No templates" body="Add a message your team can reuse." /> : null}
          {rows.map((template) => (
            <Card key={template.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{template.name}</p>
                  <p className="text-xs text-muted">{template.category} · {template.language}</p>
                </div>
                {canEdit ? (
                  <button type="button" className="text-sm font-semibold text-primary" onClick={() => setDraft(template)}>Edit</button>
                ) : null}
              </div>
              <p className="mt-3 text-sm leading-6 whitespace-pre-wrap">{template.body}</p>
            </Card>
          ))}
        </div>
        {canEdit ? (
          <Card className="h-fit p-4">
            <h2 className="text-lg font-bold">{draft.id ? "Edit template" : "New template"}</h2>
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                saveTemplate({ data: draft })
                  .then(() => {
                    toast.success("Template saved");
                    setDraft({ id: "", name: "", category: "initial", language: "english", body: "" });
                    load();
                  })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
              }}
            >
              <Field label="Name"><input className={controlClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></Field>
              <Field label="Category">
                <select className={controlClass} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                  <option value="initial">Initial</option>
                  <option value="webinar">Webinar</option>
                  <option value="followup">Follow-up</option>
                  <option value="payment">Payment</option>
                  <option value="general">General</option>
                </select>
              </Field>
              <Field label="Language">
                <select className={controlClass} value={draft.language} onChange={(event) => setDraft({ ...draft, language: event.target.value })}>
                  <option value="english">English</option>
                  <option value="hinglish">Hinglish</option>
                </select>
              </Field>
              <Field label="Message"><textarea className={`${controlClass} h-36 py-2`} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} required /></Field>
              <div className="rounded-xl bg-canvas p-3 text-sm">
                <p className="text-xs font-semibold text-muted">Preview</p>
                <p className="mt-1 whitespace-pre-wrap">{preview}</p>
              </div>
              <Button type="submit" className="w-full">Save template</Button>
            </form>
          </Card>
        ) : <Card className="h-fit p-4 text-sm text-muted">Ask a manager to change templates. You can still use them on a lead.</Card>}
      </div>
    </div>
  );
}
