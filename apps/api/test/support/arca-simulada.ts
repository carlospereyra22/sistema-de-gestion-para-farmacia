import type { Prisma } from "@prisma/client";
import { argentinaDate } from "../../src/fiscal/fecha-fiscal";
import type { PuntoDeArca } from "../../src/fiscal/puntos-arca";
import type { PrismaService } from "../../src/prisma/prisma.service";

/** Cómo responde la ARCA simulada al próximo FECAESolicitar. */
export type EnvioSimulado =
  "ok" | "no-llega" | "respuesta-perdida" | "solo-errores" | "rechaza";

const valor = (body: string, tag: string) =>
  new RegExp(`<${tag}>([^<]+)</${tag}>`).exec(body)?.[1] ?? "";
const centavos = (body: string, tag: string) =>
  Math.round(Number(valor(body, tag) || 0) * 100);
/** Tasa de cada alícuota de ARCA, en milésimos. */
const TASAS: Record<string, number> = { "4": 105, "5": 210 };

/**
 * Los controles de importes de la ARCA real que se pueden romper armando mal un
 * pedido, con su código del manual (WSFEv1 4.8). Null si está todo bien.
 */
function controlDeImportes(tipo: number, body: string): string | null {
  const [total, neto, iva, exento, noGravado, tributos] = [
    "ImpTotal",
    "ImpNeto",
    "ImpIVA",
    "ImpOpEx",
    "ImpTotConc",
    "ImpTrib",
  ].map((tag) => centavos(body, tag)) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (total !== neto + iva + exento + noGravado + tributos) return "10048";
  const alicuotas = [...body.matchAll(/<AlicIva>(.*?)<\/AlicIva>/g)].map(
    ([, a]) => ({
      tasa: TASAS[valor(a!, "Id")],
      base: centavos(a!, "BaseImp"),
      importe: centavos(a!, "Importe"),
    }),
  );
  // Sin IVA discriminado: la C.
  if ([11, 12, 13].includes(tipo))
    return iva || exento || body.includes("<Iva>") ? "10071" : null;
  if (neto > 0 && !alicuotas.length) return "10070";
  if (!neto && body.includes("<Iva>")) return "10018";
  if (alicuotas.reduce((s, a) => s + a.base, 0) !== neto) return "10061";
  if (alicuotas.reduce((s, a) => s + a.importe, 0) !== iva) return "10023";
  if (
    alicuotas.some(
      ({ tasa, base, importe }) =>
        !tasa || Math.abs(importe - (base * tasa) / 1000) > 1,
    )
  )
    return "10051";
  // La A es siempre a un CUIT.
  if ([1, 2, 3, 51, 52, 53].includes(tipo) && valor(body, "DocTipo") !== "80")
    return "10013";
  if (valor(body, "Concepto") !== "1" && !valor(body, "FchServDesde"))
    return "10049";
  return null;
}

/** Qué comprobantes puede corregir cada nota (código 10040 del manual). */
const ASOCIADOS: Record<number, number[]> = {
  2: [1, 2, 3],
  3: [1, 2, 3],
  7: [6, 7, 8],
  8: [6, 7, 8],
  12: [11, 12, 13],
  13: [11, 12, 13],
  52: [51, 52, 53],
  53: [51, 52, 53],
};

/** Una nota nombra a un comprobante de su letra que ARCA ya autorizó. */
function controlDeAsociado(
  tipo: number,
  body: string,
  registrados: Map<number, Map<number, string>>,
): string | null {
  const admitidos = ASOCIADOS[tipo];
  const asociado = /<CbteAsoc>(.*?)<\/CbteAsoc>/.exec(body)?.[1];
  if (!admitidos) return asociado ? "10040" : null;
  if (!asociado) return "10197";
  const corregido = Number(valor(asociado, "Tipo"));
  if (!admitidos.includes(corregido)) return "10040";
  return registrados.get(corregido)?.has(Number(valor(asociado, "Nro")))
    ? null
    : "10041";
}

/**
 * ARCA simulada para tests: sólo "existen" los números que llegaron a
 * registrarse, así FECompConsultar y FECompUltimoAutorizado responden como la
 * real ante cortes y respuestas perdidas.
 */
