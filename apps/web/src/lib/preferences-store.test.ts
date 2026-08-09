import { describe, expect, it } from "vitest";
import { createMemoryPreferencesStore } from "./preferences-store";

describe("PreferencesStore memory adapter", () => {
  it("seeds Scenic / Auto / Road and last-write-wins on upsert", async () => {
    const store = createMemoryPreferencesStore("rider-a");
    await expect(store.getPreferences()).resolves.toMatchObject({
      riderId: "rider-a",
      defaultMood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });

    const first = await store.upsertPreferences({
      defaultMood: "Quiet",
      distanceMode: "Short",
      bikeStyle: "Gravel",
    });
    const second = await store.upsertPreferences({
      defaultMood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Road",
    });

    expect(new Date(second.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(first.updatedAt).getTime(),
    );
    await expect(store.getPreferences()).resolves.toMatchObject({
      defaultMood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Road",
    });
  });
});
