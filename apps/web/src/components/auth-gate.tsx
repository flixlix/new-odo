import { Button } from "@odo-bike/ui";
import { useState, type FormEvent } from "react";
import type { OAuthProvider, WebAuthSession } from "../lib/auth-session";

type AuthGateProps = {
  auth: WebAuthSession;
};

type OtpStep = "email" | "code";

export function AuthGate({ auth }: AuthGateProps) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<OtpStep>("email");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onOAuth(provider: OAuthProvider) {
    setBusy(true);
    setStatus(null);
    try {
      const result = await auth.signInWithOAuth(provider);
      if (result.error) {
        setStatus(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onSendCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const result = await auth.sendEmailOtp(email);
      if (result.error) {
        setStatus(result.error);
        return;
      }
      setStep("code");
      setStatus("Enter the 6-digit code from your email.");
    } finally {
      setBusy(false);
    }
  }

  async function onVerifyCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const result = await auth.verifyEmailOtp(email, code);
      if (result.error) {
        setStatus(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Sign in to odo"
      className="mt-8 max-w-md space-y-6 border-t border-border pt-8"
    >
      <div className="space-y-2">
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Sign in to generate
        </h2>
        <p className="text-sm text-muted-foreground">
          Apple, Google, or email code — one credential path per Account.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={busy}
          onClick={() => void onOAuth("apple")}
        >
          Continue with Apple
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={busy}
          onClick={() => void onOAuth("google")}
        >
          Continue with Google
        </Button>
      </div>

      {step === "email" ? (
        <form className="space-y-3" onSubmit={(event) => void onSendCode(event)}>
          <label className="block space-y-1.5 text-sm">
            <span className="text-muted-foreground">Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </label>
          <Button type="submit" disabled={busy || !email.trim()}>
            Email me a code
          </Button>
        </form>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => void onVerifyCode(event)}
        >
          <label className="block space-y-1.5 text-sm">
            <span className="text-muted-foreground">6-digit code</span>
            <input
              type="text"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono tracking-[0.3em] text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || code.trim().length !== 6}>
              Verify code
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setStep("email");
                setCode("");
                setStatus(null);
              }}
            >
              Use a different email
            </Button>
          </div>
        </form>
      )}

      {status ? (
        <p className="text-sm text-muted-foreground" role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}
