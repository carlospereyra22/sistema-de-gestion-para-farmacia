import type { Prisma } from "@prisma/client";

/**
 * Precios de Remedios (SISTEMA-165): el sitio rechaza la lectura automática y
 * desde el 17/12/2026 entrega filas inventadas. No se consulta más. Las fichas
 * y los vínculos se conservan con su último precio, que no se vuelve a aplicar:
 * así no pisa el que cargue la farmacia. Pasan a otra fuente si el padrón o
 * AlfaBeta las traen.
 */
export const FUENTE_SIN_ACTUALIZACION = "preciosderemedios";

// Sin aparecer en el padrón más que esto respecto de las demás: salió de él.
const FUERA_DEL_PADRON_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Fichas que figuran como oficiales y el padrón ya no trae, o nunca trajo
 * (SISTEMA-166): su precio lo tiene que dar otra fuente.
 */
export async function fueraDelPadron(
  db: Pick<Prisma.TransactionClient, "medicineCatalogItem">,
): Promise<Prisma.MedicineCatalogItemWhereInput[]> {
  const oficial = await db.medicineCatalogItem.aggregate({
    where: { priceSource: "official" },
    _max: { priceCheckedAt: true },
  });
  const ultima = oficial._max.priceCheckedAt;
  if (!ultima) return [];
  const limite = { lt: new Date(ultima.getTime() - FUERA_DEL_PADRON_MS) };
  return [
    { priceSource: "official", priceCheckedAt: limite },
    // Se cargó como oficial y el padrón nunca la trajo.
    { priceSource: "official", priceCheckedAt: null, createdAt: limite },
  ];
}
