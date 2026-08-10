# Desktop ritual dock / sticky

Part of: [Desktop web layout & flow](../map.md)

Type: grilling  
Status: resolved  
Blocked by: 01, 04

## Question

On the desktop control deck (≥860px), do Generate and the ritual controls stay **docked/sticky** as the Preview plane or in-shell secondary content scrolls or grows — or do they scroll away with the rail?

Settle only the desktop dock behavior needed for the layout spec. Phone column below 860px is out of this ticket (no phone redesign). Motion beyond a simple stick/pin is out unless it is required to make the dock readable.

## Answer

### Desktop dock (≥860px)

- The **whole ritual rail** is a fixed column (brand → Mood → this-generate knobs → Generate → ghosts).
- **Only the Preview plane** (or in-shell secondary that replaces it) scrolls; the page/body does not carry the rail away.
- Same dock when Library / Connections / Account replace the plane (ritual remains inert per [Secondary surfaces framing](./03-secondary-surfaces-framing.md)).

### Tall rail

- If rail content exceeds the viewport, the rail **scrolls internally as one unit**.
- Generate may scroll out of view inside the rail — no second sticky pin and no compact Generate affordance when it does.

### Post-generate on the plane

- Quiet overlays (mono stats / Save / Export) stay **pinned on the plane** so they remain reachable while map/path content underneath may pan or scroll as needed.

### Out of ticket

- Phone column below 860px.
- Dock entrance/scroll motion beyond this pin/scroll model.
