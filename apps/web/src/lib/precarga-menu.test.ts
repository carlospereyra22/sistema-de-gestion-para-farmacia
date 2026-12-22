import { beforeEach, expect, it, vi } from "vitest";
import type { MemoriaDePantallas } from "./memoria-de-pantallas";

const { cola, mensajes, preventa, pedidos } = vi.hoisted(() => ({
  cola: [] as Array<() => Promise<void>>,
  mensajes: vi.fn(),
  preventa: vi.fn(),
  pedidos: vi.fn(),
}));
vi.mock("./pedidos-de-pantalla", () => ({
  enFondo: (tarea: () => Promise<void>) => {
    cola.push(tarea);
    return Promise.resolve();
  },
}));
const vistas = vi.hoisted(() => ({
  vistaTesoreria: vi.fn(),
  vistaContabilidad: vi.fn(),
}));
vi.mock("../finanzas/api", () => vistas);
vi.mock("./mensajes-api", () => ({ mensajesApi: { bandeja: mensajes } }));
vi.mock("./pedidos-api", () => ({ getPedidosUnificados: pedidos }));
vi.mock("./preventa-api", () => ({ preventaApi: { contexto: preventa } }));
vi.mock("./api", () => ({}));
vi.mock("./subscription-status", () => ({}));
import { precargarMenu } from "./precarga-menu";

const permisos = {
  tesoreria: false,
  contabilidad: false,
  administracion: false,
  clientes: false,
  conCuentas: false,
  mensajes: false,
  pedidos: false,
  preventa: false,
};
const memoria = (): MemoriaDePantallas => ({
  inventario: {},
  compras: {},
  ofertas: {},
  productos: { pagina: {}, metricas: {} },
  pagar: { pagina: {}, opciones: {} },
});
beforeEach(() => {
  cola.length = 0;
  vi.clearAllMocks();
});

it("no pide módulos sin acceso y descarta tareas al cambiar de sesión", async () => {
  const vista = memoria();
  precargarMenu("t", "o", vista, permisos);
  expect(cola).toHaveLength(0);
  const cancelar = precargarMenu("t", "o", vista, {
    ...permisos,
    mensajes: true,
  });
  expect(cola).toHaveLength(1);
  cancelar();
  await cola[0]!();
  expect(mensajes).not.toHaveBeenCalled();
});

it("la bandeja abierta gana a una precarga demorada", async () => {
  const vista = memoria();
  mensajes.mockResolvedValue([{ id: "viejo" }]);
  precargarMenu("t", "o", vista, { ...permisos, mensajes: true });
  const respuesta = cola[0]!();
  vista.mensajes = [];
  await respuesta;
  expect(vista.mensajes).toEqual([]);
});

it("los pedidos de sólo catálogo no consultan el equipo de preventa", async () => {
  const vista = memoria();
  pedidos.mockResolvedValue({ origenes: { preventa: false }, items: [] });
  precargarMenu("t", "o", vista, { ...permisos, pedidos: true });
  await cola[0]!();
  expect(vista.pedidos?.datos.items).toEqual([]);
  expect(preventa).not.toHaveBeenCalled();
});

it("una lectura anticipada de Tesorería no reemplaza el saldo confirmado ni consulta el diario", async () => {
  const vista = memoria();
  vistas.vistaTesoreria.mockResolvedValue({
    resumen: { saldoTotalMinor: "200" },
  });
  precargarMenu("t", "o", vista, { ...permisos, tesoreria: true });
  const enCurso = cola[0]!();
  vista.tesoreria = {
    desde: "2026-12-22",
    saldoTotalMinor: "450",
    ingresosHoyMinor: "450",
    egresosHoyMinor: "0",
    cuentas: [],
  };
  await enCurso;
  expect(vista.tesoreria.saldoTotalMinor).toBe("450");
  expect(vistas.vistaContabilidad).not.toHaveBeenCalled();
});
it("sin datos no instala un diario vacío como si estuviera confirmado", async () => {
  const vista = memoria();
  vistas.vistaContabilidad.mockResolvedValue({ diario: null, periodos: [] });
  precargarMenu("t", "o", vista, { ...permisos, contabilidad: true });
  await cola[0]!();
  expect(vista.diario).toBeUndefined();
  expect(vista.pendientes).toBeUndefined();
  expect(vistas.vistaTesoreria).not.toHaveBeenCalled();
});
