import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("starts movements as income and restores income only after a successful save", () => {
  const source = readFileSync(
    new URL("./cash-workspace.tsx", import.meta.url),
    "utf8",
  );
  expect(source).toContain('useState<"IN" | "OUT">("IN")');
  const save = source.slice(
    source.indexOf("await createCashMovement("),
    source.indexOf('"No se pudo registrar el movimiento de caja."'),
  );
  // Primero los totales nuevos: el importe no se borra antes (SISTEMA-194).
  expect(save).toMatch(
    /movementRequest.current = null;[^;]*await done\(\);\s+setMovementType\("IN"\);/,
  );
  // Vuelve a "Ingreso" sólo si se guardó (con o sin conexión), nunca en el
  // error final.
  expect(save.indexOf('setMovementType("IN")')).toBeLessThan(
    save.indexOf("error(fallback(cause"),
  );
});
