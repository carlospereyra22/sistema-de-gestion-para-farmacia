import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";

/** Fichas de clientes y proveedores (SISTEMA-163). */
type ProductoDeFicha = {
  productId: string | null;
  name: string;
  presentation: string | null;
  imageUpdatedAt: string | null;
};
/** Cliente de un seguimiento o un sugerido. */
export type ClienteDeSeguimiento = {
  id: string;
  name: string;
  phone: string | null;
  /** El teléfono tiene código de país: se le puede escribir. */
  whatsapp: boolean;
};
/** Seguimiento de un cliente (SISTEMA-163): un producto que toma cada tanto. */
export type Seguimiento = {
  id: string;
  customer: ClienteDeSeguimiento;
  productId: string;
  name: string;
  presentation: string | null;
  imageUpdatedAt: string | null;
  everyDays: number;
  quantity: number;
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
  /** Mensaje propio; null usa el de la farmacia. */
  message: string | null;
  /** Aceptó que le escribamos solos por WhatsApp. */
  autoNotify: boolean;
  /** El mensaje ya armado para este cliente. */
  mensaje: string;
  ultimaCompra: string | null;
  /** Unidades en las sucursales del usuario; null sin permiso de inventario. */
  stock: number | null;
  estado: "AL_DIA" | "PRONTO" | "ATRASADO" | "TERMINADO";
  proxima: string | null;
  dias: number | null;
  ultimoAviso: {
    canal: "MANUAL" | "DIRECTO" | "AUTOMATICO";
    estado: "ENVIANDO" | "ENVIADO" | "FALLIDO" | "INCIERTO";
    fecha: string;
    error: string | null;
  } | null;
  /** Ya se le avisó por la fecha que le toca ahora. */
  avisado: boolean;
};
export type DatosDeSeguimiento = {
  everyDays: number;
  quantity: number;
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
  message: string | null;
  autoNotify: boolean;
};

/** La pestaña Seguimientos de Clientes (SISTEMA-163). */
export type PanelDeSeguimientos = {
  puedeCambiar: boolean;
  puedeConfigurar: boolean;
  puedeVerVentas: boolean;
  whatsapp: {
    farmacia: string;
    mensaje: string;
    diasAntes: number;
    automatico: boolean;
    hora: number;
    cuentaCompleta: boolean;
    ultimoError: string | null;
  };
  seguimientos: Seguimiento[];
};

/** Lo que compra seguido y nadie sigue. */
export type Sugerido = {
  customer: ClienteDeSeguimiento;
  productId: string;
  name: string;
  presentation: string | null;
  imageUpdatedAt: string | null;
  /** Días distintos en que lo compró. */
  compras: number;
  ultimaCompra: string;
  cadaDias: number;
  proxima: string;
  /** Cuánto falta (negativo: ya le tocaba). */
  dias: number;
};

/** WhatsApp de la farmacia. El token nunca viene: sólo si está cargado. */
export type ConfiguracionWhatsapp = {
  puedeConfigurar: boolean;
  farmacia: string;
  mensaje: string;
  diasAntes: number;
  automatico: boolean;
  hora: number;
  phoneNumberId: string | null;
  tokenCargado: boolean;
  plantilla: string | null;
  idioma: string;
  cuentaCompleta: boolean;
  ultimoError: string | null;
  ultimoErrorAt: string | null;
};
export type CambioDeWhatsapp = {
  mensaje: string;
  diasAntes: number;
  automatico: boolean;
  hora: number;
  phoneNumberId: string | null;
  token?: string;
  quitarToken?: boolean;
  plantilla: string | null;
  idioma: string;
};

