import { beforeEach, describe, expect, it, vi } from "vitest";
import { almacenEnMemoria, usarAlmacen } from "./almacen-local";
import { SinConexionError } from "./api-fetch";
import {
  armarCatalogo,
  catalogoAlDia,
  guardarCatalogoAlDia,
  olvidarCatalogoEnMemoria,
  type FuenteDelCatalogo,
  type ProductoDeParte,
} from "./catalogo-local";

const producto = (
  id: string,
  name: string,
  extra: Partial<ProductoDeParte> = {},
): ProductoDeParte => ({
  id,
  name,
  active: true,
  activeIngredient: null,
  pharmaceuticalForm: null,
  concentration: null,
  presentation: null,
  externalReferenceSource: null,
  externalReferenceName: null,
  externalReferencePresentation: null,
  externalReferenceBarcode: null,
  externalReferencePriceMinor: null,
  externalReferenceUpdatedAt: null,
  externalReferenceCheckedAt: null,
  saleUnit: "BOX",
  description: null,
  prescriptionRequired: false,
  barcodes: [],
  prices: [],
  categoryId: null,
  laboratoryId: null,
  ...extra,
});

const diccionario = {
  version: "d1",
  categorias: [
    { id: "c1", name: "Analgésicos", path: "Medicamentos › Analgésicos" },
  ],
  laboratorios: [{ id: "l1", name: "Bagó" }],
};

/** Servidor de prueba: partes con su versión y sus productos. */
function servidor(
  partes: Record<string, { version: string; productos: ProductoDeParte[] }>,
) {
  const fuente = {
    versiones: vi.fn(async (deLaPc?: string) => ({
      partes: Object.fromEntries(
        Object.entries(partes).map(([p, { version }]) => [p, version]),
      ),
      diccionario:
        deLaPc === diccionario.version
          ? { version: diccionario.version }
          : diccionario,
    })),
    partes: vi.fn(async (pedidas: string[]) => ({
      versiones: Object.fromEntries(
        pedidas.map((p) => [p, partes[p]?.version ?? null]),
      ),
      productos: pedidas.flatMap((p) => partes[p]?.productos ?? []),
    })),
  } satisfies FuenteDelCatalogo;
  return fuente;
}

