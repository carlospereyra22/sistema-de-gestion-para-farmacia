import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { LOTE_INTERNO } from "@gestion/contracts";

import { valeDesde } from "../inventory/stock-availability";
import { recibirStockEnTx } from "../inventory/recibir-stock";
import { moduloApagado } from "../organizations/modulos";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import { gtinSpellings } from "./equivalent-barcode";
import { proponerCodigosInternos } from "./internal-barcode";
import {
  claveDeCombinacion,
  estaEliminado,
  huellaDeModelo,
  nombreDeCombinacion,
  ordenarCombinaciones,
  problemaDeCombinaciones,
  type CombinacionLista,
  type CombinacionNueva,
} from "./modelos";

/** Lo que lleva el stock de las combinaciones nuevas. */
type IngresoDeModelo = {
  branchId?: string;
  supplierId?: string | null;
  unitCostMinor?: number;
  /** Código interno para las que no traen código, así se imprimen etiquetas. */
  generarCodigos?: boolean;
};

export type AltaDeModelo = IngresoDeModelo & {
  id: string;
  nombre: string;
  categoryId?: string;
  laboratoryId?: string;
  priceMinor: number;
  manualCostMinor?: number | null;
  vatRate?: "IVA_21" | "IVA_10_5" | "EXENTO" | null;
  saleUnit?: "BOX" | "BLISTER" | "UNIT";
  descripcionCatalogo?: string;
  imageDataUrl?: string;
  combinaciones: CombinacionNueva[];
};

export type EdicionDeModelo = IngresoDeModelo & {
  nombre?: string;
  categoryId?: string | null;
  laboratoryId?: string | null;
  /** Sólo las que cambian de precio o de código. */
  cambios?: { productId: string; priceMinor?: number; barcode?: string }[];
  nuevas?: CombinacionNueva[];
};

type DatosComunes = Omit<
  Parameters<CatalogService["crearEnTx"]>[3],
  "name" | "barcode" | "generateInternalBarcode"
>;

/** Cada combinación son varias escrituras: con muchas, más que lo habitual. */
const TRANSACCION = { timeout: 60_000, maxWait: 10_000 };

