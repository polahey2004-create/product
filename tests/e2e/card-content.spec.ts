import { expect, test } from "@playwright/test";

const longInvitation = {
  title:
    "ПРОБЕЖКА И\u00a0В\u00a0ПАРКЕ И\u00a0НА\u00a0НАБЕРЕЖНОЙ ДЛЯ\u00a0НАЧИНАЮЩИХ С\u00a0КОМАНДОЙ ДРУЗЕЙ",
  author: "@организатор_открытого_фестиваля_и_мастер-классов",
  location:
    "ВХОД В\u00a0ПАРК И\u00a0У\u00a0НАБЕРЕЖНОЙ С\u00a0ПЛОЩАДИ, САНКТ-ПЕТЕРБУРГ, 2 ЭТАЖ, ЗАЛ 18",
};

test("длинные данные карточки переносятся без обрезания и наложений на мобильном, планшете и десктопе", async ({
  page,
}) => {
  await page.goto("/?demo=success");
  const card = page.getByRole("article").first();
  const defaultHeight = await card.evaluate(
    (element) => element.getBoundingClientRect().height,
  );
  expect(defaultHeight).toBeGreaterThanOrEqual(143);

  for (const fontMode of ["RoadRadio", "Arial fallback"]) {
    const fallbackStyle =
      fontMode === "Arial fallback"
        ? await page.addStyleTag({
            content:
              ".invitation-card .type-heading, .invitation-card__date { font-family: Arial, sans-serif !important; }",
          })
        : undefined;

    for (const width of [320, 375, 425, 768, 1440]) {
      await page.setViewportSize({ width, height: 1100 });
      await card.evaluate((element, values) => {
        element.querySelector(".invitation-card__title")!.textContent =
          values.title;
        element.querySelector(".invitation-card__author > span")!.textContent =
          values.author;
        element.querySelector(".invitation-card__location")!.textContent =
          values.location;
      }, longInvitation);

      const layout = await card.evaluate((element) => {
        const cardRect = element.getBoundingClientRect();
        const title = element.querySelector(".invitation-card__title")!;
        const author = element.querySelector(".invitation-card__author > span")!;
        const date = element.querySelector(".invitation-card__date")!;
        const footer = element.querySelector(".invitation-card__footer")!;
        const location = element.querySelector(".invitation-card__location")!;
        const action = element.querySelector(".invitation-action")!;

        function textRects(node: Element) {
          const range = document.createRange();
          range.selectNodeContents(node);
          return Array.from(range.getClientRects());
        }

        function rect(node: Element) {
          return node.getBoundingClientRect();
        }

        function insideCard(rectangle: DOMRect) {
          return (
            rectangle.left >= cardRect.left - 1 &&
            rectangle.right <= cardRect.right + 1 &&
            rectangle.top >= cardRect.top - 1 &&
            rectangle.bottom <= cardRect.bottom + 1
          );
        }

        function intersects(first: DOMRect, second: DOMRect) {
          return (
            first.left < second.right &&
            first.right > second.left &&
            first.top < second.bottom &&
            first.bottom > second.top
          );
        }

        const authorRects = textRects(author);
        const titleRects = textRects(title);
        const locationRects = textRects(location);
        const dateRect = rect(date);
        const footerRect = rect(footer);
        const actionRect = rect(action);
        const titleLineHeight = Number.parseFloat(
          getComputedStyle(title).lineHeight,
        );
        const titleRowTops = titleRects
          .map(({ top }) => Math.round(top * 100) / 100)
          .filter((top, index, rows) => rows.indexOf(top) === index)
          .sort((first, second) => first - second);
        const titleRowsOverlap = titleRowTops.some(
          (top, index) =>
            index > 0 && top - titleRowTops[index - 1] < titleLineHeight - 0.25,
        );

        return {
          cardHeight: cardRect.height,
          authorDateOverlap: authorRects.some((item) =>
            intersects(item, dateRect),
          ),
          titleFooterOverlap: titleRects.some((item) =>
            intersects(item, footerRect),
          ),
          titleRowsOverlap,
          locationActionOverlap: locationRects.some((item) =>
            intersects(item, actionRect),
          ),
          allContentInsideCard: [
            ...authorRects,
            ...titleRects,
            ...locationRects,
            dateRect,
            actionRect,
          ].every(insideCard),
          buttonHeight: actionRect.height,
          pageScrollWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
        };
      });

      const context = `${fontMode}, ${width}px`;
      expect(layout.cardHeight, context).toBeGreaterThan(143);
      expect(layout.authorDateOverlap, `${context}: автор и дата`).toBe(false);
      expect(layout.titleFooterOverlap, `${context}: название и нижний ряд`).toBe(
        false,
      );
      expect(layout.titleRowsOverlap, `${context}: строки названия`).toBe(false);
      expect(layout.locationActionOverlap, `${context}: место и кнопка`).toBe(
        false,
      );
      expect(layout.allContentInsideCard, `${context}: содержимое карточки`).toBe(
        true,
      );
      expect(layout.buttonHeight, `${context}: кнопка`).toBe(
        width < 768 ? 44 : 30,
      );
      expect(layout.pageScrollWidth, `${context}: горизонтальная прокрутка`).toBe(
        layout.viewportWidth,
      );
    }

    await fallbackStyle?.evaluate((style) =>
      style.parentNode?.removeChild(style),
    );
  }
});
