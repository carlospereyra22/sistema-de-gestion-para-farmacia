import { describe, expect, it } from "vitest";

import {
  CLAVES,
  PRINCIPALES_SUGERIDOS,
  SELECTOR_DE_LA_PALETA,
  avisosDePaleta,
  cssDeLaPaleta,
  contraste,
  hexAOklch,
  leerColor,
  leerPaleta,
  oklchAHex,
  sugerirAcento,
  sugerirPaleta,
  variablesDeLaPaleta,
} from "./index";

describe("colores en OKLCH (SISTEMA-124)", () => {
  it("convierte ida y vuelta sin perder el color", () => {
    for (const hex of ["#0f766e", "#1d4ed8", "#a21caf", "#ffffff", "#000000"])
      expect(oklchAHex(hexAOklch(hex))).toBe(hex);
  });

  it("lee los colores como los escribe el CSS", () => {
    expect(leerColor("oklch(60% 0.118 184.704)")).toEqual({
      l: 0.6,
      c: 0.118,
      h: 184.704,
    });
    expect(leerColor("oklch(0.6 0.1 20)")?.l).toBe(0.6);
    expect(leerColor("#fff")?.l).toBeCloseTo(1, 3);
    expect(leerColor("rgb(1,2,3)")).toBeNull();
  });
});

describe("paleta sugerida", () => {
  it("arma los 10 colores a partir del principal, todos válidos", () => {
    const paleta = sugerirPaleta("#1D4ED8");
    expect(Object.keys(paleta)).toEqual(CLAVES);
    expect(paleta.principal).toBe("#1d4ed8");
    expect(leerPaleta(paleta)).toEqual(paleta);
  });

  it("el degradé es análogo: tonos vecinos del principal, de oscuro a claro", () => {
    const principal = hexAOklch("#1d4ed8");
    const paleta = sugerirPaleta("#1d4ed8");
    const [d1, d2, d3] = [
      paleta.degrade1,
      paleta.degrade2,
      paleta.degrade3,
    ].map(hexAOklch);
    const distancia = (h: number) =>
      Math.min(Math.abs(h - principal.h), 360 - Math.abs(h - principal.h));
    for (const d of [d1!, d2!, d3!]) expect(distancia(d.h)).toBeLessThan(40);
    expect(d1!.l).toBeLessThan(d3!.l);
  });

  it("con cualquier principal sugerido, el texto blanco se lee en los botones", () => {
    for (const hex of PRINCIPALES_SUGERIDOS) {
      expect(contraste(hex, "#ffffff")).toBeGreaterThanOrEqual(4.5);
      expect(avisosDePaleta(sugerirPaleta(hex))).toEqual([]);
    }
  });

  it("avisa si el principal es demasiado claro", () => {
    expect(avisosDePaleta(sugerirPaleta("#fde68a"))[0]).toMatch(/muy claro/);
  });

  it("rechaza una paleta incompleta o con colores inválidos", () => {
    expect(leerPaleta(null)).toBeNull();
    expect(
      leerPaleta({ ...sugerirPaleta("#1d4ed8"), acento: "red" }),
    ).toBeNull();
    const { grafico5: _, ...incompleta } = sugerirPaleta("#1d4ed8");
    void _;
    expect(leerPaleta(incompleta)).toBeNull();
  });
});

