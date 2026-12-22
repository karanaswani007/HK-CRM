import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Shell } from "@/components/crm/shell";
import { CrmProvider, useCrm } from "@/components/crm/provider";

export const Route = createFileRoute("/app")({ component: AppRoute });

function Boot() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas">
      <div>
        <p className="text-sm font-semibold text-primary">HK CRM</p>
        <p className="mt-2 text-sm text-muted">Opening your workspace…</p>
      </div>
    </main>
  );
}

function Ready() {
  const { workspace, loading, error } = useCrm();
  if (loading) return <Boot />;
  if (error) {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <p className="max-w-md text-center text-sm text-danger">{error}</p>
      </main>
    );
  }
  if (!workspace) return <Navigate to="/onboarding" />;
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

function AppRoute() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <Boot />;
  if (!user) return <RedirectToSignIn />;
  return (
    <CrmProvider>
      <Ready />
    </CrmProvider>
  );
}
