import type { PuntoPorCrear } from "@gestion/contracts";
import { list, obj, str } from "./arca-soap";

// Puntos de venta que informa ARCA (FEParamGetPtosVenta). El manual dice que el
// tipo es «CAE» o «CAEA», pero la respuesta real agrega de quién es: por ejemplo
// «CAE - Monotributo».

/** De 1 a 99998: ARCA no acepta el 99999 (códigos 10004 y 1300). */
export const PUNTO_MAXIMO = 99_998;

export const esPuntoValido = (numero: number) =>
  Number.isInteger(numero) && numero >= 1 && numero <= PUNTO_MAXIMO;

/** 3 → "00003", como sale en la factura. */
export const formatearPunto = (numero: number) =>
  String(numero).padStart(5, "0");

export type CondicionIva = "MONOTAX" | "EXEMPT" | "REGISTERED";

export type PuntoDeArca = {
  number: number;
  /** Tal como lo nombra ARCA. */
  type: string;
  /** CAEA: es de contingencia y no sirve para facturar todos los días. */
  contingencia: boolean;
  /** Para qué condición de IVA se creó; null si ARCA no lo dice. */
  condicion: CondicionIva | null;
  /** Por qué no se puede usar; null si está habilitado. */
  problema: "BLOQUEADO" | "DADO_DE_BAJA" | null;
};

const condicionDelTipo = (tipo: string): CondicionIva | null => {
  if (/monotributo/i.test(tipo)) return "MONOTAX";
  if (/exento/i.test(tipo)) return "EXEMPT";
  if (/\bRI\b|inscripto/i.test(tipo)) return "REGISTERED";
  return null;
};

/** Todos los puntos de la respuesta, también los que hoy no se pueden usar. */
export function leerPuntos(respuesta: Record<string, unknown>): PuntoDeArca[] {
  return list(obj(respuesta.ResultGet).PtoVenta).flatMap((valor) => {
    const punto = obj(valor);
    const number = Number(str(punto.Nro));
    const type = str(punto.EmisionTipo).trim();
    if (!esPuntoValido(number) || !/^CAE/i.test(type)) return [];
    const baja = str(punto.FchBaja).trim();
    return [
      {
        number,
        type,
        contingencia: /^CAEA/i.test(type),
        condicion: condicionDelTipo(type),
        problema:
          baja && baja.toUpperCase() !== "NULL"
            ? "DADO_DE_BAJA"
            : str(punto.Bloqueado).trim().toUpperCase() === "N"
              ? null
              : "BLOQUEADO",
      } satisfies PuntoDeArca,
    ];
  });
}

/** Sirve para facturar todos los días, con CAE. */
export const paraCae = (punto: PuntoDeArca) =>
  !punto.contingencia && !punto.problema;

/** Opción a elegir en el campo «Sistema» al crear el punto en ARCA. */
export const SISTEMA_PARA_CREARLO: Record<CondicionIva, string> = {
  MONOTAX: "Factura electrónica - Monotributo - Web Services",
  EXEMPT: "Factura electrónica - Exento en IVA - Web Services",
  REGISTERED: "RECE para aplicativo y web services",
};

/**
 * ¿Se creó para la condición de IVA de la empresa? Si pasó de monotributo a
 * responsable inscripta, ARCA le pide un punto nuevo.
 */
export const esDeLaCondicion = (punto: PuntoDeArca, condicionIva: string) =>
  punto.condicion === null || punto.condicion === condicionIva;

/** Por qué no sirve para facturar todos los días; null si sirve. */
export function motivoDelPunto(
  punto: PuntoDeArca,
  condicionIva: string,
): string | null {
  if (punto.problema === "DADO_DE_BAJA")
    return "Está dado de baja en ARCA y no se puede volver a usar.";
  if (punto.problema === "BLOQUEADO") return "Está bloqueado en ARCA.";
  if (punto.contingencia)
    return "Es de contingencia: sólo se usa si ARCA no responde.";
  if (!esDeLaCondicion(punto, condicionIva))
    return "Se creó en ARCA para otra condición frente al IVA.";
  return null;
}

/**
 * Puntos que hay que crear en ARCA: uno por cada sucursal que no tiene y que no
 * se cubre con los que ya hay libres. El número es una sugerencia: ARCA no
 * informa los que son de otros sistemas.
 */
export function puntosPorCrear({
  sucursales,
  numerosDeArca,
  libres,
  condicionIva,
}: {
  sucursales: {
    id: string;
    nombre: string;
    domicilio: string;
    punto: number | null;
  }[];
  numerosDeArca: number[];
  libres: number;
  condicionIva: string;
}): PuntoPorCrear[] {
  const sistema = SISTEMA_PARA_CREARLO[condicionIva as CondicionIva];
  if (!sistema) return [];
  const mayor = Math.max(
    0,
    ...numerosDeArca,
    ...sucursales.map(({ punto }) => punto ?? 0),
  );
  return sucursales
    .filter(({ punto }) => punto === null)
    .slice(libres)
    .map(({ id, nombre, domicilio }, i) => ({
      sucursalId: id,
      sucursal: nombre,
      numero: mayor + 1 + i,
      sistema,
      domicilio,
    }));
}
