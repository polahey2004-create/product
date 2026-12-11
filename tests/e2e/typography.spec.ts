import { expect, test, type Page } from "@playwright/test";

async function getRenderedFonts(page: Page, selector: string) {
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");

  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector,
  });
  if (!nodeId) {
    await session.detach();
    throw new Error("Элемент " + selector + " не найден");
  }

  const { fonts } = await session.send("CSS.getPlatformFontsForNode", {
    nodeId,
  });
  await session.detach();

  return fonts.map((font: { familyName: string }) => font.familyName);
}

async function getDeclaredHeadingSpacing(page: Page, selector: string) {
  return page.locator(selector).first().evaluate(() => {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          if (
            rule instanceof CSSStyleRule &&
            rule.selectorText === ".type-heading"
          ) {
            return rule.style.getPropertyValue("letter-spacing").trim();
          }
        }
      } catch {
        continue;
      }
    }

    return "";
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("заголовки используют общий токен RoadRadio 400", async ({ page }) => {
  for (const selector of ["h1", "#invitations-heading", "article h3"]) {
    const heading = page.locator(selector).first();
    const style = await heading.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        family: computed.fontFamily,
        weight: computed.fontWeight,
        transform: computed.textTransform,
        spacing: computed.letterSpacing,
      };
    });

    expect(style.family).toContain("RoadRadio");
    expect(style.family).toContain("Arial");
    expect(style.family).toContain("sans-serif");
    expect(style.weight).toBe("400");
    expect(style.transform).toBe("uppercase");
    expect(["normal", "0px"]).toContain(style.spacing);
    expect(await getDeclaredHeadingSpacing(page, selector)).toBe("0px");
  }
});

test("на macOS заголовок действительно отрисован установленным RoadRadio", async ({
  page,
}) => {
  test.skip(
    process.platform !== "darwin" || Boolean(process.env.CI),
    "Локальная RoadRadio проверяется на macOS вне CI.",
  );

  for (const selector of ["h1", "#invitations-heading", "article h3"]) {
    const families = await getRenderedFonts(page, selector);
    expect(
      families.some((family) => family.toLowerCase().includes("roadradio")),
    ).toBe(true);
  }
});

test("при недоступной RoadRadio браузер использует резервную гарнитуру", async ({
  page,
}) => {
  await page.addStyleTag({
    content:
      '.type-heading { font-family: "__RoadRadioUnavailableForTest__", Arial, sans-serif !important; }',
  });

  const styleFamily = await page
    .locator("h1")
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(styleFamily).toContain("Arial");

  const families = await getRenderedFonts(page, "h1");
  expect(families.length).toBeGreaterThan(0);
  expect(
    families.some(
      (family) => family !== "__RoadRadioUnavailableForTest__",
    ),
  ).toBe(true);

  if (process.platform === "darwin" && !process.env.CI) {
    expect(
      families.some((family) => family.toLowerCase() === "arial"),
    ).toBe(true);
  }
});

test("карточка использует 22 px на мобильном и не переполняет экран", async ({
  page,
}) => {
  for (const [width, expectedSize] of [
    [375, "22px"],
    [768, "24px"],
    [1440, "24px"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });

    const title = page.locator("article h3").first();
    await expect(title).toHaveCSS("font-size", expectedSize);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBe(0);
  }
});

test("главный заголовок переносится на узком экране и занимает одну строку на десктопе", async ({
  page,
}) => {
  const heading = page.locator("h1");
  await expect(heading).toHaveClass(/text-display/);

  const viewports = [
    [375, false],
    [768, false],
    [1024, true],
    [1152, true],
    [1280, true],
    [1440, true],
  ] as const;

  for (const fontMode of ["configured", "fallback"] as const) {
    if (fontMode === "fallback") {
      await page.addStyleTag({
        content:
          '.type-heading { font-family: "__RoadRadioUnavailableForTest__", Arial, sans-serif !important; }',
      });
    }

    for (const [width, shouldBeSingleLine] of viewports) {
      await page.setViewportSize({ width, height: 900 });

      const lineCount = await heading.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getClientRects().length;
      });

      if (shouldBeSingleLine) {
        expect(lineCount, `${fontMode}, ${width}px`).toBe(1);
      } else {
        expect(lineCount, `${fontMode}, ${width}px`).toBeGreaterThan(1);
      }

      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.scrollWidth - window.innerWidth,
            ),
          { message: `Горизонтальное переполнение: ${fontMode}, ${width}px` },
        )
        .toBe(0);
    }
  }
});
