import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { valeDesde } from "../inventory/stock-availability";
import { formaFarmaceutica } from "./forma-farmaceutica";
import { PrismaService } from "../prisma/prisma.service";
import {
  exigirPermiso,
  permisosDelUsuario,
} from "../roles/permisos-del-usuario";
import { Prisma } from "@prisma/client";
import {
  categoryPaths,
  validateCategoryPlacement,
  type CategoryNode,
} from "./category-tree";
import { automaticCategory } from "./automatic-category";
import { destinoEnPanalera, ubicarEnPanalera } from "./categoria-de-panalera";
import {
  CATEGORIAS_DE_FARMACIA,
  categoriasIniciales,
  sePuedenAgrupar,
  tieneLasDePanaleraSinAgrupar,
  type CategoriaInicial,
  sonLasDeFarmaciaSinUsar,
} from "./categorias-iniciales";
import {
  equivalentCategory,
  classifyCategoryEvidence,
  type CategoryEvidence,
} from "./category-classification";
import { resolverAumento, SIN_AUMENTO } from "./aumento-sobre-pvp";
import { expectedSalePrice, fractionalPrice } from "./fractional-price";
import { moduloApagado } from "../organizations/modulos";
import { assertSplitLink } from "./split-link";
import { withProductBarcode } from "./product-barcode";
import { cambiosDelProducto } from "./producto-sin-conexion";
import { internalBarcode, proponerCodigoInterno } from "./internal-barcode";
import {
  addEquivalentBarcode,
  removeEquivalentBarcode,
} from "./equivalent-barcode";
import { assertMedicineReferenceBarcode } from "./medicine-reference-barcode";
import { ivaPredeterminado, type AlicuotaIva } from "@gestion/fiscal";
import {
  branchProductAccess,
  changeBranchProduct,
  type BranchProductChange,
} from "./branch-product-lifecycle";
import { eliminarProducto, resumenDeEliminacion } from "./eliminar-producto";
import { decodeProductImage, saveProductImage } from "./product-image";
import { recibirStockEnTx } from "../inventory/recibir-stock";
import { KIND_INVENTARIO } from "../inventory/inventario-sin-conexion";
import { unaSolaVezConClave } from "../common/offline/registro-sin-conexion";
import { abrirCajasEnTx } from "../inventory/stock-split";
import { costosVigentes } from "../inventory/costo-vigente";
import { seguirCostoDelAviso } from "./precios-para-revisar";
import {
  huellaAperturaNueva,
  precioDeOrigen,
  recargoCombinado,
  unidadesDelEnvase,
  type AbrirEnPresentacionNueva,
} from "./abrir-en-presentacion-nueva";
import { ClavesDrogaService } from "./claves-droga.service";
import {
  rangoDeParte,
  versionDe,
  versionesDelCatalogo,
} from "./catalogo-por-partes";
import {
  condicionDeOfertas,
  condicionesDeTexto,
  consultaDeModelos,
  consultasDeBusqueda,
  palabrasDeBusqueda,
  DIAS_POR_VENCER,
  paginaPedida,
  usaStock,
  type FiltrosProductos,
  type ResumenDeModelo,
} from "./busqueda-productos";
import { cargarOfertasMotor } from "../offers/ofertas-carga";
import { estadoOferta } from "../offers/ofertas-motor";
import {
  AMBITO_PRODUCTO,
  ambitoDeLista,
  ambitoDeSucursal,
  versionesDeCambios,
} from "./catalogo-cambios";
import {
  ambitosDeFicha,
  consultaDeFicha,
  versionesDeFicha,
  type FichaDeVenta,
  type ListaDeFicha,
} from "./ficha-de-venta";
import { minimoDelProducto, unionesDeMinimo } from "../inventory/stock-minimo";
import {
  CATEGORY_ICONS,
  CATEGORY_COLORS,
  type CategoryIcon,
  type CategoryColor,
} from "@gestion/contracts";

/** Renglones máximos del PDF de una lista de precios (SISTEMA-177). */
const RENGLONES_MAXIMOS_DEL_PDF = 20_000;

/** Campos propios del producto que lleva el listado del catálogo. */
const CATALOG_PRODUCT_FIELDS = {
  id: true,
  name: true,
  brand: true,
  isMedication: true,
  isGeneric: true,
  sinLote: true,
  sinVencimiento: true,
  modeloId: true,
  talle: true,
  color: true,
  modelo: { select: { nombre: true } },
  categoryId: true,
  laboratoryId: true,
  activeIngredient: true,
  pharmaceuticalForm: true,
  concentration: true,
  presentation: true,
  externalReferenceSource: true,
  externalReferenceName: true,
  externalReferencePresentation: true,
  externalReferenceBarcode: true,
  externalReferencePriceMinor: true,
  priceDivisor: true,
  priceMarkupBps: true,
  priceBaseMinor: true,
  splitTargetProductId: true,
  splitFactor: true,
  priceManual: true,
  aumentoPrecioMinor: true,
  aumentoPvpMinor: true,
  manualCostMinor: true,
  manualCostAt: true,
  vatRate: true,
  externalReferenceUpdatedAt: true,
  externalReferenceCheckedAt: true,
  saleUnit: true,
  description: true,
  descripcionCatalogo: true,
  prescriptionRequired: true,
  active: true,
} satisfies Prisma.ProductSelect;

