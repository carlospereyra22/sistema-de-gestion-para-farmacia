import { expect, it, afterEach } from "vitest";
import { almacenEnMemoria, usarAlmacen } from "./almacen-local";
import { guardarRespuesta, usarAlcance } from "./cache-local";
import { apiBaseUrl } from "./api";
import { resumenReciente } from "./inicio-api";

afterEach(() => {
  usarAlcance(undefined);
  usarAlmacen(undefined);
});
it("sólo anticipa el resumen reciente del operador, empresa y sucursal", async () => {
  usarAlmacen(almacenEnMemoria());
  usarAlcance("a");
  await guardarRespuesta(
    apiBaseUrl + "/organizations/o/branches/b/reports/summary",
    Response.json({ salesTodayCount: 1, salesTodayMinor: "10", stockUnits: 3 }),
  );
  expect(await resumenReciente("o", "b")).toMatchObject({ stockUnits: 3 });
  expect(await resumenReciente("o", "otra")).toBeUndefined();
  expect(await resumenReciente("otra", "b")).toBeUndefined();
  expect(await resumenReciente("o", "b", Date.now() + 301000)).toBeUndefined();
  expect(await resumenReciente("o", "b", Date.now() - 10000)).toBeUndefined();
  usarAlcance("b");
  expect(await resumenReciente("o", "b")).toBeUndefined();
});