export type FichaCliente = {
  puedeVerVentas: boolean;
  puedeCambiarSeguimientos: boolean;
  /** Se manejan en la pestaña Seguimientos; acá, sólo el resumen. */
  seguimientos: { activos: number; paraAvisar: number; productos: string[] };
  cuentaCorriente: {
    habilitada: boolean;
    limiteMinor: string | null;
    saldoMinor: string;
  } | null;
  puntos: number | null;
  catalogo: { pedidos: number; ultimoPedido: string | null } | null;
  resumen?: {
    compras: number;
    totalMinor: string;
    ticketPromedioMinor: string;
    unidades: number;
    primeraCompra: string | null;
    ultimaCompra: string | null;
    diasDesdeUltima: number | null;
    frecuenciaDias: number | null;
    ultimos12MesesMinor: string;
    anteriores12MesesMinor: string;
  };
  meses?: { mes: string; totalMinor: string; compras: number }[];
  productos?: (ProductoDeFicha & {
    productId: string;
    compras: number;
    unidades: number;
    totalMinor: string;
    ultimaCompra: string;
    cadaDias: number | null;
    proximaCompra: string | null;
    atrasado: boolean;
  })[];
  ventas?: {
    pagina: number;
    paginas: number;
    total: number;
    items: {
      id: string;
      completedAt: string;
      branchName: string;
      documentType: string;
      totalMinor: string;
      catalogo: boolean;
      devuelta: boolean;
      pagos: string[];
      renglones: (ProductoDeFicha & { quantity: number; totalMinor: string })[];
    }[];
  };
};

