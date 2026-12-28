import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { almacenEnMemoria, usarAlmacen } from "./almacen-local";
import {
  adjustStock,
  createCatalogProduct,
  createParty,
  createSupplierReturn,
  createTransfer,
  receiveStock,
  splitBoxes,
} from "./api";
import { ventasDeLaPc } from "./bandeja-ventas";
import { activarSesionGuardada } from "./cache-local";
import {
  VALE_COMO_REINTENTO_MS,
  conClaveDeOperacion,
} from "./clave-de-operacion";
import { marcarEnLinea } from "./conectividad";

describe("clave de cada operación (SISTEMA-216)", () => {
  const falla = async () => {
    throw new Error("se perdió la respuesta");
  };

  it("el reintento de lo mismo lleva la misma clave; otra carga igual, otra", async () => {
    const claves: string[] = [];
    const anota = async (clave: string) => {
      claves.push(clave);
    };
    await expect(
      conClaveDeOperacion(["ajuste", 1], async (clave) => {
        await anota(clave);
        return falla();
      }),
    ).rejects.toThrow("se perdió");
    await conClaveDeOperacion(["ajuste", 2], anota);
    await conClaveDeOperacion(["ajuste", 1], anota);
    await conClaveDeOperacion(["ajuste", 1], anota);
    expect(claves[2]).toBe(claves[0]);
    expect(new Set([claves[0], claves[1], claves[3]]).size).toBe(3);
  });

  it("pasado un rato, la misma carga es una nueva", async () => {
    let ahora = 1_000;
    let primera = "";
    await expect(
      conClaveDeOperacion(
        ["ingreso"],
        async (clave) => {
          primera = clave;
          return falla();
        },
        () => ahora,
      ),
    ).rejects.toThrow();
    ahora += VALE_COMO_REINTENTO_MS;
    await conClaveDeOperacion(
      ["ingreso"],
      async (clave) => expect(clave).not.toBe(primera),
      () => ahora,
    );
  });
});

describe("si la respuesta se pierde, queda en la PC con la clave que ya se mandó", () => {
  const org = "11111111-1111-4111-8111-111111111111";
  const suc = "22222222-2222-4222-8222-222222222222";
  let enviados: { url: string; cuerpo: Record<string, unknown> }[];

  beforeEach(async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    usarAlmacen(almacenEnMemoria());
    marcarEnLinea();
    enviados = [];
    await activarSesionGuardada({
      alcance: "ana@farmacia.com",
      perfil: {
        email: "ana@farmacia.com",
        organizations: [{ organizationId: org, displayName: "Ana" }],
      },
      ultimaSincronizacion: Date.now(),
    });
    // El servidor recibe el pedido y la respuesta nunca llega.
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (init?.method === "POST")
        enviados.push({ url, cuerpo: JSON.parse(String(init.body)) });
      throw new TypeError("Failed to fetch");
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    marcarEnLinea();
  });

  /** El único pedido que salió y lo único que quedó en la bandeja. */
  const mandadoYGuardado = async () => {
    const [guardado, ...otros] = await ventasDeLaPc();
    expect(otros).toEqual([]);
    expect(enviados).toHaveLength(1);
    return { mandado: enviados[0]!.cuerpo, guardado: guardado! };
  };

  it("ingreso, ajuste y devolución", async () => {
    const lotId = "33333333-3333-4333-8333-333333333333";
    const casos = [
      () =>
        receiveStock("t", org, suc, {
          productId: "p1",
          supplierId: null,
          lotNumber: "A1",
          quantity: 5,
          unitCostMinor: 100,
        }),
      () =>
        adjustStock("t", org, suc, {
          lotId,
          quantity: -1,
          reason: "Rotura",
          supplierId: null,
        }),
      () =>
        createSupplierReturn("t", org, suc, {
          lotId,
          quantity: 1,
          reason: "Vencido",
          supplierId: null,
        }),
    ];
    for (const caso of casos) {
      usarAlmacen(almacenEnMemoria());
      await activarSesionGuardada({
        alcance: "ana@farmacia.com",
        perfil: {
          email: "ana@farmacia.com",
          organizations: [{ organizationId: org, displayName: "Ana" }],
        },
        ultimaSincronizacion: Date.now(),
      });
      marcarEnLinea();
      enviados = [];
      await caso();
      const { mandado, guardado } = await mandadoYGuardado();
      expect(mandado.requestId).toBe(guardado.id);
    }
  });

  it("abrir cajas", async () => {
    const requestId = "44444444-4444-4444-8444-444444444444";
    await splitBoxes("t", org, suc, {
      requestId,
      lotId: "33333333-3333-4333-8333-333333333333",
      boxes: 1,
      targetProductId: "p2",
      factor: 10,
    });
    expect((await mandadoYGuardado()).guardado.id).toBe(requestId);
  });

  it("alta de cliente: el mismo id en los dos lados", async () => {
    const alta = await createParty(
      "t",
      org,
      "customers",
      "Ana",
      "",
      undefined,
      undefined,
      undefined,
      suc,
    );
    const { mandado, guardado } = await mandadoYGuardado();
    expect(mandado.requestId).toBe(guardado.id);
    expect(alta.id).toBe(guardado.id);
  });

  it("alta de producto con stock: el producto y su ingreso", async () => {
    const alta = await createCatalogProduct(
      "t",
      org,
      {
        name: "Nuevo",
        priceMinor: 100,
        stockInicial: {
          branchId: suc,
          supplierId: null,
          lotNumber: "A1",
          quantity: 3,
          unitCostMinor: 50,
        },
      },
      suc,
    );
    const guardadas = await ventasDeLaPc();
    const mandado = enviados[0]!.cuerpo as {
      productId: string;
      stockInicial: { requestId: string };
    };
    expect(enviados).toHaveLength(1);
    expect(guardadas.map((g) => g.id).sort()).toEqual(
      [mandado.productId, mandado.stockInicial.requestId].sort(),
    );
    expect(alta.id).toBe(mandado.productId);
  });

  it("transferencia: no se guarda otra con una clave distinta", async () => {
    // Sin la copia del stock no puede quedar en la PC: el reintento usa la
    // misma clave.
    const mandar = () =>
      createTransfer("t", org, suc, {
        destinationBranchId: "55555555-5555-4555-8555-555555555555",
        items: [{ lotId: "33333333-3333-4333-8333-333333333333", quantity: 1 }],
      });
    await expect(mandar()).rejects.toThrow();
    marcarEnLinea();
    await expect(mandar()).rejects.toThrow();
    expect(enviados).toHaveLength(2);
    expect(enviados[1]!.cuerpo.clientOperationId).toBe(
      enviados[0]!.cuerpo.clientOperationId,
    );
  });
});
