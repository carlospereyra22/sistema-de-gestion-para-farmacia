import { BadRequestException } from "@nestjs/common";

/**
 * Stickers del chat del catálogo (DRO-39, pedido del usuario). Hay un set
 * propio, dibujado acá en SVG y pintado con el color principal de cada
 * droguería, y los que sube la droguería (PNG o WebP con transparencia).
 *
 * Los íconos son trazos de lucide (licencia ISC), el mismo set de íconos de la
 * gestión y el catálogo.
 */

type Forma = "circulo" | "cuadro" | "globo";
type StickerBase = {
  id: string;
  title: string;
  lineas: string[];
  icono: string;
  forma: Forma;
};

const ICONOS = {
  corazon:
    '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  charla: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  planilla:
    '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  caja: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 9 5.15"/>',
  camion:
    '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  circuloOk: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  tilde: '<path d="M20 6 9 17l-5-5"/>',
  circuloNo: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  lupa: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  reloj: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  porcentaje:
    '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  pulgar:
    '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  telefono:
    '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  estrella:
    '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
};

/** El set propio, en el orden en que se ofrece. */
export const STICKERS_BASE: readonly StickerBase[] = [
  {
    id: "base-hola",
    title: "¡Hola!",
    lineas: ["¡Hola!"],
    icono: ICONOS.charla,
    forma: "globo",
  },
  {
    id: "base-buen-dia",
    title: "¡Buen día!",
    lineas: ["¡Buen día!"],
    icono: ICONOS.sol,
    forma: "circulo",
  },
  {
    id: "base-gracias",
    title: "¡Gracias!",
    lineas: ["¡Gracias!"],
    icono: ICONOS.corazon,
    forma: "circulo",
  },
  {
    id: "base-perfecto",
    title: "¡Perfecto!",
    lineas: ["¡Perfecto!"],
    icono: ICONOS.pulgar,
    forma: "circulo",
  },
  {
    id: "base-recibido",
    title: "Pedido recibido",
    lineas: ["Pedido", "recibido"],
    icono: ICONOS.planilla,
    forma: "cuadro",
  },
  {
    id: "base-preparando",
    title: "Lo estamos preparando",
    lineas: ["Lo estamos", "preparando"],
    icono: ICONOS.caja,
    forma: "cuadro",
  },
  {
    id: "base-en-camino",
    title: "¡En camino!",
    lineas: ["¡En camino!"],
    icono: ICONOS.camion,
    forma: "cuadro",
  },
  {
    id: "base-entregado",
    title: "¡Entregado!",
    lineas: ["¡Entregado!"],
    icono: ICONOS.circuloOk,
    forma: "circulo",
  },
  {
    id: "base-hay-stock",
    title: "¡Hay stock!",
    lineas: ["¡Hay stock!"],
    icono: ICONOS.tilde,
    forma: "cuadro",
  },
  {
    id: "base-sin-stock",
    title: "Sin stock por ahora",
    lineas: ["Sin stock", "por ahora"],
    icono: ICONOS.circuloNo,
    forma: "cuadro",
  },
  {
    id: "base-consultamos",
    title: "Consultamos y te avisamos",
    lineas: ["Consultamos", "y te avisamos"],
    icono: ICONOS.lupa,
    forma: "globo",
  },
  {
    id: "base-un-momento",
    title: "Un momento",
    lineas: ["Un momento"],
    icono: ICONOS.reloj,
    forma: "globo",
  },
  {
    id: "base-listo",
    title: "¡Listo!",
    lineas: ["¡Listo!"],
    icono: ICONOS.tilde,
    forma: "globo",
  },
  {
    id: "base-te-llamamos",
    title: "Te llamamos",
    lineas: ["Te llamamos"],
    icono: ICONOS.telefono,
    forma: "globo",
  },
  {
    id: "base-oferta",
    title: "¡Oferta!",
    lineas: ["¡Oferta!"],
    icono: ICONOS.porcentaje,
    forma: "circulo",
  },
  {
    id: "base-buen-finde",
    title: "¡Buen finde!",
    lineas: ["¡Buen finde!"],
    icono: ICONOS.estrella,
    forma: "circulo",
  },
];

/** Sin paleta, el verde azulado de siempre (teal-700). */
const COLOR_SIN_PALETA = "#0f766e";

