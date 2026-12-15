import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DeviceFrameArtwork } from "@/components/device-frame-artwork";

describe("device frame artwork", () => {
  it("uses the provided iPhone SVG as a non-interactive transparent frame", () => {
    const markup = renderToStaticMarkup(createElement(DeviceFrameArtwork));
    const artwork = readFileSync(
      new URL("../../public/device/iphone-17-pro-deep-blue.svg", import.meta.url),
      "utf8",
    );

    expect(markup).toContain('src="/device/iphone-17-pro-deep-blue.svg"');
    expect(markup).toContain('class="device-frame-artwork"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('alt=""');
    expect(artwork).toContain('width="440" height="916" viewBox="0 0 440 916"');
    expect(artwork).toContain('id="radarDisplayAperture"');
    expect(artwork).toContain('<rect x="19" y="21" width="402" height="874" rx="57" fill="black" />');
    expect(artwork).toContain("M1 192.6");
    expect(artwork).toContain("M433.5 288.6");
    expect(artwork).not.toContain('width="440" height="916" fill="#');

    const statusArtwork = readFileSync(
      new URL("../../public/device/iphone-17-pro-status.svg", import.meta.url),
      "utf8",
    );
    expect(statusArtwork).not.toContain('x="145" y="849.084" width="140" height="4.91597"');
  });
});
