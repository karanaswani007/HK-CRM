import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { inviteMember, listTeam, updateMember } from "@/lib/crm/api-rest";
import { ROLE_LABEL } from "@/lib/crm/constants";
import { useCrm } from "@/components/crm/provider";
import { Avatar, Button, Card, controlClass, Empty, Field, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/team")({ component: TeamPage });

function TeamPage() {
  const { workspace } = useCrm();
  const canConfigure = workspace?.me.role === "owner" || workspace?.me.role === "admin";
  const [data, setData] = useState<Awaited<ReturnType<typeof listTeam>> | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("executive");
  const [error, setError] = useState("");

  function load() {
    listTeam()
      .then((result) => { setData(result); setError(""); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the team."));
  }

  useEffect(() => { load(); }, []);

  return (
    <div>
      <PageTitle title="Team" subtitle="Invites do not send email. The person joins this workspace when they sign in with the same address." />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          {data?.members.map((member) => (
            <Card key={member.id} className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={member.name} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{member.name} {!member.active ? <span className="text-xs text-danger">Inactive</span> : null}</p>
                  <p className="text-xs text-muted">{member.hidden ? "Hidden" : member.email || "No email"} · {member.linked ? "Signed in" : "Waiting to sign in"}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">{member.rate}%</p>
                  <p className="text-xs text-muted">{member.converted}/{member.total} converted · {member.openFollowups} open</p>
                </div>
              </div>
              {canConfigure && member.role !== "owner" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    className="h-10 rounded-full border border-line bg-card px-3 text-sm"
                    value={member.role}
                    onChange={(event) => {
                      updateMember({ data: { id: member.id, role: event.target.value, active: member.active } })
                        .then(() => { toast.success("Role updated"); load(); })
                        .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not update."));
                    }}
                  >
                    {workspace?.me.role === "owner" ? <option value="admin">Admin</option> : null}
                    <option value="manager">Manager</option>
                    <option value="executive">Executive</option>
                  </select>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      updateMember({ data: { id: member.id, role: member.role, active: !member.active } })
                        .then(() => { toast.success(member.active ? "Access paused" : "Access restored"); load(); })
                        .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not update."));
                    }}
                  >
                    {member.active ? "Deactivate" : "Reactivate"}
                  </Button>
                </div>
              ) : (
                <p className="mt-2 text-xs font-semibold text-muted">{ROLE_LABEL[member.role] ?? member.role}</p>
              )}
            </Card>
          ))}
          {data && data.members.length === 0 ? <Empty title="No teammates" body="Invite someone with the form." /> : null}
          {canConfigure && data && data.invites.length > 0 ? (
            <Card className="p-4">
              <h2 className="text-sm font-bold">Pending invites</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {data.invites.map((invite) => (
                  <li key={invite.id} className="flex justify-between gap-3">
                    <span>{invite.email}</span>
                    <span className="text-muted">{ROLE_LABEL[invite.role] ?? invite.role} · {invite.status}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
        {canConfigure ? (
          <Card className="h-fit p-4">
            <h2 className="text-lg font-bold">Invite</h2>
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                inviteMember({ data: { email, role } })
                  .then((result) => {
                    toast.success(result.note);
                    setEmail("");
                    load();
                  })
                  .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not invite."));
              }}
            >
              <Field label="Email"><input className={controlClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></Field>
              <Field label="Role">
                <select className={controlClass} value={role} onChange={(event) => setRole(event.target.value)}>
                  {workspace?.me.role === "owner" ? <option value="admin">Admin</option> : null}
                  <option value="manager">Manager</option>
                  <option value="executive">Sales executive</option>
                </select>
              </Field>
              <p className="text-xs leading-5 text-muted">Executives only see leads assigned to them or created by them. Managers can assign work. Admins can change settings.</p>
              <Button type="submit" className="w-full">Create invite</Button>
            </form>
          </Card>
        ) : (
          <Card className="h-fit p-4 text-sm text-muted">Only an owner or admin can invite people or change roles.</Card>
        )}
      </div>
    </div>
  );
}
