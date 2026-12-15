import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { activeNavigationHref, NAVIGATION_ITEMS, navigationIcon } from "@/lib/navigation";

describe("author navigation artwork", () => {
  it("maps nested application routes to one active section", () => {
    expect(activeNavigationHref("/assistant/history")).toBe("/assistant");
    expect(activeNavigationHref("/favorites")).toBe("/favorites");
    expect(activeNavigationHref("/account/settings")).toBe("/account");
    expect(activeNavigationHref("/")).toBe("/");
    expect(activeNavigationHref("/invitations/example")).toBe("/");
  });

  it("uses the matching lime and pink Figma asset for the active state", () => {
    for (const item of NAVIGATION_ITEMS) {
      expect(navigationIcon(item.href, false, "lime")).toBe(item.icons.default);
      expect(navigationIcon(item.href, true, "lime")).toBe(item.icons.lime);
      expect(navigationIcon(item.href, true, "pink")).toBe(item.icons.pink);
      for (const asset of Object.values(item.icons)) {
        expect(existsSync(resolve(process.cwd(), "public", asset.slice(1)))).toBe(true);
      }
    }
  });
});