describe("re-teñido del sistema", () => {
  const base = [
    ["--color-teal-600", "oklch(60% 0.118 184.704)"],
    ["--color-marca-970", "#e8faf5"],
    ["--color-emerald-600", "oklch(59.6% 0.145 163.225)"],
    ["--color-teal-50", "basura"],
  ] as const;

  it("cambia el tono de la marca; los fondos claros siguen claros", () => {
    const azul = sugerirPaleta("#1d4ed8");
    const variables = variablesDeLaPaleta(base, azul, false);
    const teal = leerColor(variables["--color-teal-600"]!)!;
    expect(Math.abs(teal.h - hexAOklch("#1d4ed8").h)).toBeLessThan(0.2);
    expect(leerColor(variables["--color-marca-970"]!)!.l).toBeGreaterThan(0.95);
  });

  it("no toca los colores de estado ni lo que no entiende", () => {
    const variables = variablesDeLaPaleta(
      base,
      sugerirPaleta("#be123c"),
      false,
    );
    expect(variables["--color-emerald-600"]).toBeUndefined();
    expect(variables["--color-teal-50"]).toBeUndefined();
  });

  it("suma el degradé, el acento y los gráficos; en oscuro el degradé es más apagado", () => {
    const paleta = sugerirPaleta("#7e22ce");
    const claro = variablesDeLaPaleta([], paleta, false);
    expect(claro["--color-degrade-1"]).toBe(paleta.degrade1);
    expect(claro["--color-grafico-3"]).toBe(paleta.grafico3);
    const oscuro = variablesDeLaPaleta([], paleta, true);
    expect(leerColor(oscuro["--color-degrade-3"]!)!.l).toBeLessThanOrEqual(
      0.46,
    );
  });
});

describe("el principal se ve tal cual (pedido del usuario)", () => {
  it("los botones (teal-700) toman exactamente el principal, también uno oscuro", () => {
    for (const hex of ["#072883", "#1d4ed8", "#be123c", "#0f766e"]) {
      const variables = variablesDeLaPaleta(
        [["--color-teal-700", "oklch(51.1% 0.096 186.391)"]],
        sugerirPaleta(hex),
        false,
      );
      const boton = leerColor(variables["--color-teal-700"]!)!;
      const principal = hexAOklch(hex);
      expect(boton.l).toBeCloseTo(principal.l, 2);
      expect(Math.abs(boton.c - principal.c)).toBeLessThan(0.01);
      expect(Math.abs(boton.h - principal.h)).toBeLessThan(0.2);
    }
  });

  it("los fondos suaves siguen claros y la escala conserva su orden", () => {
    const paleta = sugerirPaleta("#072883");
    const variables = variablesDeLaPaleta(
      [
        ["--color-teal-50", "oklch(98.4% 0.014 180.72)"],
        ["--color-teal-600", "oklch(60% 0.118 184.704)"],
        ["--color-teal-700", "oklch(51.1% 0.096 186.391)"],
        ["--color-teal-900", "oklch(38.6% 0.063 188.416)"],
      ],
      paleta,
      false,
    );
    const l = (n: string) => leerColor(variables[n]!)!.l;
    expect(l("--color-teal-50")).toBeGreaterThan(0.95);
    expect(l("--color-teal-50")).toBeGreaterThan(l("--color-teal-600"));
    expect(l("--color-teal-600")).toBeGreaterThan(l("--color-teal-700"));
    expect(l("--color-teal-700")).toBeGreaterThan(l("--color-teal-900"));
  });

  it("en modo oscuro conserva la luminosidad de cada pieza", () => {
    const variables = variablesDeLaPaleta(
      [["--color-teal-700", "oklch(74.6% 0.12 180)"]],
      sugerirPaleta("#072883"),
      true,
    );
    expect(leerColor(variables["--color-teal-700"]!)!.l).toBeCloseTo(0.746, 2);
  });
});

describe("rellenos en modo oscuro (SISTEMA-223)", () => {
  const BOTON = "--background-color-teal-700";
  const boton = (hex: string) =>
    leerColor(
      variablesDeLaPaleta(
        [[BOTON, "oklch(53% 0.093 186.4)"]],
        sugerirPaleta(hex),
        true,
      )[BOTON]!,
    )!;

  it("con cualquier principal, el botón se despega del fondo y la letra blanca se lee", () => {
    for (const hex of [...PRINCIPALES_SUGERIDOS, "#072883", "#111827"]) {
      const color = boton(hex);
      expect(color.l).toBeGreaterThanOrEqual(0.459);
      expect(contraste(oklchAHex(color), "#ffffff")).toBeGreaterThanOrEqual(
        4.5,
      );
      if (hexAOklch(hex).c > 0.05)
        expect(Math.abs(color.h - hexAOklch(hex).h)).toBeLessThan(0.2);
    }
  });

  it("en claro el relleno es el mismo color de siempre: el principal", () => {
    const variables = variablesDeLaPaleta(
      [[BOTON, "oklch(51.1% 0.096 186.391)"]],
      sugerirPaleta("#072883"),
      false,
    );
    expect(leerColor(variables[BOTON]!)!.l).toBeCloseTo(
      hexAOklch("#072883").l,
      2,
    );
  });
});

