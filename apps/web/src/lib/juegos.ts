import { apiFetch } from "./api-fetch";
import { pesosAMinor, porcentajeABps } from "./oferta-formulario";

// Juegos del catálogo online desde la gestión (SISTEMA-132): tipos, armado del
// formulario y llamadas. El sorteo y las reglas los aplica la API; acá sólo se
// previsualiza. Ver docs/JUEGOS.md.

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export type TipoDeJuego =
  "RULETA" | "RASPADITA" | "CAJAS" | "GACHAPON" | "HUEVO";
export type TipoDePremio =
  | "DESCUENTO_PORCENTAJE"
  | "DESCUENTO_MONTO"
  | "ENVIO_GRATIS"
  | "REGALO"
  | "PUNTOS"
  | "TICKETS"
  | "NADA";
export type EstadoJugada =
  "SIN_PREMIO" | "ACREDITADO" | "PENDIENTE" | "CANJEADO" | "VENCIDO";

export const NOMBRE_DE_JUEGO: Record<TipoDeJuego, string> = {
  RULETA: "Ruleta",
  RASPADITA: "Raspadita",
  CAJAS: "Elegí una caja",
  GACHAPON: "Máquina de pelotitas",
  HUEVO: "Huevo sorpresa",
};

export const NOMBRE_DE_PREMIO: Record<TipoDePremio, string> = {
  DESCUENTO_PORCENTAJE: "% de descuento",
  DESCUENTO_MONTO: "$ de descuento",
  ENVIO_GRATIS: "Envío gratis",
  REGALO: "Premio propio",
  PUNTOS: "Puntos",
  TICKETS: "Tickets",
  NADA: "Seguí participando",
};

export const NOMBRE_DE_ESTADO: Record<EstadoJugada, string> = {
  SIN_PREMIO: "Sin premio",
  ACREDITADO: "Acreditado",
  PENDIENTE: "Para canjear",
  CANJEADO: "Entregado",
  VENCIDO: "Vencido",
};

export type PremioGuardado = {
  id: string;
  nombre: string;
  descripcion: string;
  tipo: TipoDePremio;
  valor: string | null;
  peso: number;
  cupo: number | null;
  entregados: number;
  color: string | null;
  activo: boolean;
  probabilidadBps: number;
};

export type Juego = {
  id: string;
  tipo: TipoDeJuego;
  nombre: string;
  descripcion: string;
  activo: boolean;
  costoTickets: number | null;
  costoPuntos: number | null;
  limiteDiario: number | null;
  venceDias: number;
  updatedAt: string;
  premios: PremioGuardado[];
};

export type JugadaGestion = {
  id: string;
  juego: string;
  cliente?: string;
  documento?: string | null;
  pago: "TICKETS" | "PUNTOS";
  costo: number;
  premio: string;
  premioTipo: TipoDePremio;
  premioDescripcion?: string;
  premioDetalle: string;
  estado: EstadoJugada;
  codigo: string | null;
  venceEn: string | null;
  canjeadoEn: string | null;
  createdAt: string;
  /** Al buscar un código: el cliente que lo ganó y el valor (SISTEMA-132). */
  customerId?: string;
  premioValor?: string | null;
  /** Venta donde se usó como descuento. */
  saleId?: string | null;
};

/** Premios que se canjean como descuento en Ventas (SISTEMA-132). */
export const esPremioDeDescuento = (tipo: TipoDePremio) =>
  tipo === "DESCUENTO_PORCENTAJE" || tipo === "DESCUENTO_MONTO";

/**
 * Descuento del premio sobre el total de la venta, en centavos: la misma
 * cuenta que la API (el % en centésimos, redondeado para abajo; el monto fijo
 * nunca supera el total).
 */
export function descuentoDelPremio(
  tipo: TipoDePremio,
  valor: string | null | undefined,
  totalMinor: number,
) {
  if (totalMinor <= 0 || !valor) return 0;
  const v = BigInt(valor);
  const total = BigInt(Math.round(totalMinor));
  if (v <= 0n) return 0;
  if (tipo === "DESCUENTO_PORCENTAJE")
    return Number((total * (v > 10000n ? 10000n : v)) / 10000n);
  if (tipo === "DESCUENTO_MONTO") return Number(v < total ? v : total);
  return 0;
}

