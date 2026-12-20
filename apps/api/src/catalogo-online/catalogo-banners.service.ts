import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import {
  decodificarBanner,
  decodificarBannerCelular,
  encuadreCelular,
  idsDelBanner,
  MAX_BANNERS,
  normalizarDestino,
  ordenValido,
  tituloBanner,
  versionBanner,
  type Destino,
} from "./catalogo-banners";
import { CatalogoOnlineService } from "./catalogo-online.service";
import { exigirGrupos, gruposElegidos } from "../parties/grupos-clientes";
import { conSubcategorias } from "./catalogo-ocultos";
import { productosVisibles } from "./catalogo-publico.service";

export type BannerNuevo = {
  image: string;
  /** Imagen para celular (SISTEMA-140), opcional. */
  mobileImage?: string | null;
  /** Sin imagen para celular, qué parte se ve (SISTEMA-140). */
  mobileFit?: string;
  title: string;
  linkType?: string | null;
  linkValue?: string | null;
  /** Uno o varios ids del destino (SISTEMA-125). */
  linkValues?: string[] | null;
  /** Grupos de clientes que lo ven (SISTEMA-127); vacío o sin el campo, todos. */
  customerGroupIds?: string[];
};

export type CambioBanner = {
  title: string;
  linkType?: string | null;
  linkValue?: string | null;
  linkValues?: string[] | null;
  /** Grupos de clientes (SISTEMA-127). Sin el campo, no cambian. */
  customerGroupIds?: string[];
  /** Sólo si se reemplaza la imagen. */
  image?: string;
  /**
   * Imagen para celular (SISTEMA-140): sin el campo no cambia; null la
   * quita (el celular vuelve a usar la apaisada).
   */
  mobileImage?: string | null;
  /** Sin el campo, no cambia. */
  mobileFit?: string;
  /** Para no pisar un cambio de otra persona. */
  expectedUpdatedAt: string;
};

const sinImagen = {
  id: true,
  position: true,
  title: true,
  linkType: true,
  linkValue: true,
  linkValues: true,
  customerGroupIds: true,
  hasMobileImage: true,
  mobileFit: true,
  updatedAt: true,
} as const;

type FilaBanner = Prisma.CatalogBannerGetPayload<{ select: typeof sinImagen }>;

const PERMISO = ["CATALOGO_ONLINE_MANAGE"] as const;

/**
 * Banners del catálogo online desde la gestión (SISTEMA-124). Los maneja quien
 * configura el catálogo (ORGANIZATION_MANAGE). Ver docs/CATALOGO_ONLINE.md.
 */
