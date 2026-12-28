import { beforeEach, describe, expect, it } from "vitest";
import { almacenEnMemoria, almacenLocal, usarAlmacen } from "./almacen-local";
import {
  PREFIJO_ACCESO,
  VIGENCIA_SIN_CONEXION_MS,
  borrarCopiaLocal,
  cerrarSesionLocal,
  guardarRespuesta,
  guardarSesion,
  leerSesion,
  respuestaGuardada,
  rutaApi,
  seGuarda,
  sesionVigente,
  usarAlcance,
} from "./cache-local";
import type { CurrentUserProfile } from "./api";

const base = "http://localhost:3000/api/v1";
const stock = `${base}/organizations/o1/branches/b1/inventory/stock`;
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json; charset=utf-8" },
  });
const perfil = (email: string): CurrentUserProfile => ({
  email,
  organizations: [{ organizationId: "o1" }],
});

describe("copia local", () => {
  beforeEach(() => {
    usarAlmacen(almacenEnMemoria());
    usarAlcance(undefined);
  });

  it("reconoce la ruta de la API con dominio o relativa (Netlify)", () => {
    expect(rutaApi(stock).ruta).toBe(
      "/organizations/o1/branches/b1/inventory/stock",
    );
    expect(rutaApi("/api/v1/organizations/o1/branches").ruta).toBe(
      "/organizations/o1/branches",
    );
    expect(
      rutaApi(`${base}/organizations/o1/catalog/products?branchId=b1`),
    ).toEqual({
      ruta: "/organizations/o1/catalog/products",
      consulta: "?branchId=b1",
    });
  });

  it("guarda las consultas de la farmacia, nunca las de sesión", () => {
    expect(seGuarda(stock, "GET")).toBe(true);
    for (const ruta of [
      "branches/b1/inventory/pagina?pagina=1",
      "finanzas/tesoreria/vista-previa",
      "finanzas/contabilidad/vista-previa",
      "reports/exportar/sales",
      "vinculo-arca/puntos",
      "vinculo-arca/puntos/b1/series",
    ])
      expect(seGuarda(`${base}/organizations/o1/${ruta}`, "GET")).toBe(false);
    expect(
      seGuarda(`${base}/organizations/o1/catalog/effective-prices?x=1`, "GET"),
    ).toBe(true);
    expect(seGuarda(stock, "POST")).toBe(false);
    expect(seGuarda(`${base}/organizations/o1/reports/overview`, "GET")).toBe(
      true,
    );
    expect(seGuarda(`${base}/organizations/o1/catalog/categories`, "GET")).toBe(
      true,
    );
    expect(seGuarda(`${base}/platform/organizations`, "GET")).toBe(false);
    expect(seGuarda(`${base}/auth/me`, "GET")).toBe(false);
  });

  it("no guarda las búsquedas ni las páginas de productos (SISTEMA-177)", () => {
    // Los indicadores y avisos de stock sí: Inicio y la campanita sin conexión.
    for (const ruta of ["metricas?branchId=b1", "alertas?branchId=b1&minimo=5"])
      expect(
        seGuarda(`${base}/organizations/o1/catalog/products/${ruta}`, "GET"),
      ).toBe(true);
    for (const ruta of [
      "buscar?texto=ibu",
      "por-ids?ids=x",
      "por-codigo?codigo=1",
    ])
      expect(
        seGuarda(`${base}/organizations/o1/catalog/products/${ruta}`, "GET"),
      ).toBe(false);
    expect(seGuarda(`${stock}?productIds=a,b`, "GET")).toBe(false);
    expect(
      seGuarda(
        `${base}/organizations/o1/catalog/effective-prices?priceListId=l&productIds=a`,
        "GET",
      ),
    ).toBe(false);
    expect(
      seGuarda(`${base}/organizations/o1/catalog/products?branchId=b1`, "GET"),
    ).toBe(true);
  });

  it("guarda lo que muestra la pantalla de Caja, no sus operaciones", () => {
    const caja = `${base}/organizations/o1/branches/b1/cash`;
    for (const ruta of [
      "/management",
      "/settings",
      "/closures?from=2026-11-01",
      "/pending-collections",
      "/registers/r1/recent-activity",
    ])
      expect(seGuarda(`${caja}${ruta}`, "GET")).toBe(true);
    expect(seGuarda(`${caja}/sessions`, "POST")).toBe(false);
    // El historial de ventas también se consulta sin conexión.
    const ventas = `${base}/organizations/o1/branches/b1/sales`;
    expect(seGuarda(ventas, "GET")).toBe(true);
  });

  it("devuelve lo guardado para el mismo usuario y nunca para otro", async () => {
    usarAlcance("Ana@Farmacia.com");
    await guardarRespuesta(stock, json([{ id: "lote" }]));
    const guardada = await respuestaGuardada(stock);
    expect(await guardada?.json()).toEqual([{ id: "lote" }]);
    usarAlcance("otro@farmacia.com");
    expect(await respuestaGuardada(stock)).toBeUndefined();
  });

  it("sin usuario no guarda nada", async () => {
    await guardarRespuesta(stock, json([1]));
    usarAlcance("ana@farmacia.com");
    expect(await respuestaGuardada(stock)).toBeUndefined();
  });

  it("separa por parámetros (sucursal)", async () => {
    usarAlcance("ana@farmacia.com");
    const productos = `${base}/organizations/o1/catalog/products`;
    await guardarRespuesta(`${productos}?branchId=b1`, json(["b1"]));
    expect(await respuestaGuardada(`${productos}?branchId=b2`)).toBeUndefined();
  });

  it("vale 24 horas desde la última sincronización", () => {
    const ahora = Date.now();
    const sesion = {
      alcance: "ana@farmacia.com",
      perfil: perfil("ana@farmacia.com"),
      ultimaSincronizacion: ahora - VIGENCIA_SIN_CONEXION_MS,
    };
    expect(sesionVigente(sesion, ahora)).toBe(true);
    expect(sesionVigente(sesion, ahora + 1)).toBe(false);
    expect(sesionVigente(undefined, ahora)).toBe(false);
    // Un reloj atrasado no extiende la vigencia.
    expect(
      sesionVigente(
        { ...sesion, ultimaSincronizacion: ahora + 3600_000 },
        ahora,
      ),
    ).toBe(false);
  });

  it("cerrar sesión borra la copia y la sesión", async () => {
    await guardarSesion(perfil("ana@farmacia.com"));
    usarAlcance("ana@farmacia.com");
    await guardarRespuesta(stock, json([1]));
    await borrarCopiaLocal();
    expect(await leerSesion()).toBeUndefined();
    usarAlcance("ana@farmacia.com");
    expect(await respuestaGuardada(stock)).toBeUndefined();
  });

  it("cambio de turno: la copia del anterior queda si puede volver a entrar", async () => {
    await guardarSesion(perfil("ana@farmacia.com"));
    usarAlcance("ana@farmacia.com");
    await guardarRespuesta(stock, json([1]));
    await almacenLocal().guardar(`${PREFIJO_ACCESO}ana@farmacia.com`, {
      ultimaSincronizacion: Date.now(),
    });
    await guardarSesion(perfil("beto@farmacia.com"));
    expect((await leerSesion())?.alcance).toBe("beto@farmacia.com");
    usarAlcance("ana@farmacia.com");
    expect(await respuestaGuardada(stock)).toBeDefined();
  });

  it("borra la copia de quien ya no puede entrar sin conexión, nunca sus ventas", async () => {
    usarAlcance("ana@farmacia.com");
    await guardarRespuesta(stock, json([1]));
    await almacenLocal().guardar("bandeja|ana@farmacia.com|v1", { id: "v1" });
    await almacenLocal().guardar(`${PREFIJO_ACCESO}ana@farmacia.com`, {
      ultimaSincronizacion: Date.now() - VIGENCIA_SIN_CONEXION_MS - 1,
    });
    await guardarSesion(perfil("beto@farmacia.com"));
    usarAlcance("ana@farmacia.com");
    expect(await respuestaGuardada(stock)).toBeUndefined();
    expect(
      await almacenLocal().leer(`${PREFIJO_ACCESO}ana@farmacia.com`),
    ).toBeUndefined();
    expect(await almacenLocal().leer("bandeja|ana@farmacia.com|v1")).toEqual({
      id: "v1",
    });
  });

  it("cerrar sesión deja la copia para volver a entrar con la contraseña", async () => {
    await guardarSesion(perfil("ana@farmacia.com"));
    usarAlcance("ana@farmacia.com");
    await guardarRespuesta(stock, json([1]));
    await cerrarSesionLocal();
    expect(await leerSesion()).toBeUndefined();
    usarAlcance("ana@farmacia.com");
    expect(await respuestaGuardada(stock)).toBeDefined();
  });
});

