import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PermisosPersonaDialog } from "./permisos-persona-dialog";

describe("ventana de permisos de una persona (SISTEMA-152)", () => {
  const html = renderToStaticMarkup(
    <PermisosPersonaDialog
      nombre="Daniel Abraham"
      rol="Cajero"
      codigosDelRol={["SALE_READ", "SALE_MANAGE", "CASH_MANAGE"]}
      inicial={["SALE_READ", "SALE_MANAGE", "SALE_DISCOUNT"]}
      modulos={{}}
      onClose={() => undefined}
      onGuardar={async () => undefined}
    />,
  );

  it("dice que sigue siendo de su rol y cuánto se ajustó", () => {
    expect(html).toContain("Permisos de Daniel Abraham");
    expect(html).toContain("Sigue siendo Cajero");
    expect(html).toContain("1 permiso más y 1 permiso menos que el rol");
  });

  it("lista lo que se suma y lo que se saca", () => {
    expect(html).toContain("Además del rol puede");
    expect(html).toContain("Hacer descuentos");
    expect(html).toContain("No puede, aunque el rol sí");
    expect(html).toContain("Abrir y cerrar la caja");
    expect(html).toContain("Volver a los del rol");
  });
});
