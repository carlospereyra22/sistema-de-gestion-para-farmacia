import { describe, expect, it } from "vitest";
import type { OfertaDeEtiqueta, PlantillaDeEtiqueta } from "@gestion/contracts";
import {
  barraMasFina,
  etiquetasDeProductosHtml,
  medidasDeEtiqueta,
  porHoja,
} from "./barcode-labels";
import {
  aplicarDiseno,
  bloquesConLugar,
  completarBloques,
  completarPlantilla,
  DISENOS_CON_LOGO,
  DISENOS_LISTOS,
  enLaHoja,
  LUGARES_DEL_PRECIO,
  lugarDelPrecio,
  moverBloque,
  OFERTA_INICIAL,
  PLANTILLA_INICIAL,
  precioDeEtiqueta,
  problemaDelDiseno,
  renglonesDe,
  reordenar,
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
const TODOS = [...DISENOS_LISTOS, ...DISENOS_CON_LOGO];
const con = (nombre: string) =>
  aplicarDiseno(
    PLANTILLA_INICIAL,
    TODOS.find((d) => d.nombre === nombre)!,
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
    for (const listo of TODOS) {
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
  describe("logo y nombre de la empresa juntos", () => {
    const negocio = {
      nombre: "Farmacia Sol",
      logo: "data:image/png;base64,AA",
    };
    const html = (cambio: Partial<PlantillaDeEtiqueta>) =>
      etiquetasDeProductosHtml(
        [producto],
        "medida",
        { ...con("Marca"), ...cambio },
        negocio,
      );
    it("van en la misma franja, y separados cada uno en su renglón", () => {
      expect(cuerpo(html({}))).toMatch(
        /class="franja primera"><div class="dato empresa con-logo"><i class="logo-junto"><\/i><span class="razon">Farmacia Sol</,
      );
      expect(cuerpo(html({}))).not.toContain('class="logo"');
      const separados = cuerpo(html({ logoConNombre: "no" }));
      expect(separados).toContain('<div class="logo"></div>');
      expect(separados).not.toContain("logo-junto");
    });
    it("con uno solo prendido sale ese, y sin logo cargado queda el nombre", () => {
      const soloLogo = con("Marca").bloques.map((b) =>
        b.tipo === "empresa" ? { ...b, visible: false } : b,
      );
      expect(cuerpo(html({ bloques: soloLogo }))).toContain('class="logo"');
      const sinLogo = etiquetasDeProductosHtml(
        [producto],
        "medida",
        con("Marca"),
        {
          ...negocio,
          logo: null,
        },
      );
      expect(cuerpo(sinLogo)).toContain(">Farmacia Sol<");
      expect(sinLogo).not.toContain('class="logo-junto"');
    });
    it("se mueven como un solo dato y el logo sigue prendido", () => {
      const marca = con("Marca");
      expect(orden(bloquesConLugar(marca))[0]).toBe("empresa");
      const movidos = reordenar(marca, (b) => moverBloque(b, "empresa", 1))!;
      expect(orden(bloquesConLugar({ ...marca, bloques: movidos }))).toEqual([
        "nombre",
        "empresa",
        "precio",
        "barras",
        "codigo",
      ]);
      expect(movidos.find((b) => b.tipo === "logo")?.visible).toBe(true);
      expect(
        reordenar(marca, (b) => moverBloque(b, "empresa", -1)),
      ).toBeUndefined();
    });
  });
  describe("franja de oferta", () => {
    const hoja = (
      oferta: Partial<OfertaDeEtiqueta>,
      productos: { oferta?: boolean; nombre?: string }[] = [{}],
      nombre = "Marca",
    ) =>
      cuerpo(
        etiquetasDeProductosHtml(
          productos.map((p) => ({ ...producto, ...p })),
          "medida",
          { ...con(nombre), oferta: { ...OFERTA_INICIAL, ...oferta } },
        ),
      );
    it("no sale sola: hay que ponerla, en el diseño o en el producto", () => {
      expect(hoja({})).not.toContain("OFERTA");
      expect(hoja({ visible: true })).toContain(
        '<div class="franja de-oferta primera"><div class="dato oferta">OFERTA</div></div>',
      );
      const mezcla = hoja({}, [{ oferta: true }, { oferta: false }, {}]);
      expect(mezcla.match(/OFERTA/g)).toHaveLength(1);
      expect(hoja({ visible: true }, [{ oferta: false }])).not.toContain(
        "OFERTA",
      );
    });
    it("cruzada va por encima de los datos; si se pide, se corren", () => {
      const cruzada = { visible: true, lugar: "derecha" } as const;
      expect(hoja(cruzada)).not.toContain("padding-right");
      const largo = [{ nombre: "Ibuprofeno 600 mg comprimidos recubiertos" }];
      const corridos = hoja({ ...cruzada, correr: true }, largo);
      expect(corridos).toMatch(/padding-right:[\d.]+mm/);
      // El precio, el número y las barras siguen estando, enteros.
      expect(corridos.replaceAll("\u00a0", " ")).toContain("$ 1.980");
      expect(corridos).toContain("SG123456789012</div>");
    });
    it("va abajo o cruzada en una esquina, con el texto que se elija", () => {
      expect(
        hoja({ visible: true, lugar: "abajo", texto: "2x1 <hoy>" }),
      ).toMatch(
        /franja de-oferta ultima"><div class="dato oferta">2x1 &lt;hoy&gt;</,
      );
      expect(hoja({ visible: true, lugar: "derecha" })).toContain(
        'class="cinta oferta derecha"',
      );
    });
  });
  it("en la redonda el logo sube hasta cerca del borde sin salirse", () => {
    const html = etiquetasDeProductosHtml(
      [producto],
      "medida",
      con("Insignia"),
      {
        logo: "data:image/png;base64,AA",
      },
    );
    const [, arriba, logo] = cuerpo(html).match(
      /--arriba:([\d.]+)mm;--logo:([\d.]+)mm/,
    )!;
    expect(Number(arriba)).toBeLessThan(7);
    expect(Math.hypot(Number(logo) / 2, 31.5 - Number(arriba))).toBeLessThan(
      31.5,
    );
  });
});
