import type { FormaDeEtiqueta, MedidaDeEtiqueta } from "@gestion/contracts";

// Contorno de cada forma de etiqueta (SISTEMA-208) y el lugar donde se puede
// escribir sin salirse. Todo en milímetros.

export const NOMBRE_DE_FORMA: Record<FormaDeEtiqueta, string> = {
  rectangulo: "Recta",
  redondeada: "Redondeada",
  hoja: "Hoja",
  capsula: "Cápsula",
  cupon: "Cupón",
  colgante: "Colgante",
  redonda: "Redonda",
  sello: "Sello",
};

/** Con esta medida entran las barras y se leen. */
export const MEDIDA_DE_FORMA: Record<FormaDeEtiqueta, MedidaDeEtiqueta> = {
  rectangulo: { ancho: 50, alto: 30, margen: 8, separacion: 0 },
  redondeada: { ancho: 50, alto: 30, margen: 8, separacion: 2 },
  hoja: { ancho: 60, alto: 34, margen: 8, separacion: 2 },
  capsula: { ancho: 63, alto: 28, margen: 8, separacion: 2 },
  cupon: { ancho: 63, alto: 34, margen: 8, separacion: 2 },
  colgante: { ancho: 63, alto: 33, margen: 8, separacion: 2 },
  redonda: { ancho: 63, alto: 63, margen: 8, separacion: 2 },
  sello: { ancho: 63, alto: 63, margen: 8, separacion: 2 },
};

const punta = (ancho: number, alto: number) =>
  Math.min(alto * 0.3, ancho * 0.18);
const muesca = (alto: number) => Math.min(alto * 0.1, 4);

/** Lo que hay que dejar libre de cada lado para no escribir sobre el borde. */
export function margenesDeForma(
  forma: FormaDeEtiqueta,
  ancho: number,
  alto: number,
): { arriba: number; derecha: number; abajo: number; izquierda: number } {
  const parejo = (vertical: number, lados: number) => ({
    arriba: vertical,
    abajo: vertical,
    derecha: lados,
    izquierda: lados,
  });
  switch (forma) {
    case "rectangulo":
      return parejo(0.6, 0);
    case "redondeada":
      return parejo(1, 0);
    case "hoja":
      return parejo(1.4, Math.min(ancho, alto) * 0.12);
    case "capsula":
      return parejo(alto * 0.07, alto * 0.24);
    case "cupon":
      return parejo(1.2, muesca(alto) + 0.8);
    case "colgante":
      return {
        ...parejo(1.2, 1.5),
        izquierda: punta(ancho, alto) + 1,
      };
    case "redonda":
      return parejo(alto * 0.148, ancho * 0.148);
    case "sello":
      return parejo(alto * 0.17, ancho * 0.17);
  }
}

/**
 * El contorno como trazo de SVG. `adentro` lo achica parejo, para que la línea
 * no quede cortada; `escala` lo pasa a otra unidad.
 */
