import { describe, expect, it } from "vitest";
import {
  describirTramo,
  enOrden,
  leerRegla,
  leerTramos,
  OTRO_PASO,
  pesosCortos,
  redondeadorDe,
  redondear,
  reglaEditable,
  terminaciones,
  tramoNuevo,
} from "./redondeo";
import type {
  ReglaParaVentas,
  ReglaRedondeo,
  TramoRedondeo,
} from "./reglas-redondeo-api";

const cien: TramoRedondeo = {
  hasta: null,
  paso: 10000,
  modo: "CERCANO",
  terminacion: 0,
};
const regla: ReglaRedondeo = {
  id: "r1",
  nombre: "Perfumería",
  activa: true,
  alcance: "CATEGORIAS",
  redondea: true,
  tramos: [
    { ...cien, hasta: 100000, paso: 1000 },
    { ...cien, paso: 70000, terminacion: 69000 },
  ],
  conPvp: "NO",
  todasLasListas: false,
  destinos: [{ id: "c1", nombre: "Perfumería" }],
};

describe("redondeo en Ventas", () => {
  const activa = (cambios: Partial<ReglaParaVentas>): ReglaParaVentas => ({
    id: "r",
    nombre: "Regla",
    alcance: "TODO",
    redondea: true,
    tramos: [cien],
    conPvp: "NO",
    todasLasListas: true,
    productos: [],
    laboratorios: [],
    categorias: [],
    ...cambios,
  });
  const producto = {
    id: "p",
    category: { id: "c", name: "Perfumería" },
    laboratory: { id: "l", name: "Lab" },
    externalReferenceSource: null,
    externalReferenceName: null,
    priceDivisor: null,
  };
  const conPvp = {
    ...producto,
    externalReferenceSource: "official" as const,
    externalReferenceName: "REMEDIO",
  };
  it("sin reglas que redondeen no hace nada", () => {
    expect(redondeadorDe([])).toBeUndefined();
    expect(redondeadorDe([activa({ redondea: false })])).toBeUndefined();
  });
  it("manda la regla más puntual y una excepción deja el precio exacto", () => {
    const todas = [
      activa({ tramos: [{ ...cien, paso: 100000 }] }),
      activa({ alcance: "CATEGORIAS", categorias: ["c"] }),
      activa({
        alcance: "PRODUCTOS",
        productos: ["exacto"],
        redondea: false,
        tramos: [],
      }),
    ];
    const precio = redondeadorDe(todas)!;
    expect(precio(producto, "756000", true)).toBe("760000");
    expect(precio({ ...producto, id: "exacto" }, "756000", true)).toBe(
      "756000",
    );
    expect(precio({ ...producto, category: null }, "756000", true)).toBe(
      "800000",
    );
  });
  it("respeta el PVP y las otras listas como la API", () => {
    const con = (cambios: Partial<ReglaParaVentas>) =>
      redondeadorDe([activa(cambios)])!;
    expect(con({})(conPvp, "756000", true)).toBe("756000");
    expect(con({ conPvp: "TODOS" })(conPvp, "756000", true)).toBe("760000");
    const fraccionados = con({ conPvp: "FRACCIONADOS" });
    expect(fraccionados(conPvp, "756000", true)).toBe("756000");
    expect(fraccionados({ ...conPvp, priceDivisor: 3 }, "756000", true)).toBe(
      "760000",
    );
    expect(con({ todasLasListas: false })(producto, "756000", false)).toBe(
      "756000",
    );
  });
});

describe("redondeo en la pantalla", () => {
  // Los mismos casos que apps/api/src/catalog/reglas-redondeo.spec.ts.
  it("muestra lo mismo que guarda la API", () => {
    expect(redondear(756000, [cien])).toBe(760000);
    expect(redondear(755000, [cien])).toBe(760000);
    expect(redondear(754999, [cien])).toBe(750000);
    expect(redondear(751000, [{ ...cien, modo: "ARRIBA" }])).toBe(760000);
    expect(redondear(759900, [{ ...cien, modo: "ABAJO" }])).toBe(750000);
    expect(redondear(756000, [{ ...cien, terminacion: 9000 }])).toBe(759000);
    expect(redondear(751000, [{ ...cien, terminacion: 9900 }])).toBe(749900);
    expect(redondear(3000, [cien])).toBe(3000);
    expect(redondear(1000001, [{ ...cien, hasta: 1000000 }])).toBe(1000001);
  });
  it("lee y vuelve a armar la misma regla", () => {
    expect(leerRegla(reglaEditable(regla))).toEqual({ regla });
  });
  it("dice qué falta", () => {
    const problema = (r: Parameters<typeof leerRegla>[0]) => {
      const leida = leerRegla(r);
      return "problema" in leida ? leida.problema : null;
    };
    const nueva = reglaEditable();
    expect(problema(nueva)).toContain("nombre");
    expect(problema({ ...nueva, nombre: "X1" })).toContain("una categoría");
    expect(
      problema({ ...nueva, nombre: "X1", alcance: "TODO", redondea: false }),
    ).toContain("elegí a qué productos");
    expect(problema({ ...nueva, nombre: "X1", alcance: "TODO" })).toBeNull();
  });
  it("pide los topes en orden y un paso válido", () => {
    expect(leerTramos([tramoNuevo(), tramoNuevo()])).toHaveProperty("problema");
    expect(
      leerTramos([
        { ...tramoNuevo(), hasta: "5.000" },
        { ...tramoNuevo(), hasta: "1.000" },
      ]),
    ).toHaveProperty("problema");
    expect(
      leerTramos([{ ...tramoNuevo(), paso: OTRO_PASO, otroPaso: "" }]),
    ).toHaveProperty("problema");
    // Una terminación que no entra en el paso nuevo vuelve a "justo".
    expect(
      leerTramos([{ ...tramoNuevo(), paso: "1000", terminacion: 9000 }]),
    ).toEqual({ tramos: [{ ...cien, paso: 1000 }] });
  });
  it("describe los tramos y las terminaciones", () => {
    expect(pesosCortos(760000)).toBe("$ 7.600");
    expect(describirTramo(cien, true)).toBe(
      "De $ 100 en $ 100, al más cercano",
    );
    expect(describirTramo({ ...cien, hasta: 100000, terminacion: 9000 })).toBe(
      "Hasta $ 1.000: de $ 100 en $ 100, al más cercano, terminado en $ 90",
    );
    expect(terminaciones(10000).map((t) => t.label)).toEqual([
      "Justo: $ 100",
      "$ 10 menos: $ 90",
      "$ 1 menos: $ 99",
    ]);
    expect(terminaciones(100)).toHaveLength(1);
  });
  it("ordena de la más puntual a la general", () => {
    const de = (alcance: ReglaRedondeo["alcance"]) => ({ ...regla, alcance });
    expect(
      enOrden([de("TODO"), de("CATEGORIAS"), de("PRODUCTOS")]).map(
        (r) => r.alcance,
      ),
    ).toEqual(["PRODUCTOS", "CATEGORIAS", "TODO"]);
  });
});
