import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { createWorkspace, getWorkspace } from "@/lib/crm/api";
import { Button, controlClass, Field, SoftTech } from "@/components/crm/bits";

export const Route = createFileRoute("/onboarding")({ component: Onboarding });

function Onboarding() {
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [sample, setSample] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [hasOrg, setHasOrg] = useState(false);

  useEffect(() => {
    if (!user) return;
    getWorkspace().then((ws) => {
      if (ws.ready) setHasOrg(true);
    }).catch(() => {});
  }, [user]);

  if (isPending) return <main className="grid min-h-screen place-items-center">Loading account…</main>;
  if (!user) return <RedirectToSignIn />;
  if (hasOrg) return <Navigate to="/app" />;

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 py-10">
      <form
        className="w-full max-w-lg rounded-3xl border border-line bg-card p-6 shadow-card"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          setError("");
          createWorkspace({ data: { name, industry, withSample: sample } })
            .then(() => navigate({ to: "/app" }))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not create the workspace."))
            .finally(() => setPending(false));
        }}
      >
        <p className="text-sm font-semibold text-primary">New organization</p>
        <h1 className="mt-2 text-3xl font-extrabold">Name the workspace</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          You will be the owner. Teammates only see this book after you invite their email.
        </p>
        <div className="mt-5 space-y-3">
          <Field label="Workspace name">
            <input className={controlClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Northstar Sales" required />
          </Field>
          <Field label="What you sell (optional)">
            <input className={controlClass} value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="Workshops, consulting, courses" />
          </Field>
          <label className="flex items-start gap-3 rounded-2xl bg-canvas p-3 text-sm">
            <input type="checkbox" className="mt-1 size-4" checked={sample} onChange={(e) => setSample(e.target.checked)} />
            <span>
              <span className="font-semibold">Load a sample sales book</span>
              <span className="mt-1 block text-muted">Adds leads, follow-ups, packages and a webinar so the dashboard is usable immediately. You can delete them.</span>
            </span>
          </label>
        </div>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        <Button type="submit" className="mt-5 w-full" disabled={pending}>{pending ? "Creating…" : "Create free workspace"}</Button>
        <SoftTech className="mt-6" />
      </form>
    </main>
  );
}
