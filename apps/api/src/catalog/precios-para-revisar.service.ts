import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsUUID,
  Matches,
  ValidateNested,
} from "class-validator";
import type { Prisma, ResolucionPrecioRevisar } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import { ConsultationCache } from "./consultation-cache";
import {
  CAMBIO_PENDIENTE,
  LECTURAS_KEY,
  lecturasGuardadas,
} from "./alfabeta-precios";
import {
  FUENTE_SIN_ACTUALIZACION,
  fueraDelPadron,
} from "./fuente-sin-actualizacion";
import { precioQueQuedaAMano } from "./precio-general-a-mano";
import {
  precioAlMantenerMargen,
  precioAutomatico,
  proporcional,
  seCalculaDesdeLaBase,
  sinPrecioAutomatico,
} from "./precios-para-revisar";

export const ACCIONES_REVISION = ["AJUSTAR", "A_MANO", "DEJAR"] as const;
export type AccionRevision = (typeof ACCIONES_REVISION)[number];

export class RevisionDto {
  @IsUUID() id!: string;
  /** AJUSTAR: mantener el margen. DEJAR: dejar el precio. */
  @IsIn(ACCIONES_REVISION) accion!: AccionRevision;
  /** Precio de venta nuevo, sólo para "a mano". */
  @IsOptional() @Matches(/^\d{1,12}$/) amountMinor?: string;
  /** Precio general que se vio al decidir (null si no tenía). */
  @IsOptional() @Matches(/^\d{1,12}$/) expectedGeneralMinor?: string | null;
}
export class ResolverRevisionesDto {
  @IsUUID() requestId!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => RevisionDto)
  items!: RevisionDto[];
  /**
   * Mover en la misma proporción las otras listas que tienen el producto
   * cargado. Las que no lo tienen ya usan el Precio general.
   */
  @IsOptional() @IsBoolean() otrasListas?: boolean;
}

const RESOLUCION: Record<AccionRevision, ResolucionPrecioRevisar> = {
  AJUSTAR: "AJUSTADO",
  A_MANO: "A_MANO",
  DEJAR: "SIN_CAMBIO",
};
const PRECIO_GENERAL = "Precio general";
// Las corridas son a las 09:00 y 17:00: más de 26 horas son al menos dos perdidas.
const PADRON_ATRASADO_MS = 26 * 60 * 60 * 1000;

export const padronAtrasado = (ultima: Date, ahora: Date) =>
  ahora.getTime() - ultima.getTime() > PADRON_ATRASADO_MS;

interface FichasSinPrecio {
  trabadas: {
    name: string;
    presentation: string;
    reviewReason: string | null;
  }[];
  sinPadron: {
    name: string;
    presentation: string;
    barcodes: { barcode: string }[];
  }[];
  /** Última lectura de las listas de precios. */
  listas: Date | null;
}

const sinActualizacion = (p: Parameters<typeof precioQueQuedaAMano>[0]) =>
  p.externalReferenceSource === FUENTE_SIN_ACTUALIZACION &&
  precioQueQuedaAMano(p);

/**
 * Precios para revisar (SISTEMA-161): compras más caras de productos cuyo
 * precio no sigue al PVP. Cambiar precios pide CATALOG_PRICE; los costos se
 * muestran sólo con COST_READ (sin él, sólo el % de aumento).
 */
@Injectable()
export class PreciosParaRevisarService {
  /**
   * Las fichas sin precio son de la base común: iguales para todos los
   * comercios, y sólo cambian al actualizar precios. Cada PC pide el contador
   * del menú todo el tiempo y buscarlas recorre 20.000 fichas cuatro veces, así
   * que el contador las reusa un minuto (SISTEMA-210). La lista las lee siempre.
   */
  private readonly fichas = new ConsultationCache<FichasSinPrecio>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  private abiertos(organizationId: string): Prisma.PrecioParaRevisarWhereInput {
    return {
      organizationId,
      resueltoAt: null,
      // Si después pasó a seguir al PVP, ya no hay nada que decidir.
      product: { active: true, ...sinPrecioAutomatico },
    };
  }

