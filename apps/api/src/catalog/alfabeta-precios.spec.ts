import {
  PRECIO_DISCUTIDO,
  alDiaHasta,
  diaArgentino,
  fichasPorLeer,
  listaProbada,
  mismaFicha,
  igualSignoMas,
  slugsDe,
  type FichaPorLeer,
  type Lecturas,
} from "./alfabeta-precios";
import { parseAlfaBetaMapa } from "./alfabeta.service";
import { medicamentosNuevos } from "./medicine-catalog";

const PRECIO = "https://www.alfabeta.net/precio/";
const AHORA = new Date("2026-12-18T20:00:00.000Z");
const ficha = (name: string, cambios: Partial<FichaPorLeer> = {}) =>
  ({
    id: name,
    name,
    presentation: "comp. x 30",
    priceSource: "preciosderemedios",
    priceMinor: 1000n,
    referenceUrl: "https://preciosderemedios.com.ar/result/",
    sourceRowKey: "vieja",
    priceCheckedAt: new Date("2026-12-15T12:00:00.000Z"),
    reviewReason: null,
    barcodes: [],
    ...cambios,
  }) as unknown as FichaPorLeer;
const propia = (name: string, path: string, cambios = {}) =>
  ficha(name, {
    priceSource: "alfabeta",
    referenceUrl: PRECIO + path,
    ...cambios,
  });
const elegir = (
  items: FichaPorLeer[],
  mapa: Record<string, string>,
  {
    fichas = {} as Lecturas["fichas"],
    usados = [] as string[],
    tope = 20,
  } = {},
) =>
  fichasPorLeer(
    items,
    Object.entries(mapa).map(([path, fecha]) => ({ path, fecha })),
    { ultima: null, fichas },
    (item) => usados.includes(item.name),
    { enUso: tope, resto: tope },
    AHORA,
  );
const nombres = (r: { items: FichaPorLeer[] }) => r.items.map((i) => i.name);

describe("fichas con precio de SIAFAR (SISTEMA-166)", () => {
  const deSiafar = (cambios: Partial<FichaPorLeer> = {}) =>
    ficha("UNO", {
      priceSource: "listas",
      priceCheckedAt: new Date("2026-12-18T12:00:00.000Z"),
      priceUpdatedAt: new Date("2026-12-10T12:00:00.000Z"),
      ...cambios,
    });

  it("no gastan el cupo salvo que AlfaBeta avise un cambio posterior", () => {
    expect(nombres(elegir([deSiafar()], { "uno.html": "2026-12-10" }))).toEqual(
      [],
    );
    expect(nombres(elegir([deSiafar()], {}))).toEqual([]);
    expect(nombres(elegir([deSiafar()], { "uno.html": "2026-12-17" }))).toEqual(
      ["UNO"],
    );
    expect(
      nombres(
        elegir(
          [deSiafar()],
          { "uno.html": "2026-12-17" },
          {
            fichas: {
              "uno.html": { fecha: "2026-12-17", leida: "2026-12-17" },
            },
          },
        ),
      ),
    ).toEqual([]);
  });

  it("con una suba de más del doble se mira una vez por día hasta confirmarla (SISTEMA-176)", () => {
    const leer = (leida?: string) =>
      elegir(
        [deSiafar({ salto: 5800000n })],
        {},
        {
          usados: ["UNO"],
          fichas: leida ? { "uno.html": { fecha: "", leida } } : {},
        },
      );
    expect(nombres(leer())).toEqual(["UNO"]);
    expect(leer().cambiaronEnUso).toHaveLength(1);
    expect(nombres(leer("2026-12-17"))).toEqual(["UNO"]);
    expect(nombres(leer(diaArgentino(AHORA)))).toEqual([]);
  });

  it("si SIAFAR deja de confirmarla, la lee de AlfaBeta", () => {
    const vieja = deSiafar({
      priceCheckedAt: new Date("2026-12-12T12:00:00.000Z"),
    });
    expect(nombres(elegir([vieja], { "uno.html": "2026-12-13" }))).toEqual([
      "UNO",
    ]);
    // Sin cambios desde entonces, el precio sigue vigente.
    expect(nombres(elegir([vieja], { "uno.html": "2026-12-01" }))).toEqual([]);
  });
});

