import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getWorkspace } from "@/lib/crm/api";
import type { Workspace, WorkspaceResponse } from "@/lib/crm/types";

type CrmState = {
  workspace: Workspace | null;
  loading: boolean;
  error: string;
  refresh: () => void;
};

const Ctx = createContext<CrmState>({ workspace: null, loading: true, error: "", refresh: () => {} });

export function CrmProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<WorkspaceResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    getWorkspace()
      .then((result) => {
        if (!live) return;
        setData(result);
        setError("");
        if (result.ready) document.documentElement.classList.toggle("dark", result.theme === "dark");
      })
      .catch((err: unknown) => {
        if (!live) return;
        setError(err instanceof Error ? err.message : "Could not load the workspace.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [tick]);

  const workspace = data && data.ready ? data : null;
  return <Ctx.Provider value={{ workspace, loading: loading && !data, error, refresh }}>{children}</Ctx.Provider>;
}

export function useCrm() {
  return useContext(Ctx);
}

export function useWorkspaceReady() {
  const ctx = useCrm();
  return ctx;
}
