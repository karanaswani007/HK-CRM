import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { BrandMark, Button, controlClass, Field, SoftTech } from "@/components/crm/bits";

export const Route = createFileRoute("/login")({ component: LoginPage });

function authMessage(mode: "in" | "up", message: string) {
  const text = message.toLowerCase();
  if (mode === "up" && (text.includes("exist") || text.includes("already") || text.includes("unique"))) {
    return "This email is already registered. Sign in with the same email and password — one account per person.";
  }
  if (mode === "in" && (text.includes("invalid") || text.includes("credential") || text.includes("password") || text.includes("user"))) {
    return "That email and password do not match. Use the password from when you registered.";
  }
  return message;
}

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("up");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      if (mode === "up") {
        if (name.trim().length < 2) throw new Error("Add your name.");
        if (password.length < 8) throw new Error("Use at least 8 characters.");
        const result = await authClient.signUp.email({ email: email.trim(), password, name: name.trim() });
        if (result.error) throw new Error(authMessage("up", result.error.message || "Could not create the account."));
        await navigate({ to: "/onboarding" });
      } else {
        const result = await authClient.signIn.email({ email: email.trim(), password });
        if (result.error) throw new Error(authMessage("in", result.error.message || "Could not sign in."));
        await navigate({ to: "/app" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-line bg-card p-6 shadow-card">
        <BrandMark />
        <h1 className="mt-6 text-2xl font-extrabold">{mode === "up" ? "Create your account" : "Sign in"}</h1>
        <p className="mt-1 text-sm text-muted">
          Register once with your email and password. After that, those two fields are all you need. No Google or X.
        </p>
        <form className="mt-5 space-y-3" onSubmit={submit}>
          {mode === "up" ? (
            <Field label="Name">
              <input className={controlClass} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
          ) : null}
          <Field label="Email">
            <input className={controlClass} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password">
            <input
              className={controlClass}
              type="password"
              autoComplete={mode === "up" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </Field>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={pending}>{pending ? "Please wait…" : mode === "up" ? "Create account" : "Sign in"}</Button>
        </form>
        <button type="button" className="mt-4 text-sm font-semibold text-primary" onClick={() => { setMode(mode === "up" ? "in" : "up"); setError(""); }}>
          {mode === "up" ? "I already registered — sign in" : "First time? Create an account"}
        </button>
        <p className="mt-2 text-sm">
          <Link to="/forgot-password" className="text-muted underline-offset-2 hover:underline">Forgot password</Link>
        </p>
        <SoftTech className="mt-6" />
      </div>
    </main>
  );
}