describe("hasta qué día está al día una lista (SISTEMA-166)", () => {
  const FEB = "https://feb.org.ar/buscador-de-medicamentos/";
  const mapa = [14, 15, 16, 17, 18].map((dia) => ({
    path: `d${dia}.html`,
    fecha: `2026-12-${dia}`,
  }));
  const dia = (n: number, atrasadas = 0, total = 10, actualizado = 18) =>
    Array.from({ length: total }, (_, i) => ({
      name: `D${n}`,
      priceUpdatedAt: new Date(`2026-12-${actualizado}T12:00:00.000Z`),
      atrasada: i < atrasadas,
    }));

  it("llega hasta el último día completo, antes del primero con atrasos", () => {
    expect(
      alDiaHasta([...dia(15), ...dia(16), ...dia(17, 3)], mapa, AHORA),
    ).toBe("2026-12-16");
    expect(alDiaHasta([...dia(15), ...dia(18)], mapa, AHORA)).toBe(
      "2026-12-18",
    );
    expect(alDiaHasta(dia(16, 5), mapa, AHORA)).toBe("2026-12-15");
  });

  it("no cuenta días con pocos casos ni cambios que el padrón todavía no tiene", () => {
    expect(alDiaHasta([...dia(15), ...dia(18, 0, 2)], mapa, AHORA)).toBe(
      "2026-12-15",
    );
    expect(alDiaHasta([...dia(15), ...dia(18, 0, 10, 17)], mapa, AHORA)).toBe(
      "2026-12-15",
    );
    expect(alDiaHasta([], mapa, AHORA)).toBeUndefined();
  });

  it("AlfaBeta cubre sólo lo que cambió después", () => {
    const deFeb = ficha("UNO", {
      priceSource: "listas",
      referenceUrl: FEB,
      priceCheckedAt: AHORA,
      // Hoy se aplicó una suba: puede ser la anterior a la última.
      priceUpdatedAt: AHORA,
    });
    const leer = (fecha: string, usado: boolean) =>
      nombres(
        fichasPorLeer(
          [deFeb],
          [{ path: "uno.html", fecha }],
          { ultima: null, fichas: {} },
          () => usado,
          { enUso: 100, resto: 30 },
          AHORA,
          new Map([[FEB, "2026-12-16"]]),
        ),
      );
    expect(leer("2026-12-16", true)).toEqual([]);
    expect(leer("2026-12-17", true)).toEqual(["UNO"]);
    expect(leer("2026-12-17", false)).toEqual([]);
  });

  it("la lista corrige un precio sólo si ya tiene el último cambio", () => {
    const probada = (
      item: Partial<FichaPorLeer>,
      fecha: string,
      alDia?: string,
    ) =>
      listaProbada(
        ficha("ENARGY GEL", item),
        new Map([["enargy-gel.html", fecha]]),
        alDia,
      );
    expect(probada({}, "2026-11-30", "2026-12-16")).toBe(true);
    expect(probada({}, "2026-12-17", "2026-12-16")).toBe(false);
    expect(probada({}, "2026-11-30")).toBe(false);
    const leida = { priceSource: "alfabeta", priceCheckedAt: AHORA };
    expect(probada(leida, "2026-11-30", "2026-12-16")).toBe(false);
    // Pudo leerse la página del que se llama igual sin el "+".
    expect(
      probada({ ...leida, name: "ENARGY GEL +" }, "2026-11-30", "2026-12-16"),
    ).toBe(true);
  });

  it("no confunde dos productos que sólo difieren en un +", () => {
    expect(igualSignoMas("ENARGY GEL", "ENARGY GEL +")).toBe(false);
    expect(igualSignoMas("CREATINA + COLAGENO", "CREATINA + COLAGENO")).toBe(
      true,
    );
  });

  it("un precio discutido se confirma aunque el mapa no informe cambios", () => {
    const leer = (reviewReason: string | null) =>
      nombres(
        elegir([ficha("AMPIGEN", { reviewReason }), ficha("OTRO")], {
          "otro.html": "2026-12-17",
          "ampigen.html": "2026-11-30",
        }),
      );
    // Sin discusión va al final, después de los que cambiaron.
    expect(leer(null)).toEqual(["OTRO", "AMPIGEN"]);
    expect(leer(PRECIO_DISCUTIDO)).toEqual(["AMPIGEN", "OTRO"]);
  });
});

