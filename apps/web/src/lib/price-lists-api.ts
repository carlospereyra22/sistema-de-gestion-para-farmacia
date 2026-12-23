import {
  apiFetch as fetch,
  SinConexionError,
  sucursalActualDeLaPc,
} from "./api-fetch";
import { alcanceActual } from "./cache-local";
import {
  almacenDeFicha,
  baseDeFicha,
  preciosDeListaEnFicha,
} from "./ficha-local";
import { bandejaDeLaPc, guardarCambioDeLista, listaEnEspera } from "./api";
import { preciosPendientesDeLista } from "./catalogo-sin-conexion";
import type { AlcanceDelAjuste, VistaPreviaDelAjuste } from "./ajuste-masivo";
import { claveDelLote, enLotes } from "./lotes-de-precios";
const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";
export type PriceChange = {
  productId: string;
  expectedMinor: string | null;
  amountMinor: string | null;
};
export type EffectivePrices = {
  listName: string;
  prices: { productId: string; amountMinor: string | null; source: string }[];
};
async function request<T>(
  token: string,
  organizationId: string,
  path: string,
  data?: unknown,
  method?: "PATCH",
): Promise<T> {
  const response = await fetch(
    `${base}/organizations/${organizationId}/catalog/${path}`,
    {
      method: method ?? (data === undefined ? "GET" : "POST"),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      typeof result.message === "string"
        ? result.message
        : "No se pudo actualizar la lista.",
    );
  return result as T;
}
const preciosDe = (
  token: string,
  org: string,
  customerId: string,
  priceListId: string,
) =>
  request<EffectivePrices>(
    token,
    org,
    `effective-prices?${new URLSearchParams({ ...(customerId ? { customerId } : {}), ...(priceListId ? { priceListId } : {}) })}`,
  );
/**
 * Precios con los que se cobra. La lista es la elegida, la del cliente o
 * Precio general: el cliente no cambia los precios. Sin conexión, si esa
 * combinación de cliente y lista nunca se consultó, se usa la copia de la
 * misma lista sin cliente (`listaEnUso`), que la PC guarda para todas las
 * listas (SISTEMA-70).
 */
export async function getEffectivePrices(
  token: string,
  org: string,
  customerId: string,
  priceListId = "",
  listaEnUso = "",
) {
  const lista = priceListId || listaEnUso;
  let precios: EffectivePrices;
  try {
    precios = await preciosDe(token, org, customerId, priceListId);
  } catch (cause) {
    if (!(cause instanceof SinConexionError)) throw cause;
    try {
      if (!customerId && !lista) throw cause;
      precios = await preciosDe(token, org, "", lista);
    } catch (sinCopia) {
      // Sin copia de esa lista (SISTEMA-177: ya no se guardan los precios de
      // todas las listas): se calculan con la ficha de venta de la PC.
      const alcance = alcanceActual();
      const sucursal = sucursalActualDeLaPc();
      if (!(sinCopia instanceof SinConexionError) || !alcance || !sucursal)
        throw sinCopia;
      precios = await preciosDeListaEnFicha(
        almacenDeFicha(),
        baseDeFicha(alcance, org, sucursal),
        lista,
      );
      if (!precios.prices.length) throw sinCopia;
    }
  }
  // Precios de la lista cambiados en la PC que todavía no llegaron (SISTEMA-80).
  const cambiados = lista
    ? preciosPendientesDeLista(await bandejaDeLaPc(), org, lista)
    : new Map<string, string | null>();
  if (!cambiados.size) return precios;
  return {
    ...precios,
    prices: precios.prices.map((p) =>
      cambiados.has(p.productId) && cambiados.get(p.productId) !== null
        ? {
            ...p,
            amountMinor: cambiados.get(p.productId)!,
            source: precios.listName,
          }
        : p,
    ),
  };
}
/**
 * Con conexión, `enLinea`; sin conexión (o si la lista tiene algo sin
 * enviar, para llegar en orden), el cambio queda en la PC (SISTEMA-80).
 */
async function listaConRespaldo<T>(
  org: string,
  listId: string,
  branchId: string | undefined,
  enLinea: () => Promise<T>,
  enLaPc: (branchId: string) => Promise<T>,
): Promise<T> {
  if (!branchId) return enLinea();
  if (!(await listaEnEspera(org, listId)))
    try {
      return await enLinea();
    } catch (cause) {
      if (!(cause instanceof SinConexionError)) throw cause;
    }
  return enLaPc(branchId);
}
/**
 * Guarda los cambios de una lista en lotes de 1.000 (SISTEMA-175): con
 * muchos productos un solo pedido era muy pesado. Cada lote tiene su clave de
 * reintento (`claveDelLote`): si se corta a la mitad, volver a guardar con el
 * mismo `requestId` sigue desde donde quedó sin repetir nada.
 */
export async function saveListChanges(
  token: string,
  org: string,
  listId: string,
  requestId: string,
  changes: PriceChange[],
  branchId?: string,
  onAvance?: (hechos: number, total: number) => void,
) {
  // Sin cambios va un pedido igual: el servidor dice qué pasa.
  const lotes = changes.length ? enLotes(changes) : [changes];
  let hechos = 0;
  for (const [indice, lote] of lotes.entries()) {
    await guardarLote(
      token,
      org,
      listId,
      claveDelLote(requestId, indice),
      lote,
      branchId,
    );
    hechos += lote.length;
    onAvance?.(hechos, changes.length);
  }
}
const guardarLote = (
  token: string,
  org: string,
  listId: string,
  requestId: string,
  changes: PriceChange[],
  branchId?: string,
) =>
  listaConRespaldo(
    org,
    listId,
    branchId,
    () =>
      request(token, org, `price-lists/${listId}/changes`, {
        requestId,
        changes,
      }),
    (sucursal) =>
      guardarCambioDeLista(token, org, sucursal, {
        tipo: "LISTA_PRECIOS",
        cuerpo: { priceListId: listId, changes },
      }),
  );
export const renamePriceList = (
  token: string,
  org: string,
  listId: string,
  name: string,
  fallbackPriceListId?: string | null,
  branchId?: string,
) =>
  listaConRespaldo(
    org,
    listId,
    branchId,
    () =>
      request(
        token,
        org,
        `price-lists/${listId}`,
        { name, fallbackPriceListId },
        "PATCH",
      ),
    (sucursal) =>
      guardarCambioDeLista(token, org, sucursal, {
        tipo: "LISTA_EDICION",
        cuerpo: {
          priceListId: listId,
          name: name.trim(),
          ...(fallbackPriceListId !== undefined ? { fallbackPriceListId } : {}),
        },
      }),
  );
/**
 * Ajuste masivo hecho por la base (SISTEMA-175): manda el alcance y no un
 * renglón por producto. Necesita conexión, y que la lista no tenga cambios
 * guardados en la PC esperando enviarse (llegarían después y pisarían).
 */
async function conConexionParaAjustar(org: string, listId: string) {
  if (await listaEnEspera(org, listId))
    throw new Error(
      "Esta lista tiene cambios guardados en la PC que todavía no se enviaron. El ajuste masivo se puede hacer cuando vuelva la conexión y se envíen.",
    );
}
const sinConexionParaAjustar = (cause: unknown): never => {
  if (cause instanceof SinConexionError)
    throw new Error("El ajuste masivo necesita conexión a internet.");
  throw cause;
};
export async function vistaPreviaDelAjuste(
  token: string,
  org: string,
  listId: string,
  alcance: AlcanceDelAjuste,
  mode: "PERCENT" | "FIXED",
  value: number,
) {
  await conConexionParaAjustar(org, listId);
  return request<VistaPreviaDelAjuste>(
    token,
    org,
    `price-lists/${listId}/ajuste/vista-previa`,
    { ...alcance, mode, value },
  ).catch(sinConexionParaAjustar);
}
export async function aplicarAjuste(
  token: string,
  org: string,
  listId: string,
  pedido: AlcanceDelAjuste & {
    mode: "PERCENT" | "FIXED";
    value: number;
    requestId: string;
    esperados: number;
    listaActualizada: string;
  },
) {
  await conConexionParaAjustar(org, listId);
  return request<{ cambiados: number; pasaronAMano?: number }>(
    token,
    org,
    `price-lists/${listId}/ajuste`,
    pedido,
  ).catch(sinConexionParaAjustar);
}

/**
 * Un importe escrito, en centavos. Con la coma recién puesta ("12,") ya vale 12:
 * es un decimal a medio escribir, no un error (SISTEMA-194).
 */
export function parsePrice(value: string): string | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,10}(\.\d{0,2})?$/.test(normalized)) return null;
  const [whole = "0", decimal = ""] = normalized.split(".");
  const result = BigInt(whole) * 100n + BigInt(decimal.padEnd(2, "0"));
  return result <= 999999999999n ? result.toString() : null;
}

export function parsePriceAdjustment(value: string): number | null {
  const text = value.trim();
  const amount = parsePrice(text.replace(/^[+-]/, ""));
  return amount === null
    ? null
    : Number(amount) * (text.startsWith("-") ? -1 : 1);
}
