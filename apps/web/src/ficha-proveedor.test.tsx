import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { FichaProveedorVista } from "./ficha-proveedor";
import type { Party } from "./lib/api";

const proveedor = {
  id: "p1",
  name: "Droguería del Sur",
  taxId: "30-12345678-9",
  phone: "+54 351 555-1234",
  email: "ventas@example.invalid",
  contactName: "Marta",
  accountEnabled: true,
  accountTermDays: 30,
  minimumPurchaseMinor: "15000000",
  active: true,
} as Party;

it("la ficha del proveedor abre con sus datos y la vuelta al listado", () => {
  const html = renderToStaticMarkup(
    <FichaProveedorVista
      token="t"
      organizationId="o"
      proveedor={proveedor}
      puedeEditar
      onVolver={() => undefined}
      onEditar={() => undefined}
    />,
  );
  for (const texto of [
    "Proveedores",
    "Droguería del Sur",
    "Cuenta corriente",
    "Plazo habitual",
    "30 días",
    "Compra mínima",
    "150.000,00",
    "Persona de contacto",
    "https://wa.me/543515551234",
    "30-12345678-9",
    "Marta",
    "tel:+543515551234",
    "Editar proveedor",
    "Cargando la ficha…",
  ])
    expect(html).toContain(texto);
});

it("sin permiso para editar no ofrece el botón", () => {
  const html = renderToStaticMarkup(
    <FichaProveedorVista
      token="t"
      organizationId="o"
      proveedor={{
        ...proveedor,
        accountEnabled: false,
        minimumPurchaseMinor: null,
      }}
      puedeEditar={false}
      onVolver={() => undefined}
      onEditar={() => undefined}
    />,
  );
  expect(html).toContain("Sin cuenta corriente");
  expect(html).toContain("No tiene");
  // Los datos que faltan se ven como "Sin cargar", no se esconden.
  expect(html).toContain("Sin cargar");
  expect(html).not.toContain("Editar proveedor");
});