describe("fichas de AlfaBeta por corrida (SISTEMA-165)", () => {
  it("arma los links como el sitio: sin eñes, acentos ni signos", () => {
    expect(slugsDe("MEJORAL PARA NIÑOS")[0]).toBe("mejoral-para-nios");
    expect(slugsDe("L-GLUTAMINA")[0]).toBe("lglutamina");
    expect(slugsDe("VOLFORTE GEL ROLL-ON 1.16 %")[0]).toBe(
      "volforte-gel-rollon-116",
    );
    expect(slugsDe("BUSCAPINA DUO")).toEqual(["buscapina-duo"]);
    expect(mismaFicha("L-GLUTAMINA", `${PRECIO}lglutamina.html?idL=9`)).toBe(
      true,
    );
    expect(mismaFicha("GLUTAMINA", `${PRECIO}lglutamina.html`)).toBe(false);
  });

  it("lee primero las que usan las farmacias, después las que cambiaron y al final las que nadie confirmó (SISTEMA-168)", () => {
    const r = elegir(
      [ficha("VIEJA"), ficha("CAMBIO"), ficha("EN USO")],
      {
        "vieja.html": "2026-01-01",
        "cambio.html": "2026-12-17",
        "en-uso.html": "2026-01-01",
      },
      { usados: ["EN USO"] },
    );
    expect(nombres(r)).toEqual(["EN USO", "CAMBIO", "VIEJA"]);
    expect(r.pendientes).toBe(0);
    expect(r.items[0]).toMatchObject({
      referenceUrl: `${PRECIO}en-uso.html`,
      sourceRowKey: "compx30",
    });
  });

  it("un día con muchos cambios respeta el cupo y deja el resto pendiente", () => {
    const r = fichasPorLeer(
      [ficha("VIEJA"), ficha("UNO"), ficha("DOS"), ficha("TRES")],
      [
        { path: "vieja.html", fecha: "2026-01-01" },
        ...["uno", "dos", "tres"].map((n) => ({
          path: `${n}.html`,
          fecha: "2026-12-17",
        })),
      ],
      { ultima: null, fichas: {} },
      () => false,
      { enUso: 100, resto: 2 },
      AHORA,
    );
    expect(nombres(r)).toEqual(["UNO", "DOS"]);
    expect(r).toMatchObject({ pendientes: 2, cambiaronEnUso: [] });
  });

  it("las cargadas por farmacias usan todo el cupo del día en una corrida (SISTEMA-166)", () => {
    const deFarmacia = Array.from({ length: 120 }, (_, n) => `USADA ${n}`);
    const r = fichasPorLeer(
      [ficha("OTRA"), ...deFarmacia.map((n) => ficha(n))],
      [...deFarmacia, "OTRA"].map((n) => ({
        path: `${slugsDe(n)[0]}.html`,
        fecha: "2026-12-17",
      })),
      { ultima: null, fichas: {} },
      (item) => item.name !== "OTRA",
      { enUso: 100, resto: 30 },
      AHORA,
    );
    expect(r.items).toHaveLength(100);
    expect(nombres(r)).not.toContain("OTRA");
    expect(r.cambiaronEnUso).toHaveLength(120);
    expect(r.pendientes).toBe(21);
  });

  it("ya leída, sólo se vuelve a leer si cambió", () => {
    const item = propia("UNO", "uno.html");
    const con = (fecha: string, leida: string, enElMapa: string) =>
      elegir(
        [item],
        { "uno.html": enElMapa },
        { fichas: { "uno.html": { fecha, leida } }, usados: ["UNO"] },
      ).items.length;
    expect(con("2026-12-10", "2026-12-17", "2026-12-10")).toBe(0);
    expect(con("2026-12-10", "2026-12-17", "2026-12-18")).toBe(1);
    // Publicada tarde, con fecha anterior al día en que se leyó.
    expect(con("2026-12-10", "2026-12-18", "2026-12-17")).toBe(1);
    // Cambió el mismo día que se leyó: se repasa.
    expect(con("2026-12-18", "2026-12-18", "2026-12-18")).toBe(1);
    // Una vez por mes aunque no informe cambios.
    expect(con("2026-11-01", "2026-11-10", "2026-11-01")).toBe(1);
  });

  it("la que no tiene la presentación no se relee hasta que cambie", () => {
    const item = ficha("UNO", {
      reviewReason: "AlfaBeta no publica esta presentación.",
    });
    const fichas = {
      "uno.html": { fecha: "2026-12-10", leida: "2026-12-17" },
    };
    const mapa = (fecha: string) =>
      elegir([item], { "uno.html": fecha }, { fichas, usados: ["UNO"] }).items;
    expect(mapa("2026-12-10")).toHaveLength(0);
    expect(mapa("2026-12-18")).toHaveLength(1);
  });

  it("una con signos que el mapa omite se busca igual y se repasa cada semana", () => {
    expect(nombres(elegir([ficha("CREATINA + MAGNESIO")], {}))).toEqual([
      "CREATINA + MAGNESIO",
    ]);
    const con = (leida: string) =>
      elegir(
        [propia("ACI-TIP", "acitip.html")],
        {},
        { fichas: { "acitip.html": { fecha: "", leida } } },
      ).items.length;
    expect(con("2026-12-15")).toBe(0);
    expect(con("2026-12-10")).toBe(1);
  });

  it("una en uso que no figura en el mapa se lee una vez por día", () => {
    const item = propia("L-GLUTAMINA", "lglutamina.html");
    const con = (leida: string) =>
      elegir(
        [item],
        {},
        {
          fichas: { "lglutamina.html": { fecha: "", leida } },
          usados: ["L-GLUTAMINA"],
        },
      ).items.length;
    expect(con("2026-12-17")).toBe(1);
    expect(con("2026-12-18")).toBe(0);
  });

  it("las presentaciones de una misma página cuentan como una lectura", () => {
    const r = elegir(
      [ficha("UNO"), ficha("UNO", { presentation: "comp. x 60" })],
      { "uno.html": "2026-12-17" },
      { tope: 1 },
    );
    expect(r.items).toHaveLength(2);
    expect(r.pendientes).toBe(0);
  });

  it("lee el mapa del sitio y rechaza uno vacío", () => {
    const url = (loc: string) =>
      `<url>\n<loc>${loc}</loc>\n<lastmod>2026-12-17</lastmod></url>`;
    expect(
      parseAlfaBetaMapa(
        url(`${PRECIO}buscapina-duo.html`) +
          url("https://www.alfabeta.net/home/") +
          url("https://otro.test/precio/x.html"),
      ),
    ).toEqual([{ path: "buscapina-duo.html", fecha: "2026-12-17" }]);
    expect(() => parseAlfaBetaMapa("<html>error</html>")).toThrow();
  });
});

