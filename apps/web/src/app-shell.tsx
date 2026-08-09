import { Button } from "@odo/ui";

export function AppShell() {
  return (
    <main
      style={{
        minHeight: "100vh",
        margin: 0,
        padding: "32px",
        background: "var(--background)",
        color: "var(--foreground)",
        fontFamily: "var(--font-ui)",
      }}
    >
      <h1
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "2rem",
          margin: "0 0 8px",
        }}
      >
        odo
      </h1>
      <p style={{ color: "var(--muted)", margin: "0 0 24px" }}>
        Product web shell — Start → Mood → Generate lands next.
      </p>
      <Button type="button">Generate</Button>
    </main>
  );
}
