import { Button } from "@odo-bike/ui";

export function AppShell() {
  return (
    <main className="min-h-screen p-8">
      <h1 className="mb-2 font-display text-3xl font-bold tracking-tight">
        odo
      </h1>
      <p className="mb-6 text-muted-foreground">
        Product web shell — Start → Mood → Generate lands next.
      </p>
      <Button type="button">Generate</Button>
    </main>
  );
}
