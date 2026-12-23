import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import {
  cargarReglas,
  problemaDeTramos,
  type AlcanceRedondeo,
  type RedondeoConPvp,
  type TramoRedondeo,
} from "./reglas-redondeo";

export const REGLAS_MAXIMAS = 50;
export const DESTINOS_MAXIMOS = 2000;

export type DatosDeRegla = {
  nombre: string;
  activa: boolean;
  alcance: AlcanceRedondeo;
  redondea: boolean;
  tramos: TramoRedondeo[];
  conPvp: RedondeoConPvp;
  todasLasListas: boolean;
  /** Ids de las categorías, los laboratorios o los productos del alcance. */
  destinos: string[];
};

const CAMPO_DEL_ALCANCE = {
  CATEGORIAS: "categoryId",
  LABORATORIOS: "laboratoryId",
  PRODUCTOS: "productId",
} as const;

const INCLUIR = {
  destinos: {
    select: {
      category: { select: { id: true, name: true } },
      laboratory: { select: { id: true, name: true } },
      product: { select: { id: true, name: true, presentation: true } },
    },
  },
} satisfies Prisma.ReglaRedondeoInclude;

/** Reglas de redondeo de la empresa (SISTEMA-184). La cuenta: `reglas-redondeo.ts`. */
@Injectable()
export class ReglasRedondeoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly audit: AuditService,
  ) {}

  async listar(actorId: string, organizationId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_READ",
    );
    const reglas = await this.prisma.reglaRedondeo.findMany({
      where: { organizationId },
      include: INCLUIR,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return reglas.map(paraLaWeb);
  }

  /** Alta (sin `id`) o edición de una regla. No cambia ningún precio. */
  async guardar(
    actorId: string,
    organizationId: string,
    datos: DatosDeRegla,
    id?: string,
  ) {
    await this.permisoDePrecios(actorId, organizationId);
    const regla = validarRegla(datos);
    return this.prisma.$transaction(async (tx) => {
      // De a una edición por empresa: así los cruces se avisan con el nombre
      // de la otra regla y no con un choque de la base.
      await this.tomar(tx, organizationId);
      const antes = id
        ? await tx.reglaRedondeo.findFirst({
            where: { id, organizationId },
            include: INCLUIR,
          })
        : null;
      if (id && !antes)
        throw new NotFoundException("La regla de redondeo ya no existe.");
      if (
        !id &&
        (await tx.reglaRedondeo.count({ where: { organizationId } })) >=
          REGLAS_MAXIMAS
      )
        throw new BadRequestException(
          `Se pueden tener hasta ${REGLAS_MAXIMAS} reglas de redondeo.`,
        );
      await this.sinCruces(tx, organizationId, regla, id);
      const { destinos, ...campos } = regla;
      const guardada = id
        ? await tx.reglaRedondeo.update({ where: { id }, data: campos })
        : await tx.reglaRedondeo.create({
            data: { ...campos, organizationId },
          });
      await tx.reglaRedondeoDestino.deleteMany({
        where: { reglaId: guardada.id },
      });
      if (regla.alcance !== "TODO") {
        const campo = CAMPO_DEL_ALCANCE[regla.alcance];
        await tx.reglaRedondeoDestino.createMany({
          data: destinos.map((destino) => ({
            organizationId,
            reglaId: guardada.id,
            [campo]: destino,
          })),
        });
      }
      const despues = paraLaWeb(
        await tx.reglaRedondeo.findUniqueOrThrow({
          where: { id: guardada.id },
          include: INCLUIR,
        }),
      );
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "REGLA_REDONDEO",
        entityId: guardada.id,
        action: id ? "REGLA_REDONDEO_UPDATED" : "REGLA_REDONDEO_CREATED",
        ...(antes ? { before: paraLaWeb(antes) } : {}),
        after: despues,
      });
      return despues;
    });
  }

  /** Borra la regla: Ventas vuelve al precio exacto. */
  async borrar(actorId: string, organizationId: string, id: string) {
    await this.permisoDePrecios(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      await this.tomar(tx, organizationId);
      const antes = await tx.reglaRedondeo.findFirst({
        where: { id, organizationId },
        include: INCLUIR,
      });
      if (!antes)
        throw new NotFoundException("La regla de redondeo ya no existe.");
      await tx.reglaRedondeo.delete({ where: { id } });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "REGLA_REDONDEO",
        entityId: id,
        action: "REGLA_REDONDEO_DELETED",
        before: paraLaWeb(antes),
      });
      return { ok: true };
    });
  }

  /** Las reglas activas, con las subcategorías resueltas, para Ventas. */
  async paraVentas(actorId: string, organizationId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_READ",
    );
    return cargarReglas(this.prisma, organizationId);
  }

  private permisoDePrecios(actorId: string, organizationId: string) {
    return this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
  }

  private async tomar(tx: Prisma.TransactionClient, organizationId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId + ":reglas-redondeo"}, 0))`;
  }

  /** Los destinos son de la empresa y no están en otra regla. */
  private async sinCruces(
    tx: Prisma.TransactionClient,
    organizationId: string,
    regla: DatosDeRegla,
    id?: string,
  ) {
    const deOtra = id ? { id: { not: id } } : {};
    if (regla.alcance === "TODO") {
      const otra = await tx.reglaRedondeo.findFirst({
        where: { organizationId, alcance: "TODO", ...deOtra },
        select: { nombre: true },
      });
      if (otra)
        throw new ConflictException(
          `Ya hay una regla para todo el catálogo: «${otra.nombre}». Editá esa.`,
        );
      return;
    }
    const where = { organizationId, id: { in: regla.destinos } };
    const existentes =
      regla.alcance === "CATEGORIAS"
        ? await tx.category.count({ where })
        : regla.alcance === "LABORATORIOS"
          ? await tx.laboratory.count({ where })
          : await tx.product.count({ where });
    if (existentes !== regla.destinos.length)
      throw new BadRequestException(
        "Algún producto, laboratorio o categoría ya no existe. Actualizá y volvé a intentarlo.",
      );
    const cruce = await tx.reglaRedondeoDestino.findFirst({
      where: {
        organizationId,
        [CAMPO_DEL_ALCANCE[regla.alcance]]: { in: regla.destinos },
        ...(id ? { reglaId: { not: id } } : {}),
      },
      select: {
        regla: { select: { nombre: true } },
        category: { select: { name: true } },
        laboratory: { select: { name: true } },
        product: { select: { name: true } },
      },
    });
    if (cruce)
      throw new ConflictException(
        `${(cruce.category ?? cruce.laboratory ?? cruce.product)?.name} ya está en la regla «${cruce.regla.nombre}». Sacalo de ahí primero.`,
      );
  }
}

/** Limpia y valida lo que manda la pantalla. */
export function validarRegla(datos: DatosDeRegla): DatosDeRegla {
  const nombre = datos.nombre.trim().replace(/\s+/g, " ");
  if (nombre.length < 2)
    throw new BadRequestException("Poné un nombre a la regla.");
  const destinos = datos.alcance === "TODO" ? [] : [...new Set(datos.destinos)];
  if (datos.alcance !== "TODO" && !destinos.length)
    throw new BadRequestException("Elegí a qué se aplica la regla.");
  if (destinos.length > DESTINOS_MAXIMOS)
    throw new BadRequestException(
      `Una regla admite hasta ${DESTINOS_MAXIMOS.toLocaleString("es-AR")} elegidos. Usá una categoría.`,
    );
  if (!datos.redondea) {
    if (datos.alcance === "TODO")
      throw new BadRequestException(
        "Una excepción es para algunas categorías, laboratorios o productos.",
      );
    return { ...datos, nombre, destinos, tramos: [] };
  }
  const problema = problemaDeTramos(datos.tramos);
  if (problema) throw new BadRequestException(problema);
  return {
    ...datos,
    nombre,
    destinos,
    // Sólo lo que se usa, sin nada más que venga en el pedido.
    tramos: datos.tramos.map(({ hasta, paso, modo, terminacion }) => ({
      hasta,
      paso,
      modo,
      terminacion,
    })),
  };
}

function paraLaWeb(
  regla: Prisma.ReglaRedondeoGetPayload<{ include: typeof INCLUIR }>,
) {
  return {
    id: regla.id,
    nombre: regla.nombre,
    activa: regla.activa,
    alcance: regla.alcance,
    redondea: regla.redondea,
    tramos: regla.tramos as TramoRedondeo[],
    conPvp: regla.conPvp,
    todasLasListas: regla.todasLasListas,
    updatedAt: regla.updatedAt.toISOString(),
    destinos: regla.destinos
      .map((d) => {
        const destino = (d.category ?? d.laboratory ?? d.product)!;
        return {
          id: destino.id,
          nombre: destino.name,
          detalle: d.product?.presentation ?? null,
        };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  };
}
