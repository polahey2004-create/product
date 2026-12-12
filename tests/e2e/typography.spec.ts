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

async function getDeclaredHeadingSpacing(
  page: Page,
  selector: string,
  ruleSelector = ".type-heading",
) {
  return page.locator(selector).first().evaluate((_, ruleSelector) => {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          if (
            rule instanceof CSSStyleRule &&
            rule.selectorText === ruleSelector
          ) {
            return rule.style.getPropertyValue("letter-spacing").trim();
          }
        }
      } catch {
        continue;
      }
    }

    return "";
  }, ruleSelector);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/?demo=success");
});

test("заголовки и дата карточки используют общий токен RoadRadio 400", async ({ page }) => {
  for (const selector of [
    "h1",
    "#invitations-heading",
    "article h3",
    ".invitation-card__date",
  ]) {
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
    if (selector === ".invitation-card__date") {
      expect(await heading.evaluate((element) => getComputedStyle(element).fontSize)).toBe("18px");
    }
    if (selector !== ".invitation-card__date") {
      expect(await getDeclaredHeadingSpacing(page, selector)).toBe("0px");
    }
  }
});

test("на macOS заголовок действительно отрисован установленным RoadRadio", async ({
  page,
}) => {
  test.skip(
    process.platform !== "darwin" || Boolean(process.env.CI),
    "Локальная RoadRadio проверяется на macOS вне CI.",
  );

  for (const selector of [
    "h1",
    "#invitations-heading",
    "article h3",
    ".invitation-card__date",
  ]) {
    const families = await getRenderedFonts(page, selector);
    expect(
      families.some((family) => family.toLowerCase().includes("roadradio")),
    ).toBe(true);
  }
});

test("кнопка сохраняет макетный размер на десктопе и удобную область на мобильном", async ({
  page,
}) => {
  const action = page.locator(".invitation-action").first();
  for (const [width, expectedHeight] of [
    [375, 44],
    [768, 30],
    [1440, 30],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const size = await action.evaluate((element) => {
      const { width, height } = element.getBoundingClientRect();
      return { width: Math.round(width), height: Math.round(height) };
    });
    expect(size, `${width}px`).toEqual({ width: 129, height: expectedHeight });
  }
});

test("ручные значения интерлиньяжа заголовков и дополнительного текста сохранены", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });

  const ratios = await page.evaluate(() => {
    function ratio(selector: string) {
      const element = document.querySelector(selector)!;
      const style = getComputedStyle(element);
      return (
        Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize)
      );
    }

    return {
      heading: ratio("h1"),
      eventTitle: ratio(".invitation-card__title"),
      details: ratio(".invitation-card__location"),
    };
  });

  expect(ratios.heading).toBeCloseTo(1.1, 2);
  expect(ratios.eventTitle).toBeCloseTo(0.9, 2);
  expect(ratios.details).toBeCloseTo(1.15, 2);
});

test("текстовые зоны карточки контрастны на оригинальной металлической текстуре", async ({
  page,
}) => {
  const cardTexture = await page
    .locator("article")
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(cardTexture).toContain("/textures/card-metal-lime.png");
  expect(cardTexture).not.toContain("gradient");

  const ratios = await page.evaluate(async () => {
    const image = new Image();
    image.src = "/textures/card-metal-lime.png";
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Не удалось прочитать текстуру карточки");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const luminance = (r: number, g: number, b: number) => {
      const channels = [r, g, b].map((value) => {
        const channel = value / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const percentile = (
      xStart: number,
      xEnd: number,
      yStart: number,
      yEnd: number,
      percent: number,
    ) => {
      const samples: number[] = [];
      for (let y = Math.floor(yStart * canvas.height); y < yEnd * canvas.height; y++) {
        for (let x = Math.floor(xStart * canvas.width); x < xEnd * canvas.width; x++) {
          const index = (y * canvas.width + x) * 4;
          samples.push(luminance(pixels[index], pixels[index + 1], pixels[index + 2]));
        }
      }
      samples.sort((a, b) => a - b);
      return samples[Math.floor(samples.length * percent)];
    };

    const titleLuminance = percentile(0.03, 0.78, 0.44, 0.69, 0.05);
    const locationLuminance = percentile(0.02, 0.52, 0.76, 0.96, 0.05);
    const dateLuminance = percentile(0.68, 0.97, 0.06, 0.3, 0.95);
    return {
      title: (titleLuminance + 0.05) / 0.05,
      location: (locationLuminance + 0.05) / 0.05,
      date: 1.05 / (dateLuminance + 0.05),
    };
  });

  expect(ratios.title).toBeGreaterThanOrEqual(4.5);
  expect(ratios.location).toBeGreaterThanOrEqual(4.5);
  expect(ratios.date).toBeGreaterThanOrEqual(4.5);
});

test("основной текст и кнопки фактически используют локальный Inter с кириллицей", async ({
  page,
}) => {
  await page.evaluate(() => document.fonts.ready);

  for (const selector of [
    ".search-input",
    ".invitation-card__author",
    ".invitation-action",
  ]) {
    const families = await getRenderedFonts(page, selector);
    expect(
      families.some((family) => family.toLowerCase().includes("inter")),
      `${selector} должен быть отрисован локальным Inter`,
    ).toBe(true);
  }

  const weights = await page.evaluate(() => ({
    regular: getComputedStyle(
      document.querySelector(".invitation-card__author")!,
    ).fontWeight,
    bold: getComputedStyle(document.querySelector(".invitation-action")!)
      .fontWeight,
  }));
  expect(weights).toEqual({ regular: "400", bold: "700" });
});

test("дата, автор и местоположение карточки используют типографические токены", async ({
  page,
}) => {
  const sizes = await page.evaluate(() =>
    Object.fromEntries(
      [
        ["date", ".invitation-card__date"],
        ["author", ".invitation-card__author"],
        ["location", ".invitation-card__location"],
      ].map(([name, selector]) => [
        name,
        getComputedStyle(document.querySelector(selector)!).fontSize,
      ]),
    ),
  );

  expect(sizes).toEqual({ date: "18px", author: "12px", location: "12px" });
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
    [320, false],
    [375, false],
    [425, false],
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