describe("transparencia", () => {
  it("lee y conserva la transparencia de los degradés del modo oscuro", () => {
    expect(leerColor("oklch(42% 0.09 182 / 55%)")).toEqual({
      l: 0.42,
      c: 0.09,
      h: 182,
      a: 0.55,
    });
    const variables = variablesDeLaPaleta(
      [["--color-marca-oscuro-1", "oklch(42% 0.09 182 / 55%)"]],
      sugerirPaleta("#1d4ed8"),
      true,
    );
    expect(variables["--color-marca-oscuro-1"]).toMatch(/ \/ 0\.55\)$/);
  });
});

describe("ofertas con el acento (pedido del usuario)", () => {
  it("las ofertas toman el acento; la marca, el principal", () => {
    const paleta = sugerirPaleta("#072883");
    const variables = variablesDeLaPaleta(
      [
        ["--color-oferta-600", "oklch(58.6% 0.253 17.585)"],
        ["--color-teal-700", "oklch(51.1% 0.096 186.391)"],
      ],
      paleta,
      false,
    );
    const oferta = leerColor(variables["--color-oferta-600"]!)!;
    const acento = hexAOklch(paleta.acento);
    expect(oferta.l).toBeCloseTo(acento.l, 2);
    expect(Math.abs(oferta.h - acento.h)).toBeLessThan(0.5);
    expect(leerColor(variables["--color-teal-700"]!)!.l).toBeCloseTo(
      hexAOklch("#072883").l,
      2,
    );
  });
});

describe("la paleta le gana al modo oscuro (SISTEMA-125)", () => {
  /** Especificidad de un selector simple de pseudo-clases, clases y etiquetas. */
  const especificidad = (selector: string) => {
    const clases = (selector.match(/[.:][a-z-]+/g) ?? []).length;
    const etiquetas = (selector.match(/(^|[\s>+~])[a-z]+/g) ?? []).length;
    return clases * 100 + etiquetas;
  };

  it("el bloque inyectado es más específico que :root.dark", () => {
    expect(especificidad(SELECTOR_DE_LA_PALETA)).toBeGreaterThan(
      especificidad(":root.dark"),
    );
    // El selector de antes (html:root) perdía: por eso el oscuro quedaba verde.
    expect(especificidad("html:root")).toBeLessThan(
      especificidad(":root.dark"),
    );
    expect(cssDeLaPaleta({ "--color-teal-700": "red" })).toBe(
      `${SELECTOR_DE_LA_PALETA}{--color-teal-700:red}`,
    );
  });
});

describe("acento de las ofertas (SISTEMA-132)", () => {
  const distancia = (a: number, b: number) => {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  };
  it("es un tono caliente, separado del principal y con texto blanco legible", () => {
    for (const principal of PRINCIPALES_SUGERIDOS) {
      const acento = sugerirAcento(principal);
      const tono = hexAOklch(acento).h;
      // Rojo-rosa, naranja o fucsia: nunca ocre, verde ni celeste.
      expect([16, 42, 352].some((h) => distancia(tono, h) < 6)).toBe(true);
      expect(distancia(tono, hexAOklch(principal).h)).toBeGreaterThan(20);
      expect(contraste(acento, "#ffffff")).toBeGreaterThanOrEqual(4.5);
      expect(sugerirPaleta(principal).acento).toBe(acento);
    }
  });

  it("azul o índigo: el rojo-rosa de siempre; rojo: naranja; naranja: fucsia", () => {
    const tono = (hex: string) => hexAOklch(sugerirAcento(hex)).h;
    expect(distancia(tono("#4338ca"), 16)).toBeLessThan(6);
    expect(distancia(tono("#be123c"), 42)).toBeLessThan(6);
    expect(distancia(tono("#c2410c"), 352)).toBeLessThan(6);
    // Un gris sin tono propio: el de siempre.
    expect(distancia(tono("#6b7280"), 16)).toBeLessThan(6);
  });
});