  async cantidad(actorId: string, organizationId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    const cantidad = await this.prisma.precioParaRevisar.count({
      where: this.abiertos(organizationId),
    });
    const fichas = await this.fichas.get("base", () => this.fichasSinPrecio());
    let sinActualizar = await this.prisma.product.count({
      where: this.sinActualizacion(organizationId, fichas),
    });
    const visto = await this.prisma.preciosRevisarVistos.findUnique({
      where: { organizationId_userId: { organizationId, userId: actorId } },
    });
    // Menos de lo ya visto baja lo visto para siempre: se confirma leyendo en
    // el momento. Si no, algo visto recién volvería a contar como nuevo.
    if (visto && sinActualizar < visto.sinActualizarVistos)
      sinActualizar = await this.prisma.product.count({
        where: this.sinActualizacion(
          organizationId,
          await this.fichasSinPrecio(),
        ),
      });
    return {
      cantidad,
      sinActualizar,
      sinVer: await this.sinVer(
        actorId,
        organizationId,
        cantidad,
        sinActualizar,
        visto,
      ),
      padronAtrasadoDesde: await this.padronAtrasadoDesde(fichas.listas),
    };
  }

  /**
   * Lo que este usuario todavía no vio (SISTEMA-209): el numerito del menú.
   * Quien nunca abrió la pestaña no vio nada. Otra compra más cara de algo ya
   * visto vuelve a contar.
   */
  private async sinVer(
    userId: string,
    organizationId: string,
    cantidad: number,
    sinActualizar: number,
    visto: { seenUntil: Date; sinActualizarVistos: number } | null,
  ) {
    const clave = { organizationId, userId };
    if (!visto) return cantidad + sinActualizar;
    // Si bajaron, se cuenta desde ahí: el próximo que aparezca es nuevo.
    if (sinActualizar < visto.sinActualizarVistos)
      await this.prisma.preciosRevisarVistos.updateMany({
        where: { ...clave, sinActualizarVistos: { gt: sinActualizar } },
        data: { sinActualizarVistos: sinActualizar },
      });
    const nuevos = cantidad
      ? await this.prisma.precioParaRevisar.count({
          where: {
            ...this.abiertos(organizationId),
            updatedAt: { gt: visto.seenUntil },
          },
        })
      : 0;
    return nuevos + Math.max(0, sinActualizar - visto.sinActualizarVistos);
  }

  /** Abrir Para revisar marca como visto lo que hay (SISTEMA-209). */
  async marcarVistos(actorId: string, organizationId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    // La hora de la base, la misma que fecha cada aviso: con dos relojes
    // corridos, algo visto podría volver a contar o un aviso nuevo perderse.
    const [reloj] = await this.prisma.$queryRaw<{ ahora: Date }[]>`
      SELECT clock_timestamp() AS ahora`;
    const seenUntil = reloj!.ahora;
    const sinActualizarVistos = await this.prisma.product.count({
      where: this.sinActualizacion(
        organizationId,
        await this.fichasSinPrecio(),
      ),
    });
    await this.prisma.preciosRevisarVistos.upsert({
      where: { organizationId_userId: { organizationId, userId: actorId } },
      create: {
        organizationId,
        userId: actorId,
        seenUntil,
        sinActualizarVistos,
      },
      update: { seenUntil, sinActualizarVistos },
    });
    return { ok: true };
  }

  private async fichasSinPrecio() {
    const trabadas = await this.prisma.medicineCatalogItem.findMany({
      where: {
        OR: [
          {
            priceSource: { in: ["alfabeta", "listas"] },
            reviewReason: { not: null },
          },
          { reviewReason: CAMBIO_PENDIENTE },
        ],
      },
      select: { name: true, presentation: true, reviewReason: true },
      take: 1000,
    });
    // Figuran como oficiales, pero ni el padrón ni otra fuente les da precio.
    const salieron = await fueraDelPadron(this.prisma);
    const sinPadron = salieron.length
      ? await this.prisma.medicineCatalogItem.findMany({
          where: { OR: salieron },
          select: {
            name: true,
            presentation: true,
            barcodes: { select: { barcode: true } },
          },
          take: 1000,
        })
      : [];
    const listas = await this.prisma.medicineCatalogItem.aggregate({
      where: { priceSource: "listas" },
      _max: { priceCheckedAt: true },
    });
    return { trabadas, sinPadron, listas: listas._max.priceCheckedAt };
  }

