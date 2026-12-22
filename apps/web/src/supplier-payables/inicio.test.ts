import { beforeEach, expect, it, vi } from "vitest";
import { apiFetch } from "../lib/api-fetch";
import {
  invalidarInicioPagar,
  opcionesDeInicio,
  precargarCuentasPorPagar,
  primeraPaginaPagar,
  type InicioPagar,
} from "./api";

vi.mock("../lib/api", () => ({
  apiBaseUrl: "/api/v1",
  bandejaDeLaPc: async () => [],
}));
vi.mock("../lib/api-fetch", () => ({
  apiFetch: vi.fn(),
  SinConexionError: class extends Error {},
}));
vi.mock("../lib/conectividad", () => ({
  conectividad: () => ({ enLinea: true }),
}));

const scope = { token: "t", organizationId: "org", branchId: "suc" };
const preparar = (): InicioPagar => ({ pagina: {}, opciones: {} });
const permisos = { today: "2026-12-22", canPay: true, canCreate: true };
const opciones = { ...permisos, suppliers: [], purchases: [] };
const factura = (id: string, balanceMinor: string, nextDueOn: string) => ({
  id,
  balanceMinor,
  nextDueOn,
  overdueMinor: "0",
  createdAt: "2026-12-22",
  supplierName: "Proveedor",
  pointOfSale: "",
  documentNumber: "",
});
const solicitud = vi.mocked(apiFetch);
beforeEach(() => {
  solicitud.mockReset();
});

it("prepara el saldo con centavos y las filas ordenadas de la copia sin otra consulta", async () => {
  const inicio = preparar();
  solicitud
    .mockResolvedValueOnce(
      Response.json({
        ...permisos,
        items: [
          factura("beta", "396133", "2027-01-20"),
          factura("alfa", "150000", "2027-01-15"),
        ],
      }),
    )
    .mockResolvedValueOnce(Response.json(opciones));
  const fondo = precargarCuentasPorPagar(scope, inicio);
  const pagina = primeraPaginaPagar(scope, inicio);
  const permisosDePantalla = opcionesDeInicio(scope, inicio);
  await fondo;
  expect(await pagina).toBe(inicio.pagina.datos);
  expect(await permisosDePantalla).toBe(inicio.opciones.datos);
  expect(inicio.pagina.datos?.items.map((i) => i.id)).toEqual(["alfa", "beta"]);
  expect(inicio.pagina.datos?.totalMinor).toBe("546133");
  expect(solicitud).toHaveBeenCalledTimes(2);
});

it("con cien saldadas pide el total al servidor para evitar una paginación incompleta", async () => {
  const inicio = preparar();
  solicitud
    .mockResolvedValueOnce(
      Response.json({
        ...permisos,
        items: Array.from({ length: 100 }, (_, i) =>
          factura(String(i), "0", "2026-12-22"),
        ),
      }),
    )
    .mockResolvedValueOnce(Response.json(opciones))
    .mockResolvedValueOnce(
      Response.json({
        ...permisos,
        items: [],
        total: 134,
        pages: 14,
        page: 1,
        totalMinor: "0",
        overdueMinor: "0",
      }),
    );
  await precargarCuentasPorPagar(scope, inicio);
  expect(inicio.pagina.datos?.total).toBe(134);
  expect(solicitud).toHaveBeenCalledTimes(3);
});

it("al registrar un pago descarta la lectura anterior aunque llegue después de la nueva", async () => {
  const inicio = preparar();
  let resolver!: (r: Response) => void;
  solicitud
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolver = resolve;
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ ...permisos, items: [], totalMinor: "0" }),
    );
  const anterior = primeraPaginaPagar(scope, inicio);
  await Promise.resolve();
  invalidarInicioPagar(inicio);
  await primeraPaginaPagar(scope, inicio);
  resolver(Response.json({ ...permisos, items: [], totalMinor: "150000" }));
  await anterior;
  expect(inicio.pagina.datos?.totalMinor).toBe("0");
});

it("si falla la red al volver conserva las deudas de la sucursal y permite reintentar", async () => {
  const inicio = preparar();
  solicitud
    .mockResolvedValueOnce(
      Response.json({ ...permisos, items: [], totalMinor: "546133" }),
    )
    .mockRejectedValueOnce(new Error("red"))
    .mockResolvedValueOnce(
      Response.json({ ...permisos, items: [], totalMinor: "396133" }),
    );
  await primeraPaginaPagar(scope, inicio);
  await expect(primeraPaginaPagar(scope, inicio)).rejects.toThrow("red");
  expect(inicio.pagina.datos?.totalMinor).toBe("546133");
  expect(preparar().pagina.datos).toBeUndefined();
  await primeraPaginaPagar(scope, inicio);
  expect(inicio.pagina.datos?.totalMinor).toBe("396133");
});

it("los permisos de una consulta anterior no pueden reactivar pagos después de perder el acceso", async () => {
  const inicio = preparar();
  let terminar!: (valor: Response) => void;
  solicitud
    .mockReturnValueOnce(
      new Promise((resolver) => {
        terminar = resolver;
      }),
    )
    .mockResolvedValueOnce(Response.json({ ...opciones, canPay: false }));
  const previo = opcionesDeInicio(scope, inicio);
  invalidarInicioPagar(inicio);
  await opcionesDeInicio(scope, inicio);
  terminar(Response.json(opciones));
  await previo;
  expect(inicio.opciones.datos?.canPay).toBe(false);
});