async function leer<T>(
  token: string,
  ruta: string,
  envio?: { method: "POST" | "PATCH" | "PUT"; body?: unknown },
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${ruta}`, {
    ...(envio
      ? {
          method: envio.method,
          body: JSON.stringify(envio.body ?? {}),
        }
      : {}),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(envio ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new Error(
      Array.isArray(error.message)
        ? error.message.join(" ")
        : (error.message ??
            (envio ? "No se pudo guardar." : "No se pudo cargar la ficha.")),
    );
  }
  return (await response.json()) as T;
}

export function getFichaCliente(
  token: string,
  organizationId: string,
  customerId: string,
  pagina = 1,
) {
  return leer<FichaCliente>(
    token,
    `/organizations/${organizationId}/customers/${customerId}/ficha?pagina=${pagina}`,
  );
}

export type FichaProveedor = {
  puedeVerCompras: boolean;
  puedeVerCuenta: boolean;
  compras: {
    resumen: {
      compras: number;
      totalMinor: string;
      ticketPromedioMinor: string;
      unidades: number;
      primeraCompra: string | null;
      ultimaCompra: string | null;
      diasDesdeUltima: number | null;
      frecuenciaDias: number | null;
      ultimos12MesesMinor: string;
      anteriores12MesesMinor: string;
    };
    meses: { mes: string; totalMinor: string; compras: number }[];
    porRecibir: number;
    productos: {
      productId: string;
      productName: string;
      presentation: string | null;
      imageUpdatedAt: string | null;
      unidades: number;
      totalMinor: string;
      ultimoCostoMinor: string;
      ultimaCompra: string;
      cambioCostoPorcentaje: number | null;
    }[];
    lista: {
      pagina: number;
      paginas: number;
      total: number;
      items: {
        id: string;
        createdAt: string;
        status: string;
        reference: string | null;
        branchName: string;
        renglones: number;
        pedidoMinor: string;
        recibidoMinor: string;
      }[];
    };
  } | null;
  cuenta: {
    saldoMinor: string;
    vencidoMinor: string;
    proximoVencimiento: string | null;
    notasEsperadasMinor: string;
    pagado12MesesMinor: string;
    deudasAbiertas: number;
    deudas: {
      id: string;
      documentType: string;
      pointOfSale: string | null;
      documentNumber: string | null;
      issuedOn: string;
      nextDueOn: string | null;
      dueStatus: string;
      amountMinor: string;
      balanceMinor: string;
      paymentStatus: string;
      purchaseId: string | null;
    }[];
    pagos: {
      id: string;
      invoiceId: string;
      comprobante: string | null;
      paidOn: string;
      method: string;
      amountMinor: string;
      reference: string | null;
      voidedAt: string | null;
    }[];
    notas: {
      id: string;
      invoiceId: string;
      status: "EXPECTED" | "RECEIVED";
      reason: string;
      amountMinor: string;
      documentNumber: string | null;
      issuedOn: string | null;
      appliesToBalance: boolean;
      voidedAt: string | null;
      createdAt: string;
    }[];
  } | null;
};

export function getFichaProveedor(
  token: string,
  organizationId: string,
  supplierId: string,
  pagina = 1,
) {
  return leer<FichaProveedor>(
    token,
    `/organizations/${organizationId}/suppliers/${supplierId}/ficha?pagina=${pagina}`,
  );
}

const rutaSeguimientos = (organizationId: string, customerId: string) =>
  `/organizations/${organizationId}/customers/${customerId}/seguimientos`;

export function crearSeguimiento(
  token: string,
  organizationId: string,
  customerId: string,
  datos: DatosDeSeguimiento & { productId: string },
) {
  return leer<{ id: string }>(
    token,
    rutaSeguimientos(organizationId, customerId),
    { method: "POST", body: datos },
  );
}

export function cambiarSeguimiento(
  token: string,
  organizationId: string,
  customerId: string,
  id: string,
  datos: DatosDeSeguimiento,
) {
  return leer<{ id: string }>(
    token,
    `${rutaSeguimientos(organizationId, customerId)}/${id}`,
    { method: "PATCH", body: datos },
  );
}

export function terminarSeguimiento(
  token: string,
  organizationId: string,
  customerId: string,
  id: string,
) {
  return leer<{ id: string }>(
    token,
    `${rutaSeguimientos(organizationId, customerId)}/${id}/terminar`,
    { method: "POST" },
  );
}

const rutaPanel = (organizationId: string) =>
  `/organizations/${organizationId}/seguimientos`;

export function getSeguimientos(
  token: string,
  organizationId: string,
  customerId?: string,
) {
  return leer<PanelDeSeguimientos>(
    token,
    `${rutaPanel(organizationId)}${customerId ? `?cliente=${customerId}` : ""}`,
  );
}

export function getSugeridos(token: string, organizationId: string) {
  return leer<{ puedeVerVentas: boolean; sugeridos: Sugerido[] }>(
    token,
    `${rutaPanel(organizationId)}/sugeridos`,
  );
}

export function descartarSugerido(
  token: string,
  organizationId: string,
  customerId: string,
  productId: string,
) {
  return leer<{ ok: true }>(
    token,
    `${rutaPanel(organizationId)}/sugeridos/descartar`,
    { method: "POST", body: { customerId, productId } },
  );
}

/** Se abrió WhatsApp con el mensaje: queda anotado. */
export function marcarAvisado(
  token: string,
  organizationId: string,
  id: string,
  mensaje: string,
) {
  return leer<{ ok: true }>(
    token,
    `${rutaPanel(organizationId)}/${id}/avisado`,
    {
      method: "POST",
      body: { mensaje },
    },
  );
}

/** Lo manda ya por WhatsApp Business. */
export function enviarAviso(
  token: string,
  organizationId: string,
  id: string,
  mensaje: string,
) {
  return leer<{ ok: true }>(
    token,
    `${rutaPanel(organizationId)}/${id}/enviar`,
    {
      method: "POST",
      body: { mensaje },
    },
  );
}

export function getWhatsapp(token: string, organizationId: string) {
  return leer<ConfiguracionWhatsapp>(
    token,
    `/organizations/${organizationId}/whatsapp`,
  );
}

export function guardarWhatsapp(
  token: string,
  organizationId: string,
  datos: CambioDeWhatsapp,
) {
  return leer<ConfiguracionWhatsapp>(
    token,
    `/organizations/${organizationId}/whatsapp`,
    { method: "PUT", body: datos },
  );
}

export function probarWhatsapp(
  token: string,
  organizationId: string,
  telefono: string,
) {
  return leer<{ enviado: true }>(
    token,
    `/organizations/${organizationId}/whatsapp/probar`,
    { method: "POST", body: { telefono } },
  );
}