it("si cambia el operador durante la lectura de la respuesta no la guarda bajo el nuevo usuario", async () => {
  usarAlmacen(almacenEnMemoria());
  usarAlcance("ana");
  const ruta = "/api/v1/organizations/o/catalog/price-lists";
  const pendiente = guardarRespuesta(
    ruta,
    Response.json([{ name: "solo Ana" }]),
  );
  usarAlcance("beto");
  await pendiente;
  expect(await respuestaGuardada(ruta)).toBeUndefined();
  usarAlcance(undefined);
});

it("mantiene separada la misma ruta cuando la sucursal viaja en el encabezado", async () => {
  usarAlmacen(almacenEnMemoria());
  usarAlcance("ana");
  const ruta = "/api/v1/organizations/o/pedidos";
  await guardarRespuesta(ruta, json(["A"]), "uno");
  await guardarRespuesta(ruta, json(["B"]), "dos");
  expect(await (await respuestaGuardada(ruta, "uno"))?.json()).toEqual(["A"]);
  expect(await (await respuestaGuardada(ruta, "dos"))?.json()).toEqual(["B"]);
  expect(await respuestaGuardada(ruta)).toBeUndefined();
  usarAlcance(undefined);
});

it("conserva listas mayores a 8 MiB sin ampliar el límite de otras consultas", async () => {
  usarAlmacen(almacenEnMemoria());
  usarAlcance("copia-listas");
  const url = base + "/organizations/o/catalog/price-lists";
  const datos = [
    {
      id: "L",
      name: "Precio general",
      prices: [],
      relleno: "a".repeat(8 * 1024 * 1024),
    },
  ];
  await guardarRespuesta(url, json(datos));
  const recuperada = await respuestaGuardada(url);
  if (!recuperada) throw new Error("Falta la lista completa");
  const listas = (await recuperada.json()) as typeof datos;
  expect(listas[0]?.relleno.length).toBe(8 * 1024 * 1024);
  await guardarRespuesta(stock, json(datos));
  expect(await respuestaGuardada(stock)).toBeUndefined();
  usarAlcance("otro");
  expect(await respuestaGuardada(url)).toBeUndefined();
  usarAlcance(undefined);
});

it("el selector puede usar los nombres sin confundirlos con los precios al editar", async () => {
  const { getNombresDeListas, apiBaseUrl } = await import("./api");
  const { listasResumidas } = await import("./productos-api");
  usarAlmacen(almacenEnMemoria());
  usarAlcance("prueba-nombres");
  const ruta = apiBaseUrl + "/organizations/o/catalog/price-lists?sinPrecios=1";
  await guardarRespuesta(
    ruta,
    json([{ id: "lista", name: "General", prices: [] }]),
  );
  await expect(getNombresDeListas("sin-conexion", "o")).resolves.toMatchObject([
    { id: "lista" },
  ]);
  await expect(listasResumidas("sin-conexion", "o")).rejects.toThrow();
  usarAlcance(undefined);
});
