import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { ProductSinLoteSwitches } from "./product-sin-lote-switch";

it("son dos switches separados: Sin lote y, abajo, Sin vencimiento", () => {
  const prendidos = (sinLote: boolean, sinVencimiento: boolean) => {
    const html = renderToStaticMarkup(
      <ProductSinLoteSwitches
        sinLote={sinLote}
        sinVencimiento={sinVencimiento}
        onSinLote={() => {}}
        onSinVencimiento={() => {}}
      />,
    );
    expect(html.indexOf("Sin lote<")).toBeLessThan(
      html.indexOf("Sin vencimiento<"),
    );
    return [...html.matchAll(/<input[^>]*>/g)].map(([input]) =>
      input.includes('checked=""'),
    );
  };
  expect(prendidos(true, false)).toEqual([true, false]);
  expect(prendidos(false, true)).toEqual([false, true]);
});
