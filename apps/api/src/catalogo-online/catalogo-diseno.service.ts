import { randomBytes, randomUUID } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  LIMITES_DISENO,
  type BaseDisenoCatalogo,
  type DisenoCatalogo,
  type DisenoGuardado,
} from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { exigirGrupos } from "../parties/grupos-clientes";
import {
  disenoInicial,
  hashDeVistaPrevia,
  imagenDeDiseno,
  imagenesDelDiseno,
  leerDiseno,
  normalizarDiseno,
} from "./catalogo-diseno";
import { CatalogoOnlineService } from "./catalogo-online.service";

/** Nombre de un diseño guardado: sin espacios de más, obligatorio, hasta 60. */
export function nombreDeGuardado(valor: string): string {
  const limpio = valor.replace(/\s+/g, " ").trim();
  if (!limpio) throw new BadRequestException("Poné un nombre al diseño.");
  if (limpio.length > LIMITES_DISENO.nombreGuardado)
    throw new BadRequestException(
      `El nombre va hasta ${LIMITES_DISENO.nombreGuardado} letras.`,
    );
  return limpio;
}

const PERMISO = ["CATALOGO_ONLINE_MANAGE"] as const;

/** Cuánto vale el código de la vista previa del borrador. */
const VIGENCIA_VISTA_PREVIA_MS = 2 * 60 * 60 * 1000;
/** Una imagen subida y sin usar se borra después de este tiempo. */
const GRACIA_IMAGEN_MS = 24 * 60 * 60 * 1000;

/**
 * Diseño propio del catálogo online desde la gestión (SISTEMA-139, "Opciones
 * avanzadas"): el borrador se guarda solo mientras se edita; publicarlo lo
 * pone en el catálogo y "volver al de siempre" lo apaga sin borrarlo. Lo
 * maneja quien configura el catálogo (ORGANIZATION_MANAGE).
 */
