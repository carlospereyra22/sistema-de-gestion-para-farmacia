import { describe, expect, it } from "vitest";
import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import {
  barraMasFina,
  etiquetasDeProductosHtml,
  medidasDeEtiqueta,
  porHoja,
} from "./barcode-labels";
import {
  aplicarDiseno,
  completarBloques,
  completarPlantilla,
  DISENOS_LISTOS,
  enLaHoja,
  LUGARES_DEL_PRECIO,
  lugarDelPrecio,
  moverBloque,
  PLANTILLA_INICIAL,
  precioDeEtiqueta,
  problemaDelDiseno,
  renglonesDe,
  ubicarPrecio,
} from "./plantilla-etiqueta";

const producto = {
  nombre: "Ibuprofeno",
  codigo: "SG123456789012",
  presentacion: "x 10",
  marca: "Marca <A>",
  precioMinor: "198050",
  copias: 1,
};
const diseno = (cambio: Partial<PlantillaDeEtiqueta>) => ({
  ...PLANTILLA_INICIAL,
  ...cambio,
});
const con = (nombre: string) =>
  aplicarDiseno(
    PLANTILLA_INICIAL,
    DISENOS_LISTOS.find((d) => d.nombre === nombre)!,
  );
const orden = (bloques: PlantillaDeEtiqueta["bloques"]) =>
  renglonesDe(bloques).map((r) => r.map((b) => b.tipo).join("+"));
const cuerpo = (html: string) => html.slice(html.indexOf("<body>"));