  /**
   * Nadie les actualiza el precio ni se los cargó a mano (SISTEMA-165): su
   * fuente ya no se consulta, o AlfaBeta dejó de publicarlos, informa un
   * precio que no se puede aplicar solo o un cambio que todavía no se leyó.
   */
  private sinActualizacion(
    organizationId: string,
    { trabadas, sinPadron }: FichasSinPrecio,
  ): Prisma.ProductWhereInput {
    return {
      organizationId,
      active: true,
      externalReferenceName: { not: null },
      priceManual: false,
      AND: [
        {
          OR: [
            { priceDivisor: { not: null } },
            { aumentoPvpMinor: { not: null } },
            { saleUnit: "BOX" },
          ],
        },
        {
          OR: [
            { externalReferenceSource: FUENTE_SIN_ACTUALIZACION },
            ...trabadas.map((ficha) => ({
              ...(ficha.reviewReason === CAMBIO_PENDIENTE
                ? {}
                : { externalReferenceSource: { in: ["alfabeta", "listas"] } }),
              externalReferenceName: ficha.name,
              externalReferencePresentation: ficha.presentation,
            })),
            ...sinPadron.map((ficha) => ({
              externalReferenceName: ficha.name,
              externalReferencePresentation: ficha.presentation,
            })),
            {
              externalReferenceBarcode: {
                in: sinPadron.flatMap((ficha) =>
                  ficha.barcodes.map(({ barcode }) => barcode),
                ),
              },
            },
          ],
        },
      ],
    };
  }

  /** Última actualización del padrón, las listas o AlfaBeta, si está atrasada. */
  private async padronAtrasadoDesde(
    listas: Date | null,
  ): Promise<string | null> {
    const ultima = await this.prisma.priceRefreshRun.findFirst({
      where: {
        organizationId: null,
        status: { in: ["SUCCEEDED", "PARTIAL"] },
        snapshotRows: { not: null },
      },
      orderBy: { startedAt: "desc" },
      select: { startedAt: true },
    });
    const ahora = new Date();
    if (ultima && padronAtrasado(ultima.startedAt, ahora))
      return ultima.startedAt.toISOString();
    if (listas && padronAtrasado(listas, ahora)) return listas.toISOString();
    const alfabeta = lecturasGuardadas(
      (
        await this.prisma.platformSetting.findUnique({
          where: { key: LECTURAS_KEY },
        })
      )?.value,
    ).ultima;
    return alfabeta && padronAtrasado(new Date(alfabeta), ahora)
      ? alfabeta
      : null;
  }

