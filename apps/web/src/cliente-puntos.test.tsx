import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { ClientePuntos } from "./cliente-puntos";
import type { PuntosCliente } from "./lib/puntos-api";

const dibujar = (inicial?: PuntosCliente) =>
  renderToStaticMarkup(
    <ClientePuntos
      token="t"
      organizationId="o"
      customerId="c"
      inicial={inicial}
      puedeAjustar={false}
      onAviso={() => undefined}
    />,
  );

it("con los puntos leídos junto con la ficha no pasa por «Cargando» (SISTEMA-194)", () => {
  const html = dibujar({
    saldo: 120,
    reservado: 0,
    disponible: 120,
    porVencer: null,
    movimientos: [],
    total: 0,
    pagina: 1,
    paginas: 1,
    pedidosCatalogo: [],
  });
  expect(html).toContain("120");
  expect(html).not.toContain("Cargando");
});

it("si no se pudieron leer, los pide el recuadro", () => {
  expect(dibujar()).toContain("Cargando");
});
