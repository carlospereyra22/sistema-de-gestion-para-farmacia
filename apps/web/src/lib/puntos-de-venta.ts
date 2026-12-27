import type {
  PuntoDeVentaArca,
  PuntoPorCrear,
  VinculoArca,
} from "@gestion/contracts";
import { formatearCuit } from "./cuit";

// Puntos de venta de ARCA en pantalla (SISTEMA-98 y SISTEMA-207). Las reglas
// (número único, de una sola sucursal, que sirva para facturar) son de la API.

/** ARCA acepta del 1 al 99998. */
export const PUNTO_MAXIMO = 99_998;

/** 3 → "00003", como sale en la factura. */
export const formatearPunto = (numero: number) =>
  String(numero).padStart(5, "0");

/** "00003-00000127". */
export const numeroDeComprobante = (punto: number, numero: number) =>
  `${formatearPunto(punto)}-${String(numero).padStart(8, "0")}`;

/** Con qué número sale el que sigue al último autorizado. */
export const proximoNumero = (punto: number, ultimo: number) =>
  numeroDeComprobante(punto, ultimo + 1);

/** Los que puede elegir una sucursal: sirven y no los usa nadie más. */
export const puntosParaElegir = (
  puntos: readonly PuntoDeVentaArca[],
  sucursalId: string,
) =>
  puntos.filter(
    (punto) =>
      punto.sirve &&
      !punto.enOtraEmpresa &&
      (!punto.sucursalId || punto.sucursalId === sucursalId),
  );

/** Los que están en ARCA y no se pueden elegir, con el porqué. */
export const puntosQueNoSirven = (puntos: readonly PuntoDeVentaArca[]) =>
  puntos.flatMap((punto) => {
    const motivo =
      punto.motivo ??
      (punto.enOtraEmpresa ? "Lo usa otra empresa con este mismo CUIT." : null);
    return motivo ? [{ numero: punto.numero, tipo: punto.tipo, motivo }] : [];
  });

/** Sin número: todavía no se pudo leer en ARCA cuáles hay. */
export type PuntoParaCrear = Omit<PuntoPorCrear, "numero"> & {
  numero: number | null;
};

/** Los que harían falta antes de poder leer los de ARCA. */
export const puntosSinLeer = ({
  sucursales,
  sistemaDelPunto,
}: VinculoArca): PuntoParaCrear[] =>
  sistemaDelPunto
    ? sucursales
        .filter(({ punto }) => punto === null)
        .map(({ id, nombre, domicilio }) => ({
          sucursalId: id,
          sucursal: nombre,
          numero: null,
          sistema: sistemaDelPunto,
          domicilio,
        }))
    : [];

/** Sin haber leído los de ARCA: dos sucursales nunca pueden llevar el mismo. */
export const numeroLibre = (indice: number) =>
  indice === 0
    ? "el que sigue al último que tengas"
    : "el siguiente, distinto de los de arriba";
export const DOMICILIO_DEL_LOCAL =
  "el del local (tiene que estar cargado antes en ARCA)";

/** Dónde se crean, tal como se recorre en la página de ARCA. */
export const DONDE_SE_CREAN = [
  "Administración de puntos de venta y domicilios",
  "la empresa",
  "A/B/M de puntos de venta",
  "Agregar",
] as const;

/** Lista para mandarle a quien los va a crear. */
export const textoParaElContador = (
  porCrear: readonly PuntoParaCrear[],
  { razonSocial, cuit }: VinculoArca["perfil"],
) =>
  [
    "Puntos de venta para crear en ARCA",
    "",
    `Empresa: ${razonSocial} (CUIT ${formatearCuit(cuit)})`,
    `Dónde: ARCA → ${DONDE_SE_CREAN.join(" → ")}`,
    ...porCrear.flatMap(({ sucursal, numero, sistema, domicilio }, indice) => [
      "",
      sucursal,
      `- Número: ${numero ?? numeroLibre(indice)}`,
      `- Sistema: ${sistema}`,
      `- Domicilio: ${domicilio || DOMICILIO_DEL_LOCAL}`,
    ]),
    "",
    "ARCA pide crearlos al menos 3 días hábiles antes de empezar a usarlos.",
  ].join("\n");
