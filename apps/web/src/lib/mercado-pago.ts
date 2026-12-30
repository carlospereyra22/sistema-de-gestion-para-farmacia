import type {
  ConfiguracionMp,
  DevolucionMp,
  DireccionDelPuntoMp,
  UbicacionMp,
} from "./mercado-pago-api";

// Lógica pura del cobro con Mercado Pago (SISTEMA-136).

/** Dirección a la que vuelve el dueño después de dar el permiso. */
export const RUTA_VUELTA = "/mercado-pago/vuelta";
const CLAVE_FARMACIA = "farmatec:mercado-pago:farmacia";
const CLAVE_PERMISO = "farmatec:mercado-pago:permiso";

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** La vuelta no sabe de qué farmacia es: la toma la que esté abierta. */
const CUALQUIER_FARMACIA = "*";

export type PermisoMp = {
  organizationId: string;
  code?: string;
  state?: string;
  /** Mercado Pago avisó que no se dio el permiso. */
  rechazado?: boolean;
};

/** Antes de ir a Mercado Pago: qué farmacia está conectando en esta pestaña. */
export function anotarFarmacia(almacen: Almacen, organizationId: string) {
  almacen.setItem(CLAVE_FARMACIA, organizationId);
}

/**
 * Al volver: guarda el código en la pestaña y devuelve la dirección de la
 * configuración, para que no quede en la barra ni en el historial. Undefined si
 * no es la vuelta.
 */
export function recibirVuelta(
  almacen: Almacen,
  ubicacion: { pathname: string; search: string },
): string | undefined {
  if (ubicacion.pathname !== RUTA_VUELTA) return undefined;
  const organizationId = almacen.getItem(CLAVE_FARMACIA);
  const datos = new URLSearchParams(ubicacion.search);
  const code = datos.get("code") ?? undefined;
  const state = datos.get("state") ?? undefined;
  almacen.removeItem(CLAVE_FARMACIA);
  // Sin la farmacia anotada (SISTEMA-182: algunos navegadores, como Brave, la
  // pierden al escribir la dirección a mano) un código igual sirve para la
  // farmacia abierta: el servidor sólo lo acepta si el «state» lo pidió esa
  // farmacia y esa persona, sin usar y sin vencer. Antes se descartaba sin
  // avisar y la cuenta no quedaba conectada.
  if (organizationId || (code && state))
    almacen.setItem(
      CLAVE_PERMISO,
      JSON.stringify({
        organizationId: organizationId ?? CUALQUIER_FARMACIA,
        code,
        state,
        rechazado: !code || !state,
      } satisfies PermisoMp),
    );
  return "/?pagina=organizacion&seccion=mercadopago";
}

/** Toma el permiso pendiente de esta farmacia. Sirve una sola vez. */
export function tomarPermiso(
  almacen: Almacen,
  organizationId: string,
): PermisoMp | undefined {
  const texto = almacen.getItem(CLAVE_PERMISO);
  if (!texto) return undefined;
  try {
    const permiso = JSON.parse(texto) as PermisoMp;
    if (
      permiso.organizationId !== organizationId &&
      permiso.organizationId !== CUALQUIER_FARMACIA
    )
      return undefined;
    almacen.removeItem(CLAVE_PERMISO);
    return { ...permiso, organizationId };
  } catch {
    almacen.removeItem(CLAVE_PERMISO);
    return undefined;
  }
}

/** "4:05" hasta que vence el QR; nunca negativo. */
export function tiempoRestante(venceAt: string, ahora: number): string {
  const segundos = Math.max(
    0,
    Math.ceil((new Date(venceAt).getTime() - ahora) / 1000),
  );
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
}

const llano = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();

/** La opción de la lista que coincide con lo escrito, sin mirar tildes. */
export function opcionParecida(opciones: readonly string[], texto: string) {
  const buscado = llano(texto);
  if (!buscado) return undefined;
  return (
    opciones.find((opcion) => llano(opcion) === buscado) ??
    (/^(caba|ciudad (autonoma )?de buenos aires|capital)$/.test(buscado)
      ? opciones.find((opcion) => opcion === "Capital Federal")
      : undefined)
  );
}

/** "Av. San Martín 1234, local 2" → calle y número. */
export function separarDireccion(direccion: string) {
  const partes = /^(.*?\D)\s+(\d{1,6})\b/.exec(direccion.trim());
  return partes
    ? { calle: partes[1]!.replace(/,\s*$/, "").trim(), numero: partes[2]! }
    : { calle: direccion.trim(), numero: "" };
}

const SIN_NUMERO = "S/N";
/** "Av. San Martín" y "Avenida San Martín" son la misma. */
const mismaCalle = (una: string, otra: string) => {
  const sinTipo = (calle: string) =>
    llano(calle).replace(/^(avenida|av|calle|pasaje|pje)\b\.?\s*/, "");
  return Boolean(sinTipo(una)) && sinTipo(una) === sinTipo(otra);
};

/**
 * Completa el alta con la dirección del punto marcado (SISTEMA-218). Si la calle
 * es la que ya tiene cargada la sucursal, vale su número: el del mapa puede ser
 * el del vecino. Lo que no se encontró deja lo que estaba.
 */
