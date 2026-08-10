import { Button } from "@odo-bike/ui";

export type AccountPanelProps = {
  email?: string | null;
  onSignOut: () => void;
};

export function AccountPanel({ email, onSignOut }: AccountPanelProps) {
  return (
    <section className="space-y-4" aria-label="Account">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Account
        </h2>
        <p className="text-sm text-muted-foreground">
          {email
            ? `Signed in as ${email}.`
            : "Signed in. Session identity for this Rider."}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          onSignOut();
        }}
      >
        Sign out
      </Button>
    </section>
  );
}
