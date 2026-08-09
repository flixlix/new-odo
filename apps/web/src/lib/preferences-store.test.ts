import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createMemoryPreferencesStore,
  createSupabasePreferencesStore,
} from "./preferences-store";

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

describe("PreferencesStore supabase ensureRider", () => {
  it("upserts riders with ignoreDuplicates so PostgREST does not require UPDATE", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const from = vi.fn().mockReturnValue({ upsert });
    const client = { from } as unknown as SupabaseClient;
    const store = createSupabasePreferencesStore(client, "rider-a");

    await store.ensureRider?.();

    expect(from).toHaveBeenCalledWith("riders");
    expect(upsert).toHaveBeenCalledWith(
      { id: "rider-a" },
      { onConflict: "id", ignoreDuplicates: true },
    );
  });
});