describe("diseño de la etiqueta", () => {
  it("sin configurar es la de siempre: nombre, barras y número", () => {
    const html = cuerpo(etiquetasDeProductosHtml([producto], "chica"));
    expect(html).toMatch(
      /Ibuprofeno.*<svg.*SG123456789012<\/div><svg class="forma"/,
    );
    expect(html).not.toContain("1.980");
    expect(html).not.toContain("Marca");
  });
  it("imprime lo prendido, en su orden y escapado", () => {
    const html = cuerpo(
      etiquetasDeProductosHtml([producto], "grande", con("Completa"), {
        nombre: "Farmacia Sol",
      }),
    );
    expect(html).toMatch(
      /Farmacia Sol.*Ibuprofeno.*x 10.*Marca &lt;A&gt;.*<svg.*SG123456789012.*1\.980,50/,
    );
  });
  it("sin precio cargado no imprime un cero", () => {
    for (const precioMinor of [null, "0", undefined])
      expect(
        cuerpo(
          etiquetasDeProductosHtml(
            [{ ...producto, precioMinor }],
            "grande",
            con("Con precio"),
          ),
        ),
      ).not.toContain("$");
  });
  it("los centavos salen si se piden o si el precio los tiene", () => {
    expect(precioDeEtiqueta("198000", false)).toMatch(/^\$\s1\.980$/);
    expect(precioDeEtiqueta("198000", true)).toMatch(/1\.980,00$/);
    expect(precioDeEtiqueta("198050", false)).toMatch(/1\.980,50$/);
  });
  it("el logo va una sola vez aunque haya muchas etiquetas", () => {
    const logo = "data:image/jpeg;base64,/9g=";
    const conLogo = diseno({
      bloques: PLANTILLA_INICIAL.bloques.map((b) => ({ ...b, visible: true })),
    });
    const html = etiquetasDeProductosHtml(
      [{ ...producto, copias: 50 }],
      "grande",
      conLogo,
      { logo },
    );
    expect(html.split(logo)).toHaveLength(2);
    expect(html.match(/class="logo"/g)).toHaveLength(50);
    expect(
      etiquetasDeProductosHtml([producto], "grande", conLogo, {
        logo: "x);} body{display:none",
      }),
    ).not.toContain("display:none");
  });
  it("dos medios seguidos comparten el renglón; uno solo lo ocupa entero", () => {
    const [nombre, barras, codigo] = PLANTILLA_INICIAL.bloques.slice(0, 3);
    const medio = (b: typeof nombre) => ({ ...b!, mitad: true });
    expect(
      renglonesDe([medio(nombre), medio(barras), medio(codigo)]).map((r) =>
        r.map((b) => b.tipo),
      ),
    ).toEqual([["nombre", "barras"], ["codigo"]]);
  });
  it("completa los datos que falten y cambia el orden sin perder ninguno", () => {
    const uno = completarBloques([{ ...PLANTILLA_INICIAL.bloques[1]! }]);
    expect(uno).toHaveLength(9);
    expect(uno.filter((b) => b.visible)).toHaveLength(1);
    const movido = moverBloque(PLANTILLA_INICIAL.bloques, "nombre", 1)!;
    expect(movido).toHaveLength(9);
    expect(orden(movido)).toEqual(["barras", "nombre", "codigo"]);
    expect(moverBloque(movido, "barras", -1)).toBeUndefined();
    expect(moverBloque(movido, "logo", -1)).toBeUndefined();
  });
  it("las flechas saltan los apagados y separan a los que comparten renglón", () => {
    const junto = ubicarPrecio(PLANTILLA_INICIAL.bloques, "numero");
    expect(orden(junto)).toEqual(["nombre", "barras", "codigo+precio"]);
    const alReves = moverBloque(junto, "precio", -1)!;
    expect(orden(alReves)).toEqual(["nombre", "barras", "precio+codigo"]);
    const solo = moverBloque(alReves, "precio", -1)!;
    expect(orden(solo)).toEqual(["nombre", "barras", "precio", "codigo"]);
    expect(orden(moverBloque(solo, "precio", -1)!)).toEqual([
      "nombre",
      "precio",
      "barras",
      "codigo",
    ]);
  });
  it("el precio va donde se elige, desde cualquier lugar y sin perder datos", () => {
    const esperado = {
      arriba: ["precio", "nombre", "barras", "codigo"],
      nombre: ["nombre", "precio", "barras", "codigo"],
      numero: ["nombre", "barras", "codigo+precio"],
      abajo: ["nombre", "barras", "codigo", "precio"],
    };
    for (const { value: desde } of LUGARES_DEL_PRECIO)
      for (const { value: hasta } of LUGARES_DEL_PRECIO) {
        const quedo = ubicarPrecio(
          ubicarPrecio(PLANTILLA_INICIAL.bloques, desde),
          hasta,
        );
        expect(orden(quedo)).toEqual(esperado[hasta]);
        expect(lugarDelPrecio(quedo)).toBe(hasta);
        expect(quedo).toHaveLength(9);
      }
    expect(lugarDelPrecio(con("Con precio").bloques)).toBe("arriba");
  });
  it("cuenta cuántas a medida entran en la A4", () => {
    const medida = { ancho: 70, alto: 37, margen: 0, separacion: 0 };
    expect(enLaHoja(medida)).toEqual({ columnas: 3, filas: 8 });
    expect(porHoja("medida", { medida })).toBe(24);
    expect(enLaHoja({ ancho: 48, alto: 25, margen: 8, separacion: 2 })).toEqual(
      { columnas: 3, filas: 10 },
    );
    const html = etiquetasDeProductosHtml(
      [{ ...producto, copias: 25 }],
      "medida",
      diseno({ medida }),
    );
    expect(html.match(/<section class="hoja">/g)).toHaveLength(2);
    expect(html).toContain("repeat(3,70mm)");
  });
  it("no deja una etiqueta vacía ni una que no entra", () => {
    expect(problemaDelDiseno(PLANTILLA_INICIAL)).toBe("");
    expect(
      problemaDelDiseno(
        diseno({
          medida: { ancho: 200, alto: 30, margen: 8, separacion: 0 },
        }),
      ),
    ).toContain("no entra");
    expect(problemaDelDiseno(diseno({ bloques: [] }))).toContain("al menos");
  });
  it("la letra a medida acompaña a la etiqueta y las barras avisan si son finas", () => {
    const letra = (ancho: number, alto: number) =>
      medidasDeEtiqueta("medida", {
        medida: { ancho, alto, margen: 8, separacion: 0 },
      }).letra.nombre;
    expect(letra(64.6, 40)).toBeCloseTo(10, 0);
    expect(letra(38.8, 17.5)).toBeCloseTo(6, 0);
    expect(barraMasFina("chica", PLANTILLA_INICIAL)).toBeGreaterThan(0.245);
    expect(barraMasFina("chica", diseno({ bloques: [] }))).toBeUndefined();
  });
  it("todos los diseños listos tienen forma, entran en la hoja y se leen", () => {
    for (const listo of DISENOS_LISTOS) {
      const puesto = con(listo.nombre);
      expect(problemaDelDiseno(puesto), listo.nombre).toBe("");
      expect(barraMasFina(puesto.tamano, puesto), listo.nombre).toBeGreaterThan(
        0.25,
      );
    }
    expect(new Set(DISENOS_LISTOS.map((d) => d.forma)).size).toBe(8);
  });
  it("un precio largo se achica para salir entero, y uno corto no se toca", () => {
    const precio = (precioMinor: string) =>
      etiquetasDeProductosHtml(
        [{ ...producto, precioMinor }],
        "medida",
        con("Sello"),
      )
        .replaceAll("\u00a0", " ")
        .match(/<div class="dato precio"([^>]*)>([^<]*)</)!;
    expect(precio("198000").slice(1)).toEqual(["", "$ 1.980"]);
    const [, estilo, texto] = precio("125999950");
    expect(texto).toBe("$ 1.259.999,50");
    expect(estilo).toMatch(/font-size:[\d.]+pt/);
  });
  it("la franja toma el color, con letra que se lea, y nunca tapa las barras", () => {
    const html = (color: string) =>
      etiquetasDeProductosHtml([producto], "chica", {
        ...diseno({ color }),
        bloques: PLANTILLA_INICIAL.bloques.map((b) => ({
          ...b,
          destacar:
            b.tipo === "nombre" || b.tipo === "barras" ? "franja" : "no",
        })),
      });
    expect(html("#1d4ed8")).toContain("background:#1d4ed8;color:#ffffff");
    expect(html("#facc15")).toContain("background:#facc15;color:#000000");
    expect(html("#1d4ed8")).not.toMatch(/class="franja[^>]*><svg/);
  });
  it("una guardada antes de tener forma y color sale como salía", () => {
    const vieja: Partial<PlantillaDeEtiqueta> = { ...PLANTILLA_INICIAL };
    delete vieja.forma;
    delete vieja.color;
    expect(completarPlantilla(vieja)).toEqual(PLANTILLA_INICIAL);
  });
});