export function completarConElPunto(
  actual: Partial<UbicacionMp>,
  direccion: DireccionDelPuntoMp,
  cargada: string,
): Partial<UbicacionMp> {
  const provincia = direccion.provincia ?? actual.provincia;
  const conCiudad = {
    ...actual,
    provincia,
    ciudad:
      direccion.ciudad ??
      (provincia === actual.provincia ? actual.ciudad : undefined),
  };
  if (!direccion.calle) return conCiudad;
  const deLaSucursal = separarDireccion(cargada);
  if (deLaSucursal.numero && mismaCalle(deLaSucursal.calle, direccion.calle))
    return { ...conCiudad, ...deLaSucursal };
  return {
    ...conCiudad,
    calle: direccion.calle,
    numero: direccion.numero || SIN_NUMERO,
  };
}

/** Qué falta completar para dar de alta la sucursal, o undefined si está. */
export function faltaEnUbicacion(
  ubicacion: Partial<UbicacionMp>,
): string | undefined {
  if (!ubicacion.provincia) return "Elegí la provincia.";
  if (!ubicacion.ciudad) return "Elegí la ciudad o el barrio.";
  if (!ubicacion.calle?.trim()) return "Escribí la calle.";
  if (!ubicacion.numero?.trim()) return "Escribí el número.";
  if (ubicacion.latitud === undefined || ubicacion.longitud === undefined)
    return "Marcá el local en el mapa.";
  return undefined;
}

/** Qué pasó con una devolución, en palabras. */
export function textoDevolucion(
  devolucion: Pick<DevolucionMp, "estado" | "detalle"> & {
    /** Quién la devuelve: MODO, Payway… (SISTEMA-225). */
    por?: string | null;
  },
) {
  const quien = devolucion.por ?? "Mercado Pago";
  if (devolucion.estado === "HECHA")
    return `La plata se devolvió por ${quien}.`;
  if (devolucion.estado === "PENDIENTE")
    return `${quien} todavía no confirmó la devolución. Se reintenta sola.`;
  return `${quien} no aceptó la devolución${devolucion.detalle ? `: ${devolucion.detalle}` : "."}`;
}

export type PasoMp = {
  nombre: string;
  estado: "completo" | "pendiente" | "problema" | "bloqueado";
  detalle: string;
};

/**
 * Guía para conectar Mercado Pago, como la de ARCA: en qué paso está la
 * farmacia. Todo sale de lo que informa el servidor.
 */
export function pasosMp(datos: ConfiguracionMp): {
  titulo: string;
  pasos: [PasoMp, PasoMp, PasoMp];
  /** Índice del paso que sigue; undefined si terminó. */
  siguiente?: number;
} {
  const conectada = datos.conexion?.estado === "ACTIVA";
  const activas = datos.sucursales.filter(({ activa }) => activa).length;
  const total = datos.sucursales.length;
  const pasos: [PasoMp, PasoMp, PasoMp] = [
    {
      nombre: "Conectar la cuenta",
      estado: conectada
        ? "completo"
        : datos.conexion
          ? "problema"
          : "pendiente",
      detalle: conectada
        ? "La cuenta de la empresa está conectada."
        : datos.conexion
          ? "Mercado Pago pide volver a dar el permiso."
          : "Entrá con la cuenta de Mercado Pago de la empresa y autorizá.",
    },
    {
      nombre: "Activar las sucursales",
      estado: activas ? "completo" : conectada ? "pendiente" : "bloqueado",
      detalle: activas
        ? `${activas} de ${total} ${total === 1 ? "sucursal cobra" : "sucursales cobran"} con QR.`
        : "Confirmá la dirección de cada sucursal que va a cobrar con QR.",
    },
    {
      nombre: "Primer cobro",
      estado: datos.primerCobro
        ? "completo"
        : conectada && activas
          ? "pendiente"
          : "bloqueado",
      detalle: datos.primerCobro
        ? "Ya cobraste con QR."
        : "Hacé una venta chica y pagala con el celular para ver que funciona.",
    },
  ];
  const siguiente = pasos.findIndex(({ estado }) => estado !== "completo");
  const faltan = pasos.filter(({ estado }) => estado !== "completo").length;
  return {
    titulo: !faltan
      ? "Tu empresa ya cobra con Mercado Pago"
      : `Te ${faltan === 1 ? "falta 1 paso" : `faltan ${faltan} pasos`} para cobrar con Mercado Pago`,
    pasos,
    siguiente: siguiente < 0 ? undefined : siguiente,
  };
}

export type Comprobante = "INTERNAL" | "INVOICE";

/**
 * Comprobante de la venta que se está cobrando. Arranca en el que eligió la
 * sucursal (SISTEMA-207) y con Mercado Pago va solo a Factura, porque ese cobro
 * queda registrado afuera. Quien cobra puede cambiarlo para esa venta. Si la
 * empresa no factura, es siempre comprobante interno.
 */
export function comprobanteDelCobro({
  elegido,
  conMercadoPago,
  puedeFacturar,
  facturaPorDefecto = false,
  elegidoConMercadoPago,
}: {
  /** Si lo cambió a mano en esta venta, con los demás medios. */
  elegido?: Comprobante;
  conMercadoPago: boolean;
  puedeFacturar: boolean;
  facturaPorDefecto?: boolean;
  /** Si lo cambió a mano en esta venta, pagando con Mercado Pago. */
  elegidoConMercadoPago?: Comprobante;
}): Comprobante {
  return (
    (conMercadoPago ? elegidoConMercadoPago : elegido) ??
    (puedeFacturar && (conMercadoPago || facturaPorDefecto)
      ? "INVOICE"
      : "INTERNAL")
  );
}
