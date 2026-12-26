import { ConflictException, ForbiddenException } from "@nestjs/common";
import type {
  AjustesDeOptica,
  GraduacionDeReceta,
  RecetaDeOptica,
  UsoDeReceta,
} from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import { comoDia } from "../mascotas/reglas";
import type { PrismaService } from "../prisma/prisma.service";
import { alcanceDe, exigir } from "../seguimientos/acceso";

export const POR_PAGINA = 20;

const LEER =
  "No tenés permiso para ver las recetas y los trabajos. Pedíselo al dueño de la empresa.";
const CAMBIAR =
  "No tenés permiso para cambiar las recetas ni los trabajos. Pedíselo al dueño de la empresa.";

/** Quién es y qué puede: ver pide PARTY_READ y cambiar PARTY_MANAGE. */
export async function quienEs(
  prisma: PrismaService,
  actorId: string,
  organizationId: string,
  permiso: "PARTY_READ" | "PARTY_MANAGE",
) {
  const alcance = await alcanceDe(prisma, actorId, organizationId);
  exigir(alcance, permiso, permiso === "PARTY_READ" ? LEER : CAMBIAR);
  return {
    nombre: alcance.nombre.slice(0, 160),
    permisos: alcance.codigos,
    sucursales: alcance.sucursales,
    puedeCambiar: alcance.codigos.has("PARTY_MANAGE"),
    veCostos: alcance.codigos.has("COST_READ"),
    enSucursal: (branchId: string) => {
      if (!alcance.sucursales.includes(branchId))
        throw new ForbiddenException("No tenés acceso a esa sucursal.");
    },
  };
}

export const texto = (valor: string | null | undefined) =>
  valor?.trim() || null;
export const dia = (fecha: Date | null) => (fecha ? comoDia(fecha) : null);
export const instante = (fecha: Date | null) => fecha?.toISOString() ?? null;

export const CLIENTE = {
  select: { id: true, name: true, billingPhone: true },
} as const;

export const comoCliente = (c: {
  id: string;
  name: string;
  billingPhone: string | null;
}) => ({ id: c.id, name: c.name, phone: c.billingPhone });

type RecetaLeida = Prisma.OpticaRecetaGetPayload<{
  include: { customer: typeof CLIENTE };
}>;

export const graduacionDe = (guardada: Prisma.JsonValue) =>
  guardada as unknown as GraduacionDeReceta;

export const comoReceta = (r: RecetaLeida): RecetaDeOptica => ({
  id: r.id,
  cliente: comoCliente(r.customer),
  fecha: comoDia(r.fecha),
  uso: r.uso as UsoDeReceta,
  medico: r.medico,
  matricula: r.matricula,
  graduacion: graduacionDe(r.graduacion),
  notas: r.notas,
  renovarEl: dia(r.renovarEl),
  anulada: r.anuladaEn
    ? { fecha: r.anuladaEn.toISOString(), motivo: r.anuladaMotivo ?? "" }
    : null,
  cargadaPor: r.createdByName,
  updatedAt: r.updatedAt.toISOString(),
});

export async function ajustesDe(
  prisma: PrismaService,
  branchId: string,
): Promise<AjustesDeOptica> {
  const ajustes = await prisma.opticaAjustes.findUnique({
    where: { branchId },
  });
  return {
    tecnicoNombre: ajustes?.tecnicoNombre ?? null,
    tecnicoMatricula: ajustes?.tecnicoMatricula ?? null,
  };
}

export function sinCambios(actual: Date, esperado: string) {
  if (actual.getTime() !== new Date(esperado).getTime())
    throw new ConflictException(
      "Otra persona lo cambió mientras tanto. Actualizá y volvé a intentarlo.",
    );
}

/** Un reintento con el mismo id devuelve lo que ya se había guardado. */
export async function unaSolaVez<T>(
  crear: () => Promise<T>,
  yaEsta: () => Promise<T | null>,
): Promise<T> {
  try {
    return await crear();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const guardado = await yaEsta();
      if (guardado) return guardado;
    }
    throw error;
  }
}

const json = (valor: object) =>
  JSON.parse(
    JSON.stringify(valor, (_, v: unknown) =>
      typeof v === "bigint" ? v.toString() : v,
    ),
  ) as Prisma.InputJsonValue;

export const auditar = (
  tx: Prisma.TransactionClient,
  quien: { actorId: string; organizationId: string; branchId?: string },
  entityType: "OpticaReceta" | "OpticaTrabajo" | "OpticaAjustes",
  entityId: string,
  cambio: { action: string; before?: object; after?: object },
) =>
  tx.auditLog.create({
    data: {
      ...quien,
      entityType,
      entityId,
      action: cambio.action,
      ...(cambio.before ? { before: json(cambio.before) } : {}),
      ...(cambio.after ? { after: json(cambio.after) } : {}),
    },
  });

/** Una condición por palabra, sin importar los acentos ni las mayúsculas. */
export const queDiga = (donde: Prisma.Sql, buscar: string) =>
  Prisma.join(
    buscar
      .split(/\s+/)
      .filter(Boolean)
      .map(
        (palabra) =>
          Prisma.sql`texto_busqueda(${donde}) LIKE texto_busqueda(${`%${palabra.replace(/[\\%_]/g, "\\$&")}%`})`,
      ),
    " AND ",
  );
