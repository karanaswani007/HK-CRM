import { createFileRoute, Link } from "@tanstack/react-router";
import { SoftTech } from "@/components/crm/bits";

export const Route = createFileRoute("/forgot-password")({
  component: function Forgot() {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas px-4">
        <div className="max-w-md rounded-3xl border border-line bg-card p-6 shadow-card">
          <h1 className="text-2xl font-extrabold">Password reset isn’t available</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            This app does not email password resets, and there is no Google or X sign-in. Use the email and password from your one-time registration. If you still have a session, an owner can change the password from Profile.
          </p>
          <Link to="/login" className="mt-5 inline-flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">
            Back to sign in
          </Link>
          <SoftTech className="mt-6" />
        </div>
      </main>
    );
  },
});
