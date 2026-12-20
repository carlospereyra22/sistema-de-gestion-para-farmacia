import { describe, expect, it } from "vitest";

import {
  almacenDeFichaEnMemoria,
  fichaParaGuardar,
  buscarEnFicha,
  preciosDeListaEnFicha,
  prefijosDe,
  sincronizarFicha,
  type FichaDeVenta,
  type FuenteDeFicha,
} from "./ficha-local";

const ficha = (id: string, datos: Partial<FichaDeVenta>): FichaDeVenta => ({
  id,
  nombre: "",
  presentacion: null,
  concentracion: null,
  droga: null,
  marca: null,
  laboratorioId: null,
  categoriaId: null,
  codigos: [],
  medicamento: true,
  generico: false,
  receta: false,
  unidad: "BOX",
  divisor: null,
  abreEn: null,
  factor: null,
  activo: true,
  precio: "1000",
  disponible: 5,
  ...datos,
});

const productos = [
  ficha("aa000000-0000-4000-8000-000000000001", {
    nombre: "Ibuprofeno 400",
    droga: "Ibuprofeno",
    laboratorioId: "lab-bago",
    codigos: ["7790001"],
  }),
  ficha("aa000000-0000-4000-8000-000000000002", {
    nombre: "Actron 600",
    droga: "Ibuprofeno",
    presentacion: "Cápsulas x 10",
    disponible: 0,
  }),
  ficha("bb000000-0000-4000-8000-000000000003", {
    nombre: "Paracetamol 500",
    generico: true,
    categoriaId: "cat-analgesicos",
  }),
  ficha("bb000000-0000-4000-8000-000000000004", {
    nombre: "Ibuprofeno borrado",
    activo: false,
  }),
];

function fuente(versiones: Record<string, string>, nombreLab = "Bagó") {
  const pedidas: string[][] = [];
  const doble: FuenteDeFicha & { pedidas: string[][] } = {
    pedidas,
    versiones: async () => ({
      partes: versiones,
      diccionario: {
        version: nombreLab,
        categorias: [{ id: "cat-analgesicos", name: "Analgésicos" }],
        laboratorios: [{ id: "lab-bago", name: nombreLab }],
      },
    }),
    partes: async (partes) => {
      pedidas.push(partes);
      return {
        versiones: Object.fromEntries(partes.map((p) => [p, versiones[p]!])),
        productos: productos.filter((p) => partes.includes(p.id.slice(0, 2))),
      };
    },
  };
  return doble;
}

const base = "usuario|org|sucursal|";

describe("ficha de venta en la PC (SISTEMA-177)", () => {
  it("indexa el comienzo de cada palabra", () => {
    expect(prefijosDe("ibuprofeno 400 x 10 bago")).toEqual([
      "ibup",
      "400",
      "10",
      "bago",
    ]);
  });

  it("baja sólo las partes que cambiaron", async () => {
    const almacen = almacenDeFichaEnMemoria();
    const primera = fuente({ aa: "1", bb: "1", cc: "1" });
    expect(await sincronizarFicha(almacen, base, primera)).toBe(3);
    const segunda = fuente({ aa: "1", bb: "2", cc: "1" });
    expect(await sincronizarFicha(almacen, base, segunda)).toBe(1);
    expect(segunda.pedidas).toEqual([["bb"]]);
  });

  it("busca por código, por droga, por laboratorio y sin acentos, en cualquier orden", async () => {
    const almacen = almacenDeFichaEnMemoria();
    await sincronizarFicha(almacen, base, fuente({ aa: "1", bb: "1" }));
    const nombres = async (texto: string, filtros = {}) =>
      (await buscarEnFicha(almacen, base, texto, filtros)).map((f) => f.nombre);
    expect(await nombres("7790001")).toEqual(["Ibuprofeno 400"]);
    expect(await nombres("ibuprofeno")).toEqual([
      "Actron 600",
      "Ibuprofeno 400",
    ]);
    expect(await nombres("BAGO 400")).toEqual(["Ibuprofeno 400"]);
    expect(await nombres("capsulas actron")).toEqual(["Actron 600"]);
    expect(await nombres("ibu")).toEqual(["Actron 600", "Ibuprofeno 400"]);
    // Inactivos en la sucursal, sin stock y genéricos.
    expect(await nombres("borrado")).toEqual([]);
    expect(await nombres("ibuprofeno", { soloConStock: true })).toEqual([
      "Ibuprofeno 400",
    ]);
    expect(await nombres("500", { soloGenericos: true })).toEqual([
      "Paracetamol 500",
    ]);
    expect(
      await nombres("para", { categoriaIds: new Set(["cat-analgesicos"]) }),
    ).toEqual(["Paracetamol 500"]);
  });

  it("si cambia un laboratorio, rehace las partes para buscar con el nombre nuevo", async () => {
    const almacen = almacenDeFichaEnMemoria();
    await sincronizarFicha(almacen, base, fuente({ aa: "1", bb: "1" }));
    const renombrado = fuente({ aa: "1", bb: "1" }, "Roemmers");
    expect(await sincronizarFicha(almacen, base, renombrado)).toBe(2);
    expect(
      (await buscarEnFicha(almacen, base, "roemmers")).map((f) => f.nombre),
    ).toEqual(["Ibuprofeno 400"]);
  });

  it("al cerrar sesión borra lo de ese usuario", async () => {
    const almacen = almacenDeFichaEnMemoria();
    await sincronizarFicha(almacen, base, fuente({ aa: "1" }));
    await almacen.borrar("usuario|");
    expect(await buscarEnFicha(almacen, base, "ibuprofeno")).toEqual([]);
    expect(await almacen.versiones(base)).toEqual({});
  });

  it("sin conexión calcula los precios de una lista como el servidor: lista, respaldo y Precio general", async () => {
    const almacen = almacenDeFichaEnMemoria();
    await almacen.guardarListas(base, {
      generalId: "general",
      listas: [
        { id: "mayorista", name: "Mayorista", fallbackPriceListId: "respaldo" },
        { id: "respaldo", name: "Respaldo", fallbackPriceListId: null },
      ],
    });
    const [uno, dos, tres] = productos;
    await almacen.reemplazarParte(base, "aa", "1", [
      fichaParaGuardar({ ...uno!, listas: { mayorista: "900" } }),
      fichaParaGuardar({ ...dos!, listas: { respaldo: "800" } }),
    ]);
    await almacen.reemplazarParte(base, "bb", "1", [
      fichaParaGuardar({ ...tres!, listas: null }),
    ]);
    const precios = await preciosDeListaEnFicha(almacen, base, "mayorista");
    expect(precios.listName).toBe("Mayorista");
    expect(
      Object.fromEntries(
        precios.prices.map((p) => [p.productId, [p.amountMinor, p.source]]),
      ),
    ).toEqual({
      [uno!.id]: ["900", "Mayorista"],
      [dos!.id]: ["800", "Respaldo"],
      [tres!.id]: ["1000", "Precio general"],
    });
  });
});
