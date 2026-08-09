import type { Connection, ConnectionStatus } from "@odo-bike/domain";
import { Button } from "@odo-bike/ui";

export type ConnectionSettingsProps = {
  garmin: Connection | null;
  busy?: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
};

export function ConnectionSettings({
  garmin,
  busy = false,
  onConnect,
  onDisconnect,
}: ConnectionSettingsProps) {
  const status: ConnectionStatus | "missing" = garmin?.status ?? "missing";
  const connected = status === "connected";

  return (
    <section className="space-y-3" aria-label="Connections">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Connections
        </h2>
        <p className="text-sm text-muted-foreground">
          Garmin is optional. GPX Export never requires a Connection.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 py-3">
        <div>
          <p className="font-medium">Garmin</p>
          <p className="font-mono text-xs text-muted-foreground">
            {connected
              ? "Connected — Courses publish stays paused until partner access opens."
              : "Not connected — connect to show Garmin in the Export sheet."}
          </p>
        </div>
        {connected ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onDisconnect}
          >
            Disconnect Garmin
          </Button>
        ) : (
          <Button type="button" size="sm" disabled={busy} onClick={onConnect}>
            Connect Garmin
          </Button>
        )}
      </div>
    </section>
  );
}