/** Lo que hace falta para saber si una categoría se usó alguna vez. */
const CATEGORIA_CON_USO = {
  id: true,
  name: true,
  active: true,
  icon: true,
  color: true,
  parentId: true,
  matchingTerms: true,
  matchingEnabled: true,
  _count: {
    select: {
      products: true,
      children: true,
      offerTargets: true,
      stockMinimos: true,
      reglasRedondeo: true,
    },
  },
} satisfies Prisma.CategorySelect;

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly claves: ClavesDrogaService = new ClavesDrogaService(
      prisma,
    ),
  ) {}

  /** La droga, la dosis y la forma que dice un nombre, o null (SISTEMA-221). */
  leerNombre(nombre: string) {
    return this.claves.leerNombre(nombre);
  }

  /**
   * Lo mismo, para completar la ficha mientras se carga o se edita. Si alguien
   * ya dijo que ese producto no es un medicamento, no se lo contradice.
   */
  async medicamentoPorNombre(
    actorId: string,
    organizationId: string,
    nombre: string,
    productoId?: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    const leido = await this.leerNombre(nombre);
    if (!leido || !(await this.vendeMedicamentos(this.prisma, organizationId)))
      return null;
    const desmarcado =
      productoId &&
      (await this.prisma.auditLog.findFirst({
        where: {
          organizationId,
          entityType: "PRODUCT",
          entityId: productoId,
          action: "PRODUCT_CLASSIFICATION_UPDATED",
          AND: [
            { before: { path: ["isMedication"], equals: true } },
            { after: { path: ["isMedication"], equals: false } },
          ],
        },
        select: { id: true },
      }));
    return desmarcado ? null : leido;
  }

  private async vendeMedicamentos(
    db: Pick<Prisma.TransactionClient, "organization">,
    organizationId: string,
  ) {
    return !(await moduloApagado(db, organizationId, "MEDICAMENTOS"));
  }

  /**
   * Un alta que no dice si es medicamento (la que sale de una factura) y cuyo
   * nombre sí lo dice entra como tal, con la droga, la dosis y la forma. Así
   * tiene prospecto y equivalencias desde el primer día (SISTEMA-221). Si ya
   * dice que es un medicamento y falta la droga, se completa.
   */
  async completarPorNombre<
    T extends {
      name: string;
      isMedication?: boolean;
      externalReferenceSource?: string;
      prescriptionRequired?: boolean;
      categoryId?: string;
      activeIngredient?: string;
      concentration?: string;
      pharmaceuticalForm?: string;
    },
  >(
    db: Pick<Prisma.TransactionClient, "organization" | "category">,
    organizationId: string,
    input: T,
  ): Promise<T> {
    if (
      input.isMedication === false ||
      input.externalReferenceSource ||
      input.activeIngredient?.trim()
    )
      return input;
    const leido = await this.leerNombre(input.name);
    if (!leido || !(await this.vendeMedicamentos(db, organizationId)))
      return input;
    const categoria =
      input.categoryId || input.isMedication
        ? undefined
        : await db.category.findFirst({
            where: {
              organizationId,
              active: true,
              OR: ["Medicamentos", "Medicamento"].map((name) => ({
                name: { equals: name, mode: "insensitive" as const },
              })),
            },
            select: { id: true },
          });
    return {
      ...input,
      isMedication: true,
      categoryId: input.categoryId ?? categoria?.id,
      activeIngredient:
        input.activeIngredient || leido.activeIngredient || undefined,
      concentration: input.concentration || leido.concentration || undefined,
      pharmaceuticalForm:
        input.pharmaceuticalForm || leido.pharmaceuticalForm || undefined,
    };
  }

  /** Ver e imprimir el código interno antes de guardar: no escribe nada. */
  async proponerCodigoInterno(
    actorId: string,
    organizationId: string,
    productId?: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return proponerCodigoInterno(this.prisma, organizationId, productId);
  }

  async internalBarcode(
    actorId: string,
    organizationId: string,
    productId: string,
    create: boolean,
  ) {
    await this.assert(
      actorId,
      organizationId,
      create ? "CATALOG_MANAGE" : "CATALOG_READ",
    );
    try {
      return await this.prisma.$transaction((tx) =>
        internalBarcode(tx, actorId, organizationId, productId, create),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "No se pudo asignar un código interno único. Reintentá o contactá al administrador.",
        );
      throw error;
    }
  }

  async addEquivalentBarcode(
    actorId: string,
    organizationId: string,
    productId: string,
    code: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    try {
      return await this.prisma.$transaction((tx) =>
        addEquivalentBarcode(tx, actorId, organizationId, productId, code),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          `El código ${code.trim()} ya está registrado. Actualizá y volvé a intentarlo.`,
        );
      throw error;
    }
  }

  async removeEquivalentBarcode(
    actorId: string,
    organizationId: string,
    productId: string,
    code: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return this.prisma.$transaction((tx) =>
      removeEquivalentBarcode(tx, actorId, organizationId, productId, code),
    );
  }

  async changeBranchProduct(
    actorId: string,
    organizationId: string,
    branchId: string,
    productId: string,
    input: BranchProductChange,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return this.prisma.$transaction(
      (tx) =>
        changeBranchProduct(
          tx,
          actorId,
          organizationId,
          branchId,
          productId,
          input,
        ),
      { timeout: 20000 },
    );
  }

  async list(actorId: string, organizationId: string, branchId?: string) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const verCostos = await this.veCostos(actorId, organizationId);
    const [productos, { categorias, laboratorios }] = await Promise.all([
      this.armarCatalogo(organizationId, branchId, undefined, verCostos),
      this.diccionarioDelCatalogo(organizationId),
    ]);
    const categoria = new Map(categorias.map((c) => [c.id, c]));
    const laboratorio = new Map(laboratorios.map((l) => [l.id, l]));
    return productos.map(({ categoryId, laboratoryId, ...product }) => ({
      ...product,
      category: (categoryId && categoria.get(categoryId)) || null,
      laboratory: (laboratoryId && laboratorio.get(laboratoryId)) || null,
    }));
  }

  /**
   * Una página del catálogo ya filtrada, contada y ordenada por nombre
   * (SISTEMA-177): Productos, Listas y Ventas no bajan el catálogo entero.
   * Los productos salen armados igual que en el listado (`armarCatalogo`) y,
   * con sucursal, con su stock físico y vendible.
   */
  async buscarProductos(
    actorId: string,
    organizationId: string,
    consulta: Omit<FiltrosProductos, "categoryIds" | "conOferta"> & {
      branchId?: string;
      categoryId?: string;
      conOferta?: boolean;
      pagina?: number;
      porPagina?: number;
      /** Alcance y orden de Inventario (SISTEMA-177). */
      inventario?: boolean;
      /** Ventas: un renglón por modelo con talles y colores (SISTEMA-184). */
      agrupar?: boolean;
    },
  ) {
    const {
      branchId,
      categoryId,
      conOferta,
      pagina,
      porPagina,
      inventario,
      agrupar,
      ...filtros
    } = consulta;
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    if (!branchId && (usaStock(filtros) || filtros.estado === "inactive"))
      throw new BadRequestException(
        "Elegí una sucursal para filtrar por stock, lote, vencimiento o estado.",
      );
    const ahora = new Date();
    const [verCostos, categoryIds, ofertas] = await Promise.all([
      this.veCostos(actorId, organizationId),
      categoryId
        ? this.ramaDeCategoria(organizationId, categoryId)
        : Promise.resolve(undefined),
      conOferta
        ? this.ofertasActivas(organizationId, branchId, ahora)
        : Promise.resolve(undefined),
    ]);
    const paginaElegida = paginaPedida(pagina, porPagina);
    // Agrupar recorre todo lo encontrado: sin modelos (las farmacias) se busca
    // como siempre, por el índice.
    const porModelo =
      agrupar === true &&
      (await this.prisma.productoModelo.findFirst({
        where: { organizationId },
        select: { id: true },
      })) !== null;
    const consultas = consultasDeBusqueda({
      organizationId,
      branchId,
      inventario,
      agrupar: porModelo,
      ahora,
      pagina: paginaElegida,
      filtros: {
        ...filtros,
        categoryIds,
        conOferta: ofertas ? condicionDeOfertas(ofertas) : undefined,
      },
    });
    const [filas, conteo] = await Promise.all([
      this.prisma.$queryRaw<
        { id: string; modeloId?: string | null; encontradas?: number }[]
      >(consultas.pagina),
      this.prisma.$queryRaw<{ total: number }[]>(consultas.total),
    ]);
    const ids = filas.map((fila) => fila.id);
    // Con una sola combinación encontrada («body rosa 3-6») se muestra ésa.
    const grupos = filas.flatMap(({ id, modeloId, encontradas }) =>
      modeloId && (encontradas ?? 0) > 1 ? [{ productId: id, modeloId }] : [],
    );
    const [items, stock, resumenes] = await Promise.all([
      this.productosArmados(organizationId, branchId, ids, verCostos),
      branchId ? this.stockDe(branchId, ids, ahora) : Promise.resolve([]),
      grupos.length
        ? this.prisma.$queryRaw<ResumenDeModelo[]>(
            consultaDeModelos(
              grupos.map(({ modeloId }) => modeloId),
              branchId,
              ahora,
            ),
          )
        : Promise.resolve([]),
    ]);
    const resumen = new Map(resumenes.map((r) => [r.modeloId, r]));
    return {
      items,
      stock,
      ...(porModelo
        ? {
            grupos: grupos.flatMap((grupo) => {
              const datos = resumen.get(grupo.modeloId);
              return datos ? [{ ...grupo, ...datos }] : [];
            }),
          }
        : {}),
      total: conteo[0]?.total ?? 0,
      pagina: paginaElegida.numero,
      porPagina: paginaElegida.tamano,
    };
  }

  /**
   * Indicadores de arriba de Productos (SISTEMA-177): de los productos activos
   * de la sucursal, cuántos están sin stock, con stock bajo, por vencer y
   * vencidos (`catalogMetricCounts` de la web), en una sola consulta. También
   * cuántos hay activos y archivados (SISTEMA-178), con el mismo criterio que
   * el filtro Estado de la búsqueda; lo borrado de la sucursal no cuenta. Se
   * guardan por versión del catálogo y del stock de la sucursal y por día: con
   * 500.000 productos no se recalculan en cada pedido de cada PC.
   */
  async metricasProductos(
    actorId: string,
    organizationId: string,
    branchId: string,
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const ahora = new Date();
    const [{ version }] = await this.prisma.$queryRaw<
      [{ version: bigint | null }]
    >`
      SELECT max(id) AS version FROM "CatalogoCambio"
      WHERE "organizationId" = ${organizationId}::uuid
        AND ambito IN (${AMBITO_PRODUCTO}, ${ambitoDeSucursal(branchId)})`;
    // Cambiar un mínimo (SISTEMA-178) también cambia "stock bajo".
    const [minimos] = await this.prisma.$queryRaw<[{ huella: string }]>`
      SELECT concat_ws('|', (SELECT "stockMinimo" FROM "Branch" WHERE id = ${branchId}::uuid),
        count(*), max("updatedAt")) AS huella
      FROM "StockMinimo" WHERE "branchId" = ${branchId}::uuid`;
    const clave = `${organizationId}|${branchId}|${version ?? 0}|${minimos.huella}|${ahora.toISOString().slice(0, 13)}`;
    const guardadas = this.metricasGuardadas.get(clave);
    if (guardadas) return guardadas;
    const hoy = valeDesde(ahora);
    const hasta = new Date(hoy.getTime() + DIAS_POR_VENCER * 86_400_000);
    const [fila] = await this.prisma.$queryRaw<
      [
        {
          total: number;
          archivados: number;
          out: number;
          low: number;
          expiring: number;
          expired: number;
        },
      ]
    >`
      WITH s AS (
        SELECT "productId",
          sum(quantity) AS fisico,
          coalesce(sum(quantity) FILTER (WHERE "expiresAt" IS NULL OR "expiresAt" >= ${hoy}), 0) AS vendible,
          bool_or(quantity > 0 AND "expiresAt" < ${hoy}) AS vencido,
          bool_or(quantity > 0 AND "expiresAt" >= ${hoy} AND "expiresAt" <= ${hasta}) AS por_vencer
        FROM "ProductLot" WHERE "branchId" = ${branchId}::uuid
        GROUP BY "productId"
      )
      , x AS (
        SELECT p.id, (p.active AND (e.status IS NULL OR e.status = 'ACTIVE')) AS activo,
          ${minimoDelProducto(branchId)} AS minimo
        FROM "Product" p
        LEFT JOIN "ProductBranchState" e ON e."branchId" = ${branchId}::uuid AND e."productId" = p.id
        ${unionesDeMinimo(branchId)}
        WHERE p."organizationId" = ${organizationId}::uuid
          AND (e.status IS NULL OR e.status <> 'DELETED')
      )
      SELECT
        count(*) FILTER (WHERE x.activo)::int AS total,
        count(*) FILTER (WHERE NOT x.activo)::int AS archivados,
        count(*) FILTER (WHERE x.activo AND coalesce(s.fisico, 0) <= 0)::int AS out,
        count(*) FILTER (WHERE x.activo AND s.fisico > 0 AND s.vendible <= x.minimo)::int AS low,
        count(*) FILTER (WHERE x.activo AND s.por_vencer)::int AS expiring,
        count(*) FILTER (WHERE x.activo AND s.vencido)::int AS expired
      FROM x
      LEFT JOIN s ON s."productId" = x.id`;
    const metricas = {
      total: fila.total,
      archivados: fila.archivados,
      out: fila.out,
      low: fila.low,
      expiring: fila.expiring,
      expired: fila.expired,
    };
    if (this.metricasGuardadas.size >= 500) this.metricasGuardadas.clear();
    this.metricasGuardadas.set(clave, metricas);
    return metricas;
  }
  /**
   * Avisos de stock de la campanita (SISTEMA-177), con las reglas de
   * `stockAlerts` de la web: de los productos activos en la sucursal, sin
   * unidades vendibles, con hasta su mínimo vendibles (SISTEMA-178: el de cada
   * producto en la sucursal; `minimo` lo fija para todos), y lotes con unidades
   * vencidos o que vencen dentro de 90 días. Cada tipo trae el total y hasta
   * 21 renglones (con más de 20 la campanita muestra un resumen).
   */
  async alertasDeStock(
    actorId: string,
    organizationId: string,
    branchId: string,
    minimo?: number,
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const ahora = new Date();
    const hoy = valeDesde(ahora);
    const hasta = new Date(hoy.getTime() + DIAS_POR_VENCER * 86_400_000);
    const activos = Prisma.sql`
      SELECT p.id, p.name, ${minimoDelProducto(branchId)} AS minimo FROM "Product" p
      LEFT JOIN "ProductBranchState" e ON e."branchId" = ${branchId}::uuid AND e."productId" = p.id
      ${unionesDeMinimo(branchId)}
      WHERE p."organizationId" = ${organizationId}::uuid AND p.active
        AND (e.status IS NULL OR e.status = 'ACTIVE')`;
    const vendibles = Prisma.sql`
      SELECT a.id, a.name, a.minimo, coalesce(v.vendible, 0)::int AS disponible
      FROM (${activos}) a
      LEFT JOIN (
        SELECT "productId", sum(quantity) FILTER (WHERE "expiresAt" IS NULL OR "expiresAt" >= ${hoy}) AS vendible
        FROM "ProductLot" WHERE "branchId" = ${branchId}::uuid GROUP BY "productId"
      ) v ON v."productId" = a.id`;
    const productos = (condicion: Prisma.Sql) =>
      this.prisma.$queryRaw<
        {
          id: string;
          name: string;
          disponible: number;
          minimo: number;
          total: number;
        }[]
      >(Prisma.sql`
        SELECT x.id, x.name, x.disponible, x.minimo, count(*) OVER ()::int AS total
        FROM (${vendibles}) x WHERE ${condicion}
        ORDER BY x.name, x.id LIMIT 21`);
    const lotes = (condicion: Prisma.Sql) =>
      this.prisma.$queryRaw<
        {
          id: string;
          name: string;
          number: string;
          expiresAt: Date | null;
          total: number;
        }[]
      >(Prisma.sql`
        SELECT l.id, a.name, l.number, l."expiresAt", count(*) OVER ()::int AS total
        FROM "ProductLot" l JOIN (${activos}) a ON a.id = l."productId"
        WHERE l."branchId" = ${branchId}::uuid AND l.quantity > 0 AND ${condicion}
        ORDER BY a.name, l.number LIMIT 21`);
    const [sinStock, bajo, vencidos, porVencer] = await Promise.all([
      productos(Prisma.sql`x.disponible = 0`),
      productos(
        minimo === undefined
          ? Prisma.sql`x.disponible > 0 AND x.disponible <= x.minimo`
          : Prisma.sql`x.disponible > 0 AND x.disponible <= ${minimo}::int`,
      ),
      lotes(Prisma.sql`l."expiresAt" < ${hoy}`),
      lotes(Prisma.sql`l."expiresAt" >= ${hoy} AND l."expiresAt" <= ${hasta}`),
    ]);
    const grupo = <T extends { total: number }>(filas: T[]) => ({
      total: filas[0]?.total ?? 0,
      // Sin la columna del total, que se repite en cada renglón.
      items: filas.map((fila) => {
        const renglon: Partial<T> = { ...fila };
        delete renglon.total;
        return renglon as Omit<T, "total">;
      }),
    });
    return {
      // null: cada producto con su mínimo (SISTEMA-178).
      minimo: minimo ?? null,
      sinStock: grupo(sinStock),
      bajo: grupo(bajo),
      vencidos: grupo(vencidos),
      porVencer: grupo(porVencer),
    };
  }

  /** Indicadores por farmacia, sucursal, versión y hora (en memoria de cada copia). */
  private readonly metricasGuardadas = new Map<
    string,
    {
      total: number;
      archivados: number;
      out: number;
      low: number;
      expiring: number;
      expired: number;
    }
  >();

  /**
   * Una página de los productos de una lista con su precio en ella
   * (SISTEMA-177), o de los que todavía no están (`fuera`, para agregar).
   * Mismos filtros que Productos; sin sucursal, como el catálogo de la
   * organización que usaba la pantalla.
   */
  async productosDeLista(
    actorId: string,
    organizationId: string,
    priceListId: string,
    consulta: Parameters<CatalogService["buscarProductos"]>[2] & {
      fuera?: boolean;
    },
  ) {
    const { fuera, ...resto } = consulta;
    await this.assert(actorId, organizationId, "CATALOG_READ");
    const lista = await this.prisma.priceList.findFirst({
      where: { id: priceListId, organizationId, active: true },
      select: { id: true },
    });
    if (!lista) throw new NotFoundException("Lista no disponible.");
    const pagina = await this.buscarProductos(actorId, organizationId, {
      ...resto,
      branchId: undefined,
      ...(fuera ? { fueraDeLista: priceListId } : { enLista: priceListId }),
    });
    const ids = pagina.items.map((producto) => producto.id);
    const precios = ids.length
      ? await this.prisma.productPrice.findMany({
          where: { priceListId, productId: { in: ids } },
          select: { productId: true, amountMinor: true },
        })
      : [];
    return {
      ...pagina,
      precios: precios.map((precio) => ({
        productId: precio.productId,
        amountMinor: precio.amountMinor.toString(),
      })),
    };
  }

  /**
   * Renglones del PDF de una lista (SISTEMA-177), armados por la base: nombre,
   * categoría, precio en la lista y precio general. Un PDF de más de 20.000
   * renglones no sirve para imprimir: se pide filtrar.
   */
  async exportarLista(
    actorId: string,
    organizationId: string,
    priceListId: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_READ");
    const lista = await this.prisma.priceList.findFirst({
      where: { id: priceListId, organizationId, active: true },
      select: { id: true },
    });
    if (!lista) throw new NotFoundException("Lista no disponible.");
    const general = await this.prisma.priceList.findFirst({
      where: { organizationId, name: "Precio general", active: true },
      select: { id: true },
    });
    const [{ cantidad }] = await this.prisma.$queryRaw<[{ cantidad: number }]>`
      SELECT count(*)::int AS cantidad FROM "ProductPrice" pp
      JOIN "Product" p ON p.id = pp."productId" AND p.active
      WHERE pp."priceListId" = ${priceListId}::uuid`;
    if (cantidad > RENGLONES_MAXIMOS_DEL_PDF)
      throw new BadRequestException(
        `La lista tiene ${cantidad.toLocaleString("es-AR")} productos: el PDF admite hasta ${RENGLONES_MAXIMOS_DEL_PDF.toLocaleString("es-AR")}.`,
      );
    const [filas, { categorias }] = await Promise.all([
      this.prisma.$queryRaw<
        {
          name: string;
          categoryId: string | null;
          amountMinor: bigint;
          generalMinor: bigint | null;
        }[]
      >`
        SELECT p.name, p."categoryId", pp."amountMinor", g."amountMinor" AS "generalMinor"
        FROM "ProductPrice" pp
        JOIN "Product" p ON p.id = pp."productId" AND p.active
        LEFT JOIN "ProductPrice" g ON g."productId" = p.id AND g."priceListId" = ${general?.id ?? null}::uuid
        WHERE pp."priceListId" = ${priceListId}::uuid
        ORDER BY p.name, p.id`,
      this.diccionarioDelCatalogo(organizationId),
    ]);
    const categoria = new Map(categorias.map((c) => [c.id, c.path]));
    return filas.map((fila) => ({
      name: fila.name,
      category:
        (fila.categoryId && categoria.get(fila.categoryId)) || "Sin categoría",
      amountMinor: fila.amountMinor.toString(),
      generalMinor: fila.generalMinor?.toString() ?? null,
    }));
  }

  /**
   * Versión de cada parte de la ficha de venta de la sucursal y, si cambió
   * respecto del que tiene la PC, el diccionario de categorías y laboratorios
   * (SISTEMA-177). Sale de `CatalogoCambio`, sin recorrer el catálogo.
   */
  async fichaVersiones(
    actorId: string,
    organizationId: string,
    branchId: string,
    diccionarioDeLaPc?: string,
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const general = await this.precioGeneralId(organizationId);
    const listas = await this.otrasListas(organizationId, general);
    const ids = listas.map((lista) => lista.id);
    const [cambios, diccionario] = await Promise.all([
      versionesDeCambios(
        this.prisma,
        organizationId,
        ambitosDeFicha(general, branchId, ids),
      ),
      this.diccionarioDelCatalogo(organizationId),
    ]);
    const versionDiccionario = versionDe(diccionario);
    return {
      partes: versionesDeFicha(cambios, general, branchId, ids),
      generalId: general,
      listas,
      diccionario:
        diccionarioDeLaPc === versionDiccionario
          ? { version: versionDiccionario }
          : { version: versionDiccionario, ...diccionario },
    };
  }

  /**
   * Fichas de algunas partes (hasta 8), con la versión de cada una leída
   * antes: si algo cambia en el medio, la PC la vuelve a pedir.
   */
  async fichaPartes(
    actorId: string,
    organizationId: string,
    branchId: string,
    partes: readonly string[],
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const general = await this.precioGeneralId(organizationId);
    const ids = (await this.otrasListas(organizationId, general)).map(
      (lista) => lista.id,
    );
    const cambios = await versionesDeCambios(
      this.prisma,
      organizationId,
      ambitosDeFicha(general, branchId, ids),
    );
    const todas = versionesDeFicha(cambios, general, branchId, ids);
    const productos = await this.prisma.$queryRaw<FichaDeVenta[]>(
      consultaDeFicha(
        organizationId,
        branchId,
        general,
        partes,
        new Date(),
        ids,
      ),
    );
    return {
      versiones: Object.fromEntries(
        partes.map((parte) => [parte, todas[parte] ?? null]),
      ),
      productos,
    };
  }

  /** Listas activas que no son el Precio general, ordenadas por id. */
  private otrasListas(
    organizationId: string,
    generalId: string | null,
  ): Promise<ListaDeFicha[]> {
    return this.prisma.priceList.findMany({
      where: {
        organizationId,
        active: true,
        ...(generalId ? { id: { not: generalId } } : {}),
      },
      select: { id: true, name: true, fallbackPriceListId: true },
      orderBy: { id: "asc" },
    });
  }

  private async precioGeneralId(organizationId: string) {
    const general = await this.prisma.priceList.findFirst({
      where: { organizationId, name: "Precio general", active: true },
      select: { id: true },
    });
    return general?.id ?? null;
  }

  /**
   * Candidatos para reconocer los renglones de una factura (SISTEMA-177): los
   * productos con alguno de esos códigos (también con o sin ceros adelante) o
   * cuyo nombre tiene todas las palabras de alguno de esos nombres. Devuelve
   * de más a propósito: la web aplica sobre ellos la misma regla exacta de
   * siempre (`previewPurchaseExcel`), así el resultado no cambia.
   */
  async candidatosParaReconocer(
    actorId: string,
    organizationId: string,
    branchId: string | undefined,
    codigos: readonly string[],
    nombres: readonly string[],
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const claves = [
      ...new Set(
        codigos
          .map((codigo) => codigo.trim())
          .filter(Boolean)
          .flatMap((codigo) => [codigo, codigo.replace(/^0+/, "")]),
      ),
    ];
    const condicionesPorNombre = nombres
      .map((nombre) =>
        palabrasDeBusqueda(nombre.replace(/[^\p{L}\p{N}]+/gu, " ")).filter(
          (palabra) => palabra.length >= 2,
        ),
      )
      .filter((palabras) => palabras.length)
      .map(
        (palabras) =>
          Prisma.sql`(${Prisma.join(condicionesDeTexto(palabras), " AND ")})`,
      );
    const [porCodigo, porNombre] = await Promise.all([
      claves.length
        ? this.prisma.$queryRaw<{ id: string }[]>`
            SELECT DISTINCT b."productId" AS id FROM "ProductBarcode" b
            WHERE b."organizationId" = ${organizationId}::uuid
              AND (b.code = ANY(${claves}::text[])
                OR ltrim(b.code, '0') = ANY(${claves}::text[]))`
        : Promise.resolve([]),
      condicionesPorNombre.length
        ? this.prisma.$queryRaw<{ id: string }[]>`
            SELECT p.id FROM "Product" p
            WHERE p."organizationId" = ${organizationId}::uuid
              AND (${Prisma.join(condicionesPorNombre, " OR ")})
            LIMIT 2000`
        : Promise.resolve([]),
    ]);
    const ids = [...new Set([...porCodigo, ...porNombre].map((f) => f.id))];
    const verCostos = await this.veCostos(actorId, organizationId);
    const productos: Awaited<ReturnType<CatalogService["productosArmados"]>> =
      [];
    for (let i = 0; i < ids.length; i += 200)
      productos.push(
        ...(await this.productosArmados(
          organizationId,
          branchId,
          ids.slice(i, i + 200),
          verCostos,
        )),
      );
    return productos;
  }

  /** Productos por id, armados como en el listado (hasta 200). */
  async productosPorIds(
    actorId: string,
    organizationId: string,
    branchId: string | undefined,
    ids: readonly string[],
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const verCostos = await this.veCostos(actorId, organizationId);
    return this.productosArmados(organizationId, branchId, ids, verCostos);
  }

  /** El producto de un código de barras de la organización, o null. */
  async productoPorCodigo(
    actorId: string,
    organizationId: string,
    branchId: string | undefined,
    code: string,
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const codigo = await this.prisma.productBarcode.findUnique({
      where: { organizationId_code: { organizationId, code: code.trim() } },
      select: { productId: true },
    });
    if (!codigo) return null;
    const verCostos = await this.veCostos(actorId, organizationId);
    const [producto] = await this.productosArmados(
      organizationId,
      branchId,
      [codigo.productId],
      verCostos,
    );
    return producto ?? null;
  }

  /** Arma los productos de esos ids, en ese orden, con categoría y laboratorio. */
  private async productosArmados(
    organizationId: string,
    branchId: string | undefined,
    ids: readonly string[],
    verCostos: boolean,
  ) {
    if (!ids.length) return [];
    const [productos, { categorias, laboratorios }] = await Promise.all([
      this.armarCatalogo(organizationId, branchId, undefined, verCostos, ids),
      this.diccionarioDelCatalogo(organizationId),
    ]);
    const categoria = new Map(categorias.map((c) => [c.id, c]));
    const laboratorio = new Map(laboratorios.map((l) => [l.id, l]));
    const porId = new Map(productos.map((p) => [p.id, p]));
    return ids.flatMap((id) => {
      const producto = porId.get(id);
      if (!producto) return [];
      const { categoryId, laboratoryId, ...resto } = producto;
      return [
        {
          ...resto,
          category: (categoryId && categoria.get(categoryId)) || null,
          laboratory: (laboratoryId && laboratorio.get(laboratoryId)) || null,
        },
      ];
    });
  }

  /** Stock físico y vendible de esos productos en la sucursal. */
  private async stockDe(branchId: string, ids: readonly string[], ahora: Date) {
    if (!ids.length) return [];
    const filas = await this.prisma.$queryRaw<
      { productId: string; fisico: bigint; vendible: bigint }[]
    >`
      SELECT "productId", sum(quantity) AS fisico,
        coalesce(sum(quantity) FILTER (WHERE "expiresAt" IS NULL OR "expiresAt" >= ${valeDesde(ahora)}), 0) AS vendible
      FROM "ProductLot"
      WHERE "branchId" = ${branchId}::uuid AND "productId" = ANY(${[...ids]}::uuid[])
      GROUP BY "productId"`;
    return filas.map((fila) => ({
      productId: fila.productId,
      fisico: Number(fila.fisico),
      vendible: Number(fila.vendible),
    }));
  }

  /** La categoría y todas sus subcategorías (`categoryBranch` de la web). */
  private async ramaDeCategoria(organizationId: string, categoryId: string) {
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      WITH RECURSIVE rama AS (
        SELECT id FROM "Category"
        WHERE id = ${categoryId}::uuid AND "organizationId" = ${organizationId}::uuid
        UNION
        SELECT c.id FROM "Category" c JOIN rama r ON c."parentId" = r.id
        WHERE c."organizationId" = ${organizationId}::uuid
      )
      SELECT id FROM rama`;
    return filas.map((fila) => fila.id);
  }

  /**
   * Ofertas que hoy marcan productos en esa sucursal, con la regla de la
   * pantalla: activas, de la sucursal, y no las de medio de pago o monto sobre
   * todo el catálogo (no cambian el precio de un producto).
   */
  private async ofertasActivas(
    organizationId: string,
    branchId: string | undefined,
    ahora: Date,
  ) {
    const ofertas = await cargarOfertasMotor(this.prisma, organizationId, {
      desde: ahora,
    });
    return ofertas.filter(
      (oferta) =>
        estadoOferta(oferta, ahora) === "ACTIVA" &&
        (!branchId ||
          !oferta.branchIds ||
          oferta.branchIds.includes(branchId)) &&
        !(
          oferta.allProducts &&
          (oferta.type === "PAYMENT_METHOD" ||
            oferta.type === "SPEND_THRESHOLD")
        ),
    );
  }

  async puedeVerCatalogo(
    actorId: string,
    organizationId: string,
    branchId?: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_READ");
    if (branchId)
      await branchProductAccess(this.prisma, actorId, organizationId, branchId);
  }

  /** Categorías (con su ruta) y laboratorios de la organización. */
  private async diccionarioDelCatalogo(organizationId: string) {
    const [categories, laboratories] = await Promise.all([
      this.prisma.category.findMany({
        where: { organizationId },
        select: { id: true, name: true, parentId: true },
        orderBy: { id: "asc" },
      }),
      this.prisma.laboratory.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { id: "asc" },
      }),
    ]);
    const paths = categoryPaths(categories);
    return {
      categorias: categories.map((c) => ({
        id: c.id,
        name: c.name,
        path: paths.get(c.id) ?? c.name,
      })),
      laboratorios: laboratories,
    };
  }

  /**
   * Productos del catálogo, enteros o sólo de algunas partes, con sus códigos,
   * precio general, estado en la sucursal y foto. Categoría y laboratorio van
   * por id: se completan con el diccionario.
   *
   * Catálogo grande (SISTEMA-74): los productos van en una consulta y cada
   * relación en otra, filtrada por organización o sucursal. Pedirlas como
   * relaciones de Prisma arma una lista con un id por producto y, con miles
   * de productos, PostgreSQL la rechaza (límite de parámetros y de pila).
   */
  private async armarCatalogo(
    organizationId: string,
    branchId?: string,
    partes?: string[],
    /** Sin COST_READ no viaja el costo a mano (SISTEMA-132). */
    verCostos = false,
    /** Sólo estos productos: una página de la búsqueda (SISTEMA-177, hasta 200). */
    ids?: readonly string[],
  ) {
    const deLasPartes = ids
      ? { productId: { in: [...ids] } }
      : partes
        ? { OR: partes.map((parte) => ({ productId: rangoDeParte(parte) })) }
        : {};
    const [products, barcodes, states, images, general] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          organizationId,
          ...(ids ? { id: { in: [...ids] } } : {}),
          ...(partes
            ? { OR: partes.map((parte) => ({ id: rangoDeParte(parte) })) }
            : {}),
          // Pedidos por id (una página, un carrito) van aunque estén
          // borrados en la sucursal: Inventario muestra los que tienen unidades.
          ...(ids
            ? {}
            : branchId
              ? { branchStates: { none: { branchId, status: "DELETED" } } }
              : { active: true }),
        },
        select: CATALOG_PRODUCT_FIELDS,
        orderBy: { name: "asc" },
      }),
      this.prisma.productBarcode.findMany({
        where: { organizationId, ...deLasPartes },
        select: { productId: true, code: true, primary: true, kind: true },
        // Cargados juntos tienen la misma fecha: primero el principal, así
        // el orden no depende de la base.
        orderBy: [{ createdAt: "asc" }, { primary: "desc" }, { code: "asc" }],
      }),
      branchId
        ? this.prisma.productBranchState.findMany({
            where: { organizationId, branchId, ...deLasPartes },
            select: { productId: true, status: true, updatedAt: true },
          })
        : Promise.resolve([]),
      this.prisma.productImage.findMany({
        where: { organizationId, ...deLasPartes },
        select: { productId: true, updatedAt: true },
      }),
      this.prisma.priceList.findFirst({
        where: { organizationId, name: "Precio general", active: true },
        select: { id: true },
      }),
    ]);
    const prices = general
      ? await this.prisma.productPrice.findMany({
          where: { priceListId: general.id, ...deLasPartes },
          select: { productId: true, amountMinor: true },
        })
      : [];
    const codigos = new Map<
      string,
      {
        code: string;
        primary: boolean;
        kind: (typeof barcodes)[number]["kind"];
      }[]
    >();
    for (const { productId, ...codigo } of barcodes) {
      const lista = codigos.get(productId);
      if (lista) lista.push(codigo);
      else codigos.set(productId, [codigo]);
    }
    const precios = new Map(prices.map((p) => [p.productId, p.amountMinor]));
    const estados = new Map(states.map((s) => [s.productId, s]));
    const fotos = new Map(images.map((i) => [i.productId, i.updatedAt]));
    return products.map((product) => {
      const estado = estados.get(product.id);
      const precio = precios.get(product.id);
      const foto = fotos.get(product.id);
      return {
        ...product,
        image: foto ? { updatedAt: foto } : null,
        barcodes: codigos.get(product.id) ?? [],
        branchStates: estado
          ? [{ status: estado.status, updatedAt: estado.updatedAt }]
          : [],
        branchStateUpdatedAt: estado?.updatedAt.toISOString() ?? null,
        branchStatus:
          estado?.status ?? (product.active ? "ACTIVE" : "ARCHIVED"),
        active: product.active && (!estado || estado.status === "ACTIVE"),
        priceBaseMinor: product.priceBaseMinor?.toString() ?? null,
        manualCostMinor: verCostos
          ? (product.manualCostMinor?.toString() ?? null)
          : null,
        manualCostAt: verCostos
          ? (product.manualCostAt?.toISOString() ?? null)
          : null,
        externalReferencePriceMinor:
          product.externalReferencePriceMinor?.toString() ?? null,
        prices:
          precio === undefined ? [] : [{ amountMinor: precio.toString() }],
      };
    });
  }

  /**
   * Versión de cada parte del catálogo y, si cambió respecto del que tiene la
   * PC, el diccionario de categorías y laboratorios (SISTEMA-74). Con esto la
   * PC sabe qué partes volver a pedir.
   */
  async catalogVersions(
    actorId: string,
    organizationId: string,
    branchId?: string,
    diccionarioDeLaPc?: string,
  ) {
    await this.puedeVerCatalogo(actorId, organizationId, branchId);
    const general = await this.prisma.priceList.findFirst({
      where: { organizationId, name: "Precio general", active: true },
      select: { id: true },
    });
    // Sin recorrer el catálogo (SISTEMA-180): los cambios de productos y del
    // precio general salen de CatalogoCambio; el estado en la sucursal son
    // pocas filas.
    const [cambios, estados, diccionario] = await Promise.all([
      versionesDeCambios(this.prisma, organizationId, [
        AMBITO_PRODUCTO,
        ...(general ? [ambitoDeLista(general.id)] : []),
      ]),
      branchId
        ? this.prisma.$queryRaw<{ parte: string; huella: string }[]>`
            SELECT left("productId"::text, 2) AS parte,
              md5(string_agg("productId"::text || ':' || status || ':' || "updatedAt"::text, ',' ORDER BY "productId")) AS huella
            FROM "ProductBranchState"
            WHERE "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid
            GROUP BY 1`
        : Promise.resolve([]),
      this.diccionarioDelCatalogo(organizationId),
    ]);
    const versionDiccionario = versionDe(diccionario);
    return {
      partes: versionesDelCatalogo(
        cambios,
        general?.id ?? null,
        estados,
        `${general?.id ?? "sin-general"}|${branchId ?? "organizacion"}`,
      ),
      diccionario:
        diccionarioDeLaPc === versionDiccionario
          ? { version: versionDiccionario }
          : { version: versionDiccionario, ...diccionario },
    };
  }

  /**
   * Productos de algunas partes del catálogo, con su versión al momento de
   * pedirlos (SISTEMA-74). Si algo cambia en el medio, la PC la vuelve a
   * pedir en la próxima actualización.
   */
  async catalogParts(
    actorId: string,
    organizationId: string,
    branchId: string | undefined,
    partes: string[],
  ) {
    const { partes: versiones } = await this.catalogVersions(
      actorId,
      organizationId,
      branchId,
      "no-hace-falta-el-diccionario",
    );
    const productos = await this.armarCatalogo(
      organizationId,
      branchId,
      partes,
      await this.veCostos(actorId, organizationId),
    );
    return {
      versiones: Object.fromEntries(
        partes.map((parte) => [parte, versiones[parte] ?? null]),
      ),
      productos,
    };
  }

  async productImage(
    actorId: string,
    organizationId: string,
    productId: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_READ");
    const image = await this.prisma.productImage.findFirst({
      where: { productId, organizationId, product: { organizationId } },
      select: { content: true },
    });
    if (!image)
      throw new NotFoundException("El producto no tiene una foto disponible.");
    return {
      dataUrl: `data:image/jpeg;base64,${Buffer.from(image.content).toString("base64")}`,
    };
  }

  async options(actorId: string, organizationId: string) {
    await this.assert(actorId, organizationId, "CATALOG_READ");
    const [categories, laboratories] = await this.prisma.$transaction([
      this.prisma.category.findMany({
        where: { organizationId, active: true },
        select: {
          id: true,
          name: true,
          icon: true,
          color: true,
          parentId: true,
          _count: { select: { products: true } },
        },
        orderBy: { name: "asc" },
      }),
      this.prisma.laboratory.findMany({
        where: { organizationId, active: true },
        select: {
          id: true,
          name: true,
          logoUpdatedAt: true,
          _count: { select: { products: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);
    return { categories, laboratories };
  }

  async laboratoryLogo(actorId: string, organizationId: string, id: string) {
    await this.assert(actorId, organizationId, "CATALOG_READ");
    const item = await this.prisma.laboratory.findFirst({
      where: { id, organizationId, active: true },
      select: { logo: true },
    });
    if (!item?.logo)
      throw new NotFoundException(
        "El laboratorio no tiene un logo disponible.",
      );
    return {
      dataUrl: `data:image/jpeg;base64,${Buffer.from(item.logo).toString("base64")}`,
    };
  }

  async saveLaboratoryLogo(
    actorId: string,
    organizationId: string,
    id: string,
    dataUrl: string | null,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    const content =
      dataUrl === null ? null : new Uint8Array(decodeProductImage(dataUrl));
    return this.prisma.$transaction(
      async (tx) => {
        const item = await tx.laboratory.findFirst({
          where: { id, organizationId, active: true },
          select: { id: true },
        });
        if (!item)
          throw new NotFoundException("El laboratorio no está disponible.");
        const result = await tx.laboratory.update({
          where: { id },
          data: {
            logo: content,
            logoUpdatedAt: content === null ? null : new Date(),
          },
          select: { id: true, logoUpdatedAt: true },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "LABORATORY",
            entityId: id,
            action: content === null ? "LOGO_REMOVED" : "LOGO_SAVED",
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async ensureDefaultCategories(actorId: string, organizationId: string) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    // Initialize once, including archived records, so edits/deletions stay intact.
    const existing = await this.prisma.category.findMany({
      where: { organizationId },
      select: { id: true, name: true, active: true },
    });
    const activas = (lista: { id: string; name: string; active: boolean }[]) =>
      lista.filter((item) => item.active).map(({ id, name }) => ({ id, name }));
    // Las de farmacia, justo esas seis: puede ser una empresa de otro rubro
    // creada antes de SISTEMA-189. Cualquier otra cosa no se toca.
    const deFarmacia =
      existing.length === CATEGORIAS_DE_FARMACIA.length &&
      CATEGORIAS_DE_FARMACIA.every((nombre) =>
        existing.some((item) => item.active && item.name === nombre),
      );
    const sinAgrupar = tieneLasDePanaleraSinAgrupar(existing);
    if (existing.length && !deFarmacia && !sinAgrupar)
      return { categories: activas(existing) };
    const empresa = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { rubro: true },
    });
    const iniciales = categoriasIniciales(empresa.rubro);
    const sirven = new Set(iniciales.map(({ name }) => name));
    if (
      existing.length &&
      (sinAgrupar
        ? empresa.rubro !== "PANALERA"
        : CATEGORIAS_DE_FARMACIA.every((nombre) => sirven.has(nombre)))
    )
      return { categories: activas(existing) };
    const categories = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId}, 146))`;
      const current = await tx.category.findMany({
        where: { organizationId },
        select: CATEGORIA_CON_USO,
      });
      if (sinAgrupar && sePuedenAgrupar(current))
        return this.sembrarCategorias(
          tx,
          actorId,
          organizationId,
          iniciales,
          current,
        );
      if (current.length && !sonLasDeFarmaciaSinUsar(current))
        return activas(current);
      // Las que no son de su rubro se archivan (nunca se borran) y las que
      // coinciden quedan como están.
      const sobran = current.filter(({ name }) => !sirven.has(name));
      if (sobran.length)
        await tx.category.updateMany({
          where: { organizationId, id: { in: sobran.map(({ id }) => id) } },
          data: { active: false },
        });
      return this.sembrarCategorias(
        tx,
        actorId,
        organizationId,
        iniciales,
        current.filter(({ name }) => sirven.has(name)),
      );
    });
    return { categories };
  }

  /**
   * Deja las iniciales con sus subcategorías. Usa las que ya están (las cambia
   * de lugar o las reactiva, con su id y sus productos) y crea las que faltan.
   */
  private async sembrarCategorias(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    iniciales: readonly CategoriaInicial[],
    existentes: readonly {
      id: string;
      name: string;
      active: boolean;
      parentId: string | null;
    }[],
    parentId: string | null = null,
  ): Promise<{ id: string; name: string }[]> {
    const hechas: { id: string; name: string }[] = [];
    for (const { subcategorias = [], ...categoria } of iniciales) {
      const iguales = existentes.filter((c) => c.name === categoria.name);
      // Una archivada sólo si estaba en ese mismo lugar (el nombre es único).
      const actual =
        iguales.find((c) => c.active) ??
        iguales.find((c) => c.parentId === parentId);
      let id = actual?.id;
      if (!actual)
        ({ id } = await tx.category.create({
          data: { organizationId, ...categoria, parentId },
          select: { id: true },
        }));
      else if (!actual.active || actual.parentId !== parentId) {
        await tx.category.update({
          where: { id: actual.id },
          data: { parentId, ...(actual.active ? {} : categoria), active: true },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "CATEGORY",
            entityId: actual.id,
            action: "MOVED",
            before: {
              name: actual.name,
              parentId: actual.parentId,
              active: actual.active,
            },
            after: { name: actual.name, parentId, active: true },
          },
        });
      }
      hechas.push(
        { id: id!, name: categoria.name },
        ...(await this.sembrarCategorias(
          tx,
          actorId,
          organizationId,
          subcategorias,
          existentes,
          id!,
        )),
      );
    }
    return hechas;
  }
  async priceLists(
    actorId: string,
    organizationId: string,
    /**
     * Sin el arreglo de precios (SISTEMA-177): con 500.000 productos cada
     * lista pesa decenas de MB. Trae `cantidad` (productos activos de la
     * lista) y los precios se piden por página (`productosDeLista`).
     */
    sinPrecios = false,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_READ");
    if (sinPrecios) {
      const [listas, conteos] = await Promise.all([
        this.prisma.priceList.findMany({
          where: { organizationId, active: true },
          orderBy: { name: "asc" },
        }),
        this.prisma.$queryRaw<{ priceListId: string; cantidad: number }[]>`
          SELECT pp."priceListId", count(*)::int AS cantidad
          FROM "ProductPrice" pp
          JOIN "PriceList" l ON l.id = pp."priceListId"
          JOIN "Product" p ON p.id = pp."productId" AND p.active
          WHERE l."organizationId" = ${organizationId}::uuid AND l.active
          GROUP BY pp."priceListId"`,
      ]);
      const cantidades = new Map(
        conteos.map((fila) => [fila.priceListId, fila.cantidad]),
      );
      return listas.map((lista) => ({
        ...lista,
        prices: [] as { productId: string; amountMinor: string }[],
        cantidad: cantidades.get(lista.id) ?? 0,
      }));
    }
    const lists = await this.prisma.priceList.findMany({
      where: { organizationId, active: true },
      include: { prices: true },
      orderBy: { name: "asc" },
    });
    return lists.map((list) => ({
      ...list,
      prices: list.prices.map((price) => ({
        productId: price.productId,
        amountMinor: price.amountMinor.toString(),
      })),
    }));
  }
  async createPriceList(
    actorId: string,
    organizationId: string,
    name: string,
    includeAll = false,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_PRICE");
    if (name.trim().toLocaleLowerCase() === "precio general")
      throw new BadRequestException(
        "Ese nombre está reservado para la lista protegida.",
      );
    if (name.trim().length < 2)
      throw new BadRequestException(
        "Ingresá un nombre de al menos dos caracteres.",
      );
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const list = await tx.priceList.create({
            data: { organizationId, name: name.trim() },
          });
          if (includeAll) {
            // Lo copia la base (SISTEMA-175): antes se traían los productos y
            // sus precios con un parámetro por producto, y con más de 32.767
            // (tope de PostgreSQL) daba "error interno".
            const general = await tx.priceList.findFirst({
              where: { organizationId, name: "Precio general", active: true },
              select: { id: true },
            });
            const [conteo] = await tx.$queryRaw<{ sinPrecio: bigint }[]>`
              SELECT count(*) AS "sinPrecio" FROM "Product" p
              WHERE p."organizationId" = ${organizationId}::uuid AND p.active
                AND NOT EXISTS (
                  SELECT 1 FROM "ProductPrice" pp
                  WHERE pp."productId" = p.id
                    AND pp."priceListId" = ${general?.id ?? null}::uuid)`;
            if ((conteo?.sinPrecio ?? 0n) > 0n)
              throw new BadRequestException(
                "Hay productos sin precio general. Completá sus precios desde Productos antes de crear una lista completa.",
              );
            if (general)
              await tx.$executeRaw`
                INSERT INTO "ProductPrice" ("productId", "priceListId", "amountMinor", "updatedAt")
                SELECT pp."productId", ${list.id}::uuid, pp."amountMinor", now()
                FROM "ProductPrice" pp
                JOIN "Product" p ON p.id = pp."productId"
                WHERE pp."priceListId" = ${general.id}::uuid
                  AND p."organizationId" = ${organizationId}::uuid
                  AND p.active`;
          }
          await tx.auditLog.create({
            data: {
              actorId,
              organizationId,
              entityType: "PRICE_LIST",
              entityId: list.id,
              action: "PRICE_LIST_CREATED",
              after: { name: list.name, includeAll },
            },
          });
          return list;
        },
        { timeout: 60000 },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Ya existe una lista con ese nombre.");
      throw error;
    }
  }
  async renamePriceList(
    actorId: string,
    organizationId: string,
    listId: string,
    name: string,
    fallbackPriceListId?: string | null,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_PRICE");
    const trimmed = name.trim();
    if (
      trimmed.length < 2 ||
      trimmed.length > 120 ||
      trimmed.toLocaleLowerCase() === "precio general"
    )
      throw new BadRequestException(
        "Ingresá un nombre de 2 a 120 caracteres distinto de Precio general.",
      );
    try {
      return await this.prisma.$transaction(async (tx) => {
        const list = await tx.priceList.findFirst({
          where: { id: listId, organizationId, active: true },
        });
        if (!list) throw new NotFoundException("Lista no encontrada.");
        if (list.name === "Precio general")
          throw new BadRequestException("Precio general está protegido.");
        if (fallbackPriceListId === listId)
          throw new BadRequestException(
            "La lista de respaldo debe ser otra lista.",
          );
        if (fallbackPriceListId) {
          const fallback = await tx.priceList.findFirst({
            where: { id: fallbackPriceListId, organizationId, active: true },
          });
          if (!fallback)
            throw new BadRequestException(
              "La lista de respaldo no está disponible en esta organización.",
            );
          if (fallback.name === "Precio general") fallbackPriceListId = null;
        }
        const updated = await tx.priceList.update({
          where: { id: list.id },
          data: {
            name: trimmed,
            ...(fallbackPriceListId !== undefined
              ? { fallbackPriceListId }
              : {}),
          },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "PRICE_LIST",
            entityId: list.id,
            action:
              fallbackPriceListId === undefined
                ? "PRICE_LIST_RENAMED"
                : "PRICE_LIST_UPDATED",
            before: {
              name: list.name,
              ...(fallbackPriceListId !== undefined
                ? { fallbackPriceListId: list.fallbackPriceListId ?? null }
                : {}),
            },
            after: {
              name: trimmed,
              ...(fallbackPriceListId !== undefined
                ? { fallbackPriceListId }
                : {}),
            },
          },
        });
        return updated;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Ya existe una lista con ese nombre.");
      throw error;
    }
  }
  async setPrice(
    actorId: string,
    organizationId: string,
    priceListId: string,
    productId: string,
    amountMinor: number,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_PRICE");
    const [list, product] = await Promise.all([
      this.prisma.priceList.findFirst({
        where: { id: priceListId, organizationId, active: true },
      }),
      this.prisma.product.findFirst({
        where: { id: productId, organizationId, active: true },
      }),
    ]);
    if (!list || !product)
      throw new NotFoundException(
        "La lista de precios o el producto no están disponibles.",
      );
    if (list.name === "Precio general")
      throw new BadRequestException("Precio general es de solo lectura.");
    // El cambio de precio queda auditado con el anterior, en la misma
    // transacción, como el resto de los cambios del catálogo.
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.productPrice.findUnique({
        where: { productId_priceListId: { productId, priceListId } },
        select: { amountMinor: true },
      });
      const saved = await tx.productPrice.upsert({
        where: { productId_priceListId: { productId, priceListId } },
        update: { amountMinor: BigInt(amountMinor) },
        create: { productId, priceListId, amountMinor: BigInt(amountMinor) },
      });
      if (before?.amountMinor !== saved.amountMinor)
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "PRODUCT",
            entityId: productId,
            action: "PRICE_LIST_PRICE_SET",
            before: {
              priceListId,
              priceListName: list.name,
              amountMinor: before?.amountMinor.toString() ?? null,
            },
            after: {
              priceListId,
              priceListName: list.name,
              amountMinor: saved.amountMinor.toString(),
            },
          },
        });
      return saved;
    });
  }
  async updateProductStatus(
    actorId: string,
    organizationId: string,
    productId: string,
    active: boolean,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    const product = await this.prisma.product.findFirst({
      where: { id: productId, organizationId },
    });
    if (!product)
      throw new NotFoundException("El producto no está disponible.");
    return this.prisma.product.update({
      where: { id: productId },
      data: { active },
      select: { id: true, active: true },
    });
  }

  async updateProduct(
    actorId: string,
    organizationId: string,
    productId: string,
    input: {
      generateInternalBarcode?: boolean;
      brand?: string | null;
      isMedication?: boolean;
      isGeneric?: boolean;
      sinLote?: boolean;
      sinVencimiento?: boolean;
      priceDivisor?: number | null;
      priceMarkupBps?: number;
      priceBaseMinor?: number | null;
      name?: string;
      imageDataUrl?: string | null;
      categoryId?: string | null;
      laboratoryId?: string | null;
      barcode?: string;
      priceMinor?: number;
      activeIngredient?: string;
      pharmaceuticalForm?: string;
      concentration?: string;
      presentation?: string;
      externalReferenceSource?:
        "official" | "preciosderemedios" | "alfabeta" | "listas" | null;
      externalReferenceName?: string | null;
      externalReferencePresentation?: string | null;
      externalReferenceBarcode?: string | null;
      externalReferencePriceMinor?: number | null;
      saleUnit?: "BOX" | "BLISTER" | "UNIT";
      description?: string;
      descripcionCatalogo?: string;
      prescriptionRequired?: boolean;
      priceManual?: boolean;
      aumentoPvpMinor?: number | null;
      manualCostMinor?: number | null;
      vatRate?: AlicuotaIva | null;
      splitTargetProductId?: string | null;
      splitFactor?: number | null;
    },
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    await this.permisoDelCostoManual(actorId, organizationId, input);
    const imageContent = await this.prepararEdicion(
      this.prisma,
      organizationId,
      productId,
      input,
    );
    await withProductBarcode(
      this.prisma,
      organizationId,
      productId,
      input.barcode,
      () =>
        this.prisma.$transaction((tx) =>
          this.editarEnTx(
            tx,
            actorId,
            organizationId,
            productId,
            input,
            imageContent,
          ),
        ),
    );
    return { id: productId };
  }

  /**
   * Abrir cajas (SISTEMA-103): guarda en qué producto se abre esta caja y
   * cuántas unidades trae. No toca el stock. El destino tiene que ser de la
   * organización, estar activo y no abrirse a su vez en esta caja.
   */
  private async vincularApertura(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    productId: string,
    link: { splitTargetProductId: string | null; splitFactor: number | null },
  ) {
    assertSplitLink(productId, link);
    const before = await tx.product.findFirstOrThrow({
      where: { id: productId, organizationId },
      select: { splitTargetProductId: true, splitFactor: true },
    });
    if (
      before.splitTargetProductId === link.splitTargetProductId &&
      before.splitFactor === link.splitFactor
    )
      return;
    if (link.splitTargetProductId) {
      const target = await tx.product.findFirst({
        where: { id: link.splitTargetProductId, organizationId, active: true },
        select: { splitTargetProductId: true },
      });
      if (!target)
        throw new NotFoundException(
          "El producto en el que se abre la caja no está disponible.",
        );
      if (target.splitTargetProductId === productId)
        throw new BadRequestException(
          "Ese producto ya se abre en esta caja. Elegí la presentación más chica.",
        );
    }
    await tx.product.update({
      where: { id: productId },
      data: link,
    });
    await tx.auditLog.create({
      data: {
        actorId,
        organizationId,
        entityType: "PRODUCT",
        entityId: productId,
        action: "PRODUCT_SPLIT_LINK_UPDATED",
        before,
        after: link,
      },
    });
  }

  /** Validaciones de la edición, antes de la transacción (SISTEMA-79). */
  async prepararEdicion(
    db: Pick<Prisma.TransactionClient, "product" | "category" | "laboratory">,
    organizationId: string,
    productId: string,
    input: {
      generateInternalBarcode?: boolean;
      brand?: string | null;
      isMedication?: boolean;
      isGeneric?: boolean;
      sinLote?: boolean;
      sinVencimiento?: boolean;
      priceDivisor?: number | null;
      priceMarkupBps?: number;
      priceBaseMinor?: number | null;
      name?: string;
      imageDataUrl?: string | null;
      categoryId?: string | null;
      laboratoryId?: string | null;
      barcode?: string;
      priceMinor?: number;
      activeIngredient?: string;
      pharmaceuticalForm?: string;
      concentration?: string;
      presentation?: string;
      externalReferenceSource?:
        "official" | "preciosderemedios" | "alfabeta" | "listas" | null;
      externalReferenceName?: string | null;
      externalReferencePresentation?: string | null;
      externalReferenceBarcode?: string | null;
      externalReferencePriceMinor?: number | null;
      saleUnit?: "BOX" | "BLISTER" | "UNIT";
      description?: string;
      descripcionCatalogo?: string;
      prescriptionRequired?: boolean;
      priceManual?: boolean;
      aumentoPvpMinor?: number | null;
      manualCostMinor?: number | null;
      vatRate?: AlicuotaIva | null;
      splitTargetProductId?: string | null;
      splitFactor?: number | null;
    },
  ) {
    const product = await db.product.findFirst({
      where: { id: productId, organizationId },
    });
    if (!product)
      throw new NotFoundException("El producto no está disponible.");
    const [category, laboratory] = await Promise.all([
      input.categoryId
        ? db.category.findFirst({
            where: { id: input.categoryId, organizationId, active: true },
          })
        : undefined,
      input.laboratoryId
        ? db.laboratory.findFirst({
            where: { id: input.laboratoryId, organizationId, active: true },
          })
        : undefined,
    ]);
    if (input.categoryId && !category)
      throw new NotFoundException("La categoría no está disponible.");
    if (input.laboratoryId && !laboratory)
      throw new NotFoundException("El laboratorio no está disponible.");

    const imageContent =
      input.imageDataUrl === undefined
        ? undefined
        : input.imageDataUrl === null
          ? null
          : decodeProductImage(input.imageDataUrl);
    return imageContent;
  }

  /** La edición dentro de una transacción (también la hecha sin conexión). */
  async editarEnTx(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    productId: string,
    input: {
      generateInternalBarcode?: boolean;
      brand?: string | null;
      isMedication?: boolean;
      isGeneric?: boolean;
      sinLote?: boolean;
      sinVencimiento?: boolean;
      priceDivisor?: number | null;
      priceMarkupBps?: number;
      priceBaseMinor?: number | null;
      name?: string;
      imageDataUrl?: string | null;
      categoryId?: string | null;
      laboratoryId?: string | null;
      barcode?: string;
      priceMinor?: number;
      activeIngredient?: string;
      pharmaceuticalForm?: string;
      concentration?: string;
      presentation?: string;
      externalReferenceSource?:
        "official" | "preciosderemedios" | "alfabeta" | "listas" | null;
      externalReferenceName?: string | null;
      externalReferencePresentation?: string | null;
      externalReferenceBarcode?: string | null;
      externalReferencePriceMinor?: number | null;
      saleUnit?: "BOX" | "BLISTER" | "UNIT";
      description?: string;
      descripcionCatalogo?: string;
      prescriptionRequired?: boolean;
      priceManual?: boolean;
      aumentoPvpMinor?: number | null;
      manualCostMinor?: number | null;
      vatRate?: AlicuotaIva | null;
      splitTargetProductId?: string | null;
      splitFactor?: number | null;
    },
    imageContent: Awaited<ReturnType<CatalogService["prepararEdicion"]>>,
    /** Hora real y PC de una edición sin conexión, para la auditoría. */
    marca: Record<string, string> = {},
  ) {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
    const beforeProduct = await tx.product.findFirstOrThrow({
      where: { id: productId, organizationId },
    });
    // El nombre de una combinación sale de su modelo, talle y color (SISTEMA-184).
    if (beforeProduct.modeloId) {
      if (input.isMedication)
        throw new BadRequestException(
          "Un producto con talles o colores no puede ser medicamento.",
        );
      if (input.name !== undefined && input.name.trim() !== beforeProduct.name)
        throw new BadRequestException(
          "Este producto es de un modelo con talles y colores: el nombre se cambia en «Talles y colores».",
        );
    }
    const [codigoAntes, precioAntes] = await Promise.all([
      primaryCode(tx, productId),
      generalPrice(tx, organizationId, productId),
    ]);
    const costoAntes =
      input.manualCostMinor === undefined
        ? undefined
        : (
            await costosVigentes(tx, {
              organizationId,
              productIds: [productId],
            })
          ).get(productId);
    const isMedication =
      input.isMedication ??
      beforeProduct.isMedication ??
      Boolean(beforeProduct.externalReferenceSource);
    if (
      !isMedication &&
      (input.externalReferenceSource || input.prescriptionRequired)
    )
      throw new BadRequestException(
        "Activá Es medicamento antes de vincular una referencia medicinal o indicar receta.",
      );
    if (isMedication && input.externalReferenceSource)
      assertMedicineReferenceBarcode(
        input.barcode,
        input.externalReferenceBarcode,
      );
    if (!isMedication)
      input = {
        ...input,
        prescriptionRequired: false,
        externalReferenceSource: null,
        externalReferenceName: null,
        externalReferencePresentation: null,
        externalReferenceBarcode: null,
        externalReferencePriceMinor: null,
        ...(beforeProduct.externalReferenceSource &&
        beforeProduct.priceDivisor &&
        input.priceBaseMinor == null
          ? {
              priceBaseMinor: Number(
                beforeProduct.externalReferencePriceMinor ??
                  beforeProduct.priceBaseMinor ??
                  0,
              ),
            }
          : {}),
      };
    await saveProductImage(
      tx,
      organizationId,
      productId,
      actorId,
      imageContent,
    );
    let updatedProduct = await tx.product.update({
      where: { id: productId },
      data: {
        // Se vuelve a resolver abajo, con la ficha ya cambiada.
        ...SIN_AUMENTO,
        isMedication,
        // Sólo un medicamento es genérico: al dejar de serlo se apaga.
        isGeneric: isMedication
          ? (input.isGeneric ?? beforeProduct.isGeneric)
          : false,
        // Al revés (SISTEMA-183): un medicamento siempre lleva lote.
        sinLote: !isMedication && (input.sinLote ?? beforeProduct.sinLote),
        sinVencimiento:
          !isMedication &&
          (input.sinVencimiento ?? beforeProduct.sinVencimiento),
        ...(input.brand !== undefined
          ? { brand: input.brand?.trim().replace(/\s+/g, " ") || null }
          : {}),
        ...(!isMedication
          ? {
              externalReferenceUpdatedAt: null,
              externalReferenceCheckedAt: null,
            }
          : {}),
        priceDivisor: input.priceDivisor,
        priceMarkupBps: input.priceDivisor === null ? 0 : input.priceMarkupBps,
        priceBaseMinor:
          input.priceDivisor === null
            ? null
            : input.priceBaseMinor === undefined
              ? undefined
              : input.priceBaseMinor === null
                ? null
                : BigInt(input.priceBaseMinor),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.laboratoryId !== undefined
          ? { laboratoryId: input.laboratoryId }
          : {}),
        ...(input.activeIngredient !== undefined
          ? { activeIngredient: input.activeIngredient.trim() || null }
          : {}),
        ...(input.pharmaceuticalForm !== undefined
          ? {
              pharmaceuticalForm:
                formaFarmaceutica(input.pharmaceuticalForm) || null,
            }
          : {}),
        ...(input.concentration !== undefined
          ? { concentration: input.concentration.trim() || null }
          : {}),
        ...(input.presentation !== undefined
          ? { presentation: input.presentation.trim() || null }
          : {}),
        ...(input.externalReferenceSource !== undefined
          ? { externalReferenceSource: input.externalReferenceSource }
          : {}),
        ...(input.externalReferenceName !== undefined
          ? {
              externalReferenceName:
                input.externalReferenceName?.trim() || null,
            }
          : {}),
        ...(input.externalReferencePresentation !== undefined
          ? {
              externalReferencePresentation:
                input.externalReferencePresentation?.trim() || null,
            }
          : {}),
        ...(input.externalReferenceBarcode !== undefined
          ? {
              externalReferenceBarcode:
                input.externalReferenceBarcode?.trim() || null,
            }
          : {}),
        ...(input.externalReferencePriceMinor !== undefined
          ? {
              externalReferencePriceMinor:
                input.externalReferencePriceMinor === null
                  ? null
                  : BigInt(input.externalReferencePriceMinor),
              externalReferenceCheckedAt: isMedication ? new Date() : null,
            }
          : {}),
        ...(input.saleUnit !== undefined ? { saleUnit: input.saleUnit } : {}),
        ...(input.priceManual !== undefined
          ? { priceManual: input.priceManual }
          : {}),
        ...(input.vatRate !== undefined ? { vatRate: input.vatRate } : {}),
        ...(input.manualCostMinor !== undefined
          ? {
              manualCostMinor:
                input.manualCostMinor === null
                  ? null
                  : BigInt(input.manualCostMinor),
              // Desde cuándo vale: una compra posterior lo reemplaza. Sin
              // conexión, la hora en que se escribió (SISTEMA-222).
              manualCostAt:
                input.manualCostMinor === null
                  ? null
                  : new Date(marca.occurredAt ?? Date.now()),
            }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.descripcionCatalogo !== undefined
          ? { descripcionCatalogo: input.descripcionCatalogo.trim() || null }
          : {}),
        ...(input.prescriptionRequired !== undefined
          ? { prescriptionRequired: input.prescriptionRequired }
          : {}),
      },
    });
    if (
      input.splitTargetProductId !== undefined ||
      input.splitFactor !== undefined
    )
      await this.vincularApertura(tx, actorId, organizationId, productId, {
        splitTargetProductId:
          input.splitTargetProductId === undefined
            ? beforeProduct.splitTargetProductId
            : input.splitTargetProductId,
        splitFactor:
          input.splitFactor === undefined
            ? beforeProduct.splitFactor
            : input.splitFactor,
      });
    if (input.barcode !== undefined) {
      const primaryBarcode = await tx.productBarcode.findFirst({
        where: { productId, primary: true },
      });
      if (input.barcode.trim()) {
        if (primaryBarcode) {
          await tx.productBarcode.update({
            where: { id: primaryBarcode.id },
            data: { code: input.barcode.trim() },
          });
        } else {
          await tx.productBarcode.create({
            data: {
              organizationId,
              productId,
              code: input.barcode.trim(),
              primary: true,
            },
          });
        }
      } else if (primaryBarcode) {
        await tx.productBarcode.delete({
          where: { id: primaryBarcode.id },
        });
      }
    }
    if (
      input.isMedication !== undefined ||
      input.isGeneric !== undefined ||
      input.brand !== undefined
    )
      await tx.auditLog.create({
        data: {
          actorId,
          organizationId,
          entityType: "PRODUCT",
          entityId: productId,
          action: "PRODUCT_CLASSIFICATION_UPDATED",
          before: {
            isMedication: beforeProduct.isMedication,
            isGeneric: beforeProduct.isGeneric,
            brand: beforeProduct.brand,
            externalReferenceSource: beforeProduct.externalReferenceSource,
          },
          after: {
            isMedication: updatedProduct.isMedication,
            isGeneric: updatedProduct.isGeneric,
            brand: updatedProduct.brand,
            externalReferenceSource: updatedProduct.externalReferenceSource,
          },
        },
      });
    const aumento = resolverAumento({
      antes: beforeProduct,
      despues: updatedProduct,
      pedido: input.aumentoPvpMinor,
      precio: input.priceMinor,
      precioActual: precioAntes === null ? null : BigInt(precioAntes),
      unidadEsElEnvase:
        updatedProduct.saleUnit === "UNIT" &&
        (await moduloApagado(tx, organizationId, "MEDICAMENTOS")),
    });
    if (aumento.aumentoPvpMinor !== null)
      updatedProduct = await tx.product.update({
        where: { id: productId },
        data: aumento,
      });
    const cambioElAumento =
      aumento.aumentoPrecioMinor !== beforeProduct.aumentoPrecioMinor ||
      aumento.aumentoPvpMinor !== beforeProduct.aumentoPvpMinor;
    const pricingChanged =
      input.priceMinor !== undefined ||
      input.priceDivisor !== undefined ||
      input.priceMarkupBps !== undefined ||
      input.priceBaseMinor !== undefined ||
      input.externalReferencePriceMinor !== undefined;
    const divided = updatedProduct.priceDivisor != null;
    const linked = Boolean(
      updatedProduct.externalReferenceSource &&
      updatedProduct.externalReferenceName,
    );
    const calculatedPrice =
      divided && pricingChanged
        ? fractionalPrice(
            linked
              ? updatedProduct.externalReferencePriceMinor
              : updatedProduct.priceBaseMinor,
            updatedProduct.priceDivisor!,
            updatedProduct.priceMarkupBps,
          )
        : undefined;
    // Precio manual de un vinculado (SISTEMA-103): manda lo cargado. Al
    // volver al automático, el precio sale de la referencia.
    const backToAutomatic =
      input.priceManual === false && beforeProduct.priceManual && linked;
    const salePrice =
      (updatedProduct.priceManual && input.priceMinor !== undefined
        ? BigInt(input.priceMinor)
        : undefined) ??
      // Con su aumento, o al sacárselo, el precio sale siempre del PVP.
      (linked &&
      !divided &&
      !updatedProduct.priceManual &&
      updatedProduct.externalReferencePriceMinor !== null &&
      (cambioElAumento || (aumento.aumentoPvpMinor !== null && pricingChanged))
        ? (expectedSalePrice(
            updatedProduct.externalReferencePriceMinor,
            updatedProduct,
          ) ?? undefined)
        : undefined) ??
      (backToAutomatic && updatedProduct.externalReferencePriceMinor != null
        ? (expectedSalePrice(
            updatedProduct.externalReferencePriceMinor,
            updatedProduct,
          ) ?? undefined)
        : undefined) ??
      calculatedPrice ??
      (input.priceDivisor === null &&
      linked &&
      updatedProduct.saleUnit === "BOX"
        ? (updatedProduct.externalReferencePriceMinor ?? undefined)
        : input.priceMinor === undefined
          ? undefined
          : BigInt(input.priceMinor));
    if (salePrice !== undefined) {
      const priceList = await tx.priceList.upsert({
        where: {
          organizationId_name: { organizationId, name: "Precio general" },
        },
        update: {},
        create: { organizationId, name: "Precio general" },
      });
      // Cambiar el precio pide su permiso (SISTEMA-152); editar lo demás, no.
      const precioActual = await tx.productPrice.findUnique({
        where: {
          productId_priceListId: { productId, priceListId: priceList.id },
        },
        select: { amountMinor: true },
      });
      if (precioActual?.amountMinor !== salePrice)
        exigirPermiso(
          await permisosDelUsuario(tx, actorId, organizationId),
          "CATALOG_PRICE",
          "cambiar precios",
        );
      const synchronized =
        (input.saleUnit ?? beforeProduct.saleUnit) === "BOX" &&
        (input.externalReferenceSource === undefined
          ? beforeProduct.externalReferenceSource
          : input.externalReferenceSource) &&
        (input.externalReferenceName === undefined
          ? beforeProduct.externalReferenceName
          : input.externalReferenceName);
      if (
        synchronized &&
        !divided &&
        !updatedProduct.priceManual &&
        !backToAutomatic &&
        !cambioElAumento &&
        aumento.aumentoPvpMinor === null &&
        input.priceDivisor !== null
      ) {
        const existingPrice = await tx.productPrice.findUnique({
          where: {
            productId_priceListId: {
              productId,
              priceListId: priceList.id,
            },
          },
        });
        const referencePrice =
          input.externalReferenceSource &&
          input.externalReferencePriceMinor != null
            ? BigInt(input.externalReferencePriceMinor)
            : existingPrice?.amountMinor;
        if (salePrice !== referencePrice)
          throw new BadRequestException(
            "El precio de este producto está sincronizado. Para otro precio, usá una lista personalizada.",
          );
      }
      const previousPrice =
        divided || beforeProduct.priceDivisor != null
          ? await tx.productPrice.findUnique({
              where: {
                productId_priceListId: {
                  productId,
                  priceListId: priceList.id,
                },
              },
            })
          : null;
      await tx.productPrice.upsert({
        where: {
          productId_priceListId: { productId, priceListId: priceList.id },
        },
        update: { amountMinor: salePrice },
        create: {
          productId,
          priceListId: priceList.id,
          amountMinor: salePrice,
        },
      });
      if (divided || beforeProduct.priceDivisor != null)
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "PRODUCT",
            entityId: productId,
            action: "PRODUCT_FRACTIONAL_PRICE_CONFIGURED",
            before: {
              divisor: beforeProduct.priceDivisor,
              markupBps: beforeProduct.priceMarkupBps,
              baseMinor: beforeProduct.priceBaseMinor?.toString() ?? null,
              amountMinor: previousPrice?.amountMinor.toString() ?? null,
            },
            after: {
              divisor: updatedProduct.priceDivisor,
              markupBps: updatedProduct.priceMarkupBps,
              baseMinor: updatedProduct.priceBaseMinor?.toString() ?? null,
              referencePriceMinor:
                updatedProduct.externalReferencePriceMinor?.toString() ?? null,
              amountMinor: salePrice.toString(),
            },
          },
        });
    }
    // Qué datos cambió esta edición (SISTEMA-79): una edición hecha sin
    // conexión que llega después no pisa un dato que se cambió más tarde.
    const cambios = cambiosDelProducto(beforeProduct, updatedProduct, {
      codigo: { antes: codigoAntes, despues: await primaryCode(tx, productId) },
      precio: {
        antes: precioAntes,
        despues: await generalPrice(tx, organizationId, productId),
      },
      foto: imageContent !== undefined,
    });
    if ("manualCostMinor" in cambios.after) {
      // El que valía antes puede ser el de una compra (SISTEMA-222).
      cambios.before.costoVigenteMinor =
        costoAntes?.costoMinor.toString() ?? null;
      if (updatedProduct.manualCostMinor !== null)
        await seguirCostoDelAviso(tx, {
          organizationId,
          productId,
          costoMinor: updatedProduct.manualCostMinor,
        });
    }
    if (cambios.cambio)
      await tx.auditLog.create({
        data: {
          actorId,
          organizationId,
          entityType: "PRODUCT",
          entityId: productId,
          action: "PRODUCT_UPDATED",
          before: cambios.before as Prisma.InputJsonValue,
          after: { ...cambios.after, ...marca } as Prisma.InputJsonValue,
        },
      });
    if (input.generateInternalBarcode)
      await internalBarcode(tx, actorId, organizationId, productId, true);
  }

  /** Stock, historial y pendientes que ve el usuario antes de eliminar. */
  async resumenDeEliminacion(
    actorId: string,
    organizationId: string,
    productId: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return resumenDeEliminacion(this.prisma, organizationId, productId);
  }

  async eliminarProducto(
    actorId: string,
    organizationId: string,
    productId: string,
    stockConfirmado?: number,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return this.prisma.$transaction(
      (tx) =>
        eliminarProducto(
          tx,
          actorId,
          organizationId,
          productId,
          stockConfirmado,
        ),
      { timeout: 20000 },
    );
  }

  async changeNamedItem(
    actorId: string,
    organizationId: string,
    type: "categories" | "laboratories",
    id: string,
    name?: string,
    parentId?: string | null,
  ) {
    if (type === "categories")
      return this.mutateCategory(actorId, organizationId, {
        id,
        name,
        parentId,
      });
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    const trimmed = name?.trim();
    if (
      name !== undefined &&
      (!trimmed || trimmed.length < 2 || trimmed.length > 120)
    )
      throw new BadRequestException(
        "El nombre debe tener entre 2 y 120 caracteres.",
      );
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const where = { id, organizationId, active: true };
          const item = await tx.laboratory.findFirst({ where });
          if (!item)
            throw new NotFoundException(
              "La categoría o laboratorio no está disponible.",
            );
          if (name === undefined) {
            const count = await tx.product.count({
              where: {
                organizationId,
                laboratoryId: id,
              },
            });
            if (count)
              throw new ConflictException(
                `No se puede eliminar “${item.name}”: tiene ${count} producto(s) asociado(s). Cambiá su categoría o laboratorio antes de eliminarlo.`,
              );
          }
          const data =
            name === undefined ? { active: false } : { name: trimmed! };
          const args = {
            where: { id },
            data,
            select: { id: true, name: true },
          } as const;
          const result = await tx.laboratory.update(args);
          await tx.auditLog.create({
            data: {
              organizationId,
              actorId,
              entityType: "LABORATORY",
              entityId: id,
              action: name === undefined ? "ARCHIVED" : "RENAMED",
              before: { name: item.name, active: item.active },
              after: data,
            },
          });
          return result;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (cause) {
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2002"
      )
        throw new ConflictException(
          "Ya existe una categoría o laboratorio con ese nombre, incluso si fue eliminado.",
        );
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2034"
      )
        throw new ConflictException(
          "Los datos cambiaron mientras guardabas. Volvé a intentarlo.",
        );
      throw cause;
    }
  }

  async createCategory(
    actorId: string,
    organizationId: string,
    name: string,
    icon: CategoryIcon = "auto",
    color?: CategoryColor,
    parentId?: string | null,
  ) {
    if (!CATEGORY_ICONS.includes(icon))
      throw new BadRequestException("Icono inválido.");
    if (color !== undefined) this.validCategoryColor(color);
    return this.mutateCategory(actorId, organizationId, {
      name,
      icon,
      color,
      parentId,
    });
  }

  async resolveExternalCategory(
    actorId: string,
    organizationId: string,
    path: string[],
    scope: string,
    details: CategoryEvidence & { evidence?: CategoryEvidence[] } = {},
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId}, 146))`;
      const nodes = await tx.category.findMany({ where: { organizationId } });
      const empresa = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { rubro: true },
      });
      if (empresa?.rubro === "PANALERA")
        return this.categoriaDePanalera(tx, actorId, organizationId, nodes, {
          ...details,
          category_path: path,
          scope_group: scope,
        });
      const plan = classifyCategoryEvidence(
        nodes,
        { ...details, category_path: path, scope_group: scope },
        details.evidence,
      );
      const adapted = automaticCategory(
        nodes,
        { ...details, category_path: path, scope_group: scope },
        plan,
      );
      if (adapted.ambiguous) return { categoryId: null, created: 0 };
      if (adapted.categoryId)
        return { categoryId: adapted.categoryId, created: 0 };
      if (!plan) return { categoryId: null, created: 0 };
      let parentId = plan.root.id;
      let created = 0;
      for (const name of plan.children) {
        const matches = nodes.filter(
          (node) =>
            node.parentId === parentId && equivalentCategory(node.name, name),
        );
        if (matches.length > 1 || matches.some((node) => !node.active))
          throw new ConflictException(
            "Revisá la subcategoría existente antes de completar esta ficha.",
          );
        let node = matches[0];
        if (!node) {
          node = await tx.category.create({
            data: { organizationId, parentId, name, icon: "auto" },
          });
          nodes.push(node);
          created++;
          await tx.auditLog.create({
            data: {
              actorId,
              organizationId,
              entityType: "CATEGORY",
              entityId: node.id,
              action: "CREATED",
              after: { name, parentId, origin: "EXTERNAL_PRODUCT_SELECTION" },
            },
          });
        }
        parentId = node.id;
      }
      return { categoryId: parentId, created };
    });
  }

  /** Usa las que ya tiene y crea lo mínimo: ver `categoria-de-panalera`. */
  private async categoriaDePanalera(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    nodes: CategoryNode[],
    evidencia: CategoryEvidence,
  ) {
    const destino = destinoEnPanalera(evidencia);
    const lugar = destino && ubicarEnPanalera(nodes, destino);
    if (!lugar) {
      // Sin regla: sólo si coincide con una propia. Nunca crea.
      const { categoryId } = automaticCategory(nodes, evidencia, null);
      return { categoryId, created: 0 };
    }
    if ("id" in lugar) return { categoryId: lugar.id, created: 0 };
    const creada = await tx.category.create({
      data: {
        organizationId,
        parentId: lugar.parentId,
        name: lugar.crear,
        icon: "auto",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        organizationId,
        entityType: "CATEGORY",
        entityId: creada.id,
        action: "CREATED",
        after: {
          name: lugar.crear,
          parentId: lugar.parentId,
          origin: "EXTERNAL_PRODUCT_SELECTION",
        },
      },
    });
    return { categoryId: creada.id, created: 1 };
  }

  private async mutateCategory(
    actorId: string,
    organizationId: string,
    input: {
      id?: string;
      name?: string;
      parentId?: string | null;
      icon?: CategoryIcon;
      color?: CategoryColor;
    },
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    const name = input.name?.trim();
    if (
      input.name !== undefined &&
      (!name || name.length < 2 || name.length > 120)
    )
      throw new BadRequestException(
        "El nombre debe tener entre 2 y 120 caracteres.",
      );
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId}, 146))`;
        const nodes = await tx.category.findMany({
          where: { organizationId },
          select: { id: true, name: true, parentId: true, active: true },
        });
        const before = input.id
          ? nodes.find((node) => node.id === input.id && node.active)
          : undefined;
        if (input.id && !before)
          throw new NotFoundException("La categoría no está disponible.");
        const parentId =
          input.parentId === undefined
            ? (before?.parentId ?? null)
            : input.parentId;
        if (name !== undefined)
          validateCategoryPlacement(nodes, input.id, name, parentId);
        else {
          if (!before)
            throw new BadRequestException(
              "Indicá un nombre para la categoría.",
            );
          if (nodes.some((node) => node.active && node.parentId === before.id))
            throw new ConflictException(
              "Primero mové o eliminá las subcategorías de esta categoría.",
            );
          if (
            await tx.product.count({
              where: { organizationId, categoryId: before.id },
            })
          )
            throw new ConflictException(
              "La categoría tiene productos asociados. Cambiá su categoría antes de eliminarla.",
            );
        }
        const result = before
          ? await tx.category.update({
              where: { id: before.id },
              data: name === undefined ? { active: false } : { name, parentId },
            })
          : await tx.category.create({
              data: {
                organizationId,
                name: name!,
                parentId,
                icon: input.icon ?? "auto",
                ...(input.color ? { color: input.color } : {}),
              },
            });
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "CATEGORY",
            entityId: result.id,
            action: !before
              ? "CREATED"
              : name === undefined
                ? "ARCHIVED"
                : parentId !== before.parentId
                  ? "MOVED"
                  : "RENAMED",
            ...(before
              ? {
                  before: {
                    name: before.name,
                    parentId: before.parentId,
                    active: before.active,
                  },
                }
              : {}),
            after: {
              name: result.name,
              parentId: result.parentId,
              active: result.active,
            },
          },
        });
        return result;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "Ya existe una categoría con ese nombre en este nivel.",
        );
      throw error;
    }
  }
  async categoryIcon(
    actorId: string,
    organizationId: string,
    id: string,
    icon: CategoryIcon,
    color?: CategoryColor,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    if (!CATEGORY_ICONS.includes(icon))
      throw new BadRequestException("Icono inválido.");
    if (color !== undefined) this.validCategoryColor(color);
    return this.prisma.$transaction(
      async (tx) => {
        const item = await tx.category.findFirst({
          where: { id, organizationId, active: true },
          select: { icon: true, color: true },
        });
        if (!item)
          throw new NotFoundException("La categoría no está disponible.");
        const result = await tx.category.update({
          where: { id },
          data: { icon, ...(color !== undefined ? { color } : {}) },
          select: { id: true, icon: true },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "CATEGORY",
            entityId: id,
            action: "ICON_CHANGED",
            before: {
              icon: item.icon,
              ...(color !== undefined ? { color: item.color } : {}),
            },
            after: { icon, ...(color !== undefined ? { color } : {}) },
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private validCategoryColor(color: CategoryColor) {
    if (!CATEGORY_COLORS.includes(color))
      throw new BadRequestException("Color inválido.");
    return color;
  }

  async createLaboratory(
    actorId: string,
    organizationId: string,
    name: string,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    return this.prisma.laboratory.create({
      data: { organizationId, name: name.trim() },
      select: { id: true, name: true },
    });
  }

  async create(
    actorId: string,
    organizationId: string,
    input: {
      /**
       * Id con el que se crea: el del código interno ya impreso (SISTEMA-164) o
       * el que eligió la PC (SISTEMA-216).
       */
      productId?: string;
      generateInternalBarcode?: boolean;
      brand?: string;
      isMedication?: boolean;
      isGeneric?: boolean;
      sinLote?: boolean;
      sinVencimiento?: boolean;
      priceDivisor?: number | null;
      priceMarkupBps?: number;
      priceBaseMinor?: number | null;
      imageDataUrl?: string;
      name: string;
      categoryId?: string;
      laboratoryId?: string;
      laboratoryName?: string;
      barcode?: string;
      priceMinor: number;
      activeIngredient?: string;
      pharmaceuticalForm?: string;
      concentration?: string;
      presentation?: string;
      externalReferenceSource?:
        "official" | "preciosderemedios" | "alfabeta" | "listas";
      externalReferenceName?: string;
      externalReferencePresentation?: string;
      externalReferenceBarcode?: string;
      externalReferencePriceMinor?: number;
      saleUnit?: "BOX" | "BLISTER" | "UNIT";
      description?: string;
      descripcionCatalogo?: string;
      prescriptionRequired?: boolean;
      priceManual?: boolean;
      aumentoPvpMinor?: number | null;
      manualCostMinor?: number | null;
      vatRate?: AlicuotaIva | null;
      splitTargetProductId?: string | null;
      splitFactor?: number | null;
      equivalentBarcodes?: string[];
    },
    /** Unidades con las que nace (SISTEMA-183): se guarda todo o nada. */
    stockInicial?: {
      branchId: string;
      supplierId: string | null;
      lotNumber: string;
      quantity: number;
      unitCostMinor: number;
      /** Como llegó en el pedido: es parte de la huella del ingreso. */
      expiresAt?: string | Date;
      requestId?: string;
    },
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    await this.permisoDelCostoManual(actorId, organizationId, input);
    if (stockInicial) {
      await this.assert(actorId, organizationId, "INVENTORY_MANAGE");
      if (
        !(await this.prisma.branch.findFirst({
          where: { id: stockInicial.branchId, organizationId, active: true },
          select: { id: true },
        }))
      )
        throw new NotFoundException("La sucursal no está disponible.");
    }
    const id = input.productId;
    const previo = id
      ? await this.prisma.product.findUnique({
          where: { id },
          select: { id: true, organizationId: true, name: true, active: true },
        })
      : null;
    if (previo) {
      // El mismo alta otra vez: la primera se guardó y la respuesta se perdió.
      // Con un código interno propuesto el id no cambia aunque se corrija algo
      // antes de reintentar: ahí se avisa en vez de darlo por guardado.
      if (
        !input.generateInternalBarcode &&
        previo.organizationId === organizationId &&
        previo.active &&
        previo.name === input.name.trim()
      )
        return { id: previo.id };
      throw new ConflictException(
        "Este producto ya se guardó. Cerrá el formulario y buscalo en Productos.",
      );
    }
    input = await this.completarPorNombre(this.prisma, organizationId, input);
    const preparado = await this.prepararAlta(
      this.prisma,
      organizationId,
      input,
    );
    return withProductBarcode(
      this.prisma,
      organizationId,
      undefined,
      input.barcode,
      () =>
        this.prisma.$transaction(async (tx) => {
          const creado = await this.crearEnTx(
            tx,
            actorId,
            organizationId,
            input,
            preparado,
            id,
          );
          if (stockInicial) {
            const { branchId, requestId, ...unidades } = stockInicial;
            const cuerpo = { ...unidades, productId: creado.id };
            // Con la misma clave que tendría en la bandeja de la PC: si llega
            // de nuevo por ahí, no suma otra vez (SISTEMA-216).
            await unaSolaVezConClave(
              tx,
              {
                clave: requestId,
                kind: KIND_INVENTARIO.INGRESO,
                negocio: { tipo: "INGRESO", cuerpo },
                organizationId,
                branchId,
                actorId,
              },
              async () => {
                const lote = await recibirStockEnTx(tx, actorId, {
                  ...cuerpo,
                  organizationId,
                  branchId,
                  expiresAt: cuerpo.expiresAt
                    ? new Date(cuerpo.expiresAt)
                    : undefined,
                });
                return { entityId: lote.id, resultado: undefined };
              },
              async () => undefined,
            );
          }
          return creado;
        }),
    );
  }

  /**
   * Abrir cajas en una presentación nueva (SISTEMA-137, desde Ventas): crea el
   * blíster o la unidad con los datos de la caja, lo vincula a la caja si no
   * tenía vínculo y abre las cajas, todo en una transacción. Un reintento con el mismo `requestId`
   * devuelve la apertura ya hecha; con otros datos, 409.
   */
  async abrirEnPresentacionNueva(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: AbrirEnPresentacionNueva,
  ) {
    await this.assert(actorId, organizationId, "CATALOG_MANAGE");
    await this.assert(actorId, organizationId, "INVENTORY_MANAGE");
    const payloadHash = huellaAperturaNueva(input);
    return this.prisma.$transaction(async (tx) => {
      // La misma clave que la apertura de Inventario: un requestId, una apertura.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`split:${organizationId}:${input.requestId}`}, 0))`;
      const previous = await tx.stockSplit.findUnique({
        where: {
          organizationId_requestId: {
            organizationId,
            requestId: input.requestId,
          },
        },
      });
      if (previous) {
        if (
          previous.payloadHash !== payloadHash ||
          previous.branchId !== branchId
        )
          throw new ConflictException(
            "Esta apertura ya se usó con otros datos. Actualizá el inventario.",
          );
        return {
          id: previous.id,
          sourceLotId: previous.sourceLotId,
          targetLotId: previous.targetLotId,
          targetProductId: previous.targetProductId,
          boxes: previous.boxes,
          units: previous.boxes * previous.factor,
        };
      }
      const lot = await tx.productLot.findFirst({
        where: { id: input.lotId, organizationId, branchId },
        select: { productId: true },
      });
      if (!lot) throw new NotFoundException("El lote no está disponible.");
      const caja = await tx.product.findFirstOrThrow({
        where: { id: lot.productId, organizationId },
      });
      // Precio fraccionado (SISTEMA-137): con la referencia de la caja (y su
      // precio automático) la presentación la copia y la actualización de las
      // 9 y las 17 le cambia el precio junto con la caja. Un blíster ya
      // fraccionado se abre sobre la misma base (precioDeOrigen). Con precio a
      // mano o sin referencia, la base es el precio de hoy.
      // Sólo medicamentos que dicen cuántas unidades traen: ni un
      // acondicionador de 500 ml ni un suplemento x 90 (SISTEMA-137).
      if (
        !caja.isMedication ||
        caja.saleUnit === "UNIT" ||
        unidadesDelEnvase(caja.presentation, caja.name) === null
      )
        throw new BadRequestException(
          `${caja.name} no se vende suelto: sólo se abren medicamentos que dicen cuántas unidades traen.`,
        );
      const precioCaja = await tx.productPrice.findFirst({
        where: {
          productId: caja.id,
          priceList: { is: { organizationId, name: "Precio general" } },
        },
        select: { amountMinor: true },
      });
      const origen = precioDeOrigen(caja, precioCaja?.amountMinor ?? null);
      const base = origen.base;
      if (!base)
        throw new BadRequestException(
          `${caja.name} no tiene precio: cargalo antes de abrirlo.`,
        );
      const divisor = origen.divisor * input.factor;
      if (divisor > 1_000_000)
        throw new BadRequestException(
          "Son demasiadas unidades para repartir el precio.",
        );
      const conReferencia = origen.conReferencia;
      const nuevo = await this.crearEnTx(
        tx,
        actorId,
        organizationId,
        {
          name: input.name.trim().replace(/\s+/g, " "),
          presentation: input.presentation?.trim() || undefined,
          saleUnit: input.saleUnit,
          priceDivisor: divisor,
          priceMarkupBps: recargoCombinado(origen.markupBps, input.markupBps),
          // crearEnTx calcula el precio con la base y el divisor.
          priceMinor: 0,
          ...(conReferencia
            ? {
                externalReferenceSource: caja.externalReferenceSource as
                  "official" | "preciosderemedios" | "alfabeta" | "listas",
                externalReferenceName: caja.externalReferenceName!,
                externalReferencePresentation:
                  caja.externalReferencePresentation ?? undefined,
                externalReferenceBarcode:
                  caja.externalReferenceBarcode ?? undefined,
                externalReferencePriceMinor: Number(base),
              }
            : { priceBaseMinor: Number(base) }),
          // Lo demás es el mismo producto que la caja.
          isMedication: caja.isMedication,
          isGeneric: caja.isGeneric,
          brand: caja.brand ?? undefined,
          categoryId: caja.categoryId ?? undefined,
          laboratoryId: caja.laboratoryId ?? undefined,
          activeIngredient: caja.activeIngredient ?? undefined,
          pharmaceuticalForm: caja.pharmaceuticalForm ?? undefined,
          concentration: caja.concentration ?? undefined,
          prescriptionRequired: caja.prescriptionRequired,
          vatRate: caja.vatRate,
        },
        { isMedication: caja.isMedication, imageContent: undefined },
      );
      // Sin vínculo, la nueva queda como la presentación de la caja. Con
      // vínculo (ej. ya se abre en blíster y ahora se crea la unidad) el
      // vínculo no cambia, igual que al elegir otra presentación al abrir.
      if (!caja.splitTargetProductId)
        await this.vincularApertura(tx, actorId, organizationId, caja.id, {
          splitTargetProductId: nuevo.id,
          splitFactor: input.factor,
        });
      return abrirCajasEnTx(
        tx,
        { actorId, organizationId, branchId },
        {
          requestId: input.requestId,
          lotId: input.lotId,
          boxes: input.boxes,
          targetProductId: nuevo.id,
          factor: input.factor,
          payloadHash,
        },
      );
    });
  }

  /** Validaciones del alta, antes de la transacción (SISTEMA-79). */
  async prepararAlta(
    db: Pick<Prisma.TransactionClient, "category" | "laboratory">,
    organizationId: string,
    input: {
      generateInternalBarcode?: boolean;
      brand?: string;
      isMedication?: boolean;
      isGeneric?: boolean;
      sinLote?: boolean;
      sinVencimiento?: boolean;
      priceDivisor?: number | null;
      priceMarkupBps?: number;
      priceBaseMinor?: number | null;
      imageDataUrl?: string;
      name: string;
      categoryId?: string;
      laboratoryId?: string;
      laboratoryName?: string;
      barcode?: string;
      priceMinor: number;
      activeIngredient?: string;
      pharmaceuticalForm?: string;
      concentration?: string;
      presentation?: string;
      externalReferenceSource?:
        "official" | "preciosderemedios" | "alfabeta" | "listas";
      externalReferenceName?: string;
      externalReferencePresentation?: string;
      externalReferenceBarcode?: string;
      externalReferencePriceMinor?: number;
      saleUnit?: "BOX" | "BLISTER" | "UNIT";
      description?: string;
      descripcionCatalogo?: string;
      prescriptionRequired?: boolean;
      priceManual?: boolean;
      aumentoPvpMinor?: number | null;
      manualCostMinor?: number | null;
      vatRate?: AlicuotaIva | null;
      splitTargetProductId?: string | null;
      splitFactor?: number | null;
      equivalentBarcodes?: string[];
    },
  ) {
    const isMedication =
      input.isMedication ??
      Boolean(input.externalReferenceSource || input.prescriptionRequired);
    if (
      !isMedication &&
      (input.externalReferenceSource || input.prescriptionRequired)
    )
      throw new BadRequestException(
        "Activá Es medicamento antes de vincular una referencia medicinal o indicar receta.",
      );
    if (isMedication && input.externalReferenceSource)
      assertMedicineReferenceBarcode(
        input.barcode,
        input.externalReferenceBarcode,
      );
    const [category, laboratory] = await Promise.all([
      input.categoryId
        ? db.category.findFirst({
            where: { id: input.categoryId, organizationId, active: true },
          })
        : undefined,
      input.laboratoryId
        ? db.laboratory.findFirst({
            where: { id: input.laboratoryId, organizationId, active: true },
          })
        : undefined,
    ]);
    if (input.categoryId && !category)
      throw new NotFoundException("La categoría no está disponible.");
    if (input.laboratoryId && !laboratory)
      throw new NotFoundException("El laboratorio no está disponible.");
    const imageContent =
      input.imageDataUrl == null
        ? undefined
        : decodeProductImage(input.imageDataUrl);
    return { isMedication, imageContent };
  }

  /** El alta dentro de una transacción; sin conexión, con el id de la PC. */
  async crearEnTx(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    input: {
      generateInternalBarcode?: boolean;
      brand?: string;
      isMedication?: boolean;
      isGeneric?: boolean;
      sinLote?: boolean;
      sinVencimiento?: boolean;
      priceDivisor?: number | null;
      priceMarkupBps?: number;
      priceBaseMinor?: number | null;
      imageDataUrl?: string;
      name: string;
      categoryId?: string;
      laboratoryId?: string;
      laboratoryName?: string;
      barcode?: string;
      priceMinor: number;
      activeIngredient?: string;
      pharmaceuticalForm?: string;
      concentration?: string;
      presentation?: string;
      externalReferenceSource?:
        "official" | "preciosderemedios" | "alfabeta" | "listas";
      externalReferenceName?: string;
      externalReferencePresentation?: string;
      externalReferenceBarcode?: string;
      externalReferencePriceMinor?: number;
      saleUnit?: "BOX" | "BLISTER" | "UNIT";
      description?: string;
      descripcionCatalogo?: string;
      prescriptionRequired?: boolean;
      priceManual?: boolean;
      aumentoPvpMinor?: number | null;
      manualCostMinor?: number | null;
      vatRate?: AlicuotaIva | null;
      splitTargetProductId?: string | null;
      splitFactor?: number | null;
      equivalentBarcodes?: string[];
    },
    {
      isMedication,
      imageContent,
    }: Awaited<ReturnType<CatalogService["prepararAlta"]>>,
    id?: string,
    /** Talle y color de un modelo (SISTEMA-184, `modelos.service.ts`). */
    combinacion?: {
      modeloId: string;
      talle: string | null;
      color: string | null;
    },
  ) {
    const laboratoryId = input.laboratoryId
      ? input.laboratoryId
      : input.laboratoryName?.trim()
        ? (
            await tx.laboratory.upsert({
              where: {
                organizationId_name: {
                  organizationId,
                  name: input.laboratoryName.trim(),
                },
              },
              update: { active: true },
              create: {
                organizationId,
                name: input.laboratoryName.trim(),
              },
            })
          ).id
        : undefined;
    const priceList = await tx.priceList.upsert({
      where: {
        organizationId_name: { organizationId, name: "Precio general" },
      },
      update: {},
      create: { organizationId, name: "Precio general" },
    });
    const priceManual = input.priceManual ?? false;
    const saleUnit = input.saleUnit ?? "BOX";
    const pvp =
      input.externalReferencePriceMinor === undefined
        ? null
        : BigInt(input.externalReferencePriceMinor);
    const aumento = resolverAumento({
      antes: null,
      despues: {
        externalReferenceSource: input.externalReferenceSource ?? null,
        externalReferenceName: input.externalReferenceName?.trim() || null,
        externalReferencePresentation:
          input.externalReferencePresentation?.trim() ?? null,
        externalReferencePriceMinor: pvp,
        priceManual,
        priceDivisor: input.priceDivisor ?? null,
        saleUnit,
      },
      pedido: input.aumentoPvpMinor,
      precio: input.priceMinor,
      precioActual: null,
      unidadEsElEnvase:
        saleUnit === "UNIT" &&
        Boolean(input.externalReferenceSource) &&
        (await moduloApagado(tx, organizationId, "MEDICAMENTOS")),
    });
    const product = await tx.product.create({
      data: {
        ...aumento,
        // Sin conexión, el id es la clave de la PC (SISTEMA-79).
        ...(id ? { id } : {}),
        ...combinacion,
        isMedication,
        isGeneric: isMedication && input.isGeneric === true,
        sinLote: !isMedication && input.sinLote === true,
        sinVencimiento: !isMedication && input.sinVencimiento === true,
        brand: input.brand?.trim().replace(/\s+/g, " ") || null,
        priceDivisor: input.priceDivisor,
        priceMarkupBps: input.priceDivisor ? (input.priceMarkupBps ?? 0) : 0,
        priceBaseMinor:
          input.priceDivisor && input.priceBaseMinor != null
            ? BigInt(input.priceBaseMinor)
            : null,
        organizationId,
        name: input.name.trim(),
        categoryId: input.categoryId,
        laboratoryId,
        activeIngredient: input.activeIngredient?.trim(),
        pharmaceuticalForm:
          input.pharmaceuticalForm === undefined
            ? undefined
            : formaFarmaceutica(input.pharmaceuticalForm),
        concentration: input.concentration?.trim(),
        presentation: input.presentation?.trim(),
        externalReferenceSource: input.externalReferenceSource,
        externalReferenceName: input.externalReferenceName?.trim(),
        externalReferencePresentation:
          input.externalReferencePresentation?.trim(),
        externalReferenceBarcode: input.externalReferenceBarcode?.trim(),
        externalReferencePriceMinor:
          input.externalReferencePriceMinor === undefined
            ? undefined
            : BigInt(input.externalReferencePriceMinor),
        externalReferenceCheckedAt: input.externalReferenceSource
          ? new Date()
          : undefined,
        saleUnit: input.saleUnit,
        priceManual,
        manualCostMinor:
          input.manualCostMinor == null ? null : BigInt(input.manualCostMinor),
        vatRate: input.vatRate ?? ivaPredeterminado(isMedication),
        description: input.description?.trim(),
        descripcionCatalogo: input.descripcionCatalogo?.trim() || null,
        prescriptionRequired: input.prescriptionRequired,
      },
    });
    if (input.splitTargetProductId || input.splitFactor)
      await this.vincularApertura(tx, actorId, organizationId, product.id, {
        splitTargetProductId: input.splitTargetProductId ?? null,
        splitFactor: input.splitFactor ?? null,
      });
    if (input.barcode)
      await tx.productBarcode.create({
        data: {
          organizationId,
          productId: product.id,
          code: input.barcode.trim(),
          primary: true,
        },
      });
    const base =
      input.externalReferenceSource && input.externalReferenceName
        ? input.externalReferencePriceMinor
        : input.priceBaseMinor;
    const initialPrice =
      input.priceDivisor != null
        ? fractionalPrice(
            base == null ? null : BigInt(base),
            input.priceDivisor,
            input.priceMarkupBps ?? 0,
          )
        : aumento.aumentoPvpMinor !== null && pvp !== null
          ? expectedSalePrice(pvp, product)!
          : BigInt(input.priceMinor);
    await tx.productPrice.create({
      data: {
        productId: product.id,
        priceListId: priceList.id,
        amountMinor: initialPrice,
      },
    });
    if (input.priceDivisor != null)
      await tx.auditLog.create({
        data: {
          actorId,
          organizationId,
          entityType: "PRODUCT",
          entityId: product.id,
          action: "PRODUCT_FRACTIONAL_PRICE_CONFIGURED",
          after: {
            divisor: input.priceDivisor,
            markupBps: input.priceMarkupBps ?? 0,
            baseMinor: base?.toString() ?? null,
            amountMinor: initialPrice.toString(),
          },
        },
      });
    await saveProductImage(
      tx,
      organizationId,
      product.id,
      actorId,
      imageContent,
    );
    if (input.generateInternalBarcode)
      await internalBarcode(tx, actorId, organizationId, product.id, true);
    // El envase importado queda asociado en la misma transacción: si un
    // código choca con otro producto no se crea nada.
    for (const code of input.equivalentBarcodes ?? [])
      await addEquivalentBarcode(tx, actorId, organizationId, product.id, code);
    return { id: product.id };
  }

  async assertPermission(
    actorId: string,
    organizationId: string,
    code: string,
  ) {
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    if (
      !membership?.active ||
      !membership.roles.some(({ role }) =>
        role.permissions.some(({ permission }) => permission.code === code),
      )
    )
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }

  private async assert(actorId: string, organizationId: string, code: string) {
    return this.assertPermission(actorId, organizationId, code);
  }

  /** Si el usuario ve costos (COST_READ): el costo a mano es un costo. */
  async veCostos(actorId: string, organizationId: string) {
    return this.assertPermission(actorId, organizationId, "COST_READ").then(
      () => true,
      () => false,
    );
  }

  /** Cargar o cambiar el costo a mano pide permiso de costos (SISTEMA-132). */
  private async permisoDelCostoManual(
    actorId: string,
    organizationId: string,
    input: { manualCostMinor?: number | null },
  ) {
    if (input.manualCostMinor !== undefined)
      await this.assert(actorId, organizationId, "COST_READ");
  }
}

/** Código principal de un producto (para la auditoría de la edición). */
async function primaryCode(tx: Prisma.TransactionClient, productId: string) {
  return (
    (
      await tx.productBarcode.findFirst({
        where: { productId, primary: true },
        select: { code: true },
      })
    )?.code ?? null
  );
}

/** Precio general de un producto (para la auditoría de la edición). */
async function generalPrice(
  tx: Prisma.TransactionClient,
  organizationId: string,
  productId: string,
) {
  const price = await tx.productPrice.findFirst({
    where: {
      productId,
      priceList: { organizationId, name: "Precio general" },
    },
    select: { amountMinor: true },
  });
  return price?.amountMinor.toString() ?? null;
}
