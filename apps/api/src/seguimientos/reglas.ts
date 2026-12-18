/**
 * Reglas puras de los seguimientos de clientes (SISTEMA-163): el mensaje para el
 * cliente, cuándo sale el aviso automático y qué se sugiere seguir.
 */
import { DIAS_PARA_RECORDAR, fechaArgentina } from "../parties/ficha-cliente";

const DIA = 86_400_000;

/** Mensaje de la farmacia mientras no escriba el suyo. */
export const MENSAJE_POR_DEFECTO =
  "Hola {cliente}! Te escribimos de {farmacia}. Ya te toca reponer {producto}. Si querés, te lo separamos y pasás a buscarlo.";

/** Lo que se puede poner entre llaves en el mensaje. */
export const VARIABLES_DEL_MENSAJE = [
  "cliente",
  "producto",
  "farmacia",
  "fecha",
] as const;

/** Un aviso automático no sale si se le pasó hace más de esto: ya lo dejó. */
export const DIAS_MAXIMOS_DE_ATRASO = 30;

/** Primer nombre para el saludo: "PEREZ, ROSA" y "Rosa Pérez" dan "Rosa". */
export function primerNombre(nombre: string) {
  const [apellido, despues] = nombre.split(",");
  const palabra =
    (despues ?? apellido ?? "").trim().split(/\s+/)[0]?.trim() ?? "";
  if (!palabra) return "";
  return (
    palabra.charAt(0).toLocaleUpperCase("es-AR") +
    palabra.slice(1).toLocaleLowerCase("es-AR")
  );
}

/** "31/12" de "2026-12-31". */
const diaYMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * El mensaje con las variables reemplazadas. Las llaves que no se conocen
 * quedan como están, para que la farmacia vea el error en la vista previa.
 */
export function armarMensaje(
  plantilla: string,
  datos: {
    cliente: string;
    producto: string;
    farmacia: string;
    fecha: string | null;
  },
) {
  const valores: Record<(typeof VARIABLES_DEL_MENSAJE)[number], string> = {
    cliente: primerNombre(datos.cliente),
    producto: datos.producto,
    farmacia: datos.farmacia,
    fecha: datos.fecha ? diaYMes(datos.fecha) : "",
  };
  return plantilla
    .replace(/\{(\w+)\}/g, (todo, nombre: string) =>
      nombre in valores ? valores[nombre as keyof typeof valores] : todo,
    )
    .replace(/[ \t]+([!?.,])/g, "$1")
    .trim();
}

/**
 * Texto para la plantilla de WhatsApp: Meta no acepta saltos de línea ni
 * tabulaciones en las variables, ni más de cuatro espacios seguidos.
 */
export function textoParaPlantilla(texto: string) {
  return texto.replace(/\s+/g, " ").trim().slice(0, 1000);
}

/** El número con código de país, sólo dígitos; `null` si no sirve. */
export function numeroDeWhatsapp(telefono: string | null | undefined) {
  const texto = (telefono ?? "").trim();
  if (!texto.startsWith("+")) return null;
  const digitos = texto.replace(/\D/g, "");
  return /^[1-9]\d{7,14}$/.test(digitos) ? digitos : null;
}

/** Hora de Argentina (0 a 23) de un instante. */
export function horaArgentina(instante: Date) {
  return (instante.getUTCHours() + 21) % 24;
}

/**
 * Si al seguimiento le toca el aviso automático: le falta `diasAntes` o
 * menos, y no se le pasó hace más de un mes (ahí ya no lo toma).
 */
export function tocaAvisar(
  estado: { estado: string; dias: number | null },
  diasAntes: number,
) {
  return (
    estado.estado !== "TERMINADO" &&
    estado.dias !== null &&
    estado.dias <= diasAntes &&
    estado.dias >= -DIAS_MAXIMOS_DE_ATRASO
  );
}

/** Si le tocaba hace más que esto, ya lo dejó: no se sugiere. */
export const DIAS_PARA_DARLO_POR_DEJADO = 90;

/**
 * Lo que compra seguido: 3 días distintos o más (dos ventas el mismo día son
 * una compra), cada cuánto y cuándo le tocaría. No se sugiere si le tocaba
 * hace más de 90 días: ya lo dejó.
 */
export function sugerencia(
  fila: { dias: number; primera: string; ultima: string },
  hoy: Date,
) {
  if (fila.dias < DIAS_PARA_RECORDAR) return null;
  const desde = Date.parse(`${fila.primera}T00:00:00Z`);
  const hasta = Date.parse(`${fila.ultima}T00:00:00Z`);
  const cadaDias = Math.max(
    1,
    Math.round((hasta - desde) / DIA / (fila.dias - 1)),
  );
  const proxima = new Date(hasta + cadaDias * DIA).toISOString().slice(0, 10);
  const faltan = Math.round(
    (Date.parse(`${proxima}T00:00:00Z`) -
      Date.parse(`${fechaArgentina(hoy)}T00:00:00Z`)) /
      DIA,
  );
  if (faltan < -DIAS_PARA_DARLO_POR_DEJADO) return null;
  return { cadaDias, proxima, dias: faltan };
}