  async sinActualizar(actorId: string, organizationId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    const general = await this.prisma.priceList.findUnique({
      where: { organizationId_name: { organizationId, name: PRECIO_GENERAL } },
      select: { id: true },
    });
    const productos = await this.prisma.product.findMany({
      where: this.sinActualizacion(
        organizationId,
        await this.fichasSinPrecio(),
      ),
      select: {
        id: true,
        name: true,
        presentation: true,
        externalReferenceName: true,
        externalReferencePresentation: true,
        prices: {
          where: { priceList: { organizationId, name: PRECIO_GENERAL } },
          select: { amountMinor: true, updatedAt: true },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 2000,
    });
    // El link de cada ficha sigue en la base propia: lo abre una persona para
    // mirar el precio. El sistema no lo consulta.
    const fichas = await this.prisma.medicineCatalogItem.findMany({
      where: {
        priceSource: { in: [FUENTE_SIN_ACTUALIZACION, "alfabeta", "listas"] },
        referenceUrl: { not: null },
        name: { in: productos.map((p) => p.externalReferenceName ?? "") },
      },
      select: {
        name: true,
        presentation: true,
        referenceUrl: true,
        reviewReason: true,
      },
      orderBy: { id: "asc" },
    });
    const clave = (nombre: string | null, presentacion: string | null) =>
      JSON.stringify([nombre, presentacion ?? ""]);
    const links = new Map(
      fichas.map((f) => [clave(f.name, f.presentation), f]),
    );
    const fichaDe = (p: (typeof productos)[number]) =>
      links.get(
        clave(p.externalReferenceName, p.externalReferencePresentation),
      );
    return {
      priceListId: general?.id ?? null,
      productos: productos.map((p) => ({
        productId: p.id,
        nombre: p.name,
        presentacion: p.presentation,
        precioGeneralMinor: p.prices[0]?.amountMinor.toString() ?? null,
        precioDesde: p.prices[0]?.updatedAt.toISOString() ?? null,
        link: fichaDe(p)?.referenceUrl ?? null,
        cambioPendiente: fichaDe(p)?.reviewReason === CAMBIO_PENDIENTE,
      })),
    };
  }

  async listar(actorId: string, organizationId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    const verCostos = await this.catalog.veCostos(actorId, organizationId);
    const filas = await this.prisma.precioParaRevisar.findMany({
      where: this.abiertos(organizationId),
      include: {
        product: {
          select: {
            name: true,
            presentation: true,
            priceDivisor: true,
            priceMarkupBps: true,
            priceBaseMinor: true,
            priceManual: true,
            externalReferenceSource: true,
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: 2000,
    });
    const generales = await this.prisma.productPrice.findMany({
      where: {
        productId: { in: [...new Set(filas.map((f) => f.productId))] },
        priceList: { organizationId, name: PRECIO_GENERAL },
      },
      select: { productId: true, amountMinor: true },
    });
    const general = new Map(generales.map((g) => [g.productId, g.amountMinor]));
    return filas.map((f) => {
      const actual = general.get(f.productId) ?? null;
      const propuesto = precioAlMantenerMargen(
        f.product,
        actual,
        f.anteriorMinor,
        f.nuevoMinor,
      );
      return {
        id: f.id,
        productId: f.productId,
        nombre: f.product.name,
        presentacion: f.product.presentation,
        motivo: f.motivo,
        // Sin permiso de costos sólo viaja cuánto subió.
        anteriorMinor: verCostos ? f.anteriorMinor.toString() : null,
        nuevoMinor: verCostos ? f.nuevoMinor.toString() : null,
        aumentoBps: Number(
          ((f.nuevoMinor - f.anteriorMinor) * 10000n) / f.anteriorMinor,
        ),
        precioGeneralMinor: actual?.toString() ?? null,
        propuestoMinor: propuesto?.precio.toString() ?? null,
        /** Fraccionado: el precio sale de la base; no se carga a mano. */
        fraccionado: seCalculaDesdeLaBase(f.product),
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      };
    });
  }

  async resolver(
    actorId: string,
    organizationId: string,
    input: ResolverRevisionesDto,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    const ids = input.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException("Hay renglones repetidos.");
    const otrasListas = input.otrasListas ?? true;
    const digest = createHash("sha256")
      .update(JSON.stringify([input.items, otrasListas]))
      .digest("hex");
    return this.prisma.$transaction(
      async (tx) => {
        const general = await tx.priceList.upsert({
          where: {
            organizationId_name: { organizationId, name: PRECIO_GENERAL },
          },
          update: {},
          create: { organizationId, name: PRECIO_GENERAL },
        });
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId + ":price-list:" + general.id}, 0))`;
        const previo = await tx.auditLog.findFirst({
          where: {
            organizationId,
            action: "PRECIOS_REVISADOS",
            after: { path: ["requestId"], equals: input.requestId },
          },
        });
        if (previo) {
          const datos = previo.after as { digest?: string; actorId?: string };
          if (datos.digest !== digest || datos.actorId !== actorId)
            throw new ConflictException(
              "El identificador de guardado ya fue utilizado.",
            );
          return { ok: true, repetido: true, revisados: 0, listas: [] };
        }
        const filas = await tx.precioParaRevisar.findMany({
          where: { id: { in: ids }, organizationId },
          include: { product: true },
        });
        if (filas.length !== ids.length)
          throw new NotFoundException("Algún renglón ya no está disponible.");
        if (filas.some((f) => f.resueltoAt))
          throw new ConflictException(
            "Alguno de esos precios ya se revisó. Actualizá la lista.",
          );
        const fila = new Map(filas.map((f) => [f.id, f]));
        const actuales = new Map(
          (
            await tx.productPrice.findMany({
              where: {
                priceListId: general.id,
                productId: { in: filas.map((f) => f.productId) },
              },
              select: { productId: true, amountMinor: true },
            })
          ).map((p) => [p.productId, p.amountMinor]),
        );
        const cambios: {
          productId: string;
          antes: bigint | null;
          despues: bigint;
          baseAntes: bigint | null;
          baseDespues: bigint | null;
          sinActualizacion: boolean;
        }[] = [];
        for (const item of input.items) {
          const f = fila.get(item.id)!;
          const p = f.product;
          const actual = actuales.get(f.productId) ?? null;
          if (
            (item.expectedGeneralMinor ?? null) !== (actual?.toString() ?? null)
          )
            throw new ConflictException(
              "Los precios cambiaron desde que abriste la lista. Actualizá y volvé a intentarlo.",
            );
          if (item.accion === "DEJAR") continue;
          if (!p.active)
            throw new BadRequestException(
              `${p.name} está archivado: no se puede cambiar su precio.`,
            );
          if (precioAutomatico(p))
            throw new ConflictException(
              `${p.name} ahora toma el PVP: su precio se actualiza solo.`,
            );
          if (item.accion === "A_MANO") {
            if (seCalculaDesdeLaBase(p))
              throw new BadRequestException(
                `${p.name} tiene precio fraccionado: cambiá el precio de la caja en Productos.`,
              );
            if (item.amountMinor === undefined)
              throw new BadRequestException(
                `Falta el precio nuevo de ${p.name}.`,
              );
            cambios.push({
              productId: p.id,
              antes: actual,
              despues: BigInt(item.amountMinor),
              baseAntes: null,
              baseDespues: null,
              sinActualizacion: sinActualizacion(p),
            });
            continue;
          }
          const nuevo = precioAlMantenerMargen(
            p,
            actual,
            f.anteriorMinor,
            f.nuevoMinor,
          );
          if (!nuevo)
            throw new BadRequestException(
              `${p.name} no tiene precio de venta: cargalo a mano.`,
            );
          cambios.push({
            productId: p.id,
            antes: actual,
            despues: nuevo.precio,
            baseAntes: nuevo.base === null ? null : p.priceBaseMinor,
            baseDespues: nuevo.base,
            sinActualizacion: sinActualizacion(p),
          });
        }
        for (const c of cambios) {
          if (c.antes === c.despues && c.baseAntes === c.baseDespues) continue;
          await tx.productPrice.upsert({
            where: {
              productId_priceListId: {
                productId: c.productId,
                priceListId: general.id,
              },
            },
            create: {
              productId: c.productId,
              priceListId: general.id,
              amountMinor: c.despues,
            },
            update: { amountMinor: c.despues },
          });
          // De una fuente que ya no se actualiza: el precio elegido queda a mano.
          const aMano =
            c.sinActualizacion && c.antes !== c.despues
              ? { priceManual: true }
              : {};
          if (c.sinActualizacion && c.antes !== c.despues)
            await tx.product.update({
              where: { id: c.productId },
              data: aMano,
            });
          if (c.baseDespues !== null)
            await tx.product.update({
              where: { id: c.productId },
              data: { priceBaseMinor: c.baseDespues },
            });
          // Como una edición del producto: una edición hecha sin conexión
          // que llega después no pisa este precio (SISTEMA-79).
          await tx.auditLog.create({
            data: {
              actorId,
              organizationId,
              entityType: "PRODUCT",
              entityId: c.productId,
              action: "PRODUCT_UPDATED",
              before: {
                priceMinor: c.antes?.toString() ?? null,
                ...(c.baseDespues !== null
                  ? { priceBaseMinor: c.baseAntes?.toString() ?? null }
                  : {}),
              },
              after: {
                priceMinor: c.despues.toString(),
                ...(c.baseDespues !== null
                  ? { priceBaseMinor: c.baseDespues.toString() }
                  : {}),
                ...aMano,
                origen: "PARA_REVISAR",
              },
            },
          });
        }
        const listas = otrasListas
          ? await moverOtrasListas(tx, {
              organizationId,
              actorId,
              cambios: cambios.filter(
                (c) => c.antes !== null && c.antes !== c.despues,
              ) as { productId: string; antes: bigint; despues: bigint }[],
            })
          : [];
        const ahora = new Date();
        for (const accion of ACCIONES_REVISION) {
          const deEsta = input.items
            .filter((i) => i.accion === accion)
            .map((i) => i.id);
          if (deEsta.length)
            await tx.precioParaRevisar.updateMany({
              where: { id: { in: deEsta }, resueltoAt: null },
              data: {
                resolucion: RESOLUCION[accion],
                resueltoAt: ahora,
                resueltoPorId: actorId,
              },
            });
        }
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "PRECIO_PARA_REVISAR",
            action: "PRECIOS_REVISADOS",
            after: {
              requestId: input.requestId,
              actorId,
              digest,
              otrasListas,
              items: input.items.map((i) => ({ ...i })),
              resumen: listas,
            },
          },
        });
        return {
          ok: true,
          repetido: false,
          revisados: input.items.length,
          listas,
        };
      },
      { timeout: 60000 },
    );
  }
}

export type ResumenLista = { nombre: string; productos: number };

/**
 * Mueve en la misma proporción que el Precio general las otras listas
 * activas que tienen el producto cargado, con el mismo candado que el
 * guardado de cada lista y un PRICE_LIST_UPDATED por lista.
 */
async function moverOtrasListas(
  tx: Prisma.TransactionClient,
  datos: {
    organizationId: string;
    actorId: string;
    cambios: { productId: string; antes: bigint; despues: bigint }[];
  },
): Promise<ResumenLista[]> {
  if (!datos.cambios.length) return [];
  const porProducto = new Map(datos.cambios.map((c) => [c.productId, c]));
  const precios = await tx.productPrice.findMany({
    where: {
      productId: { in: [...porProducto.keys()] },
      priceList: {
        organizationId: datos.organizationId,
        active: true,
        NOT: { name: PRECIO_GENERAL },
      },
    },
    select: {
      priceListId: true,
      productId: true,
      amountMinor: true,
      priceList: { select: { name: true } },
    },
  });
  const listas = [...new Set(precios.map((p) => p.priceListId))].sort();
  const resumen: ResumenLista[] = [];
  for (const listaId of listas) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${datos.organizationId + ":price-list:" + listaId}, 0))`;
    const deEsta = precios.filter((p) => p.priceListId === listaId);
    const cambiados = deEsta
      .map((p) => {
        const c = porProducto.get(p.productId)!;
        return {
          productId: p.productId,
          antes: p.amountMinor,
          despues: proporcional(p.amountMinor, c.antes, c.despues),
        };
      })
      .filter((c) => c.antes !== c.despues);
    if (!cambiados.length) continue;
    for (const c of cambiados)
      await tx.productPrice.update({
        where: {
          productId_priceListId: {
            productId: c.productId,
            priceListId: listaId,
          },
        },
        data: { amountMinor: c.despues },
      });
    await tx.priceList.update({
      where: { id: listaId },
      data: { updatedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        actorId: datos.actorId,
        organizationId: datos.organizationId,
        entityType: "PRICE_LIST",
        entityId: listaId,
        action: "PRICE_LIST_UPDATED",
        after: {
          actorId: datos.actorId,
          origen: "PARA_REVISAR",
          changes: cambiados.map((c) => ({
            productId: c.productId,
            expectedMinor: c.antes.toString(),
            amountMinor: c.despues.toString(),
          })),
        },
      },
    });
    resumen.push({
      nombre: deEsta[0]!.priceList.name,
      productos: cambiados.length,
    });
  }
  return resumen.sort((a, b) => a.nombre.localeCompare(b.nombre));
}
