import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Button } from "@/components/ui/button";

test("кнопка загрузки показывает индикатор, сообщает состояние и блокирует повторное нажатие", () => {
  const html = renderToStaticMarkup(
    createElement(Button, { loading: true, children: "Пойду!" }),
  );

  expect(html).toContain('aria-busy="true"');
  expect(html).toContain("disabled");
  expect(html).toContain('class="button-spinner"');
  expect(html).toContain("Пойду!");
});
