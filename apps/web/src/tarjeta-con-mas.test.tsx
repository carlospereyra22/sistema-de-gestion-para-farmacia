import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { RENGLONES_A_LA_VISTA, TarjetaConMas } from "./tarjeta-con-mas";

const render = (cantidad: number) =>
  renderToStaticMarkup(
    <TarjetaConMas
      titulo="Deudas"
      tituloCompleto="Deudas con Droguería del Sur"
      icono={null}
      items={Array.from({ length: cantidad }, (_, i) => `renglón ${i + 1}.`)}
      claseLista=""
      clave={(item) => item}
      renglon={(item) => item}
    />,
  );

it("muestra los primeros renglones y ofrece ver más", () => {
  const html = render(RENGLONES_A_LA_VISTA + 1);
  expect(html).toContain("Ver más");
  expect(html).toContain(`renglón ${RENGLONES_A_LA_VISTA}.`);
  expect(html).not.toContain(`renglón ${RENGLONES_A_LA_VISTA + 1}.`);
});

it("si entran todos no ofrece ver más", () => {
  expect(render(RENGLONES_A_LA_VISTA)).not.toContain("Ver más");
});