describe("catálogo por partes en la PC (SISTEMA-74)", () => {
  beforeEach(() => {
    usarAlmacen(almacenEnMemoria());
    olvidarCatalogoEnMemoria();
  });

  it("la primera vez baja todo y arma el catálogo ordenado, con categoría y laboratorio", async () => {
    const fuente = servidor({
      "0a": {
        version: "v1",
        productos: [
          producto("0a01", "Ibuprofeno", {
            categoryId: "c1",
            laboratoryId: "l1",
          }),
        ],
      },
      "1f": { version: "v1", productos: [producto("1f01", "Amoxicilina")] },
    });
    const catalogo = await catalogoAlDia("ana", "o1", "b1", fuente);
    expect(catalogo.map((p) => p.name)).toEqual(["Amoxicilina", "Ibuprofeno"]);
    expect(catalogo[1]).toMatchObject({
      category: { id: "c1", path: "Medicamentos › Analgésicos" },
      laboratory: { id: "l1", name: "Bagó" },
    });
    expect(fuente.partes).toHaveBeenCalledWith(["0a", "1f"]);
  });

  it("después sólo baja las partes que cambiaron y no vuelve a pedir el diccionario", async () => {
    const partes = {
      "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
      "1f": { version: "v1", productos: [producto("1f01", "Amoxicilina")] },
    };
    const fuente = servidor(partes);
    const primera = await catalogoAlDia("ana", "o1", "b1", fuente);
    // Sin cambios: la misma lista (la pantalla no se redibuja) y ninguna parte.
    fuente.partes.mockClear();
    expect(await catalogoAlDia("ana", "o1", "b1", fuente)).toBe(primera);
    expect(fuente.partes).not.toHaveBeenCalled();
    expect(fuente.versiones).toHaveBeenLastCalledWith("d1");
    // Cambia un producto de la parte 1f.
    partes["1f"] = {
      version: "v2",
      productos: [producto("1f01", "Amoxicilina 500")],
    };
    const segunda = await catalogoAlDia("ana", "o1", "b1", fuente);
    expect(fuente.partes).toHaveBeenCalledWith(["1f"]);
    expect(segunda.map((p) => p.name)).toEqual([
      "Amoxicilina 500",
      "Ibuprofeno",
    ]);
  });

  it("quita las partes que ya no existen", async () => {
    const partes: Record<
      string,
      { version: string; productos: ProductoDeParte[] }
    > = {
      "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
      "1f": { version: "v1", productos: [producto("1f01", "Amoxicilina")] },
    };
    const fuente = servidor(partes);
    await catalogoAlDia("ana", "o1", "b1", fuente);
    delete partes["1f"];
    expect(
      (await catalogoAlDia("ana", "o1", "b1", fuente)).map((p) => p.id),
    ).toEqual(["0a01"]);
  });

  it("sin conexión arma el catálogo con lo guardado en la PC", async () => {
    await catalogoAlDia(
      "ana",
      "o1",
      "b1",
      servidor({
        "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
      }),
    );
    // Otra pestaña (memoria vacía): sale del almacén de la PC.
    olvidarCatalogoEnMemoria();
    const sinConexion: FuenteDelCatalogo = {
      versiones: () => Promise.reject(new SinConexionError()),
      partes: () => Promise.reject(new SinConexionError()),
    };
    expect(
      (await catalogoAlDia("ana", "o1", "b1", sinConexion)).map((p) => p.name),
    ).toEqual(["Ibuprofeno"]);
  });

  it("sin conexión y sin nada guardado, avisa", async () => {
    await expect(
      catalogoAlDia("ana", "o1", "b1", {
        versiones: () => Promise.reject(new SinConexionError()),
        partes: () => Promise.reject(new SinConexionError()),
      }),
    ).rejects.toBeInstanceOf(SinConexionError);
  });

  it("dos pedidos a la vez comparten la misma actualización", async () => {
    const fuente = servidor({
      "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
    });
    const [a, b] = await Promise.all([
      catalogoAlDia("ana", "o1", "b1", fuente),
      catalogoAlDia("ana", "o1", "b1", fuente),
    ]);
    expect(a).toBe(b);
    expect(fuente.versiones).toHaveBeenCalledTimes(1);
  });

  it("cada usuario y cada sucursal tienen su copia", async () => {
    await catalogoAlDia(
      "ana",
      "o1",
      "b1",
      servidor({
        "0a": {
          version: "v1",
          productos: [producto("0a01", "De la sucursal 1")],
        },
      }),
    );
    const otra = await catalogoAlDia(
      "ana",
      "o1",
      "b2",
      servidor({
        "0a": {
          version: "v1",
          productos: [producto("0a02", "De la sucursal 2")],
        },
      }),
    );
    expect(otra.map((p) => p.name)).toEqual(["De la sucursal 2"]);
  });
});

describe("copia de la PC sin armarla (SISTEMA-180)", () => {
  beforeEach(() => {
    usarAlmacen(almacenEnMemoria());
    olvidarCatalogoEnMemoria();
  });
  const sinConexion: FuenteDelCatalogo = {
    versiones: () => Promise.reject(new SinConexionError()),
    partes: () => Promise.reject(new SinConexionError()),
  };

  it("guarda sólo lo que cambió y sin conexión se arma con lo guardado", async () => {
    const partes = {
      "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
      "1f": { version: "v1", productos: [producto("1f01", "Aspirina")] },
    };
    const fuente = servidor(partes);
    expect(await guardarCatalogoAlDia("ana", "o1", "b1", fuente)).toBe(true);
    expect(fuente.partes).toHaveBeenCalledWith(["0a", "1f"]);
    // Nada cambió: no se baja nada ni se avisa.
    fuente.partes.mockClear();
    expect(await guardarCatalogoAlDia("ana", "o1", "b1", fuente)).toBe(false);
    expect(fuente.partes).not.toHaveBeenCalled();
    expect(
      (await catalogoAlDia("ana", "o1", "b1", sinConexion)).map((p) => p.name),
    ).toEqual(["Aspirina", "Ibuprofeno"]);
    // Cambia una parte: se baja esa sola y lo armado en memoria se olvida.
    const cambiada = servidor({
      ...partes,
      "1f": { version: "v2", productos: [producto("1f01", "Aspirina 500")] },
    });
    expect(await guardarCatalogoAlDia("ana", "o1", "b1", cambiada)).toBe(true);
    expect(cambiada.partes).toHaveBeenCalledWith(["1f"]);
    expect(
      (await catalogoAlDia("ana", "o1", "b1", sinConexion)).map((p) => p.name),
    ).toEqual(["Aspirina 500", "Ibuprofeno"]);
  });

  it("una parte que el servidor ya no tiene se borra de la PC", async () => {
    await guardarCatalogoAlDia(
      "ana",
      "o1",
      "b1",
      servidor({
        "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
        "1f": { version: "v1", productos: [producto("1f01", "Aspirina")] },
      }),
    );
    expect(
      await guardarCatalogoAlDia(
        "ana",
        "o1",
        "b1",
        servidor({
          "0a": { version: "v1", productos: [producto("0a01", "Ibuprofeno")] },
        }),
      ),
    ).toBe(true);
    olvidarCatalogoEnMemoria();
    expect(
      (await catalogoAlDia("ana", "o1", "b1", sinConexion)).map((p) => p.name),
    ).toEqual(["Ibuprofeno"]);
  });
});

