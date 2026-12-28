import type { EstadoPedido } from "./catalogo-online-api";

/**
 * Lógica de vista del catálogo online en la gestión (SISTEMA-107). El sitio
 * público está en apps/catalogo.
 */

/** Cómo ve cada estado la farmacia y cómo lo ve el cliente. */
export const ESTADOS_PEDIDO: Record<
  EstadoPedido,
  { farmacia: string; cliente: string; detalle: string; tono: Tono }
> = {
  RECEIVED: {
    farmacia: "Por confirmar",
    cliente: "Recibido",
    detalle: "La empresa lo está revisando.",
    tono: "aviso",
  },
  CONFIRMED: {
    farmacia: "Confirmado",
    cliente: "Confirmado",
    detalle: "La empresa lo confirmó y lo está preparando.",
    tono: "info",
  },
  DELIVERED: {
    farmacia: "Entregado",
    cliente: "Entregado",
    detalle: "Ya lo recibiste.",
    tono: "bien",
  },
  REJECTED: {
    farmacia: "Rechazado",
    cliente: "Rechazado",
    detalle: "La empresa no puede prepararlo.",
    tono: "mal",
  },
  CANCELLED: {
    farmacia: "Cancelado por el cliente",
    cliente: "Cancelado",
    detalle: "Lo cancelaste.",
    tono: "neutro",
  },
};

export type Tono = "aviso" | "info" | "bien" | "mal" | "neutro";

/** Clases de la etiqueta de estado (tokens de Tailwind, sirven en modo oscuro). */
export const CLASES_TONO: Record<Tono, string> = {
  aviso: "bg-amber-100 text-amber-800",
  info: "bg-sky-100 text-sky-800",
  bien: "bg-emerald-100 text-emerald-800",
  mal: "bg-rose-100 text-rose-800",
  neutro: "bg-slate-100 text-slate-700",
};

export const pesos = (minor: string | number | bigint) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

export const numeroDePedido = (numero: number) =>
  String(numero).padStart(6, "0");

/**
 * Sitio público del catálogo de cada ambiente, según el sitio donde está
 * abierta la gestión (SISTEMA-120). Test reusa la compilación de producción,
 * así que la dirección no puede quedar fija al compilar. Un ambiente nuevo se
 * agrega acá cuando se publica su sitio del catálogo (docs/CATALOGO_ONLINE.md).
 */
export const SITIOS_DEL_CATALOGO: Readonly<Record<string, string>> = {
  "preprod-sistema-de-gestion.netlify.app":
    "https://preprod-catalogo-sistema-de-gestion.netlify.app",
  // Producción (SISTEMA-187): la gestión se abre por su dominio propio o por el
  // de Netlify; los dos son el mismo sitio y usan el mismo catálogo.
  "farmatec.cosmostec.com.ar": "https://e-commerce.cosmostec.com.ar",
  "sistema-de-gestion22.netlify.app": "https://e-commerce.cosmostec.com.ar",
};

/**
 * Sitio del catálogo para esta gestión: `VITE_CATALOGO_URL` si se compiló con
 * ella, el del ambiente o, en la PC, el de desarrollo. `null` si el ambiente
 * todavía no tiene su sitio publicado.
 */
export function sitioDelCatalogo(
  host: string = typeof location === "undefined" ? "" : location.hostname,
  desarrollo: boolean = import.meta.env.DEV,
  compilado: string | undefined = import.meta.env.VITE_CATALOGO_URL,
): string | null {
  if (compilado) return compilado;
  if (SITIOS_DEL_CATALOGO[host]) return SITIOS_DEL_CATALOGO[host];
  return desarrollo || host === "localhost" || host === "127.0.0.1"
    ? "http://localhost:5175"
    : null;
}

/** Link que la farmacia le pasa al cliente. */
export const direccionDelCatalogo = (sitio: string, slug: string) =>
  `${sitio.replace(/\/+$/, "")}/${slug}`;

export type PestanaCatalogo =
  | "mensajes"
  | "pedidos"
  | "usuarios"
  | "vitrina"
  | "contactos"
  | "juegos"
  | "configuracion";

/** Pestañas de Catálogo online según los permisos del usuario. */
export function pestanasVisibles(
  canSeeOrders: boolean,
  canConfigure: boolean,
  /** Módulo Juegos habilitado por la plataforma (SISTEMA-133). */
  juegosHabilitados = false,
  /**
   * Chat con los clientes (SISTEMA-135): quien atiende pedidos o administra. Va
   * primero para quien configura; para los demás, después de los pedidos.
   */
  canSeeMessages = false,
  /** El pie del catálogo pide mails o arrepentimientos, o ya hay (SISTEMA-189). */
  conContactos = false,
): { id: PestanaCatalogo; label: string }[] {
  const mensajes = canSeeMessages
    ? [{ id: "mensajes" as const, label: "Mensajes" }]
    : [];
  return [
    ...(canConfigure ? mensajes : []),
    ...(canSeeOrders ? [{ id: "pedidos" as const, label: "Pedidos" }] : []),
    ...(canConfigure ? [] : mensajes),
    ...(canConfigure
      ? [
          { id: "usuarios" as const, label: "Usuarios del portal" },
          // Banners y avisos de la página pública (SISTEMA-124).
          { id: "vitrina" as const, label: "Vitrina" },
        ]
      : []),
    ...(canConfigure && conContactos
      ? [{ id: "contactos" as const, label: "Contactos" }]
      : []),
    // Juegos (SISTEMA-132): quien ve pedidos también canjea premios.
    ...(juegosHabilitados && (canConfigure || canSeeOrders)
      ? [{ id: "juegos" as const, label: "Juegos" }]
      : []),
    ...(canConfigure
      ? [{ id: "configuracion" as const, label: "Configuración" }]
      : []),
  ];
}

/**
 * Qué pasa al prender o guardar «Catálogo publicado» (SISTEMA-215). La API no
 * publica sin una forma de pago: la pantalla lo resuelve antes, en «Cobros». El
 * que ya estaba publicado sigue así, y uno nuevo primero se crea apagado.
 */
export function pasoParaPublicar(catalogo: {
  publicado: boolean;
  existe: boolean;
  /** Todavía sin leer cuenta como que hay: decide la API. */
  sinFormaDePago: boolean;
}): "publicar" | "ir-a-cobros" | "crear-apagado" {
  if (catalogo.publicado || !catalogo.sinFormaDePago) return "publicar";
  return catalogo.existe ? "ir-a-cobros" : "crear-apagado";
}

/**
 * Pedido mínimo guardado (centavos) como se escribe en el campo de importe:
 * 5000000 → "50.000", 5000050 → "50.000,50". Sin mínimo, vacío (SISTEMA-124).
 */
export function minimoParaEscribir(minor: string | null): string {
  if (!minor || !/^\d+$/.test(minor) || BigInt(minor) === 0n) return "";
  const valor = BigInt(minor);
  const pesos = (valor / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const centavos = valor % 100n;
  return centavos ? `${pesos},${centavos.toString().padStart(2, "0")}` : pesos;
}