export type PanelJuegos = {
  configuracion: {
    ticketsActivos: boolean;
    ticketCadaMinor: string | null;
    ticketsEnFarmacia: boolean;
    ticketsEnCatalogo: boolean;
    /** El apartado Juegos se ve en el catálogo. */
    juegosVisibles: boolean;
  };
  puntosEnCatalogo: boolean;
  juegos: Juego[];
  jugadas: JugadaGestion[];
};

/** Un premio como se edita en el formulario (textos tal cual se escriben). */
export type PremioBorrador = {
  id?: string;
  nombre: string;
  /** Qué se lleva el cliente o las condiciones (opcional). */
  descripcion: string;
  tipo: TipoDePremio;
  valor: string;
  peso: string;
  cupo: string;
  color: string;
};

export type JuegoBorrador = {
  tipo: TipoDeJuego;
  nombre: string;
  descripcion: string;
  activo: boolean;
  conTickets: boolean;
  costoTickets: string;
  conPuntos: boolean;
  costoPuntos: string;
  limiteDiario: string;
  venceDias: string;
  premios: PremioBorrador[];
};

/** Colores de los gajos de la ruleta, en orden. */
export const COLORES_DE_PREMIO = [
  "#0f766e",
  "#f59e0b",
  "#e11d48",
  "#2563eb",
  "#7c3aed",
  "#16a34a",
  "#db2777",
  "#0891b2",
  "#ea580c",
  "#4f46e5",
  "#65a30d",
  "#be123c",
];

const premio = (
  nombre: string,
  tipo: TipoDePremio,
  valor: string,
  peso: number,
  i: number,
  descripcion = "",
): PremioBorrador => ({
  nombre,
  descripcion,
  tipo,
  valor,
  peso: String(peso),
  cupo: "",
  color: COLORES_DE_PREMIO[i % COLORES_DE_PREMIO.length]!,
});

/** Un premio vacío del tipo elegido en "Agregar premio", con un nombre de ejemplo. */
export function premioNuevo(tipo: TipoDePremio, lugar: number): PremioBorrador {
  const nombre: Record<TipoDePremio, string> = {
    DESCUENTO_PORCENTAJE: "10 % de descuento",
    DESCUENTO_MONTO: "$ 1.000 de descuento",
    ENVIO_GRATIS: "Envío gratis",
    REGALO: "",
    PUNTOS: "100 puntos",
    TICKETS: "Otro ticket",
    NADA: "Seguí participando",
  };
  const valor: Partial<Record<TipoDePremio, string>> = {
    DESCUENTO_PORCENTAJE: "10",
    DESCUENTO_MONTO: "1000",
    PUNTOS: "100",
    TICKETS: "1",
  };
  return premio(nombre[tipo], tipo, valor[tipo] ?? "", 10, lugar);
}

/** Un juego nuevo arranca con premios de ejemplo para tocar, no vacío. */
export function juegoNuevo(tipo: TipoDeJuego): JuegoBorrador {
  return {
    tipo,
    nombre: NOMBRE_DE_JUEGO[tipo],
    descripcion: "",
    activo: false,
    conTickets: true,
    costoTickets: "1",
    conPuntos: false,
    costoPuntos: "",
    limiteDiario: "",
    venceDias: "30",
    premios: [
      premio("5 % de descuento", "DESCUENTO_PORCENTAJE", "5", 30, 0),
      premio("10 % de descuento", "DESCUENTO_PORCENTAJE", "10", 15, 1),
      premio("Envío gratis", "ENVIO_GRATIS", "", 10, 2),
      premio("200 puntos", "PUNTOS", "200", 10, 3),
      premio(
        "Regalo sorpresa",
        "REGALO",
        "",
        5,
        4,
        "Un producto de regalo que elige la farmacia.",
      ),
      premio("Seguí participando", "NADA", "", 30, 5),
    ],
  };
}