@Injectable()
export class CatalogoBannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoOnlineService,
  ) {}

  async listar(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const banners = await this.prisma.catalogBanner.findMany({
      where: { organizationId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { ...sinImagen, content: true, mobileContent: true },
    });
    const dataUrl = (bytes: Uint8Array) =>
      `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
    return banners.map(({ content, mobileContent, ...banner }) => ({
      ...this.serializar(banner),
      image: dataUrl(content),
      mobileImage: mobileContent ? dataUrl(mobileContent) : null,
    }));
  }

  async crear(actorId: string, organizationId: string, datos: BannerNuevo) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const contenido = decodificarBanner(datos.image);
    const celular = datos.mobileImage
      ? decodificarBannerCelular(datos.mobileImage)
      : null;
    const encuadre =
      datos.mobileFit !== undefined
        ? encuadreCelular(datos.mobileFit)
        : undefined;
    const title = tituloBanner(datos.title);
    const destino = normalizarDestino(
      datos.linkType,
      datos.linkValue,
      datos.linkValues,
    );
    const grupos = gruposElegidos(datos.customerGroupIds);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      await this.validarDestino(tx, organizationId, destino);
      await exigirGrupos(tx, organizationId, grupos);
      const actuales = await tx.catalogBanner.count({
        where: { organizationId },
      });
      if (actuales >= MAX_BANNERS)
        throw new BadRequestException(
          `Podés tener hasta ${MAX_BANNERS} banners. Borrá alguno para sumar otro.`,
        );
      const ultimo = await tx.catalogBanner.aggregate({
        where: { organizationId },
        _max: { position: true },
      });
      const banner = await tx.catalogBanner.create({
        data: {
          organizationId,
          position: (ultimo._max.position ?? -1) + 1,
          content: new Uint8Array(contenido),
          mobileContent: celular ? new Uint8Array(celular) : null,
          hasMobileImage: Boolean(celular),
          ...(encuadre ? { mobileFit: encuadre } : {}),
          title,
          linkType: destino?.tipo ?? null,
          linkValue: destino?.valor ?? null,
          linkValues: destino?.valores ?? [],
          customerGroupIds: grupos,
        },
        select: sinImagen,
      });
      await this.auditar(tx, organizationId, actorId, banner.id, {
        action: "CATALOG_BANNER_CREATED",
        after: this.serializar(banner),
      });
      return this.serializar(banner);
    });
  }

  async cambiar(
    actorId: string,
    organizationId: string,
    bannerId: string,
    datos: CambioBanner,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const contenido =
      datos.image !== undefined ? decodificarBanner(datos.image) : undefined;
    // undefined: no cambia; null: se quita; texto: se reemplaza.
    const celular =
      datos.mobileImage === undefined
        ? undefined
        : datos.mobileImage === null
          ? null
          : decodificarBannerCelular(datos.mobileImage);
    const encuadre =
      datos.mobileFit !== undefined
        ? encuadreCelular(datos.mobileFit)
        : undefined;
    const title = tituloBanner(datos.title);
    const destino = normalizarDestino(
      datos.linkType,
      datos.linkValue,
      datos.linkValues,
    );
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const antes = await this.buscar(tx, organizationId, bannerId);
      if (antes.updatedAt.toISOString() !== datos.expectedUpdatedAt)
        throw new ConflictException(
          "Alguien cambió este banner. Actualizá y volvé a intentarlo.",
        );
      await this.validarDestino(tx, organizationId, destino);
      const grupos =
        datos.customerGroupIds !== undefined
          ? gruposElegidos(datos.customerGroupIds)
          : undefined;
      if (grupos) await exigirGrupos(tx, organizationId, grupos);
      const banner = await tx.catalogBanner.update({
        where: { id: bannerId },
        data: {
          title,
          linkType: destino?.tipo ?? null,
          linkValue: destino?.valor ?? null,
          linkValues: destino?.valores ?? [],
          ...(grupos ? { customerGroupIds: grupos } : {}),
          ...(contenido ? { content: new Uint8Array(contenido) } : {}),
          ...(celular !== undefined
            ? {
                mobileContent: celular ? new Uint8Array(celular) : null,
                hasMobileImage: Boolean(celular),
              }
            : {}),
          ...(encuadre ? { mobileFit: encuadre } : {}),
        },
        select: sinImagen,
      });
      await this.auditar(tx, organizationId, actorId, bannerId, {
        action: "CATALOG_BANNER_UPDATED",
        before: this.serializar(antes),
        // La imagen no va a la auditoría: sólo si cambió.
        after: {
          ...this.serializar(banner),
          imageChanged: Boolean(contenido),
          mobileImageChanged: celular !== undefined,
        },
      });
      return this.serializar(banner);
    });
  }

  async borrar(actorId: string, organizationId: string, bannerId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    await this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const antes = await this.buscar(tx, organizationId, bannerId);
      await tx.catalogBanner.delete({ where: { id: bannerId } });
      // Los que siguen suben un lugar: el orden queda sin huecos.
      await tx.catalogBanner.updateMany({
        where: { organizationId, position: { gt: antes.position } },
        data: { position: { decrement: 1 } },
      });
      await this.auditar(tx, organizationId, actorId, bannerId, {
        action: "CATALOG_BANNER_DELETED",
        before: this.serializar(antes),
      });
    });
  }

  /**
   * Nuevo orden del carrusel. Cambia el `updatedAt` de todos: quien edite un
   * banner después tiene que partir de la versión nueva.
   */
  async ordenar(actorId: string, organizationId: string, ids: string[]) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const actuales = await tx.catalogBanner.findMany({
        where: { organizationId },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true },
      });
      const orden = ordenValido(
        actuales.map(({ id }) => id),
        ids,
      );
      for (const [position, id] of orden.entries())
        await tx.catalogBanner.update({ where: { id }, data: { position } });
      await this.auditar(tx, organizationId, actorId, organizationId, {
        action: "CATALOG_BANNERS_REORDERED",
        before: { order: actuales.map(({ id }) => id) },
        after: { order: orden },
      });
      const banners = await tx.catalogBanner.findMany({
        where: { organizationId },
        orderBy: { position: "asc" },
        select: sinImagen,
      });
      return banners.map((banner) => this.serializar(banner));
    });
  }

  /** Un cambio de banners a la vez por farmacia: el orden no se cruza. */
  private async bloquear(tx: Prisma.TransactionClient, organizationId: string) {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organizationId}::uuid FOR UPDATE`;
  }

  private async buscar(
    tx: Prisma.TransactionClient,
    organizationId: string,
    bannerId: string,
  ) {
    const banner = await tx.catalogBanner.findFirst({
      where: { id: bannerId, organizationId },
      select: sinImagen,
    });
    if (!banner) throw new NotFoundException("No encontramos ese banner.");
    return banner;
  }

  /**
   * El destino tiene que ser de la farmacia y poder verse en el catálogo.
   * Con varios (SISTEMA-125), todos.
   */
  private async validarDestino(
    tx: Prisma.TransactionClient,
    organizationId: string,
    destino: Destino,
  ) {
    // Búsqueda y apartado Ofertas no señalan nada que validar.
    if (
      !destino ||
      destino.tipo === "SEARCH" ||
      destino.tipo === "ALL_OFFERS" ||
      !destino.valores.length
    )
      return;
    const ids = destino.valores;
    const uno = ids.length === 1;
    if (destino.tipo === "OFFER") {
      const existen = await tx.offer.count({
        where: {
          id: { in: ids },
          organizationId,
          channel: { in: ["CATALOG", "BOTH"] },
          status: { in: ["DRAFT", "PUBLISHED", "PAUSED"] },
          OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
        },
      });
      if (existen !== ids.length)
        throw new BadRequestException(
          uno
            ? "Esa oferta no existe, ya terminó o no es del catálogo online."
            : "Alguna de las ofertas no existe, ya terminó o no es del catálogo online.",
        );
      return;
    }
    if (destino.tipo === "PRODUCT") {
      // Sólo productos que se publican: activos y vendibles en la sucursal
      // (desde SISTEMA-127, también los de venta bajo receta).
      const ajustes = await tx.catalogSettings.findUnique({
        where: { organizationId },
        select: {
          branchId: true,
          branchMode: true,
          showPrescription: true,
          hiddenProductIds: true,
          hiddenCategoryIds: true,
          hiddenLaboratoryIds: true,
          hideOpenedBoxUnits: true,
        },
      });
      const existen = ajustes
        ? await tx.product.count({
            where: {
              // Ni los que la farmacia sacó del catálogo (SISTEMA-163).
              ...productosVisibles({
                ...ajustes,
                organizationId,
                // Con varias sucursales, un producto de cualquiera (SISTEMA-173).
                sucursales:
                  ajustes.branchMode === "VARIAS"
                    ? (
                        await tx.catalogBranch.findMany({
                          where: { organizationId, enabled: true },
                          select: { branchId: true },
                        })
                      ).map((f) => f.branchId)
                    : undefined,
                hiddenCategoryIds: await conSubcategorias(
                  tx,
                  organizationId,
                  ajustes.hiddenCategoryIds,
                ),
              }),
              id: { in: ids },
            },
          })
        : 0;
      if (existen !== ids.length)
        throw new BadRequestException(
          uno
            ? "Ese producto no se muestra en el catálogo (está de baja o es bajo receta y no se publican)."
            : "Alguno de los productos no se muestra en el catálogo (está de baja o es bajo receta y no se publican).",
        );
      return;
    }
    const existen =
      destino.tipo === "LABORATORY"
        ? await tx.laboratory.count({
            where: { id: { in: ids }, organizationId, active: true },
          })
        : await tx.category.count({
            where: { id: { in: ids }, organizationId, active: true },
          });
    if (existen !== ids.length)
      throw new BadRequestException(
        destino.tipo === "LABORATORY"
          ? uno
            ? "Ese laboratorio no existe o está dado de baja."
            : "Alguno de los laboratorios no existe o está dado de baja."
          : uno
            ? "Esa categoría no existe o está dada de baja."
            : "Alguna de las categorías no existe o está dada de baja.",
      );
  }

  private auditar(
    tx: Prisma.TransactionClient,
    organizationId: string,
    actorId: string,
    entityId: string,
    datos: {
      action: string;
      before?: Prisma.InputJsonValue;
      after?: Prisma.InputJsonValue;
    },
  ) {
    return tx.auditLog.create({
      data: {
        organizationId,
        actorId,
        entityType: "CatalogBanner",
        entityId,
        ...datos,
      },
    });
  }

  private serializar(banner: FilaBanner) {
    return {
      id: banner.id,
      position: banner.position,
      title: banner.title,
      linkType: banner.linkType,
      linkValue: banner.linkValue,
      linkValues: idsDelBanner(banner),
      customerGroupIds: banner.customerGroupIds,
      hasMobileImage: banner.hasMobileImage,
      mobileFit: banner.mobileFit,
      version: versionBanner(banner.updatedAt),
      updatedAt: banner.updatedAt.toISOString(),
    };
  }
}
