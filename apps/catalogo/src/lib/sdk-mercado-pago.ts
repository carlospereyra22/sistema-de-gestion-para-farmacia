/**
 * SDK oficial de Mercado Pago para el navegador (SISTEMA-179). Se carga sólo
 * cuando el cliente va a pagar con tarjeta: los campos de la tarjeta viven en
 * el formulario seguro de Mercado Pago (Card Payment Brick) y nunca pasan por
 * el catálogo ni por la API, que recibe sólo el token.
 */

const SDK = "https://sdk.mercadopago.com/js/v2";

/** Lo que entrega el Brick al confirmar (los datos de la tarjeta ya son un token). */
export type DatosDelBrick = {
  token: string;
  issuer_id?: string;
  payment_method_id: string;
  transaction_amount: number;
  installments: number;
  payer?: {
    email?: string;
    /** El documento del titular que pide el formulario (SISTEMA-182). */
    identification?: { type?: string; number?: string };
  };
};

export type DatosAdicionalesDelBrick = {
  paymentTypeId?: string;
};

export type ControlDelBrick = {
  unmount: () => void;
  update?: (datos: { amount: number }) => void;
};

type MedioDePagoMp = {
  id: string;
  payment_type_id: string;
  issuer?: { name?: string };
};

export type MercadoPagoSdk = {
  bricks: () => {
    create: (
      tipo: "cardPayment",
      contenedor: string,
      opciones: {
        initialization: { amount: number; payer?: { email?: string } };
        customization?: {
          paymentMethods?: {
            minInstallments?: number;
            maxInstallments?: number;
            types?: { excluded?: string[] };
          };
          visual?: {
            hideFormTitle?: boolean;
            style?: { customVariables?: Record<string, string> };
          };
        };
        callbacks: {
          onReady?: () => void;
          onError?: (error: { message?: string }) => void;
          onSubmit: (
            datos: DatosDelBrick,
            adicionales?: DatosAdicionalesDelBrick,
          ) => Promise<void>;
          onBinChange?: (bin: string | undefined) => void;
        };
      },
    ) => Promise<ControlDelBrick>;
  };
  getPaymentMethods: (consulta: {
    bin: string;
  }) => Promise<{ results?: MedioDePagoMp[] }>;
};

declare global {
  interface Window {
    MercadoPago?: new (
      clavePublica: string,
      opciones?: { locale?: string },
    ) => MercadoPagoSdk;
  }
}

let cargando: Promise<void> | undefined;

/** Carga el SDK una sola vez. */
export function cargarSdkMercadoPago(): Promise<void> {
  if (window.MercadoPago) return Promise.resolve();
  cargando ??= new Promise<void>((listo, fallo) => {
    const script = document.createElement("script");
    script.src = SDK;
    script.async = true;
    script.onload = () => listo();
    script.onerror = () => {
      cargando = undefined;
      fallo(
        new Error(
          "No se pudo cargar el formulario de pago. Revisá tu conexión.",
        ),
      );
    };
    document.head.append(script);
  });
  return cargando;
}

/** El tipo de tarjeta: lo dice el Brick o, si no, se deduce de la marca. */
export function tipoDeTarjeta(
  metodo: string,
  adicionales?: DatosAdicionalesDelBrick,
): string {
  if (adicionales?.paymentTypeId) return adicionales.paymentTypeId;
  return /^(deb|maestro)/.test(metodo) ? "debit_card" : "credit_card";
}

/** Centavos → número de pesos para el Brick (sólo para mostrar y cotizar cuotas). */
export const pesosParaElBrick = (minor: string) => Number(minor) / 100;

/**
 * Lleva la cuenta de las consultas de beneficios: una respuesta que llega
 * tarde (de una tarjeta anterior) se descarta.
 */
export function contadorDeConsultas() {
  let ultima = 0;
  return {
    nueva: () => ++ultima,
    vigente: (numero: number) => numero === ultima,
    cancelar: () => {
      ultima += 1;
    },
  };
}

export type MarcaDetectada = {
  marca: string;
  tipo: string;
  emisor: string | null;
};

/** Marca, tipo y emisor según el SDK oficial (el BIN no sale del navegador). */
export async function marcaDelBin(
  sdk: MercadoPagoSdk,
  bin: string,
): Promise<MarcaDetectada | null> {
  const { results } = await sdk.getPaymentMethods({ bin });
  const medio = results?.[0];
  return medio
    ? {
        marca: medio.id,
        tipo: medio.payment_type_id,
        emisor: medio.issuer?.name ?? null,
      }
    : null;
}
