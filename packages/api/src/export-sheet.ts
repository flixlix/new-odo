import type {
  ConnectionStatus,
  ExportKind,
} from "@odo-bike/domain";

export const GARMIN_COURSES_PUBLISH_ENABLED = false;

export const STRAVA_ROUTEBUILDER_GUIDE_URL =
  "https://www.strava.com/routes/new" as const;

export type ExportSheetAction = {
  id: ExportKind;
  kind: ExportKind;
  label: string;
  description: string;
  enabled: boolean;
  href?: string;
};

export type ExportSheetInput = {
  garminConnectionStatus: ConnectionStatus | null;
};

export function exportSheetActions(
  input: ExportSheetInput,
): ExportSheetAction[] {
  const actions: ExportSheetAction[] = [
    {
      id: "gpx",
      kind: "gpx",
      label: "Download GPX",
      description:
        "Always available. No Connection required — save the file for any bike computer or app.",
      enabled: true,
    },
  ];

  if (input.garminConnectionStatus === "connected") {
    actions.push({
      id: "garmin_course",
      kind: "garmin_course",
      label: "Send to Garmin Connect",
      description: GARMIN_COURSES_PUBLISH_ENABLED
        ? "Publishes a Course to Garmin Connect. Sync your device separately to ride it."
        : "Garmin Courses publish is paused until partner access is approved. GPX still works.",
      enabled: GARMIN_COURSES_PUBLISH_ENABLED,
    });
  }

  actions.push({
    id: "strava_guided",
    kind: "strava_guided",
    label: "Import to Strava…",
    description:
      "Download GPX, then upload it in Strava Routebuilder on the web. odo does not connect to Strava or upload Activities.",
    enabled: true,
    href: STRAVA_ROUTEBUILDER_GUIDE_URL,
  });

  return actions;
}

export type GarminCoursePublishResult =
  | { ok: true; externalCourseId: string }
  | { ok: false; reason: "inactive" | "not_connected" };

export async function publishGarminCourse(input: {
  connectionStatus: ConnectionStatus | null;
  routeName: string;
}): Promise<GarminCoursePublishResult> {
  if (input.connectionStatus !== "connected") {
    return { ok: false, reason: "not_connected" };
  }
  if (!GARMIN_COURSES_PUBLISH_ENABLED) {
    return { ok: false, reason: "inactive" };
  }
  return {
    ok: true,
    externalCourseId: `fixture-course:${input.routeName}`,
  };
}
