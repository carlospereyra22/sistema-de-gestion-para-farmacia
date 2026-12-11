import type { PrismaService } from "../prisma/prisma.service";

/**
 * Cada cuántos días se borran los mensajes del chat del catálogo (SISTEMA-137,
 * de DRO-48 de la droguería: «se van acumulando muchos mensajes»). Lo elige
 * la farmacia en Configuración; sin elegir, no se borra nada.
 */
export const DIAS_DE_MENSAJES = [7, 15, 30, 90];

/** Desde cuándo se conservan los mensajes; null si no se borran. */
export function corteDeMensajes(
  dias: number | null | undefined,
  ahora = new Date(),
) {
  if (!dias || !DIAS_DE_MENSAJES.includes(dias)) return null;
  return new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
}

/** Lo más seguido que se revisa cada organización (los pedidos se repiten). */
const REVISAR_CADA_MS = 10 * 60 * 1000;
const revisadas = new Map<string, number>();

/** Para las pruebas: vuelve a revisar todas. */
export function olvidarRevisiones() {
  revisadas.clear();
}

/**
 * Borra los mensajes del chat más viejos que el plazo de la organización,
 * con sus archivos, y las conversaciones que quedan vacías. Se llama al abrir
 * la bandeja o el chat: sin tarea programada. Borrar dos veces lo mismo no
 * hace nada, así que dos copias de la API pueden hacerlo a la vez. No toca un
 * mensaje que el asistente todavía tiene que contestar.
 */
export async function borrarMensajesVencidos(
  prisma: PrismaService,
  organizationId: string,
  ahora = new Date(),
) {
  const ultima = revisadas.get(organizationId);
  if (ultima !== undefined && ahora.getTime() - ultima < REVISAR_CADA_MS)
    return 0;
  revisadas.set(organizationId, ahora.getTime());
  const ajustes = await prisma.catalogSettings.findUnique({
    where: { organizationId },
    select: { chatRetentionDays: true },
  });
  const corte = corteDeMensajes(ajustes?.chatRetentionDays, ahora);
  if (!corte) return 0;
  const vencidos = {
    organizationId,
    createdAt: { lt: corte },
    botPendingAt: null,
  };
  const count = await prisma.$transaction(async (tx) => {
    await tx.catalogChatFile.deleteMany({
      where: { organizationId, message: vencidos },
    });
    return (await tx.catalogChatMessage.deleteMany({ where: vencidos })).count;
  });
  // Las conversaciones que quedaron vacías. Si justo escribe la farmacia, la
  // suya ya no está vacía (o falla por su mensaje nuevo): queda para la próxima.
  if (count)
    await prisma.catalogChat
      .deleteMany({
        where: {
          organizationId,
          lastMessageAt: { lt: corte },
          messages: { none: {} },
        },
      })
      .catch(() => undefined);
  return count;
}
