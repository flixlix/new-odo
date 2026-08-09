import { describe, expect, it } from "vitest";
import { buttonVariants } from "./button.js";

describe("@odo-bike/ui Button", () => {
  it("applies Kinetic primary classes for the default variant", () => {
    expect(buttonVariants({ variant: "default" })).toContain("bg-primary");
    expect(buttonVariants({ variant: "default" })).toContain(
      "text-primary-foreground",
    );
  });

  it("exposes outline and ghost variants for product chrome", () => {
    expect(buttonVariants({ variant: "outline" })).toContain("border-border");
    expect(buttonVariants({ variant: "ghost" })).toContain("hover:bg-muted");
  });
});