/** De lo guardado al formulario. */
export function borradorDe(juego: Juego): JuegoBorrador {
  return {
    tipo: juego.tipo,
    nombre: juego.nombre,
    descripcion: juego.descripcion,
    activo: juego.activo,
    conTickets: juego.costoTickets !== null,
    costoTickets: String(juego.costoTickets ?? 1),
    conPuntos: juego.costoPuntos !== null,
    costoPuntos: juego.costoPuntos === null ? "" : String(juego.costoPuntos),
    limiteDiario: juego.limiteDiario === null ? "" : String(juego.limiteDiario),
    venceDias: String(juego.venceDias),
    premios: juego.premios
      .filter((p) => p.activo)
      .map((p, i) => ({
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion ?? "",
        tipo: p.tipo,
        valor:
          p.valor === null
            ? ""
            : p.tipo === "DESCUENTO_PORCENTAJE"
              ? String(Number(p.valor) / 100).replace(".", ",")
              : p.tipo === "DESCUENTO_MONTO"
                ? String(Number(p.valor) / 100).replace(".", ",")
                : p.valor,
        peso: String(p.peso),
        cupo: p.cupo === null ? "" : String(p.cupo),
        color: p.color ?? COLORES_DE_PREMIO[i % COLORES_DE_PREMIO.length]!,
      })),
  };
}

const entero = (texto: string) =>
  /^\d{1,9}$/.test(texto.trim()) ? Number(texto.trim()) : null;

/** El valor del premio como lo guarda la API: %→centésimos, $→centavos. */
export function valorDelPremio(p: PremioBorrador): string | null {
  if (p.tipo === "DESCUENTO_PORCENTAJE") {
    const bps = porcentajeABps(p.valor);
    return bps === null ? null : String(bps);
  }
  if (p.tipo === "DESCUENTO_MONTO") {
    const minor = pesosAMinor(p.valor);
    return minor === null || minor <= 0 ? null : String(minor);
  }
  if (p.tipo === "PUNTOS" || p.tipo === "TICKETS") {
    const n = entero(p.valor);
    return n === null || n <= 0 ? null : String(n);
  }
  return null;
}

/** Probabilidad de cada premio en el formulario, en %, mientras se escribe. */
export function probabilidadesDelBorrador(premios: PremioBorrador[]) {
  const pesos = premios.map((p) => {
    const peso = entero(p.peso) ?? 0;
    const cupo = p.cupo.trim() === "" ? null : entero(p.cupo);
    return cupo === 0 ? 0 : peso;
  });
  const total = pesos.reduce((s, n) => s + n, 0);
  return pesos.map((n) => (total ? (n * 100) / total : 0));
}

/**
 * Lo que se manda a la API, o el primer problema para mostrarle a quien
 * carga. La API vuelve a validar todo.
 */
export function juegoParaEnviar(b: JuegoBorrador) {
  const costoTickets = b.conTickets ? entero(b.costoTickets) : null;
  const costoPuntos = b.conPuntos ? entero(b.costoPuntos) : null;
  if (!b.conTickets && !b.conPuntos)
    return { error: "Elegí con qué se juega: tickets, puntos o los dos." };
  if (b.conTickets && (!costoTickets || costoTickets > 100))
    return { error: "Los tickets por jugada van de 1 a 100." };
  if (b.conPuntos && !costoPuntos)
    return { error: "Escribí cuántos puntos cuesta jugar." };
  const limiteDiario = b.limiteDiario.trim() ? entero(b.limiteDiario) : null;
  if (b.limiteDiario.trim() && !limiteDiario)
    return { error: "El límite por día es un número de jugadas." };
  const venceDias = entero(b.venceDias);
  if (!venceDias || venceDias > 365)
    return { error: "Los días para canjear van de 1 a 365." };
  const premios = [];
  for (const p of b.premios) {
    const peso = entero(p.peso);
    if (peso === null)
      return { error: `"${p.nombre || "Premio"}": el peso es un número.` };
    const valor = valorDelPremio(p);
    if (
      ["DESCUENTO_PORCENTAJE", "DESCUENTO_MONTO", "PUNTOS", "TICKETS"].includes(
        p.tipo,
      ) &&
      valor === null
    )
      return { error: `"${p.nombre || "Premio"}": revisá cuánto vale.` };
    premios.push({
      ...(p.id ? { id: p.id } : {}),
      nombre: p.nombre.trim(),
      descripcion: p.descripcion.trim(),
      tipo: p.tipo,
      valor,
      peso,
      cupo: p.cupo.trim() ? entero(p.cupo) : null,
      color: p.color || null,
    });
  }
  return {
    datos: {
      tipo: b.tipo,
      nombre: b.nombre.trim(),
      descripcion: b.descripcion.trim(),
      activo: b.activo,
      costoTickets,
      costoPuntos,
      limiteDiario,
      venceDias,
      premios,
    },
  };
}