describe("copia vacía (SISTEMA-180)", () => {
  beforeEach(() => {
    usarAlmacen(almacenEnMemoria());
    olvidarCatalogoEnMemoria();
  });
  const sinConexion: FuenteDelCatalogo = {
    versiones: () => Promise.reject(new SinConexionError()),
    partes: () => Promise.reject(new SinConexionError()),
  };

  it("un catálogo sin productos guardado sirve sin conexión", async () => {
    expect(await catalogoAlDia("ana", "o1", "b1", servidor({}))).toEqual([]);
    olvidarCatalogoEnMemoria();
    expect(await catalogoAlDia("ana", "o1", "b1", sinConexion)).toEqual([]);
  });

  it("también si se guardó en segundo plano", async () => {
    await guardarCatalogoAlDia("ana", "o1", "b1", servidor({}));
    expect(await catalogoAlDia("ana", "o1", "b1", sinConexion)).toEqual([]);
  });
});

describe("lectura durante la copia de fondo (SISTEMA-181)", () => {
  const sinRed: FuenteDelCatalogo = {
    versiones: async () => {
      throw new SinConexionError();
    },
    partes: async () => {
      throw new SinConexionError();
    },
  };
  const fuente = (version: string) =>
    servidor(
      Object.fromEntries(
        ["01", "02", "03", "04", "05"].map((parte) => [
          parte,
          { version, productos: [producto(parte + "00", version)] },
        ]),
      ),
    );
  const leer = () => catalogoAlDia("ana", "o1", "b1", sinRed);
  const guardar = (v: FuenteDelCatalogo) =>
    guardarCatalogoAlDia("ana", "o1", "b1", v);
  beforeEach(() => {
    usarAlmacen(almacenEnMemoria());
    olvidarCatalogoEnMemoria();
  });

  it("si falta una clave se vuelve a pedir esa parte aunque coincidan las versiones", async () => {
    const disco = almacenEnMemoria();
    usarAlmacen(disco);
    await guardar(fuente("v1"));
    const [perdida] = await disco.claves("ana|catalogo|o1|b1|p|03|");
    expect(perdida).toBeDefined();
    await disco.borrar(perdida!);
    olvidarCatalogoEnMemoria();
    await expect(leer()).rejects.toBeInstanceOf(SinConexionError);
    const actual = fuente("v1");
    await guardar(actual);
    expect(actual.partes).toHaveBeenCalledExactlyOnceWith(["03"]);
    expect(await leer()).toHaveLength(5);
  });
  it("se puede leer una copia v1 antes de conectarse y renovar el índice", async () => {
    const disco = almacenEnMemoria();
    usarAlmacen(disco);
    const base = "ana|catalogo|o1|b1|";
    await disco.guardar(base + "indice", {
      version: 1,
      partes: { "01": "v1" },
      extra: diccionario,
    });
    await disco.guardar(base + "p|01", [producto("0100", "anterior")]);
    expect((await leer())[0]?.name).toBe("anterior");
    await guardar(fuente("v2"));
    expect(await disco.leer(base + "p|01")).toBeUndefined();
    expect(await leer()).toHaveLength(5);
  });
  it("la lectura nunca recibe el booleano de la escritura", async () => {
    await guardar(fuente("original"));
    const copia = guardar(fuente("original"));
    expect(await leer()).toHaveLength(5);
    expect(await copia).toBe(false);
  });
  it("una primera descarga interrumpida no publica un catálogo incompleto", async () => {
    const f = fuente("nueva");
    const original = f.partes.getMockImplementation()!;
    f.partes
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new SinConexionError());
    await expect(guardar(f)).rejects.toThrow();
    olvidarCatalogoEnMemoria();
    await expect(leer()).rejects.toBeInstanceOf(SinConexionError);
    await guardar(f);
    expect(await leer()).toHaveLength(5);
  });
  it("si se interrumpe la segunda tanda, se conserva la copia anterior completa", async () => {
    await guardar(fuente("original"));
    const f = fuente("nueva");
    const original = f.partes.getMockImplementation()!;
    f.partes
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new SinConexionError());
    await expect(guardar(f)).rejects.toThrow();
    olvidarCatalogoEnMemoria();
    expect((await leer()).map((p) => p.name)).toEqual(
      Array(5).fill("original"),
    );
  });
  it("en disco agrupa las escrituras y no publica si falla una transacción", async () => {
    const disco = almacenEnMemoria();
    usarAlmacen(disco);
    const tanda = vi.fn(async (entradas: readonly [string, unknown][]) => {
      for (const [k, v] of entradas) await disco.guardar(k, v);
    });
    disco.guardarTanda = tanda;
    await guardar(fuente("original"));
    expect(tanda.mock.calls.map(([entradas]) => entradas.length)).toEqual([
      4, 1,
    ]);
    tanda.mockRejectedValueOnce(new Error("disco lleno"));
    await expect(guardar(fuente("cambio"))).rejects.toThrow("disco lleno");
    expect((await leer())[0]?.name).toBe("original");
  });
  it("no adelanta la versión si no se pudo guardar y reintenta la parte", async () => {
    const disco = almacenEnMemoria();
    usarAlmacen(disco);
    await guardar(fuente("anterior"));
    vi.spyOn(disco, "guardar").mockRejectedValueOnce(new Error("sin espacio"));
    const f = fuente("nueva");
    await expect(guardar(f)).rejects.toThrow("sin espacio");
    expect((await leer())[0]?.name).toBe("anterior");
    await guardar(f);
    expect((await leer())[0]?.name).toBe("nueva");
  });
});

