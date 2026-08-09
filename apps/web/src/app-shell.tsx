import { Button } from "@odo-bike/ui";
import { AuthGate } from "./components/auth-gate";
import { useAuth } from "./lib/auth";
import { canStartGenerate, shouldShowAuthGate } from "./lib/auth-gate";

export function AppShell() {
  const auth = useAuth();
  const session = auth.session;
  const showGate = shouldShowAuthGate({
    authRequired: auth.configured,
    session,
  });
  const canGenerate = canStartGenerate({
    authRequired: auth.configured,
    session,
  });

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,oklch(0.96_0.02_95),transparent_42%),linear-gradient(180deg,var(--background),oklch(0.97_0.01_100))] p-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="mb-2 font-display text-3xl font-bold tracking-tight">
              odo
            </h1>
            <p className="text-muted-foreground">
              {auth.rider
                ? "Signed in — Start → Mood → Generate lands next."
                : "Product web shell — sign in to generate Loops."}
            </p>
          </div>
          {auth.session ? (
            <Button
              type="button"
              variant="ghost"
              disabled={!auth.auth}
              onClick={() => {
                void auth.auth?.signOut();
              }}
            >
              Sign out
            </Button>
          ) : null}
        </div>

        {auth.loading ? (
          <p className="mt-8 text-sm text-muted-foreground" role="status">
            Checking Account…
          </p>
        ) : null}

        {showGate && auth.auth ? <AuthGate auth={auth.auth} /> : null}

        <div className="mt-8">
          <Button type="button" disabled={!canGenerate || auth.loading}>
            Generate
          </Button>
          {showGate ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Generate stays off until you sign in with an Account.
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}