// --- Llamadas --------------------------------------------------------------

const ruta = (org: string, resto = "") =>
  `${base}/organizations/${org}/catalogo-online/juegos${resto}`;
const conToken = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});

async function pedir<T>(
  url: string,
  token: string,
  fallback: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await apiFetch(url, {
    ...init,
    headers: conToken(token),
  });
  if (!response.ok) {
    let mensaje = fallback;
    try {
      const r = (await response.json()) as { message?: string | string[] };
      mensaje = Array.isArray(r.message)
        ? r.message.join(", ")
        : (r.message ?? fallback);
    } catch {
      /* sin cuerpo */
    }
    throw new Error(mensaje);
  }
  return (await response.json()) as T;
}

export const getPanelJuegos = (token: string, org: string) =>
  pedir<PanelJuegos>(ruta(org), token, "No se pudieron ver los juegos.");

/** Lo que se guarda en "Cómo se ganan los tickets". */
export type ConfiguracionTickets = Omit<
  PanelJuegos["configuracion"],
  "juegosVisibles"
>;

/** Mostrar u ocultar todo el apartado Juegos en el catálogo. */
export const cambiarVisibilidadJuegos = (
  token: string,
  org: string,
  visible: boolean,
) =>
  pedir<{ juegosVisibles: boolean }>(
    ruta(org, "/visible"),
    token,
    "No se pudo cambiar.",
    { method: "PUT", body: JSON.stringify({ visible }) },
  );

export const guardarConfiguracionTickets = (
  token: string,
  org: string,
  datos: ConfiguracionTickets,
) =>
  pedir<{ ok: true }>(
    ruta(org, "/configuracion"),
    token,
    "No se pudo guardar.",
    { method: "PUT", body: JSON.stringify(datos) },
  );

export const crearJuego = (token: string, org: string, datos: object) =>
  pedir<Juego>(ruta(org), token, "No se pudo crear el juego.", {
    method: "POST",
    body: JSON.stringify(datos),
  });

export const editarJuego = (
  token: string,
  org: string,
  id: string,
  datos: object,
) =>
  pedir<Juego>(ruta(org, `/${id}`), token, "No se pudo guardar el juego.", {
    method: "PUT",
    body: JSON.stringify(datos),
  });

/** Prender o apagar un juego desde la lista. */
export const cambiarActivoJuego = (
  token: string,
  org: string,
  id: string,
  activo: boolean,
) =>
  pedir<Juego>(
    ruta(org, `/${id}/activo`),
    token,
    "No se pudo cambiar el juego.",
    {
      method: "PATCH",
      body: JSON.stringify({ activo }),
    },
  );

export const borrarJuego = (token: string, org: string, id: string) =>
  pedir<{ ok: true }>(ruta(org, `/${id}`), token, "No se pudo borrar.", {
    method: "DELETE",
  });

export const buscarPremio = (token: string, org: string, codigo: string) =>
  pedir<JugadaGestion>(
    ruta(org, `/premios?codigo=${encodeURIComponent(codigo)}`),
    token,
    "No se encontró el premio.",
  );

export const canjearPremio = (
  token: string,
  org: string,
  codigo: string,
  branchId?: string,
) =>
  pedir<JugadaGestion>(
    ruta(org, "/premios/canje"),
    token,
    "No se pudo entregar el premio.",
    { method: "POST", body: JSON.stringify({ codigo, branchId }) },
  );
