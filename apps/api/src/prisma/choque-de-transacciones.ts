import { Prisma } from "@prisma/client";

/** Cuántas veces se intenta en total una operación que choca con otra. */
export const INTENTOS_POR_CHOQUE = 8;

/**
 * Dos operaciones a la vez tocaron lo mismo y la base deshizo ésta entera
 * (dos cajas cobrando en el mismo instante). No quedó nada a medias: repetirla
 * es lo que haría la cajera al tocar de nuevo «Confirmar».
 */
export function esChoqueDeTransacciones(causa: unknown): boolean {
  if (!(causa instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (causa.code === "P2034") return true;
  // Una consulta escrita a mano avisa con el código de PostgreSQL.
  return (
    causa.code === "P2010" &&
    ["40001", "40P01"].includes(String(causa.meta?.code))
  );
}

/** Espera corta y despareja, para que las dos no vuelvan a chocar. */
const esperaAntesDe = (intento: number) =>
  Math.round(Math.random() * 25 * intento) + 5;

export async function repetirSiChoca<T>(
  operacion: () => Promise<T>,
  esperar: (ms: number) => Promise<unknown> = (ms) =>
    new Promise((listo) => setTimeout(listo, ms)),
): Promise<T> {
  for (let intento = 1; ; intento++) {
    try {
      return await operacion();
    } catch (causa) {
      if (intento >= INTENTOS_POR_CHOQUE || !esChoqueDeTransacciones(causa))
        throw causa;
      await esperar(esperaAntesDe(intento));
    }
  }
}
