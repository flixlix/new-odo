export function MapAbout() {
  return (
    <section
      aria-label="About map data"
      className="rounded-md border border-border bg-card/60 p-4 text-sm text-muted-foreground"
    >
      <h2 className="font-display text-base font-semibold text-foreground">
        About
      </h2>
      <p className="mt-2">
        Preview uses MapLibre GL JS with odo&apos;s shared Kinetic daylight style.
        Basemap tiles for dogfood come from OpenFreeMap (OpenStreetMap data).
      </p>
      <p className="mt-2">
        ©{" "}
        <a
          className="underline underline-offset-2 hover:text-foreground"
          href="https://www.openstreetmap.org/copyright"
          rel="noreferrer"
          target="_blank"
        >
          OpenStreetMap
        </a>{" "}
        contributors ·{" "}
        <a
          className="underline underline-offset-2 hover:text-foreground"
          href="https://openfreemap.org/"
          rel="noreferrer"
          target="_blank"
        >
          OpenFreeMap
        </a>
        . Commercial ship targets Stadia Maps Starter+ with the same Kinetic style.
      </p>
    </section>
  );
}
