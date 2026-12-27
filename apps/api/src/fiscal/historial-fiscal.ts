import type { EventoFiscal } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";
import { obj } from "./arca-soap";
import { formatearPunto } from "./puntos-arca";

// Historial de la facturación de una empresa (SISTEMA-207): sale de la
// auditoría que ya guarda cada paso. Dice qué pasó, nunca datos del certificado
// ni de otras empresas.

type Datos = {
  antes: Record<string, unknown>;
  despues: Record<string, unknown>;
};
type Texto = string | ((datos: Datos) => string);

/** Un número o un texto guardado en la auditoría. */
const dato = (valor: unknown) =>
  typeof valor === "string" || typeof valor === "number" ? String(valor) : "";

const punto = (valor: unknown) =>
  typeof valor === "number" ? formatearPunto(valor) : dato(valor);

const EVENTOS: Record<string, Record<string, Texto>> = {
  ORGANIZATION: {
    FISCAL_PROFILE_DRAFT_UPDATED: "Se guardaron los datos fiscales.",
    IVA_DE_PRODUCTOS_CONFIRMADO: "Se confirmó el IVA de los productos.",
  },
  BRANCH: {
    COMPROBANTE_HABITUAL_CAMBIADO: ({ despues }) =>
      despues.factura
        ? "Cada cobro pasó a empezar con Factura."
        : "Cada cobro pasó a empezar con comprobante interno.",
  },
  FISCAL_CREDENTIAL: {
    REQUEST_PREPARED: "Se generó la solicitud de un certificado propio.",
    FILES_VALIDATED_LOCALLY: "Se cargó un certificado propio.",
  },
  FISCAL_POINT: {
    CREATED: "Se cargó un punto de venta de prueba.",
    STATUS_CHANGED: "Cambió un punto de venta de prueba.",
    PUNTO_ASIGNADO: ({ despues }) =>
      `La sucursal pasó a usar el punto de prueba ${punto(despues.number)}.`,
  },
  FISCAL_PRODUCTION_CONFIGURATION: {
    ACTIVATED: ({ despues }) =>
      `Se activó la facturación con el punto ${punto(despues.point)}.`,
    PUNTO_ASIGNADO: ({ despues }) =>
      `Se eligió el punto ${punto(despues.point)}.`,
    PUNTO_CAMBIADO: ({ antes, despues }) =>
      `Cambió el punto de venta: del ${punto(antes.point)} al ${punto(despues.point)}.`,
  },
  FISCAL_LINK: {
    MODALIDAD_CAMBIADA: ({ despues }) =>
      despues.mode === "OWN"
        ? "Se eligió facturar con el certificado propio."
        : "Se eligió facturar con la autorización.",
    AUTORIZACION_AVISADA: "Se avisó que la autorización ya está hecha en ARCA.",
    AVISO_RETIRADO: "Se retiró el aviso de la autorización.",
    CONSTANCIA_SUBIDA: "Se subió la constancia de ARCA.",
    CORRECCION_PEDIDA: ({ despues }) =>
      `Hay que corregir la autorización: ${dato(despues.nota)}`,
    APROBADA: "Se aprobó la conexión.",
    ARCA_RECONOCE: "ARCA reconoció la autorización.",
    ARCA_NIEGA: "ARCA dejó de reconocer la autorización.",
    PAUSADA: ({ despues }) =>
      `Se pausó la facturación: ${dato(despues.motivo)}`,
    REANUDADA: "Se reanudó la facturación.",
    DESVINCULADA: "Se dejó de usar la autorización.",
  },
};

/** Lo último que pasó con la facturación de la empresa, lo nuevo primero. */
export async function historialFiscal(
  db: Pick<
    Prisma.TransactionClient,
    "auditLog" | "userOrganization" | "branch"
  >,
  organizationId: string,
): Promise<EventoFiscal[]> {
  const registros = await db.auditLog.findMany({
    where: {
      organizationId,
      OR: Object.entries(EVENTOS).map(([entityType, acciones]) => ({
        entityType,
        action: { in: Object.keys(acciones) },
      })),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const ids = (campo: "actorId" | "branchId") => [
    ...new Set(registros.flatMap((registro) => registro[campo] ?? [])),
  ];
  const [personas, sucursales] = await Promise.all([
    db.userOrganization.findMany({
      where: { userId: { in: ids("actorId") }, organizationId },
      select: {
        userId: true,
        displayName: true,
        user: { select: { email: true } },
      },
    }),
    db.branch.findMany({
      where: { id: { in: ids("branchId") }, organizationId },
      select: { id: true, name: true },
    }),
  ]);
  return registros.map((registro) => {
    const persona = personas.find(({ userId }) => userId === registro.actorId);
    const texto = EVENTOS[registro.entityType]![registro.action]!;
    return {
      id: registro.id,
      fecha: registro.createdAt.toISOString(),
      que:
        typeof texto === "string"
          ? texto
          : texto({
              antes: obj(registro.before),
              despues: obj(registro.after),
            }),
      quien: persona ? persona.displayName || persona.user.email : null,
      sucursal:
        sucursales.find(({ id }) => id === registro.branchId)?.name ?? null,
    };
  });
}