export function contornoDeForma(
  forma: FormaDeEtiqueta,
  ancho: number,
  alto: number,
  adentro = 0,
  escala = 1,
): string {
  const n = (valor: number) => +(valor * escala).toFixed(2);
  const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
  const [x0, y0, x1, y1] = [adentro, adentro, ancho - adentro, alto - adentro];
  const arco = (radio: number, x: number, y: number, sentido = 1) =>
    `A${n(radio)} ${n(radio)} 0 0 ${sentido} ${p(x, y)}`;
  /** Un rectángulo con el radio de cada esquina, desde la de arriba. */
  const esquinas = (a: number, b: number, c: number, d: number) =>
    [
      `M${p(x0 + a, y0)}H${n(x1 - b)}`,
      b ? arco(b, x1, y0 + b) : "",
      `V${n(y1 - c)}`,
      c ? arco(c, x1 - c, y1) : "",
      `H${n(x0 + d)}`,
      d ? arco(d, x0, y1 - d) : "",
      `V${n(y0 + a)}`,
      a ? arco(a, x0 + a, y0) : "",
      "Z",
    ].join("");
  const medio = alto / 2;
  switch (forma) {
    case "rectangulo":
      return esquinas(0, 0, 0, 0);
    case "redondeada": {
      const r = Math.min(ancho, alto) * 0.12;
      return esquinas(r, r, r, r);
    }
    case "hoja": {
      const r = Math.min(ancho, alto) * 0.34;
      return esquinas(r, 0.8, r, 0.8);
    }
    case "capsula": {
      const r = Math.min(x1 - x0, y1 - y0) / 2;
      return esquinas(r, r, r, r);
    }
    case "cupon": {
      const r = muesca(alto);
      return `M${p(x0, y0)}H${n(x1)}V${n(medio - r)}${arco(r, x1, medio + r, 0)}V${n(y1)}H${n(x0)}V${n(medio + r)}${arco(r, x0, medio - r, 0)}Z`;
    }
    case "colgante": {
      const c = punta(ancho, alto);
      return `M${p(x0 + c, y0)}H${n(x1 - 1.5)}${arco(1.5, x1, y0 + 1.5)}V${n(y1 - 1.5)}${arco(1.5, x1 - 1.5, y1)}H${n(x0 + c)}L${p(x0, y1 - c)}V${n(y0 + c)}Z`;
    }
    case "redonda": {
      const [rx, ry] = [(x1 - x0) / 2, (y1 - y0) / 2];
      const medioArco = (x: number) =>
        `A${n(rx)} ${n(ry)} 0 0 1 ${p(x, medio)}`;
      return `M${p(x0, medio)}${medioArco(x1)}${medioArco(x0)}Z`;
    }
    case "sello": {
      const ondas = 20;
      const [rx, ry] = [(x1 - x0) / 2, (y1 - y0) / 2];
      const en = (vuelta: number, radio: number) => {
        const angulo = (2 * Math.PI * vuelta) / ondas;
        return p(
          ancho / 2 + rx * radio * Math.cos(angulo),
          medio + ry * radio * Math.sin(angulo),
        );
      };
      return (
        `M${en(0, 0.94)}` +
        Array.from(
          { length: ondas },
          (_, i) => `Q${en(i + 0.5, 1.06)} ${en(i + 1, 0.94)}`,
        ).join("") +
        "Z"
      );
    }
  }
}

/** El agujero del hilo, sólo en la colgante. */
export const agujeroDeForma = (
  forma: FormaDeEtiqueta,
  ancho: number,
  alto: number,
) =>
  forma === "colgante"
    ? { x: punta(ancho, alto) * 0.55, y: alto / 2, radio: 1.6 }
    : undefined;

/** Letra blanca o negra, la que se lea sobre ese color. */
export function letraSobre(color: string) {
  const canal = (desde: number) => {
    const v = Number.parseInt(color.slice(desde, desde + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luz = 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
  return luz > 0.36 ? "#000000" : "#ffffff";
}

/** Medio ancho de la forma a esa altura desde arriba, en las redondas. */
export function medioAnchoEn(
  forma: FormaDeEtiqueta,
  ancho: number,
  alto: number,
  y: number,
) {
  if (forma !== "redonda" && forma !== "sello") return ancho / 2;
  // Las ondas del sello entran un poco.
  const parte = forma === "sello" ? 0.94 : 1;
  const altura = (alto / 2 - y) / ((alto / 2) * parte);
  return (ancho / 2) * parte * Math.sqrt(Math.max(0, 1 - altura ** 2));
}

/**
 * La cinta cruzada de una esquina de arriba: a cuántos milímetros del vértice,
 * sumando los dos lados, pasa su centro. En las formas sin punta va más adentro.
 */
export function cruceDeCinta(
  forma: FormaDeEtiqueta,
  ancho: number,
  alto: number,
  lado: "izquierda" | "derecha",
) {
  const menor = Math.min(ancho, alto);
  const curva = (radio: number) => radio * 0.586;
  const comienzo =
    forma === "redonda" || forma === "sello"
      ? (ancho + alto) * 0.146
      : forma === "capsula"
        ? curva(menor / 2)
        : forma === "redondeada"
          ? curva(menor * 0.12)
          : forma === "hoja" && lado === "izquierda"
            ? curva(menor * 0.34)
            : forma === "colgante" && lado === "izquierda"
              ? punta(ancho, alto)
              : 0;
  return Math.max(menor * 0.42, comienzo + menor * 0.13);
}
