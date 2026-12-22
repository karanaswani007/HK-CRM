import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { switchOrganization, updateProfile } from "@/lib/crm/api";
import { ROLE_LABEL } from "@/lib/crm/constants";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, controlClass, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/profile")({ component: ProfilePage });

function ProfilePage() {
  const { workspace, refresh } = useCrm();
  const [displayName, setDisplayName] = useState("");
  const [theme, setTheme] = useState("light");

  useEffect(() => {
    if (!workspace) return;
    setDisplayName(workspace.displayName);
    setTheme(workspace.theme === "dark" ? "dark" : "light");
  }, [workspace]);

  if (!workspace) return null;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle title="Profile" subtitle={workspace.email} />
      <Card className="p-4">
        <p className="text-sm text-muted">{ROLE_LABEL[workspace.me.role] ?? workspace.me.role} in {workspace.org.name}</p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            updateProfile({ data: { displayName, theme } })
              .then(() => { toast.success("Profile saved"); refresh(); })
              .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not save."));
          }}
        >
          <Field label="Display name"><input className={controlClass} value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></Field>
          <Field label="Theme">
            <select className={controlClass} value={theme} onChange={(event) => setTheme(event.target.value)}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </Field>
          <Button type="submit">Save profile</Button>
        </form>
      </Card>
      {workspace.organizations.length > 1 ? (
        <Card className="p-4">
          <h2 className="text-lg font-bold">Workspaces</h2>
          <ul className="mt-3 space-y-2">
            {workspace.organizations.map((org) => (
              <li key={org.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{org.name} <span className="text-muted">· {ROLE_LABEL[org.role] ?? org.role}</span></span>
                {org.id === workspace.org.id ? <span className="text-xs font-semibold text-good">Active</span> : (
                  <Button
                    variant="soft"
                    onClick={() => {
                      switchOrganization({ data: { organizationId: org.id } })
                        .then(() => { toast.success("Workspace switched"); refresh(); })
                        .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not switch."));
                    }}
                  >
                    Switch
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
