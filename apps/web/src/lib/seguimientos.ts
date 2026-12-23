/**
 * Sección Seguimientos (SISTEMA-163): filtros, resumen y la vista previa del
 * mensaje. El mensaje que se manda lo arma el servidor con la misma regla.
 */
import type { Seguimiento, Sugerido } from "./fichas-api";

export const VARIABLES_DEL_MENSAJE = [
  { clave: "cliente", texto: "Nombre del cliente" },
  { clave: "producto", texto: "Producto" },
  { clave: "farmacia", texto: "Empresa" },
  { clave: "fecha", texto: "Fecha que le toca" },
] as const;

/** Primer nombre para el saludo: "PEREZ, ROSA" y "Rosa Pérez" dan "Rosa". */
export function primerNombre(nombre: string) {
  const [apellido, despues] = nombre.split(",");
  const palabra = (despues ?? apellido ?? "").trim().split(/\s+/)[0] ?? "";
  if (!palabra) return "";
  return (
    palabra.charAt(0).toLocaleUpperCase("es-AR") +
    palabra.slice(1).toLocaleLowerCase("es-AR")
  );
}

/** Vista previa del mensaje, igual que lo arma la API. */
export function armarMensaje(
  plantilla: string,
  datos: {
    cliente: string;
    producto: string;
    farmacia: string;
    fecha: string | null;
  },
) {
  const valores: Record<string, string> = {
    cliente: primerNombre(datos.cliente),
    producto: datos.producto,
    farmacia: datos.farmacia,
    fecha: datos.fecha
      ? `${datos.fecha.slice(8, 10)}/${datos.fecha.slice(5, 7)}`
      : "",
  };
  return plantilla
    .replace(/\{(\w+)\}/g, (todo, nombre: string) => valores[nombre] ?? todo)
    .replace(/[ \t]+([!?.,])/g, "$1")
    .trim();
}

/** Llaves que el mensaje usa y no existen: se marcan antes de guardar. */
export function variablesDesconocidas(plantilla: string) {
  const conocidas = new Set<string>(VARIABLES_DEL_MENSAJE.map((v) => v.clave));
  return [
    ...new Set(
      [...plantilla.matchAll(/\{(\w+)\}/g)]
        .map((m) => m[1]!)
        .filter((nombre) => !conocidas.has(nombre)),
    ),
  ];
}

/** Hay que avisarle: le toca pronto o se le pasó, y no se le avisó todavía. */
export const paraAvisar = (s: Seguimiento) =>
  (s.estado === "PRONTO" || s.estado === "ATRASADO") && !s.avisado;

/** No alcanza el stock para lo que lleva cada vez. */
export const faltaStock = (s: Seguimiento) =>
  s.stock !== null && s.stock < s.quantity;

export type Pestana = "avisar" | "todos" | "sugeridos";

const sinAcentos = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function coincide(busqueda: string, ...textos: (string | null)[]) {
  const palabras = sinAcentos(busqueda.trim()).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const texto = sinAcentos(textos.filter(Boolean).join(" "));
  return palabras.every((palabra) => texto.includes(palabra));
}

/**
 * Los seguimientos de la pestaña, buscando por cliente o producto. Primero
 * los que se les pasó más, después los que les toca antes.
 */
export function filtrarSeguimientos(
  lista: readonly Seguimiento[],
  pestana: "avisar" | "todos",
  busqueda: string,
  clienteId?: string,
) {
  return lista
    .filter((s) => !clienteId || s.customer.id === clienteId)
    .filter((s) => pestana === "todos" || paraAvisar(s))
    .filter((s) => coincide(busqueda, s.customer.name, s.name, s.presentation))
    .sort(
      (a, b) =>
        (a.dias ?? Number.MAX_SAFE_INTEGER) -
          (b.dias ?? Number.MAX_SAFE_INTEGER) ||
        a.customer.name.localeCompare(b.customer.name, "es"),
    );
}

export function filtrarSugeridos(
  lista: readonly Sugerido[],
  busqueda: string,
  clienteId?: string,
) {
  return lista
    .filter((s) => !clienteId || s.customer.id === clienteId)
    .filter((s) => coincide(busqueda, s.customer.name, s.name, s.presentation));
}

/** Los números de arriba de la sección. */
export function resumenDeSeguimientos(lista: readonly Seguimiento[]) {
  return {
    paraAvisar: lista.filter(paraAvisar).length,
    atrasados: lista.filter((s) => s.estado === "ATRASADO").length,
    activos: lista.length,
    clientes: new Set(lista.map((s) => s.customer.id)).size,
    sinStock: lista.filter(faltaStock).length,
    automaticos: lista.filter((s) => s.autoNotify).length,
  };
}

const CANALES = {
  MANUAL: "Avisado a mano",
  DIRECTO: "Enviado por WhatsApp",
  AUTOMATICO: "Aviso automático",
} as const;

/** "Aviso automático el 15/12" o "No se pudo enviar el 15/12". */
export function textoDelAviso(aviso: Seguimiento["ultimoAviso"]): {
  texto: string;
  tono: "verde" | "rojo" | "ambar" | "gris";
} {
  if (!aviso) return { texto: "Nunca se le avisó", tono: "gris" };
  const dia = new Date(aviso.fecha).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
  if (aviso.estado === "FALLIDO")
    return { texto: `No se pudo enviar el ${dia}`, tono: "rojo" };
  if (aviso.estado === "INCIERTO")
    return { texto: `Sin confirmar el ${dia}`, tono: "ambar" };
  if (aviso.estado === "ENVIANDO") return { texto: "Enviando…", tono: "ambar" };
  return { texto: `${CANALES[aviso.canal]} el ${dia}`, tono: "verde" };
}

/** Plantilla sugerida para dar de alta en WhatsApp Business. */
export const PLANTILLA_SUGERIDA = {
  nombre: "aviso_seguimiento",
  categoria: "Utilidad",
  /** Cambia con el rubro: ver `textoDelRubro`. */
  saludo: "Te escribimos por tu tratamiento:",
  resto: "\n\n{{1}}\n\nRespondé este mensaje si querés que te lo separemos.",
};
