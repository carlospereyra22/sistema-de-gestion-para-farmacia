import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";

// Versiones del catálogo por parte sin recorrer el catálogo (SISTEMA-177).
// Los disparadores de la migración busqueda_productos agregan una fila en
// "CatalogoCambio" por cada parte que toca una sentencia; la versión de una
// parte es el id más alto de su ámbito. Con 500.000 productos, calcular las
// versiones con md5(string_agg(...)) tardaba 2,2 s por pedido; así son 256
// búsquedas por índice (~20 ms), aunque lo pidan 20 farmacias con 9 sucursales.

/** Ámbitos que anotan los disparadores. */
export const AMBITO_PRODUCTO = "producto";
export const ambitoDeLista = (priceListId: string) => `lista:${priceListId}`;
export const ambitoDeSucursal = (branchId: string) => `sucursal:${branchId}`;

/** Las 256 partes, "00" a "ff". */
export const TODAS_LAS_PARTES = Array.from({ length: 256 }, (_, i) =>
  i.toString(16).padStart(2, "0"),
);

/** Último cambio de cada parte, por ámbito. Una parte sin cambios vale "0". */
export type VersionesPorAmbito = Map<string, Record<string, string>>;

type Lector = Pick<Prisma.TransactionClient, "$queryRaw">;

export async function versionesDeCambios(
  db: Lector,
  organizationId: string,
  ambitos: readonly string[],
): Promise<VersionesPorAmbito> {
  const resultado: VersionesPorAmbito = new Map(
    ambitos.map((ambito) => [
      ambito,
      Object.fromEntries(TODAS_LAS_PARTES.map((parte) => [parte, "0"])),
    ]),
  );
  if (!ambitos.length) return resultado;
  // char(2), como la columna: comparada como text, PostgreSQL no usa el índice
  // por parte y recorre las 256 en cada una (36 ms contra 2, SISTEMA-210).
  const filas = await db.$queryRaw<
    { ambito: string; parte: string; id: bigint | null }[]
  >(Prisma.sql`
    SELECT a.ambito, p.parte,
      (SELECT c.id FROM "CatalogoCambio" c
        WHERE c."organizationId" = ${organizationId}::uuid
          AND c.ambito = a.ambito AND c.parte = p.parte
        ORDER BY c.id DESC LIMIT 1) AS id
    FROM unnest(${[...ambitos]}::text[]) AS a(ambito)
    CROSS JOIN unnest(${TODAS_LAS_PARTES}::char(2)[]) AS p(parte)`);
  for (const { ambito, parte, id } of filas)
    if (id !== null) resultado.get(ambito)![parte] = id.toString();
  return resultado;
}

/**
 * Borra las filas viejas: de cada parte queda sólo la última, así la versión
 * no cambia y la tabla no crece sin límite. Lo de hace menos de un minuto se
 * deja (puede ser de una transacción que todavía no terminó).
 */
export function compactarCambios(
  db: Pick<Prisma.TransactionClient, "$executeRaw">,
) {
  return db.$executeRaw`
    DELETE FROM "CatalogoCambio" c
    USING (
      SELECT "organizationId", ambito, parte, max(id) AS ultimo
      FROM "CatalogoCambio" GROUP BY 1, 2, 3
    ) u
    WHERE c."organizationId" = u."organizationId" AND c.ambito = u.ambito
      AND c.parte = u.parte AND c.id < u.ultimo
      AND c."creadoEn" < now() - interval '1 minute'`;
}

const CADA_MS = 15 * 60_000;
const PRIMERA_VUELTA_MS = 2 * 60_000;

/**
 * Limpieza periódica de "CatalogoCambio". Es idempotente y barata: corre en
 * cada proceso (API y worker) sin coordinarse; el temporizador no retiene el
 * cierre de los comandos de consola.
 */
@Injectable()
export class CatalogoCambiosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("CatalogoCambios");
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.programar(PRIMERA_VUELTA_MS + Math.floor(Math.random() * 60_000));
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private programar(ms: number) {
    this.timer = setTimeout(() => void this.vuelta(), ms);
    this.timer.unref();
  }

  private async vuelta() {
    try {
      await compactarCambios(this.prisma);
    } catch (causa) {
      this.logger.warn(
        `No se pudieron limpiar los cambios del catálogo: ${causa instanceof Error ? causa.message : String(causa)}`,
      );
    } finally {
      if (this.timer) this.programar(CADA_MS);
    }
  }
}
