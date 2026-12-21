import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  MINIMO_MAXIMO,
  MINIMO_PREDETERMINADO,
  minimosDeCategorias,
} from "./stock-minimo";

export type TipoDeMinimo = "PRODUCTO" | "LABORATORIO" | "CATEGORIA";
export const TIPOS_DE_MINIMO: readonly TipoDeMinimo[] = [
  "PRODUCTO",
  "LABORATORIO",
  "CATEGORIA",
];
/** Reglas por sucursal: alcanza de sobra y la pantalla las muestra todas. */
export const REGLAS_MAXIMAS = 5_000;

export type ReglaDeMinimo = {
  tipo: TipoDeMinimo;
  destinoId: string;
  minimo: number;
};

/**
 * Mínimos para volver a pedir de una sucursal (SISTEMA-178): el general y las
 * reglas por producto, laboratorio o categoría. Se guardan enteros (la
 * pantalla edita la lista completa); el cálculo de "stock bajo" está en
 * `stock-minimo.ts`.
 */
@Injectable()
export class StockMinimosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async leer(actorId: string, organizationId: string, branchId: string) {
    await this.permiso(actorId, organizationId, [
      "INVENTORY_READ",
      "CATALOG_READ",
    ]);
    return this.configuracion(organizationId, branchId);
  }

  async guardar(
    actorId: string,
    organizationId: string,
    branchId: string,
    datos: { general: number | null; reglas: readonly ReglaDeMinimo[] },
  ) {
    await this.permiso(actorId, organizationId, ["INVENTORY_MANAGE"]);
    const reglas = validarReglas(datos.general, datos.reglas);
    await this.destinosDeLaEmpresa(organizationId, reglas);
    const antes = await this.configuracion(organizationId, branchId);
    await this.prisma.$transaction(async (tx) => {
      // Una sola edición por sucursal a la vez.
      await tx.$queryRaw`SELECT id FROM "Branch" WHERE id = ${branchId}::uuid FOR UPDATE`;
      await tx.branch.update({
        where: { id: branchId },
        data: { stockMinimo: datos.general },
      });
      await tx.stockMinimo.deleteMany({ where: { branchId } });
      if (reglas.length)
        await tx.stockMinimo.createMany({
          data: reglas.map((regla) => ({
            organizationId,
            branchId,
            minimo: regla.minimo,
            productId: regla.tipo === "PRODUCTO" ? regla.destinoId : null,
            laboratoryId: regla.tipo === "LABORATORIO" ? regla.destinoId : null,
            categoryId: regla.tipo === "CATEGORIA" ? regla.destinoId : null,
          })),
        });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        branchId,
        actorId,
        entityType: "BRANCH",
        entityId: branchId,
        action: "STOCK_MINIMOS_UPDATED",
        before: {
          general: antes.general,
          reglas: antes.reglas.map(({ tipo, destinoId, minimo }) => ({
            tipo,
            destinoId,
            minimo,
          })),
        },
        after: { general: datos.general, reglas },
      });
    });
    return this.configuracion(organizationId, branchId);
  }

  private async configuracion(organizationId: string, branchId: string) {
    const sucursal = await this.prisma.branch.findFirst({
      where: { id: branchId, organizationId },
      select: { stockMinimo: true },
    });
    if (!sucursal)
      throw new NotFoundException("La sucursal no está disponible.");
    const filas = await this.prisma.stockMinimo.findMany({
      where: { organizationId, branchId },
      select: {
        id: true,
        minimo: true,
        updatedAt: true,
        product: { select: { id: true, name: true, presentation: true } },
        laboratory: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
      },
    });
    const reglas = filas
      .map((fila) => {
        const [tipo, destino] = fila.product
          ? (["PRODUCTO", fila.product] as const)
          : fila.laboratory
            ? (["LABORATORIO", fila.laboratory] as const)
            : (["CATEGORIA", fila.category!] as const);
        return {
          id: fila.id,
          tipo,
          destinoId: destino.id,
          nombre: destino.name,
          detalle:
            "presentation" in destino ? (destino.presentation ?? null) : null,
          minimo: fila.minimo,
          updatedAt: fila.updatedAt.toISOString(),
        };
      })
      .sort(
        (a, b) =>
          TIPOS_DE_MINIMO.indexOf(a.tipo) - TIPOS_DE_MINIMO.indexOf(b.tipo) ||
          a.nombre.localeCompare(b.nombre, "es"),
      );
    // Ya resueltas, así la web no recorre el árbol de categorías.
    const categorias = await this.prisma.$queryRaw<
      { id: string; minimo: number }[]
    >(minimosDeCategorias(branchId));
    return {
      general: sucursal.stockMinimo,
      predeterminado: MINIMO_PREDETERMINADO,
      reglas,
      categorias: Object.fromEntries(categorias.map((c) => [c.id, c.minimo])),
    };
  }

  /** Los destinos tienen que ser de la empresa (y los productos, no borrados). */
  private async destinosDeLaEmpresa(
    organizationId: string,
    reglas: readonly ReglaDeMinimo[],
  ) {
    const ids = (tipo: TipoDeMinimo) =>
      reglas.filter((r) => r.tipo === tipo).map((r) => r.destinoId);
    const [productos, laboratorios, categorias] = await Promise.all([
      this.prisma.product.count({
        where: { organizationId, id: { in: ids("PRODUCTO") } },
      }),
      this.prisma.laboratory.count({
        where: { organizationId, id: { in: ids("LABORATORIO") } },
      }),
      this.prisma.category.count({
        where: { organizationId, id: { in: ids("CATEGORIA") } },
      }),
    ]);
    if (
      productos !== ids("PRODUCTO").length ||
      laboratorios !== ids("LABORATORIO").length ||
      categorias !== ids("CATEGORIA").length
    )
      throw new BadRequestException(
        "Algún producto, laboratorio o categoría ya no existe. Actualizá y volvé a intentarlo.",
      );
  }

  private async permiso(
    actorId: string,
    organizationId: string,
    alguno: readonly string[],
  ) {
    const membresia = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      select: {
        active: true,
        roles: {
          select: {
            role: {
              select: {
                permissions: {
                  select: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });
    const codigos = new Set(
      membresia?.active
        ? membresia.roles.flatMap(({ role }) =>
            role.permissions.map(({ permission }) => permission.code),
          )
        : [],
    );
    if (!alguno.some((codigo) => codigos.has(codigo)))
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }
}

/** Mínimos enteros entre 0 y 100.000, y una regla por destino. */
export function validarReglas(
  general: number | null,
  reglas: readonly ReglaDeMinimo[],
): ReglaDeMinimo[] {
  const valido = (n: number) =>
    Number.isInteger(n) && n >= 0 && n <= MINIMO_MAXIMO;
  if (general !== null && !valido(general))
    throw new BadRequestException(
      `El mínimo general tiene que ser un número entero entre 0 y ${MINIMO_MAXIMO.toLocaleString("es-AR")}.`,
    );
  if (reglas.length > REGLAS_MAXIMAS)
    throw new BadRequestException(
      `Se pueden guardar hasta ${REGLAS_MAXIMAS.toLocaleString("es-AR")} mínimos por sucursal.`,
    );
  const vistos = new Set<string>();
  for (const regla of reglas) {
    if (!TIPOS_DE_MINIMO.includes(regla.tipo))
      throw new BadRequestException("Tipo de mínimo inválido.");
    if (!valido(regla.minimo))
      throw new BadRequestException(
        `Cada mínimo tiene que ser un número entero entre 0 y ${MINIMO_MAXIMO.toLocaleString("es-AR")}.`,
      );
    const clave = `${regla.tipo}:${regla.destinoId}`;
    if (vistos.has(clave))
      throw new BadRequestException(
        "Hay un producto, laboratorio o categoría repetido en la lista.",
      );
    vistos.add(clave);
  }
  return reglas.map(({ tipo, destinoId, minimo }) => ({
    tipo,
    destinoId,
    minimo,
  }));
}
