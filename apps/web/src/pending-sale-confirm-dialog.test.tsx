import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PendingSaleConfirmDialog } from "./pending-sale-confirm-dialog";

it("identifica el destino y deja claro que la venta se descartará", () => {
  const html = renderToStaticMarkup(
    <PendingSaleConfirmDialog
      action="branch"
      currentBranch="Casa Central"
      nextBranch="Prueba"
      onCancel={() => undefined}
      onConfirm={() => undefined}
    />,
  );
  expect(html).toContain("¿Cambiar de sucursal?");
  expect(html).toContain("Casa Central");
  expect(html).toContain("Prueba");
  expect(html).toContain("Descartar y cambiar");
  expect(html).toContain("Seguir con la venta");
});

it("también avisa al pasar a otra empresa (SISTEMA-178)", () => {
  const html = renderToStaticMarkup(
    <PendingSaleConfirmDialog
      action="empresa"
      currentBranch="Casa Central"
      nextBranch="Pañalera Sol"
      onCancel={() => undefined}
      onConfirm={() => undefined}
    />,
  );
  expect(html).toContain("¿Cambiar de empresa?");
  expect(html).toContain("Pañalera Sol");
  expect(html).toContain("Descartar y cambiar");
});
