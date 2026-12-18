import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../lib/auth";
import { Alert, Brand, Button, Field, Input, ThemeToggle } from "../components/ui";

export default function AuthPage() {
  const { signIn, register } = useAuth();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";

  function validate() {
    const e: Record<string, string> = {};
    if (isRegister && name.trim().length < 2) e.name = "Enter your full name";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = "Enter a valid email address";
    if (!password) e.password = "Enter your password";
    else if (isRegister && password.length < 10) e.password = "Use at least 10 characters";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setServerError("");
    if (!validate()) return;
    setBusy(true);
    try {
      if (isRegister) await register(name.trim(), email.trim(), password);
      else await signIn(email.trim(), password);
    } catch (err) {
      setServerError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: "signin" | "register") {
    setMode(next);
    setErrors({});
    setServerError("");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <div role="tablist" aria-label="Authentication" className="mb-6 grid grid-cols-2 rounded-lg bg-surface-2 p-1 text-sm font-medium">
            {(["signin", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`h-9 rounded-md transition-colors ${mode === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
              >
                {m === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {serverError && <Alert>{serverError}</Alert>}
            {isRegister && (
              <Field label="Full name" error={errors.name}>
                {({ id, describedBy, invalid }) => (
                  <Input id={id} aria-describedby={describedBy} invalid={invalid} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                )}
              </Field>
            )}
            <Field label="Email" error={errors.email}>
              {({ id, describedBy, invalid }) => (
                <Input id={id} aria-describedby={describedBy} invalid={invalid} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              )}
            </Field>
            <Field label="Password" error={errors.password} hint={isRegister ? "At least 10 characters." : undefined}>
              {({ id, describedBy, invalid }) => (
                <div className="relative">
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    type={show ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink"
                  >
                    {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </button>
                </div>
              )}
            </Field>
            <Button type="submit" block loading={busy}>
              {isRegister ? "Create account" : "Sign in"}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
