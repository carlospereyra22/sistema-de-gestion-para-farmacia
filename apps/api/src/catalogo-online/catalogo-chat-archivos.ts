import { BadRequestException } from "@nestjs/common";

/**
 * Archivos del chat del catálogo (DRO-39): la farmacia y la droguería se
 * mandan fotos, PDF, planillas y documentos. Un archivo por mensaje, de hasta
 * 10 MB. El tipo sale de la extensión y se revisa con los primeros bytes:
 * no se confía en lo que dice el navegador.
 */
export const PESO_MAXIMO_ARCHIVO = 10 * 1024 * 1024;
export const LARGO_NOMBRE_ARCHIVO = 160;

const empiezaCon = (contenido: Buffer, bytes: number[]) =>
  contenido.length >= bytes.length &&
  bytes.every((byte, i) => contenido[i] === byte);
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
/** Texto: sin bytes nulos en el principio. */
const esTexto = (contenido: Buffer) => !contenido.subarray(0, 8192).includes(0);

type Formato = {
  extensiones: readonly string[];
  tipo: string;
  firma: (contenido: Buffer) => boolean;
};

const FORMATOS: readonly Formato[] = [
  {
    extensiones: ["jpg", "jpeg"],
    tipo: "image/jpeg",
    firma: (c) => empiezaCon(c, [0xff, 0xd8, 0xff]),
  },
  {
    extensiones: ["png"],
    tipo: "image/png",
    firma: (c) => empiezaCon(c, [0x89, 0x50, 0x4e, 0x47]),
  },
  {
    extensiones: ["webp"],
    tipo: "image/webp",
    firma: (c) =>
      c.subarray(0, 4).toString("latin1") === "RIFF" &&
      c.subarray(8, 12).toString("latin1") === "WEBP",
  },
  {
    extensiones: ["gif"],
    tipo: "image/gif",
    firma: (c) => c.subarray(0, 4).toString("latin1") === "GIF8",
  },
  {
    extensiones: ["pdf"],
    tipo: "application/pdf",
    firma: (c) => c.subarray(0, 1024).includes("%PDF-"),
  },
  {
    extensiones: ["xlsx"],
    tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    firma: (c) => empiezaCon(c, ZIP),
  },
  {
    extensiones: ["docx"],
    tipo: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    firma: (c) => empiezaCon(c, ZIP),
  },
  {
    extensiones: ["xls"],
    tipo: "application/vnd.ms-excel",
    firma: (c) => empiezaCon(c, OLE),
  },
  {
    extensiones: ["doc"],
    tipo: "application/msword",
    firma: (c) => empiezaCon(c, OLE),
  },
  { extensiones: ["csv"], tipo: "text/csv", firma: esTexto },
  { extensiones: ["txt"], tipo: "text/plain", firma: esTexto },
];

/** Las extensiones que se aceptan, para el selector de archivos. */
export const EXTENSIONES_DEL_CHAT = FORMATOS.flatMap((f) =>
  f.extensiones.map((e) => `.${e}`),
);

export const esImagenDelChat = (tipo: string | null | undefined) =>
  Boolean(tipo?.startsWith("image/"));

/** Sin carpetas ni caracteres raros; conserva la extensión si es largo. */
export function nombreDeArchivo(valor: string) {
  const limpio = valor
    .replace(/^.*[\\/]/, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpio || limpio.startsWith("."))
    throw new BadRequestException("El archivo no tiene nombre.");
  if (limpio.length <= LARGO_NOMBRE_ARCHIVO) return limpio;
  const punto = limpio.lastIndexOf(".");
  const extension = punto > 0 ? limpio.slice(punto) : "";
  return (
    limpio.slice(0, LARGO_NOMBRE_ARCHIVO - extension.length - 1) +
    "…" +
    extension
  );
}

/** Revisa el archivo y devuelve su nombre, tipo y peso. */
export function archivoDelChat(nombre: string, contenido: Buffer) {
  const limpio = nombreDeArchivo(nombre);
  if (!contenido.length)
    throw new BadRequestException("El archivo está vacío.");
  if (contenido.length > PESO_MAXIMO_ARCHIVO)
    throw new BadRequestException("El archivo pesa más de 10 MB.");
  const extension = limpio.split(".").pop()?.toLowerCase() ?? "";
  const formato = FORMATOS.find((f) => f.extensiones.includes(extension));
  if (!formato)
    throw new BadRequestException(
      "Ese tipo de archivo no se puede mandar. Van fotos, PDF, Excel, Word, CSV o texto.",
    );
  if (!formato.firma(contenido))
    throw new BadRequestException(
      `El archivo no es un .${extension} de verdad o está dañado.`,
    );
  return { nombre: limpio, tipo: formato.tipo, tamano: contenido.length };
}

/** Lo que se ve en la bandeja y en los avisos. */
export const vistaPreviaDeArchivo = (nombre: string, tipo: string) =>
  esImagenDelChat(tipo) ? "📷 Foto" : `📎 ${nombre}`;

/**
 * Content-Disposition: las imágenes se ven en la página; lo demás se baja.
 * El nombre va también codificado para los acentos.
 */
export function disposicionDeArchivo(nombre: string, tipo: string) {
  const ascii = nombre.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${esImagenDelChat(tipo) ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}