describe("medicamentos nuevos del padrón (SISTEMA-165)", () => {
  const fila = (cambios: Record<string, unknown> = {}) => ({
    CLAVE: 42316,
    NOMBRE: "TEMAX",
    PRESENTACION: "5/10 mg comp.x 30",
    LABORATORIO: "Lab",
    PRECIO: 41140,
    BAJA: "0",
    VIGENCIA: 1,
    C_BARRA: "7795356999681",
    GTIN1: "7795356999681",
    ...cambios,
  });
  const base = [{ externalKey: "ab-1", barcodes: [{ barcode: "779" }] }];

  it("agrega los vigentes con precio que la base no tiene", () => {
    expect(medicamentosNuevos(base, [fila()])).toMatchObject([
      {
        externalKey: "ab-42316",
        name: "TEMAX",
        priceSource: "official",
        priceMinor: 4_114_000,
      },
    ]);
  });

  it("no agrega bajas, sin precio, ni los que ya están por clave o código", () => {
    for (const cambios of [
      { BAJA: "1" },
      { VIGENCIA: 0 },
      { PRECIO: 0 },
      { CLAVE: 1 },
      { C_BARRA: "0779" },
      { NOMBRE: "" },
    ])
      expect(medicamentosNuevos(base, [fila(cambios)])).toEqual([]);
    expect(medicamentosNuevos(base, [fila(), fila()])).toHaveLength(1);
  });
});