export function arcaSimulada(cuit: string, point: number) {
  const registrados = new Map<number, Map<number, string>>();
  const estado = { envio: "ok" as EnvioSimulado, emisiones: 0 };
  /** Un CAE distinto por comprobante, como la real. */
  const caeDe = (tipo: number, numero: number) =>
    `7${String(tipo).padStart(3, "0")}${String(numero).padStart(10, "0")}`;
  const call = async (
    _kind: string,
    operation: string,
    body: string,
  ): Promise<Record<string, unknown>> => {
    const type = Number(valor(body, "CbteTipo"));
    const porTipo = registrados.get(type) ?? new Map<number, string>();
    registrados.set(type, porTipo);
    if (operation === "FECompUltimoAutorizado")
      return {
        CbteNro: String(Math.max(0, ...porTipo.keys())),
        PtoVta: String(point),
        CbteTipo: String(type),
      };
    if (operation === "FECAESolicitar") {
      const number = Number(valor(body, "CbteDesde"));
      if (estado.envio === "no-llega")
        throw new Error("Se cortó antes de llegar a ARCA");
      if (estado.envio === "solo-errores")
        return {
          Errors: {
            Err: { Code: "600", Msg: "ValidacionDeToken: no validaron" },
          },
        };
      const control =
        controlDeImportes(type, body) ??
        controlDeAsociado(type, body, registrados);
      const rechaza = estado.envio === "rechaza" || control !== null;
      if (!rechaza) {
        estado.emisiones++;
        porTipo.set(number, body);
      }
      if (estado.envio === "respuesta-perdida")
        throw new Error("ARCA autorizó pero se perdió la respuesta");
      const Resultado = rechaza ? "R" : "A";
      return {
        FeCabResp: {
          Cuit: cuit,
          PtoVta: String(point),
          CbteTipo: String(type),
          CantReg: "1",
          Resultado,
        },
        FeDetResp: {
          FECAEDetResponse: {
            Resultado,
            CbteDesde: String(number),
            CbteHasta: String(number),
            CbteFch: valor(body, "CbteFch"),
            DocTipo: valor(body, "DocTipo"),
            DocNro: valor(body, "DocNro"),
            CAE: rechaza ? "" : caeDe(type, number),
            CAEFchVto: rechaza ? "" : "20991231",
            ...(rechaza
              ? {
                  Observaciones: {
                    Obs: {
                      Code: control ?? "10015",
                      Msg: control
                        ? "Importes o datos inconsistentes"
                        : "Dato del receptor inválido",
                    },
                  },
                }
              : {}),
          },
        },
      };
    }
    if (operation === "FECompConsultar") {
      const number = Number(valor(body, "CbteNro"));
      const enviado = porTipo.get(number);
      if (!enviado)
        return {
          Errors: {
            Err: {
              Code: "602",
              Msg: "No existen datos en nuestros registros para los parametros ingresados.",
            },
          },
        };
      const total = valor(enviado, "ImpTotal");
      const asociado = /<CbteAsoc>(.*?)<\/CbteAsoc>/.exec(enviado)?.[1];
      return {
        ResultGet: {
          Resultado: "A",
          PtoVta: String(point),
          CbteTipo: String(type),
          CbteDesde: String(number),
          CbteHasta: String(number),
          CbteFch: valor(enviado, "CbteFch"),
          Concepto: valor(enviado, "Concepto") || "1",
          DocTipo: valor(enviado, "DocTipo"),
          DocNro: valor(enviado, "DocNro"),
          MonId: "PES",
          MonCotiz: "1",
          ImpTotal: total,
          ImpNeto: valor(enviado, "ImpNeto") || total,
          ImpIVA: valor(enviado, "ImpIVA") || "0",
          ImpTrib: "0",
          ImpOpEx: valor(enviado, "ImpOpEx") || "0",
          ImpTotConc: "0",
          ...(asociado
            ? {
                CbtesAsoc: {
                  CbteAsoc: {
                    Tipo: valor(asociado, "Tipo"),
                    PtoVta: valor(asociado, "PtoVta"),
                    Nro: valor(asociado, "Nro"),
                  },
                },
              }
            : {}),
          CodAutorizacion: caeDe(type, number),
          FchVto: "20991231",
        },
      };
    }
    throw new Error(`Operación inesperada ${operation}`);
  };
  /** Otro sistema emitió ese número en el mismo punto de venta. */
  const deOtroSistema = (tipo: number, numero: number, total = "999.99") => {
    const porTipo = registrados.get(tipo) ?? new Map<number, string>();
    registrados.set(tipo, porTipo);
    porTipo.set(
      numero,
      `<CbteFch>${argentinaDate()}</CbteFch><DocTipo>99</DocTipo><DocNro>0</DocNro><ImpTotal>${total}</ImpTotal>`,
    );
  };
  /** ARCA deja de tener ese número: va por uno menor que el nuestro. */
  const olvidar = (tipo: number, numero: number) =>
    registrados.get(tipo)?.delete(numero);
  return { estado, call, caeDe, deOtroSistema, olvidar };
}

/** Un punto que sirve para facturar todos los días, como lo lee el sistema. */
export const puntoHabilitado = (
  number: number,
  condicion: PuntoDeArca["condicion"] = "MONOTAX",
): PuntoDeArca => ({
  number,
  type: condicion === "MONOTAX" ? "CAE - Monotributo" : "CAE",
  contingencia: false,
  condicion,
  problema: null,
});

/** PrismaService que corre todo dentro de la transacción del test (rollback). */
export const dentroDeLaTransaccion = (tx: Prisma.TransactionClient) =>
  new Proxy(tx, {
    get(target, key) {
      return key === "$transaction"
        ? (
            pasos:
              | Promise<unknown>[]
              | ((client: Prisma.TransactionClient) => Promise<unknown>),
          ) => (Array.isArray(pasos) ? Promise.all(pasos) : pasos(tx))
        : Reflect.get(target, key);
    },
  }) as unknown as PrismaService;

/** Simula que pasaron 11 minutos desde que se envió el comprobante. */
export async function envejecer(
  tx: Prisma.TransactionClient,
  table: "FiscalDocument" | "FiscalTrial",
  id: string,
) {
  if (table === "FiscalTrial") {
    await tx.$executeRaw`UPDATE "FiscalTrial" SET "updatedAt" = now() - interval '11 minutes' WHERE id = ${id}::uuid`;
    return;
  }
  await tx.$executeRaw`UPDATE "FiscalDocument" SET "updatedAt" = now() - interval '11 minutes' WHERE id = ${id}::uuid`;
  await tx.$executeRaw`UPDATE "FiscalAttempt" SET "sentAt" = now() - interval '11 minutes' WHERE "documentId" = ${id}::uuid`;
}
