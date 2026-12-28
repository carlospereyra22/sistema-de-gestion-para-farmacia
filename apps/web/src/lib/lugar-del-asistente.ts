/**
 * Dónde está el botón del asistente cuando el usuario lo corre (SISTEMA-191,
 * pedido del usuario: "que se pueda mover para todos lados… sólo si lo mantengo
 * presionado con el click"). Acá, las cuentas; los eventos, en
 * asistente-gestion.tsx.
 */

export type Punto = { x: number; y: number };
export type Tamano = { ancho: number; alto: number };
/**
 * Lugar guardado: qué parte del recorrido posible, de 0 (izquierda o arriba) a 1
 * (derecha o abajo). Así, si la ventana cambia de tamaño, el botón sigue en el
 * mismo rincón y no se va de la pantalla.
 */
export type Lugar = { h: number; v: number };

export const BOTON: Tamano = { ancho: 60, alto: 60 };
const MARGEN = 12;
const SEPARACION = 12;
/** Menos que esto es un click con pulso, no un arrastre. */
const MINIMO_PARA_MOVER = 6;
const CLAVE = "gestion:lugar-del-asistente";

const entre = (valor: number, minimo: number, maximo: number) =>
  Math.min(Math.max(valor, minimo), Math.max(minimo, maximo));

export function esArrastre(desde: Punto, hasta: Punto): boolean {
  return Math.hypot(hasta.x - desde.x, hasta.y - desde.y) >= MINIMO_PARA_MOVER;
}

/** El lugar guardado, para una esquina superior izquierda del botón. */
export function lugarDe(punto: Punto, ventana: Tamano): Lugar {
  const recorrido = {
    x: Math.max(1, ventana.ancho - BOTON.ancho - MARGEN * 2),
    y: Math.max(1, ventana.alto - BOTON.alto - MARGEN * 2),
  };
  return {
    h: entre((punto.x - MARGEN) / recorrido.x, 0, 1),
    v: entre((punto.y - MARGEN) / recorrido.y, 0, 1),
  };
}

/** Esquina superior izquierda del botón: siempre entero dentro de la ventana. */
export function puntoDe(lugar: Lugar, ventana: Tamano): Punto {
  return {
    x: Math.round(
      MARGEN + lugar.h * Math.max(0, ventana.ancho - BOTON.ancho - MARGEN * 2),
    ),
    y: Math.round(
      MARGEN + lugar.v * Math.max(0, ventana.alto - BOTON.alto - MARGEN * 2),
    ),
  };
}

/**
 * Dónde se abre la ventanita del chat: al lado del botón, hacia donde haya
 * lugar, con el pie a su altura; en el celular, arriba o abajo. Nunca se sale de
 * la ventana.
 */
export function lugarDeLaVentanita(
  boton: Punto,
  ventanita: Tamano,
  ventana: Tamano,
): Punto {
  const maximo = {
    x: ventana.ancho - ventanita.ancho - MARGEN,
    y: ventana.alto - ventanita.alto - MARGEN,
  };
  const izquierda = boton.x - SEPARACION - ventanita.ancho;
  const derecha = boton.x + BOTON.ancho + SEPARACION;
  if (izquierda >= MARGEN || derecha <= maximo.x) {
    return {
      x: izquierda >= MARGEN ? izquierda : derecha,
      y: entre(boton.y + BOTON.alto - ventanita.alto, MARGEN, maximo.y),
    };
  }
  const arriba = boton.y - SEPARACION - ventanita.alto;
  const abajo = boton.y + BOTON.alto + SEPARACION;
  return {
    x: entre(boton.x + BOTON.ancho - ventanita.ancho, MARGEN, maximo.x),
    y: arriba >= MARGEN ? arriba : entre(abajo, MARGEN, maximo.y),
  };
}

/** Lo que ocupa el botón en su rincón de siempre, con su separación del borde. */
const RINCON = 92;

/** Si una caja se mete abajo del botón cuando está en su rincón. */
export function estaEnElRincon(
  caja: { right: number; bottom: number },
  ventana: Tamano,
): boolean {
  return (
    caja.right > ventana.ancho - RINCON && caja.bottom > ventana.alto - RINCON
  );
}

/** Lo que se guardó en esta PC; undefined si nunca lo corrió. */
export function leerLugar(
  almacen?: Pick<Storage, "getItem">,
): Lugar | undefined {
  try {
    const dato: unknown = JSON.parse(
      (almacen ?? localStorage).getItem(CLAVE) ?? "null",
    );
    if (typeof dato !== "object" || dato === null) return undefined;
    const { h, v } = dato as Partial<Lugar>;
    if (!Number.isFinite(h) || !Number.isFinite(v)) return undefined;
    return { h: entre(h!, 0, 1), v: entre(v!, 0, 1) };
  } catch {
    return undefined;
  }
}

export function guardarLugar(
  lugar: Lugar,
  almacen?: Pick<Storage, "setItem">,
): void {
  try {
    (almacen ?? localStorage).setItem(CLAVE, JSON.stringify(lugar));
  } catch {
    // Sin lugar o sin permiso: queda donde está hasta recargar.
  }
}
