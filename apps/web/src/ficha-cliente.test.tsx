import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { FichaClienteVista } from "./ficha-cliente";
import type { Party } from "./lib/api";

it("la ficha del cliente muestra sus datos arriba, también los que faltan", () => {
  const html = renderToStaticMarkup(
    <FichaClienteVista
      token="t"
      organizationId="o"
      cliente={
        {
          id: "e4839ffd-0000-0000-0000-000000000000",
          name: "prueba",
          active: true,
          billingPhone: "+54 9 376 412-3456",
          notes: "Prefiere genéricos",
        } as Party
      }
      listaDePrecios="Precio general"
      onVolver={() => undefined}
      onEditar={() => undefined}
      onAviso={() => undefined}
    />,
  );
  for (const texto of [
    "Clientes",
    "CUIT / CUIL / DNI",
    "Condición frente al IVA",
    "Domicilio",
    "Teléfono",
    "Correo",
    "Lista de precios",
    "Precio general",
    "Sin cargar",
    "https://wa.me/5493764123456",
    "Prefiere genéricos",
    "Ficha e4839ffd",
  ])
    expect(html).toContain(texto);
});
