import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";

import { FotoProducto } from "./foto-producto";
import { fijarRubro } from "./lib/palabras";

afterEach(() => fijarRubro(true));

it("sin foto, la pastilla sale sólo donde se venden medicamentos (SISTEMA-204)", () => {
  const sinFoto = () =>
    renderToStaticMarkup(
      <FotoProducto
        slug="x"
        productId="p"
        name="Pañal"
        hasImage={false}
        className=""
      />,
    );
  expect(sinFoto()).toContain("lucide-pill");
  fijarRubro(false);
  expect(sinFoto()).not.toContain("lucide-pill");
  expect(sinFoto()).toContain("lucide-package");
});
