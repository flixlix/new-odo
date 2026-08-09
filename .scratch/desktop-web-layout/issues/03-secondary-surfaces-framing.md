# Secondary surfaces framing

Part of: [Desktop web layout & flow](../map.md)

Type: grilling  
Status: resolved  
Blocked by: 01

## Question

Where do Library, Connections, and Account *live* in the desktop shell — framed only, not redesigned?

Given the composition locked in [Desktop ritual composition](./01-desktop-ritual-composition.md), decide the chrome model: persistent rail/nav, in-page secondary regions, or quiet entry points into panels/routes. Preferences is already a **modal** with quiet-chrome and ritual-adjacent entry ([Preferences vs ritual controls](./02-preferences-vs-ritual-controls.md)) — fit that entry into the same chrome story; do not reopen modal vs panel. Do not redesign list rows or Account internals — placement and reachability only.

## Answer

### Chrome

- Ghost cluster in the **ritual rail**, under Generate.
- Order: **Preferences · Library · Connections · Account**.
- **Preferences** in that cluster is the sole chrome entry — it is both quiet chrome and the ritual-adjacent affordance; same Preferences **modal** as [Preferences vs ritual controls](./02-preferences-vs-ritual-controls.md). No second Preferences control by the knobs.
- **Connections** is a first-class chrome peer (not nested under Account or Export-only).
- No separate deck-header Sign out; **Account** owns session identity + Sign out.
- Rejected: separate top/side nav strip; overflow-only Account menu; in-page stacked secondary regions on the generate deck.

### Opened surfaces (Library / Connections / Account)

- Share one **in-shell** presentation: content **replaces** the Preview plane (map/path not visible underneath).
- Ritual rail stays visible; Mood / distance / bike / Generate are **inert** until return.
- One secondary at a time — choosing another ghost **replaces** the plane (no stack). Preferences modal may open on top.
- Return via explicit **Back** / “Generate” on the surface **and** by toggling the active ghost closed.

### Framing only

- List rows, Connection management UI, and Account internals stay as they are for this ticket — placement and reachability only.