@Injectable()
export class ModelosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  /** Un modelo con sus combinaciones y, con sucursal, cuánto queda de cada una. */
  async ver(
    actorId: string,
    organizationId: string,
    id: string,
    branchId?: string,
  ) {
    await this.catalog.puedeVerCatalogo(actorId, organizationId, branchId);
    const modelo = await this.prisma.productoModelo.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        nombre: true,
        productos: {
          where: branchId
            ? { branchStates: { none: { branchId, status: "DELETED" } } }
            : {},
          select: {
            id: true,
            talle: true,
            color: true,
            active: true,
            categoryId: true,
            laboratoryId: true,
            image: { select: { updatedAt: true } },
            barcodes: {
              where: { OR: [{ primary: true }, { kind: "INTERNAL" }] },
              select: { code: true, primary: true, kind: true },
            },
            prices: {
              where: { priceList: { name: "Precio general" } },
              select: { amountMinor: true },
            },
            branchStates: {
              where: {
                branchId: branchId ?? "00000000-0000-0000-0000-000000000000",
              },
              select: { status: true },
            },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
      },
    });
    if (!modelo) throw new NotFoundException("El modelo no está disponible.");
    const stock = new Map(
      branchId
        ? (
            await this.prisma.productLot.groupBy({
              by: ["productId"],
              where: {
                branchId,
                productId: { in: modelo.productos.map((p) => p.id) },
                OR: [{ expiresAt: null }, { expiresAt: { gte: valeDesde() } }],
              },
              _sum: { quantity: true },
            })
          ).map((fila) => [fila.productId, fila._sum.quantity ?? 0])
        : [],
    );
    return {
      id: modelo.id,
      nombre: modelo.nombre,
      categoryId: modelo.productos[0]?.categoryId ?? null,
      laboratoryId: modelo.productos[0]?.laboratoryId ?? null,
      combinaciones: modelo.productos.map((p) => ({
        productId: p.id,
        talle: p.talle,
        color: p.color,
        activo:
          p.active && p.branchStates.every(({ status }) => status === "ACTIVE"),
        priceMinor: p.prices[0]?.amountMinor.toString() ?? null,
        barcode: p.barcodes.find((b) => b.primary)?.code ?? null,
        codigoInterno:
          p.barcodes.find((b) => b.kind === "INTERNAL")?.code ?? null,
        foto: p.image?.updatedAt.toISOString() ?? null,
        disponible: stock.get(p.id) ?? 0,
      })),
    };
  }

  /** No escribe nada: si el modelo no se guarda, no queda nada que borrar. */
  async proponerCodigos(
    actorId: string,
    organizationId: string,
    cantidad: number,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_MANAGE",
    );
    return proponerCodigosInternos(this.prisma, organizationId, cantidad);
  }

  /** Alta del modelo con todas sus combinaciones y su stock: todo o nada. */
  async crear(actorId: string, organizationId: string, input: AltaDeModelo) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_MANAGE",
    );
    if (input.manualCostMinor != null)
      await this.catalog.assertPermission(actorId, organizationId, "COST_READ");
    // En una farmacia el producto se carga como siempre.
    if (!(await moduloApagado(this.prisma, organizationId, "MEDICAMENTOS")))
      throw new BadRequestException(
        "Los talles y colores son para comercios que no venden medicamentos.",
      );
    const nombre = input.nombre.trim().replace(/\s+/g, " ");
    if (nombre.length < 2)
      throw new BadRequestException("Escribí el nombre del modelo.");
    const nuevas = ordenarCombinaciones(input.combinaciones);
    if (!nuevas.length)
      throw new BadRequestException("Elegí al menos un talle o un color.");
    const problema = problemaDeCombinaciones(nuevas);
    if (problema) throw new BadRequestException(problema);
    const huella = huellaDeModelo({ ...input, nombre, combinaciones: nuevas });
    const yaGuardado = await this.reintento(organizationId, input.id, huella);
    if (yaGuardado) return yaGuardado;
    await this.revisarIngreso(actorId, organizationId, nuevas, input);
    await this.revisarCodigos(
      organizationId,
      nuevas.flatMap(({ barcode }) => (barcode ? [{ barcode }] : [])),
    );
    const comunes: DatosComunes = {
      isMedication: false,
      sinLote: true,
      sinVencimiento: true,
      categoryId: input.categoryId,
      laboratoryId: input.laboratoryId,
      priceMinor: input.priceMinor,
      manualCostMinor: input.manualCostMinor,
      vatRate: input.vatRate,
      saleUnit: input.saleUnit ?? "UNIT",
      descripcionCatalogo: input.descripcionCatalogo,
      imageDataUrl: input.imageDataUrl,
    };
    const { imageContent } = await this.catalog.prepararAlta(
      this.prisma,
      organizationId,
      { ...comunes, name: nombre },
    );
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.productoModelo.create({
          data: { id: input.id, organizationId, nombre, huella },
        });
        const productos = await this.agregar(
          tx,
          actorId,
          organizationId,
          { id: input.id, nombre },
          nuevas,
          input,
          () => ({ comunes, imageContent }),
        );
        await this.auditar(tx, actorId, organizationId, input.id, {
          action: "PRODUCT_MODEL_CREATED",
          after: { nombre, combinaciones: productos.length },
        });
        return { id: input.id, productos };
      }, TRANSACCION);
    } catch (causa) {
      // Dos envíos a la vez del mismo alta: gana uno y el otro lo devuelve.
      const guardado = await this.reintento(organizationId, input.id, huella);
      if (guardado) return guardado;
      throw traducir(causa);
    }
  }

  /** Cambia lo común, precios y códigos, y suma talles o colores. */
  async editar(
    actorId: string,
    organizationId: string,
    id: string,
    input: EdicionDeModelo,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_MANAGE",
    );
    const nuevas = ordenarCombinaciones(input.nuevas ?? []);
    const cambios = input.cambios ?? [];
    await this.revisarIngreso(actorId, organizationId, nuevas, input);
    await this.revisarCodigos(organizationId, [
      ...nuevas.map(({ barcode }) => ({ barcode })),
      ...cambios,
    ]);
    // Valida que la categoría y la marca sean de la empresa.
    await this.catalog.prepararAlta(this.prisma, organizationId, {
      name: "",
      priceMinor: 0,
      isMedication: false,
      categoryId: input.categoryId ?? undefined,
      laboratoryId: input.laboratoryId ?? undefined,
    });
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Dos PCs editando el mismo modelo van de a una.
        await tx.$queryRaw`SELECT id FROM "ProductoModelo" WHERE id = ${id}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
        const modelo = await tx.productoModelo.findFirst({
          where: { id, organizationId },
          select: {
            nombre: true,
            productos: {
              select: {
                id: true,
                talle: true,
                color: true,
                categoryId: true,
                laboratoryId: true,
                branchStates: {
                  where: { status: "DELETED" },
                  select: { branchId: true },
                },
              },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            },
          },
        });
        if (!modelo)
          throw new NotFoundException("El modelo no está disponible.");
        const sucursales = await tx.branch.findMany({
          where: { organizationId, active: true },
          select: { id: true },
        });
        const eliminada = (p: (typeof modelo.productos)[number]) =>
          estaEliminado(
            p.branchStates.map(({ branchId }) => branchId),
            sucursales.map((s) => s.id),
          );
        const clave = (p: { talle: string | null; color: string | null }) =>
          claveDeCombinacion(p.talle, p.color);
        const problema = problemaDeCombinaciones(
          nuevas,
          new Set(modelo.productos.filter((p) => !eliminada(p)).map(clave)),
        );
        if (problema)
          throw new ConflictException(
            `${problema} Actualizá la pantalla y revisá el modelo.`,
          );
        const nombre =
          input.nombre?.trim().replace(/\s+/g, " ") ?? modelo.nombre;
        if (nombre.length < 2)
          throw new BadRequestException("Escribí el nombre del modelo.");
        const comunes = {
          ...(input.categoryId === undefined
            ? {}
            : { categoryId: input.categoryId }),
          ...(input.laboratoryId === undefined
            ? {}
            : { laboratoryId: input.laboratoryId }),
        };
        if (nombre !== modelo.nombre) {
          await tx.productoModelo.update({ where: { id }, data: { nombre } });
          for (const p of modelo.productos)
            await tx.product.update({
              where: { id: p.id },
              data: { name: nombreDeCombinacion(nombre, p.talle, p.color) },
            });
        }
        if (Object.keys(comunes).length)
          await tx.product.updateMany({
            where: { modeloId: id, organizationId },
            data: comunes,
          });
        const propios = new Set(modelo.productos.map((p) => p.id));
        for (const { productId, priceMinor, barcode } of cambios) {
          if (!propios.has(productId))
            throw new BadRequestException(
              "Una de las combinaciones no es de este modelo.",
            );
          await this.catalog.editarEnTx(
            tx,
            actorId,
            organizationId,
            productId,
            {
              ...(priceMinor === undefined ? {} : { priceMinor }),
              ...(barcode === undefined ? {} : { barcode }),
            },
            undefined,
          );
        }
        let productos: Awaited<ReturnType<typeof this.agregar>> = [];
        if (nuevas.length) {
          const datosDe = await this.comoLasDelModelo(tx, organizationId, id);
          // Una eliminada con ventas sigue guardada (SISTEMA-220): deja el
          // modelo, con su nombre y su historial, y la nueva ocupa su lugar.
          const pedidas = new Set(nuevas.map(clave));
          await tx.product.updateMany({
            where: {
              organizationId,
              id: {
                in: modelo.productos
                  .filter((p) => eliminada(p) && pedidas.has(clave(p)))
                  .map((p) => p.id),
              },
            },
            data: { modeloId: null, talle: null, color: null },
          });
          productos = await this.agregar(
            tx,
            actorId,
            organizationId,
            { id, nombre },
            nuevas,
            input,
            datosDe,
          );
        }
        await this.auditar(tx, actorId, organizationId, id, {
          action: "PRODUCT_MODEL_UPDATED",
          before: {
            nombre: modelo.nombre,
            categoryId: modelo.productos[0]?.categoryId ?? null,
            laboratoryId: modelo.productos[0]?.laboratoryId ?? null,
          },
          after: {
            nombre,
            ...comunes,
            cambiadas: cambios.length,
            agregadas: productos.length,
          },
        });
        return { id, productos };
      }, TRANSACCION);
    } catch (causa) {
      throw traducir(causa);
    }
  }

  /** Crea cada combinación como un producto común, con su stock. */
  private async agregar(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    modelo: { id: string; nombre: string },
    nuevas: readonly CombinacionLista[],
    ingreso: IngresoDeModelo,
    datosDe: (color: string | null) => {
      comunes: DatosComunes;
      imageContent: Buffer | undefined;
    },
  ) {
    const productos: {
      id: string;
      talle: string | null;
      color: string | null;
    }[] = [];
    for (const nueva of nuevas) {
      const { talle, color, priceMinor, costMinor, barcode, quantity } = nueva;
      const { comunes, imageContent } = datosDe(color);
      const conCodigo = ingreso.generarCodigos === true && !barcode;
      const { id } = await this.catalog.crearEnTx(
        tx,
        actorId,
        organizationId,
        {
          ...comunes,
          name: nombreDeCombinacion(modelo.nombre, talle, color),
          priceMinor: priceMinor ?? comunes.priceMinor,
          manualCostMinor: costMinor ?? comunes.manualCostMinor,
          barcode,
          generateInternalBarcode: conCodigo,
        },
        { isMedication: false, imageContent },
        conCodigo ? nueva.productId : undefined,
        { modeloId: modelo.id, talle, color },
      );
      if (quantity)
        await recibirStockEnTx(tx, actorId, {
          organizationId,
          branchId: ingreso.branchId!,
          productId: id,
          supplierId: ingreso.supplierId ?? null,
          lotNumber: LOTE_INTERNO,
          quantity,
          unitCostMinor: costMinor ?? ingreso.unitCostMinor!,
        });
      productos.push({ id, talle, color });
    }
    return productos;
  }

  /** Lo nuevo copia lo común de lo ya cargado; la foto, la de su color. */
  private async comoLasDelModelo(
    tx: Prisma.TransactionClient,
    organizationId: string,
    modeloId: string,
  ) {
    const base = await tx.product.findFirst({
      where: { modeloId, organizationId },
      orderBy: [{ active: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      include: {
        prices: { where: { priceList: { name: "Precio general" } } },
      },
    });
    if (!base)
      throw new ConflictException(
        "El modelo ya no tiene combinaciones. Cargalo como producto nuevo.",
      );
    const fotos = await tx.productImage.findMany({
      where: { organizationId, product: { modeloId } },
      select: { content: true, product: { select: { color: true } } },
      orderBy: { updatedAt: "desc" },
    });
    const comunes: DatosComunes = {
      isMedication: false,
      sinLote: true,
      sinVencimiento: true,
      brand: base.brand ?? undefined,
      categoryId: base.categoryId ?? undefined,
      laboratoryId: base.laboratoryId ?? undefined,
      priceMinor: Number(base.prices[0]?.amountMinor ?? 0),
      manualCostMinor:
        base.manualCostMinor === null ? null : Number(base.manualCostMinor),
      vatRate: base.vatRate,
      saleUnit: base.saleUnit,
      description: base.description ?? undefined,
      descripcionCatalogo: base.descripcionCatalogo ?? undefined,
    };
    return (color: string | null) => {
      const foto =
        fotos.find(
          (f) => f.product.color?.toLowerCase() === color?.toLowerCase(),
        ) ?? fotos[0];
      return {
        comunes,
        imageContent: foto ? Buffer.from(foto.content) : undefined,
      };
    };
  }

  private async reintento(organizationId: string, id: string, huella: string) {
    const modelo = await this.prisma.productoModelo.findUnique({
      where: { id },
      select: {
        organizationId: true,
        huella: true,
        productos: { select: { id: true, talle: true, color: true } },
      },
    });
    if (!modelo) return undefined;
    if (modelo.organizationId !== organizationId || modelo.huella !== huella)
      throw new ConflictException(
        "Este modelo ya se guardó. Cerrá el formulario y buscalo en Productos.",
      );
    return { id, productos: modelo.productos };
  }

  private async revisarIngreso(
    actorId: string,
    organizationId: string,
    nuevas: readonly CombinacionLista[],
    { branchId, supplierId, unitCostMinor }: IngresoDeModelo,
  ) {
    if (nuevas.some(({ costMinor }) => costMinor !== undefined))
      await this.catalog.assertPermission(actorId, organizationId, "COST_READ");
    if (!nuevas.some(({ quantity }) => quantity > 0)) return;
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "INVENTORY_MANAGE",
    );
    if (
      unitCostMinor === undefined &&
      nuevas.some((n) => n.quantity > 0 && n.costMinor === undefined)
    )
      throw new BadRequestException(
        "Para cargar unidades falta el costo del producto.",
      );
    if (
      !branchId ||
      !(await this.prisma.branch.findFirst({
        where: { id: branchId, organizationId, active: true },
        select: { id: true },
      }))
    )
      throw new NotFoundException("La sucursal no está disponible.");
    if (
      supplierId &&
      !(await this.prisma.supplier.findFirst({
        where: { id: supplierId, organizationId, active: true },
        select: { id: true },
      }))
    )
      throw new NotFoundException("El proveedor no está disponible.");
  }

  /** Avisa qué código ya es de otro producto, antes de escribir nada. */
  private async revisarCodigos(
    organizationId: string,
    renglones: readonly { barcode?: string; productId?: string }[],
  ) {
    const duenos = new Map<string, string | undefined>();
    for (const { barcode, productId } of renglones) {
      const code = barcode?.trim();
      if (!code) continue;
      for (const escritura of escrituras(code))
        duenos.set(escritura, productId);
    }
    if (!duenos.size) return;
    const usados = await this.prisma.productBarcode.findMany({
      where: { organizationId, code: { in: [...duenos.keys()] } },
      select: {
        code: true,
        productId: true,
        product: { select: { name: true } },
      },
    });
    const otro = usados.find((u) => duenos.get(u.code) !== u.productId);
    if (otro)
      throw new ConflictException(
        `El código de barras ${otro.code} ya está asignado al producto “${otro.product.name}”.`,
      );
  }

  private auditar(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    id: string,
    datos: {
      action: string;
      before?: Prisma.InputJsonValue;
      after: Prisma.InputJsonValue;
    },
  ) {
    return tx.auditLog.create({
      data: {
        actorId,
        organizationId,
        entityType: "PRODUCT_MODEL",
        entityId: id,
        ...datos,
      },
    });
  }
}

/** Un GTIN cuenta igual con o sin ceros a la izquierda. */
function escrituras(code: string): string[] {
  try {
    return [code, ...gtinSpellings(code)];
  } catch {
    return [code];
  }
}

function traducir(causa: unknown) {
  return causa instanceof Prisma.PrismaClientKnownRequestError &&
    causa.code === "P2002"
    ? new ConflictException(
        "Un código o una combinación ya está cargado. Actualizá la pantalla y volvé a intentarlo.",
      )
    : causa;
}
