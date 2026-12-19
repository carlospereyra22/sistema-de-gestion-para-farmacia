import {
  fichasPorLeer,
  mismaFicha,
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
    { cambios: tope, enlazar: tope },
    AHORA,
  );
const nombres = (r: { items: FichaPorLeer[] }) => r.items.map((i) => i.name);

describe("fichas de AlfaBeta por corrida (SISTEMA-165)", () => {
  it("arma los links como el sitio: sin eñes, acentos ni signos", () => {
    expect(slugsDe("MEJORAL PARA NIÑOS")[0]).toBe("mejoral-para-nios");
    expect(slugsDe("L-GLUTAMINA")[0]).toBe("lglutamina");
    expect(slugsDe("BUSCAPINA DUO")).toEqual(["buscapina-duo"]);
    expect(mismaFicha("L-GLUTAMINA", `${PRECIO}lglutamina.html?idL=9`)).toBe(
      true,
    );
    expect(mismaFicha("GLUTAMINA", `${PRECIO}lglutamina.html`)).toBe(false);
  });

  it("lee primero las que usan las farmacias y después las que cambiaron", () => {
    const r = elegir(
      [ficha("VIEJA"), ficha("CAMBIO"), ficha("EN USO")],
      {
        "vieja.html": "2026-01-01",
        "cambio.html": "2026-12-17",
        "en-uso.html": "2026-01-01",
      },
      { usados: ["EN USO"], tope: 2 },
    );
    expect(nombres(r)).toEqual(["EN USO", "CAMBIO"]);
    expect(r).toMatchObject({ pendientes: 0, porEnlazar: 1 });
    expect(r.items[0]).toMatchObject({
      referenceUrl: `${PRECIO}en-uso.html`,
      sourceRowKey: "compx30",
    });
  });

  it("un día con muchos cambios usa todo el cupo en ellos y no en enlazar", () => {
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
      { cambios: 2, enlazar: 1 },
      AHORA,
    );
    expect(nombres(r)).toEqual(["UNO", "DOS"]);
    expect(r).toMatchObject({ pendientes: 1, porEnlazar: 1 });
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
