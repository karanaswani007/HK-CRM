import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listNotifications, markNotifications } from "@/lib/crm/api-rest";
import { when } from "@/lib/crm/format";
import { useCrm } from "@/components/crm/provider";
import { Button, Card, Empty, PageTitle } from "@/components/crm/bits";

export const Route = createFileRoute("/app/notifications")({ component: NotificationsPage });

function NotificationsPage() {
  const { refresh } = useCrm();
  const [items, setItems] = useState<{ id: string; title: string; body: string; read: boolean; createdAt: string }[]>([]);
  const [overdue, setOverdue] = useState(0);
  const [error, setError] = useState("");

  function load() {
    listNotifications()
      .then((result) => {
        setItems(result.items);
        setOverdue(result.overdue);
        setError("");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load notifications."));
  }

  useEffect(() => { load(); }, []);

  return (
    <div>
      <PageTitle
        title="Notifications"
        subtitle="Inbox items are stored for your account. Overdue follow-ups are counted live."
        action={
          <Button
            variant="soft"
            onClick={() => {
              markNotifications()
                .then(() => { toast.success("Marked read"); load(); refresh(); })
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : "Could not update."));
            }}
          >
            Mark all read
          </Button>
        }
      />
      {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
      <Card className="mb-4 p-4">
        <p className="text-sm">
          <span className="font-semibold">{overdue}</span> overdue follow-ups in your access.{" "}
          <Link to="/app/follow-ups" className="font-semibold text-primary">Open the list</Link>
        </p>
      </Card>
      {items.length === 0 ? <Empty title="No notifications" body="Imports, invites and reminders you receive will show up here." /> : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className={`rounded-2xl border border-line bg-card p-4 ${item.read ? "opacity-70" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{item.title}</p>
                <span className="text-xs text-muted">{when(item.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