it("al intercalar bloques conserva el orden español y desempata por id incluso con un bloque impar", async () => {
  const productos = Array.from({ length: 5011 }, (_, i) =>
    producto(
      String(5011 - i),
      ["Ácido", "Año", "Ajo", "Ano", "Ibuprofeno"][i % 5]!,
    ),
  );
  const esperado = [...productos].sort(
    (a, b) => a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id),
  );
  const armado = await armarCatalogo([
    productos.slice(0, 103),
    productos.slice(103),
  ]);
  expect(armado.map((p) => p.id)).toEqual(esperado.map((p) => p.id));
  expect(await armarCatalogo([])).toEqual([]);
});

it("al cambiar de sucursal libera el catálogo anterior y puede recuperarlo del disco sin red", async () => {
  usarAlmacen(almacenEnMemoria());
  olvidarCatalogoEnMemoria();
  const fuente = servidor({
    aa: { version: "1", productos: [producto("aa01", "Uno")] },
  });
  const primera = await catalogoAlDia("ana", "o", "a", fuente);
  const segunda = await catalogoAlDia(
    "ana",
    "o",
    "b",
    servidor({ aa: { version: "1", productos: [producto("aa01", "Otro")] } }),
  );
  expect(segunda[0]?.name).toBe("Otro");
  fuente.versiones.mockRejectedValueOnce(new SinConexionError());
  const regreso = await catalogoAlDia("ana", "o", "a", fuente);
  expect(regreso).toEqual(primera);
  expect(regreso).not.toBe(primera);
});
it("el armado recibe las partes una a una y propaga un corte sin devolver filas parciales", async () => {
  async function* partes() {
    yield [producto("aa", "Dos")];
    await Promise.resolve();
    yield [producto("bb", "Uno")];
    throw new Error("corte");
  }
  await expect(armarCatalogo(partes())).rejects.toThrow("corte");
});
