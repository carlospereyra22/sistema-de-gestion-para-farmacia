import type { DestinoPublicoDiseno } from "@gestion/contracts";

import type { RubroDeEjemplo } from "./ejemplos";

// Qué ilustración va en cada tarjeta sin foto (SISTEMA-204): se elige por lo
// que dice el título y, si no alcanza, por lo que busca al tocarla.

export const NOMBRES_DE_DIBUJO = [
  "REMEDIOS",
  "BEBE",
  "MASCOTA",
  "BOLSA",
  "CELULAR",
  "OFERTAS",
  "CUIDADO",
  "CREMA",
  "PANAL",
  "MAMADERA",
  "LECHE",
  "TOALLITAS",
  "ROPA",
  "JUGUETES",
  "SOL",
  "PERFUME",
  "MAQUILLAJE",
  "CABELLO",
  "VITAMINAS",
  "SALUD",
  "BOTIQUIN",
  "DEPORTE",
  "NOCHE",
  "ALIMENTO",
  "GATO",
  "COLLAR",
  "CUCHA",
  "HUESO",
  "ENVIO",
  "LOCAL",
  "TARJETA",
  "BANCO",
  "EFECTIVO",
  "QR",
  "RECETA",
  "CHAT",
  "RELOJ",
] as const;
export type NombreDeDibujo = (typeof NOMBRES_DE_DIBUJO)[number];

/** En orden: manda la primera que coincide. Sin acentos y en minúsculas. */
const TEMAS: readonly (readonly [RegExp, NombreDeDibujo])[] = [
  // Del negocio.
  [/codigo qr|\bqr\b/, "QR"],
  [/efectivo/, "EFECTIVO"],
  [/transferencia/, "BANCO"],
  [/debito|credito|tarjeta|\bpag(o|a|os|ar)\b/, "TARJETA"],
  [/receta/, "RECETA"],
  [/envio|domicilio|a tu casa/, "ENVIO"],
  [/desde tu casa|tu pedido|pedidos?\b.*online/, "CELULAR"],
  [/horario/, "RELOJ"],
  [/pregunta|duda|\bchat\b/, "CHAT"],
  [/retiro|nuestr[oa] (local|farmacia)|\blocal\b/, "LOCAL"],
  [/ofert|promo|descuent/, "OFERTAS"],
  // Mascotas, antes que «alimento», «juguete» o «shampoo» a secas.
  [
    /alimento.*(gato|perro)|alimento humedo|pouch|snack|premio|semilla|aves|comedero/,
    "ALIMENTO",
  ],
  [/piedras|arena|\bgat[oi]/, "GATO"],
  [/pipeta|pulga|antiparasit|\bperr/, "MASCOTA"],
  [/collar|correa/, "COLLAR"],
  [/\bcama|cucha|transportadora/, "CUCHA"],
  // Bebés.
  [/panal/, "PANAL"],
  [/toallita/, "TOALLITAS"],
  [/leche|papilla/, "LECHE"],
  [/mamadera|chupete|lactancia|mamario|babero|vajilla/, "MAMADERA"],
  [/ropa|\bbody\b|paseo|bolso/, "ROPA"],
  [/juguete/, "JUGUETES"],
  [/bebe|mama|maternidad/, "BEBE"],
  // Cuidado y salud.
  [/solar/, "SOL"],
  [/perfume|fragancia|colonia/, "PERFUME"],
  [/maquillaje|labial/, "MAQUILLAJE"],
  [/noche/, "NOCHE"],
  [/cabello|shampoo|capilar|cuidado personal|higiene personal/, "CABELLO"],
  [/vitamina|defensa|nutricion/, "VITAMINAS"],
  [/deporte|fitness|proteina/, "DEPORTE"],
  [/insumo|botiquin|adulto|primeros auxilios/, "BOTIQUIN"],
  [/electro|tensiometro|presion|termometro|cuidado de la salud/, "SALUD"],
  [/dolor|fiebre|ibuprofeno|medicament|remedio/, "REMEDIOS"],
  // Dermocosmética lleva el dosificador: así no se repite al lado de la piel.
  [/dermo/, "CUIDADO"],
  [/piel|facial|crema/, "CREMA"],
  [/cuidado|higiene|desodorante|oleo|rutina|bienestar/, "CUIDADO"],
  [/salud/, "SALUD"],
];

const DEL_RUBRO: Record<RubroDeEjemplo, NombreDeDibujo> = {
  FARMACIA: "REMEDIOS",
  PANALERA: "BEBE",
  VETERINARIA: "MASCOTA",
  COMERCIO: "BOLSA",
};
/** En una veterinaria, lo que en otro rubro sería de bebés o de personas. */
const EN_VETERINARIA: Partial<Record<NombreDeDibujo, NombreDeDibujo>> = {
  JUGUETES: "HUESO",
  BEBE: "MASCOTA",
  REMEDIOS: "MASCOTA",
};

const normal = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const temaDe = (texto: string) =>
  TEMAS.find(([busca]) => busca.test(normal(texto)))?.[1];

/** Lo que busca una tarjeta al tocarla, si lleva a una búsqueda. */
const loQueBusca = (destino: DestinoPublicoDiseno | null | undefined) =>
  destino?.tipo === "SEARCH" ? (destino.valor ?? destino.etiqueta ?? "") : "";

/** Siempre hay uno: sin un tema conocido, el del rubro del negocio. */
export function dibujoDeTema(
  titulo: string,
  destino: DestinoPublicoDiseno | null | undefined,
  rubro: RubroDeEjemplo,
): NombreDeDibujo {
  const tema = temaDe(titulo) ?? temaDe(loQueBusca(destino));
  if (!tema) return DEL_RUBRO[rubro];
  return (rubro === "VETERINARIA" ? EN_VETERINARIA[tema] : undefined) ?? tema;
}