@Injectable()
export class CatalogoDisenoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoOnlineService,
  ) {}

  async obtener(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const fila = await this.prisma.catalogDesign.findUnique({
      where: { organizationId },
    });
    if (!fila)
      return {
        borrador: disenoInicial(randomUUID),
        activo: false,
        publicado: false,
        publicadoEn: null,
        // Sin fila todavía: el primer guardado la crea.
        version: null,
        cambiosSinPublicar: false,
        basePredeterminada: "SIEMPRE" as BaseDisenoCatalogo,
      };
    const borrador = leerDiseno(fila.draft, randomUUID);
    return {
      borrador,
      activo: fila.active,
      publicado: fila.published !== null,
      publicadoEn: fila.publishedAt?.toISOString() ?? null,
      version: fila.updatedAt.toISOString(),
      cambiosSinPublicar:
        JSON.stringify(fila.draft) !== JSON.stringify(fila.published),
      basePredeterminada: fila.defaultBase as BaseDisenoCatalogo,
    };
  }

  /**
   * Elige el diseño al que lleva "Volver al de siempre" (SISTEMA-140). No
   * cambia el borrador ni lo publicado ni la versión del borrador: es una
   * preferencia aparte. Sin diseño todavía, crea la fila con el inicial.
   */
  async elegirBasePredeterminada(
    actorId: string,
    organizationId: string,
    base: BaseDisenoCatalogo,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
        select: { id: true, defaultBase: true, updatedAt: true },
      });
      if (fila?.defaultBase === base)
        return {
          basePredeterminada: base,
          version: fila.updatedAt.toISOString(),
        };
      // `updatedAt` se deja igual: el borrador abierto en el editor sigue
      // valiendo (si no, el próximo guardado daría "otra persona lo cambió").
      const guardado = fila
        ? await tx.catalogDesign.update({
            where: { organizationId },
            data: { defaultBase: base, updatedAt: fila.updatedAt },
            select: { id: true, updatedAt: true },
          })
        : await tx.catalogDesign.create({
            data: {
              organizationId,
              defaultBase: base,
              draft: disenoInicial(
                randomUUID,
              ) as unknown as Prisma.InputJsonValue,
            },
            select: { id: true, updatedAt: true },
          });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogDesign",
          entityId: guardado.id,
          action: "CATALOG_DESIGN_DEFAULT_BASE_CHANGED",
          before: { defaultBase: fila?.defaultBase ?? "SIEMPRE" },
          after: { defaultBase: base },
        },
      });
      return {
        basePredeterminada: base,
        version: guardado.updatedAt.toISOString(),
      };
    });
  }

  /** Guarda el borrador. `version` es la que se leyó: si cambió, 409. */
  async guardar(
    actorId: string,
    organizationId: string,
    datos: { diseno: unknown; version: string | null },
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const diseno = normalizarDiseno(datos.diseno);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      await this.validarReferencias(tx, organizationId, diseno);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
        select: { updatedAt: true },
      });
      this.exigirVersion(fila?.updatedAt ?? null, datos.version);
      const draft = diseno as unknown as Prisma.InputJsonValue;
      const guardado = fila
        ? await tx.catalogDesign.update({
            where: { organizationId },
            data: { draft },
            select: { updatedAt: true },
          })
        : await tx.catalogDesign.create({
            data: { organizationId, draft },
            select: { updatedAt: true },
          });
      return { version: guardado.updatedAt.toISOString() };
    });
  }

  /** Pone el borrador en el catálogo. */
  async publicar(actorId: string, organizationId: string, version: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
      });
      if (!fila)
        throw new NotFoundException("Todavía no armaste ningún diseño.");
      this.exigirVersion(fila.updatedAt, version);
      // Lo guardado se vuelve a revisar: una imagen o un grupo pudieron irse.
      const diseno = normalizarDiseno(fila.draft);
      await this.validarReferencias(tx, organizationId, diseno);
      const ahora = new Date();
      const publicado = await tx.catalogDesign.update({
        where: { organizationId },
        data: {
          published: diseno as unknown as Prisma.InputJsonValue,
          active: true,
          publishedAt: ahora,
        },
        select: { updatedAt: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogDesign",
          entityId: fila.id,
          action: "CATALOG_DESIGN_PUBLISHED",
          before: {
            active: fila.active,
            publishedAt: fila.publishedAt?.toISOString() ?? null,
            secciones: this.resumen(fila.published),
          },
          after: {
            active: true,
            publishedAt: ahora.toISOString(),
            secciones: diseno.secciones.map((s) => s.tipo),
          },
        },
      });
      // Lo publicado y el borrador son lo mismo ahora.
      await this.borrarImagenesSinUso(tx, organizationId, [diseno]);
      return {
        version: publicado.updatedAt.toISOString(),
        publicadoEn: ahora.toISOString(),
      };
    });
  }

  /** Vuelve al catálogo de siempre. El diseño queda guardado. */
  async desactivar(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
        select: { id: true, active: true },
      });
      if (!fila?.active) return { activo: false };
      const cambiado = await tx.catalogDesign.update({
        where: { organizationId },
        data: { active: false },
        select: { updatedAt: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogDesign",
          entityId: fila.id,
          action: "CATALOG_DESIGN_DEACTIVATED",
          before: { active: true },
          after: { active: false },
        },
      });
      return { activo: false, version: cambiado.updatedAt.toISOString() };
    });
  }

  /** Sube una imagen para usar en el diseño. Devuelve su id. */
  async subirImagen(actorId: string, organizationId: string, dataUrl: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const { contenido, mimeType } = imagenDeDiseno(dataUrl);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
        select: { draft: true, published: true },
      });
      // Antes de contar, las que quedaron sin usar.
      await this.borrarImagenesSinUso(
        tx,
        organizationId,
        [fila?.draft, fila?.published].map((d) => leerDiseno(d, randomUUID)),
      );
      const cuantas = await tx.catalogDesignImage.count({
        where: { organizationId },
      });
      if (cuantas >= LIMITES_DISENO.imagenes)
        throw new BadRequestException(
          `El diseño puede tener hasta ${LIMITES_DISENO.imagenes} imágenes. Sacá alguna que no uses.`,
        );
      const imagen = await tx.catalogDesignImage.create({
        data: {
          organizationId,
          content: new Uint8Array(contenido),
          mimeType,
        },
        select: { id: true },
      });
      return { id: imagen.id };
    });
  }

  /**
   * Código para ver el borrador en el catálogo desde la gestión (la vista
   * previa del editor). Vale dos horas; uno nuevo reemplaza al anterior.
   */
  async vistaPrevia(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const codigo = randomBytes(24).toString("base64url");
    const vence = new Date(Date.now() + VIGENCIA_VISTA_PREVIA_MS);
    await this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
        select: { id: true },
      });
      const datos = {
        previewTokenHash: hashDeVistaPrevia(codigo),
        previewExpiresAt: vence,
      };
      // Sin tocar `updatedAt`: es la versión del borrador y el editor la
      // usa para saber si otra persona lo cambió (SISTEMA-139). Con
      // `update` de Prisma cambiaba y el primer guardado daba 409.
      if (fila)
        await tx.$executeRaw`
          UPDATE "CatalogDesign"
          SET "previewTokenHash" = ${datos.previewTokenHash},
              "previewExpiresAt" = ${datos.previewExpiresAt}
          WHERE "organizationId" = ${organizationId}::uuid`;
      else
        await tx.catalogDesign.create({
          data: {
            organizationId,
            draft: disenoInicial(
              randomUUID,
            ) as unknown as Prisma.InputJsonValue,
            ...datos,
          },
        });
    });
    return { codigo, vence: vence.toISOString() };
  }

  // --- Mis diseños ----------------------------------------------------------

  /** Los diseños guardados, del más nuevo al más viejo. */
  async guardados(
    actorId: string,
    organizationId: string,
  ): Promise<DisenoGuardado[]> {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const filas = await this.prisma.catalogSavedDesign.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
    });
    return filas.map((f) => this.guardadoDe(f));
  }

  /**
   * Guarda una copia del borrador con un nombre (hasta 5). Se copia lo que
   * está guardado: el editor guarda lo último antes de pedirlo.
   */
  async guardarComo(actorId: string, organizationId: string, nombre: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const limpio = nombreDeGuardado(nombre);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const cuantos = await tx.catalogSavedDesign.count({
        where: { organizationId },
      });
      if (cuantos >= LIMITES_DISENO.guardados)
        throw new BadRequestException(
          `Podés guardar hasta ${LIMITES_DISENO.guardados} diseños. Borrá o reemplazá alguno.`,
        );
      await this.exigirNombreLibre(tx, organizationId, limpio);
      const fila = await tx.catalogSavedDesign.create({
        data: {
          organizationId,
          name: limpio,
          document: (await this.borradorActual(
            tx,
            organizationId,
          )) as unknown as Prisma.InputJsonValue,
          createdById: actorId,
        },
      });
      return this.guardadoDe(fila);
    });
  }

  /**
   * Cambia el nombre y, con `reemplazar`, pone en el guardado lo que hay
   * ahora en el borrador.
   */
  async cambiarGuardado(
    actorId: string,
    organizationId: string,
    id: string,
    datos: { nombre?: string; reemplazar?: boolean },
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      await this.guardadoDeLaFarmacia(tx, organizationId, id);
      const nombre =
        datos.nombre === undefined ? undefined : nombreDeGuardado(datos.nombre);
      if (nombre !== undefined)
        await this.exigirNombreLibre(tx, organizationId, nombre, id);
      const fila = await tx.catalogSavedDesign.update({
        where: { id },
        data: {
          ...(nombre !== undefined ? { name: nombre } : {}),
          ...(datos.reemplazar
            ? {
                document: (await this.borradorActual(
                  tx,
                  organizationId,
                )) as unknown as Prisma.InputJsonValue,
              }
            : {}),
        },
      });
      return this.guardadoDe(fila);
    });
  }

  /**
   * Pone un diseño guardado en el borrador (no lo publica). `version` es la
   * del borrador que se leyó: si otra persona lo cambió, 409.
   */
  async usarGuardado(
    actorId: string,
    organizationId: string,
    id: string,
    version: string | null,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      const guardado = await this.guardadoDeLaFarmacia(tx, organizationId, id);
      // Se valida otra vez: un grupo de clientes pudo haberse borrado.
      const diseno = normalizarDiseno(guardado.document);
      await this.validarReferencias(tx, organizationId, diseno);
      const fila = await tx.catalogDesign.findUnique({
        where: { organizationId },
        select: { updatedAt: true },
      });
      this.exigirVersion(fila?.updatedAt ?? null, version);
      const draft = diseno as unknown as Prisma.InputJsonValue;
      const cambiado = fila
        ? await tx.catalogDesign.update({
            where: { organizationId },
            data: { draft },
            select: { updatedAt: true },
          })
        : await tx.catalogDesign.create({
            data: { organizationId, draft },
            select: { updatedAt: true },
          });
      return { borrador: diseno, version: cambiado.updatedAt.toISOString() };
    });
  }

  /** Borra un diseño guardado (no toca el borrador ni lo publicado). */
  async borrarGuardado(actorId: string, organizationId: string, id: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    await this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId);
      await this.guardadoDeLaFarmacia(tx, organizationId, id);
      await tx.catalogSavedDesign.delete({ where: { id } });
    });
    return { borrado: true };
  }

  private async borradorActual(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<DisenoCatalogo> {
    const fila = await tx.catalogDesign.findUnique({
      where: { organizationId },
      select: { draft: true },
    });
    return fila
      ? leerDiseno(fila.draft, randomUUID)
      : disenoInicial(randomUUID);
  }

  private async guardadoDeLaFarmacia(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const fila = await tx.catalogSavedDesign.findFirst({
      where: { id, organizationId },
    });
    if (!fila) throw new NotFoundException("Ese diseño guardado ya no está.");
    return fila;
  }

  private async exigirNombreLibre(
    tx: Prisma.TransactionClient,
    organizationId: string,
    nombre: string,
    salvo?: string,
  ) {
    const otro = await tx.catalogSavedDesign.findFirst({
      where: {
        organizationId,
        name: { equals: nombre, mode: "insensitive" },
        ...(salvo ? { id: { not: salvo } } : {}),
      },
      select: { id: true },
    });
    if (otro)
      throw new BadRequestException(
        `Ya tenés un diseño guardado como “${nombre}”. Elegí otro nombre.`,
      );
  }

  private guardadoDe(fila: {
    id: string;
    name: string;
    document: Prisma.JsonValue;
    createdAt: Date;
    updatedAt: Date;
  }): DisenoGuardado {
    return {
      id: fila.id,
      nombre: fila.name,
      secciones: leerDiseno(fila.document, randomUUID).secciones.length,
      creadoEn: fila.createdAt.toISOString(),
      actualizadoEn: fila.updatedAt.toISOString(),
    };
  }

  private exigirVersion(actual: Date | null, esperada: string | null) {
    const igual =
      actual === null ? esperada === null : actual.toISOString() === esperada;
    if (!igual)
      throw new ConflictException(
        "Otra persona cambió el diseño mientras lo editabas. Recargá para ver la última versión.",
      );
  }

  /** Las imágenes y los grupos que usa el diseño tienen que ser de la farmacia. */
  private async validarReferencias(
    tx: Prisma.TransactionClient,
    organizationId: string,
    diseno: DisenoCatalogo,
  ) {
    const imagenes = imagenesDelDiseno(diseno);
    if (imagenes.length) {
      const existen = await tx.catalogDesignImage.count({
        where: { organizationId, id: { in: imagenes } },
      });
      if (existen !== imagenes.length)
        throw new BadRequestException(
          "Una de las imágenes ya no está: volvé a subirla.",
        );
    }
    const grupos = [...new Set(diseno.secciones.flatMap((s) => s.grupos))];
    await exigirGrupos(tx, organizationId, grupos);
  }

  /**
   * Borra las imágenes que no usa el borrador ni lo publicado, subidas hace
   * más de un día (las recientes pueden estar por usarse en el editor).
   */
  private async borrarImagenesSinUso(
    tx: Prisma.TransactionClient,
    organizationId: string,
    disenos: DisenoCatalogo[],
  ) {
    // Las de los diseños guardados también están en uso.
    const guardados = await tx.catalogSavedDesign.findMany({
      where: { organizationId },
      select: { document: true },
    });
    const todos = [
      ...disenos,
      ...guardados.map((g) => leerDiseno(g.document, randomUUID)),
    ];
    const usadas = [...new Set(todos.flatMap(imagenesDelDiseno))];
    await tx.catalogDesignImage.deleteMany({
      where: {
        organizationId,
        createdAt: { lt: new Date(Date.now() - GRACIA_IMAGEN_MS) },
        ...(usadas.length ? { id: { notIn: usadas } } : {}),
      },
    });
  }

  private resumen(publicado: Prisma.JsonValue | null) {
    if (!publicado) return null;
    return leerDiseno(publicado, randomUUID).secciones.map((s) => s.tipo);
  }

  private async bloquear(tx: Prisma.TransactionClient, organizationId: string) {
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organizationId}::uuid FOR UPDATE`;
  }
}