const FORMAS: Record<Forma, (relleno: string, borde: number) => string> = {
  circulo: (relleno, borde) =>
    `<circle cx="100" cy="100" r="${92 - borde}" fill="${relleno}"/>`,
  cuadro: (relleno, borde) =>
    `<rect x="${8 + borde}" y="${8 + borde}" width="${184 - borde * 2}" height="${184 - borde * 2}" rx="${40 - borde}" fill="${relleno}"/>`,
  globo: (relleno, borde) =>
    `<rect x="${8 + borde}" y="${8 + borde}" width="${184 - borde * 2}" height="${158 - borde * 2}" rx="${38 - borde}" fill="${relleno}"/><path d="M${44 + borde} ${150 - borde} L${36 + borde} ${192 - borde * 2} L${86 - borde} ${150 - borde} Z" fill="${relleno}"/>`,
};

const escaparXml = (texto: string) =>
  texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const esStickerBase = (id: string) =>
  STICKERS_BASE.some((sticker) => sticker.id === id);

/**
 * El sticker del set propio en SVG, con el color principal de la droguería
 * (borde blanco y sombra, como un sticker de papel). Null si no existe.
 */
export function svgDelStickerBase(id: string, color: string | null) {
  const sticker = STICKERS_BASE.find((s) => s.id === id);
  if (!sticker) return null;
  const relleno = /^#[0-9a-f]{6}$/i.test(color ?? "")
    ? color!
    : COLOR_SIN_PALETA;
  const forma = FORMAS[sticker.forma];
  const dosLineas = sticker.lineas.length > 1;
  const largo = Math.max(...sticker.lineas.map((l) => l.length));
  const tamano = largo > 12 ? 19 : largo > 10 ? 21 : 24;
  const arriba =
    sticker.forma === "globo" ? (dosLineas ? 22 : 30) : dosLineas ? 28 : 38;
  const textoY = arriba + 86;
  const texto = sticker.lineas
    .map(
      (linea, i) =>
        `<text x="100" y="${textoY + i * (tamano + 4)}" text-anchor="middle" font-family="Inter, 'Segoe UI', Roboto, Arial, sans-serif" font-weight="800" font-size="${tamano}" fill="#fff">${escaparXml(linea)}</text>`,
    )
    .join("");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">',
    '<defs><filter id="sombra" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0f172a" flood-opacity="0.25"/></filter></defs>',
    `<g filter="url(#sombra)">${forma("#ffffff", 0)}</g>`,
    forma(relleno, 7),
    // Un brillo arriba a la derecha, para que no se vea plano.
    '<circle cx="150" cy="48" r="26" fill="#ffffff" fill-opacity="0.12"/>',
    `<g transform="translate(70 ${arriba}) scale(2.5)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${sticker.icono}</g>`,
    texto,
    "</svg>",
  ].join("");
}

/** Tope de stickers propios activos de una droguería. */
export const MAX_STICKERS_PROPIOS = 30;
/** Peso máximo de un sticker subido: se achica en la gestión antes de subirlo. */
export const PESO_STICKER = 150_000;

/**
 * Imagen de un sticker que sube la droguería: PNG o WebP en data URL (con
 * transparencia; JPEG no la tiene). Se revisa que los bytes sean lo que dicen.
 */
export function imagenDeSticker(dataUrl: string) {
  const partes = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl.trim(),
  );
  if (!partes) throw new BadRequestException("El sticker va en PNG o WebP.");
  const contenido = Buffer.from(partes[2]!, "base64");
  const esPng =
    contenido.length > 8 &&
    contenido
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const esWebp =
    contenido.length > 12 &&
    contenido.subarray(0, 4).toString("ascii") === "RIFF" &&
    contenido.subarray(8, 12).toString("ascii") === "WEBP";
  if ((partes[1] === "png" && !esPng) || (partes[1] === "webp" && !esWebp))
    throw new BadRequestException("La imagen del sticker está dañada.");
  if (contenido.length > PESO_STICKER)
    throw new BadRequestException(
      "El sticker es muy pesado: elegí una imagen más chica.",
    );
  return { contenido, mimeType: `image/${partes[1]}` };
}

export function tituloDeSticker(valor: string) {
  const texto = valor.trim().replace(/\s+/g, " ");
  if (!texto)
    throw new BadRequestException(
      "Escribí un nombre para el sticker (se lee en los avisos).",
    );
  if (texto.length > 40)
    throw new BadRequestException("El nombre del sticker va hasta 40 letras.");
  return texto;
}

/** Id de sticker que llega en una dirección: del set propio o un uuid. */
export const ID_DE_STICKER =
  /^(base-[a-z-]{1,40}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
