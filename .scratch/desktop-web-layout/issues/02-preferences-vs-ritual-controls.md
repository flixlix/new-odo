# Preferences vs ritual controls

Part of: [Desktop web layout & flow](../map.md)

Type: grilling  
Status: resolved

## Question

How exactly do **Preferences** (synced defaults) and **this-generate** ritual controls relate in the desktop web UX?

Charting already locked direction: Preferences are defaults only; the ritual shows overrides for *this* generate; defaults are edited via a Preferences dialog/panel opened from quiet chrome (not a full settings IA).

This ticket sharpens that into spec-ready rules: which knobs appear on the ritual vs only in Preferences; how the dialog/panel is entered and dismissed; what “override for this generate” means when the rider changes Mood / distance / bike on the ritual; and what must be true so Preferences and Generate never read as duplicate stacked blocks again.

## Answer

### Ritual (this-generate)

- Controls on the ritual: **Mood** and **distance** only.
- Seeded from Preferences when Preferences first become available on signed-in load.
- Changing ritual knobs **never** writes Preferences.
- Overrides stick until the rider changes them again, or until Preferences **Save** reseeds them.
- No ritual “reset to defaults” control.
- **Bike** is not a ritual control. Show a quiet **read-only bike hint** (current Preferences bike style) that opens the Preferences modal.
- Generate request: Mood + distance from ritual state; `bikeStyle` **always** from Preferences (no this-generate bike override on desktop web).

### Preferences (synced defaults)

- Surface: a **modal dialog** (not an inline block, not a side panel, not a dedicated route for this spec).
- Entry: quiet chrome **and** the ritual bike hint — same modal. Exact chrome placement/label is for [Secondary surfaces framing](./03-secondary-surfaces-framing.md).
- Dialog edits all three defaults: default Mood, distance mode, bike style.
- **Save** → write Preferences + reseed ritual Mood + distance from the new defaults.
- **Cancel / Esc / backdrop** → discard dialog edits; Preferences and ritual unchanged.
- Modal blocks Generate while open.
- Background Preferences reload (focus/sync): bike hint follows latest Preferences; ritual Mood/distance overrides are **not** overwritten — only explicit Save reseeds.

### Anti-duplication

- Preferences controls never appear as an inline block stacked with the ritual on the same surface.
