import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Header,
  ParseUUIDPipe,
  Param,
  Patch,
  Post,
  Req,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsUUID,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
  MaxLength,
  Matches,
  Max,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { partesPedidas } from "./catalogo-por-partes";
import {
  idsDeProductos,
  type FiltroStock,
  type FiltroVencimiento,
} from "./busqueda-productos";
import { Type } from "class-transformer";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { CatalogPriceRefreshService } from "./catalog-price-refresh.service";
import { CatalogService } from "./catalog.service";
import {
  CATEGORY_ICONS,
  CATEGORY_COLORS,
  type CategoryIcon,
  type CategoryColor,
} from "@gestion/contracts";
import {
  PriceListUpdates,
  PriceChangesDto,
  PricePreviewDto,
} from "./price-list-updates";
import {
  AjusteMasivoDto,
  AjusteMasivoPrecios,
  AplicarAjusteDto,
} from "./ajuste-masivo-precios";
import { AllowWhenReadOnly } from "../platform/subscription-gate";
import { ALICUOTAS_IVA, type AlicuotaIva } from "@gestion/fiscal";
type SaleUnitValue = "BOX" | "BLISTER" | "UNIT";
/** Abrir cajas en una presentación nueva, desde Ventas (SISTEMA-137). */
class AbrirEnPresentacionNuevaDto {
  @IsUUID() requestId!: string;
  @IsUUID() lotId!: string;
  @IsInt() @Min(1) @Max(1000000) boxes!: number;
  @IsInt() @Min(2) @Max(1000) factor!: number;
  @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @IsOptional() @IsString() @MaxLength(200) presentation?: string;
  @IsIn(["BLISTER", "UNIT"]) saleUnit!: "BLISTER" | "UNIT";
  // Recargo sobre el precio repartido, en puntos básicos (1000 = 10 %).
  @IsInt() @Min(0) @Max(1000000) markupBps!: number;
}
class EliminarProductoQuery {
  /** Unidades que el usuario aceptó dar de baja al eliminar (SISTEMA-195). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stockConfirmado?: number;
}
class EquivalentBarcodeDto {
  @IsString() @MinLength(8) @MaxLength(14) code!: string;
}
class ProponerCodigoInternoDto {
  @IsOptional() @IsUUID() productId?: string;
}
export class CreateProductDto {
  /**
   * Id con el que se crea: el propuesto con el código interno o el que eligió
   * la PC, para no crear dos veces el mismo si se pierde la respuesta
   * (SISTEMA-216).
   */
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsBoolean() generateInternalBarcode?: boolean;
  @IsOptional() @IsString() @MaxLength(120) brand?: string;
  @IsOptional() @IsBoolean() isMedication?: boolean;
  @IsOptional() @IsBoolean() isGeneric?: boolean;
  @IsOptional() @IsBoolean() sinLote?: boolean;
  @IsOptional() @IsBoolean() sinVencimiento?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(1000000) priceDivisor?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(1000000) priceMarkupBps?: number;
  @IsOptional() @IsInt() @Min(0) @Max(999999999999) priceBaseMinor?:
    number | null;
  @IsOptional() @IsString() @MaxLength(82000) imageDataUrl?: string;
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsString() laboratoryId?: string;
  @IsOptional() @IsString() @MinLength(2) laboratoryName?: string;
  @IsOptional() @IsString() barcode?: string;
  @IsInt() @Min(0) priceMinor!: number;
  @IsOptional() @IsString() activeIngredient?: string;
  @IsOptional() @IsString() pharmaceuticalForm?: string;
  @IsOptional() @IsString() concentration?: string;
  @IsOptional() @IsString() presentation?: string;
  @IsOptional()
  @IsIn(["official", "preciosderemedios", "alfabeta", "listas"])
  externalReferenceSource?:
    "official" | "preciosderemedios" | "alfabeta" | "listas";
  @IsOptional() @IsString() @MinLength(2) externalReferenceName?: string;
  @IsOptional() @IsString() externalReferencePresentation?: string;
  @IsOptional() @IsString() externalReferenceBarcode?: string;
  @IsOptional() @IsInt() @Min(0) externalReferencePriceMinor?: number;
  @IsOptional() @IsIn(["BOX", "BLISTER", "UNIT"]) saleUnit?: SaleUnitValue;
  @IsOptional() @IsString() description?: string;
  /** La que ve el cliente en el catálogo online (SISTEMA-204). */
  @IsOptional() @IsString() @MaxLength(2000) descripcionCatalogo?: string;
  @IsOptional() @IsBoolean() prescriptionRequired?: boolean;
  @IsOptional() @IsBoolean() priceManual?: boolean;
  /**
   * PVP con el que se puso `priceMinor` (SISTEMA-205): el precio lo sigue en esa
   * proporción. null: igual al PVP.
   */
  @IsOptional() @IsInt() @Min(1) @Max(999999999999) aumentoPvpMinor?:
    number | null;
  /** Costo a mano mientras el producto no tiene compras (SISTEMA-132, de DRO-17). */
  @IsOptional() @IsInt() @Min(0) @Max(999999999999) manualCostMinor?:
    number | null;
  /** IVA del producto (SISTEMA-132): con él factura una empresa inscripta. */
  @IsOptional() @IsIn([...ALICUOTAS_IVA, null]) vatRate?: AlicuotaIva | null;
  @IsOptional() @IsUUID() splitTargetProductId?: string | null;
  @IsOptional() @IsInt() @Min(2) @Max(1000) splitFactor?: number | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(14, { each: true })
  equivalentBarcodes?: string[];
}
/** Unidades con las que nace un producto (SISTEMA-183): como Recibir. */
class StockInicialDto {
  @IsUUID() branchId!: string;
  // null: Sin proveedor.
  @ValidateIf((_object, value: unknown) => value !== null)
  @IsUUID()
  supplierId!: string | null;
  @IsString() @MinLength(1) lotNumber!: string;
  @IsInt() @Min(1) quantity!: number;
  @IsInt() @Min(0) unitCostMinor!: number;
  @IsOptional() @IsDateString() expiresAt?: string;
  /** Clave del ingreso: la misma que usa la PC si queda en su bandeja. */
  @IsOptional() @IsUUID() requestId?: string;
}
/** Sin conexión no lleva stock: el ingreso viaja como otra operación. */
class AltaDeProductoDto extends CreateProductDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => StockInicialDto)
  stockInicial?: StockInicialDto;
}
class LaboratoryLogoDto {
  @IsString() @MaxLength(82000) dataUrl!: string;
}
class CreateNamedCatalogItemDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
}
class CreateCategoryDto extends CreateNamedCatalogItemDto {
  @IsOptional() @IsUUID() parentId?: string | null;
  @IsOptional() @IsIn(CATEGORY_COLORS) color?: CategoryColor;
  @IsOptional() @IsIn(CATEGORY_ICONS) icon?: CategoryIcon;
}
class CategoryIconDto {
  @IsOptional() @IsIn(CATEGORY_COLORS) color?: CategoryColor;
  @IsIn(CATEGORY_ICONS) icon!: CategoryIcon;
}
class CreatePriceListDto extends CreateNamedCatalogItemDto {
  @IsOptional() @IsBoolean() includeAll?: boolean;
}
class UpdatePriceListDto extends CreateNamedCatalogItemDto {
  @IsOptional() @IsUUID() fallbackPriceListId?: string | null;
}
class SetPriceDto {
  @IsInt() @Min(0) amountMinor!: number;
}
class UpdateProductStatusDto {
  @IsBoolean() active!: boolean;
}
export class BranchProductChangeDto {
  @IsOptional() @IsDateString() expectedUpdatedAt?: string | null;
  @IsIn(["ACTIVE", "ARCHIVED", "DELETED"]) status!:
    "ACTIVE" | "ARCHIVED" | "DELETED";
  @IsIn(["ACTIVE", "ARCHIVED", "DELETED"]) expectedStatus!:
    "ACTIVE" | "ARCHIVED" | "DELETED";
  @IsString() @MinLength(3) @MaxLength(300) reason!: string;
  @IsOptional() @IsInt() @Min(0) expectedStock?: number;
  @IsOptional() @IsBoolean() confirmStockWriteOff?: boolean;
}
class CatalogBranchQuery {
  @IsOptional() @IsUUID() branchId?: string;
}
/** Catálogo por partes (SISTEMA-74): versión del diccionario que tiene la PC. */
class CatalogVersionsQuery extends CatalogBranchQuery {
  @IsOptional() @IsString() @MaxLength(40) diccionario?: string;
}
/** Partes pedidas: "0a,1f,..." (hasta 32). */
class CatalogPartsQuery extends CatalogBranchQuery {
  @IsString()
  @Matches(/^[0-9a-f]{2}(,[0-9a-f]{2}){0,31}$/)
  partes!: string;
}
/** Códigos y nombres de los renglones de una factura (SISTEMA-177). */
class ReconocerProductosDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  codigos!: string[];
  @IsArray()
  @ArrayMaxSize(300)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  nombres!: string[];
}
/** Avisos de stock: la sucursal y el mínimo de aviso (SISTEMA-177). */
class AlertasDeStockQuery {
  @IsUUID() branchId!: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  minimo?: number;
}
/** Ficha de venta (SISTEMA-177): siempre de una sucursal. */
class FichaVersionesQuery {
  @IsUUID() branchId!: string;
  @IsOptional() @IsString() @MaxLength(40) diccionario?: string;
}
/** Partes de la ficha: "0a,1f,..." (hasta 8). */
class FichaPartesQuery {
  @IsUUID() branchId!: string;
  @IsString()
  @Matches(/^[0-9a-f]{2}(,[0-9a-f]{2}){0,7}$/)
  partes!: string;
}
/** Búsqueda de productos en el servidor (SISTEMA-177). */
class BuscarProductosQuery extends CatalogBranchQuery {
  @IsOptional() @IsString() @MaxLength(200) texto?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() laboratoryId?: string;
  @IsOptional() @IsIn(["active", "inactive"]) estado?: "active" | "inactive";
  @IsOptional() @IsIn(["available", "out", "low"]) stock?: FiltroStock;
  @IsOptional()
  @IsIn(["expired", "expiring", "expiring-60", "expiring-30", "undated"])
  vencimiento?: FiltroVencimiento;
  @IsOptional() @IsString() @MaxLength(60) lote?: string;
  @IsOptional() @IsIn(["1"]) conOferta?: "1";
  @IsOptional() @IsIn(["1"]) generico?: "1";
  @IsOptional() @IsIn(["inventario"]) orden?: "inventario";
  /** Un renglón por modelo con talles y colores (Ventas). */
  @IsOptional() @IsIn(["modelo"]) agrupar?: "modelo";
  @IsOptional() @IsString() @MaxLength(120) marca?: string;
  @IsOptional() @IsIn(["medicine", "other"]) tipo?: "medicine" | "other";
  @IsOptional() @IsIn(["linked", "unlinked"]) referencia?:
    "linked" | "unlinked";
  @IsOptional() @IsIn(["with", "without"]) imagen?: "with" | "without";
  @IsOptional() @IsIn(["with", "without", "internal", "package"]) codigo?:
    "with" | "without" | "internal" | "package";
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  pagina?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  porPagina?: number;
}
/** Productos de una lista, o los que no están () para agregarlos. */
class ProductosDeListaQuery extends BuscarProductosQuery {
  @IsOptional() @IsIn(["1"]) fuera?: "1";
}
/** Productos por id: "id,id,..." (hasta 200). */
class ProductosPorIdsQuery extends CatalogBranchQuery {
  @IsString()
  @Matches(/^[0-9a-f-]{36}(,[0-9a-f-]{36}){0,199}$/i)
  ids!: string;
}
class ProductoPorCodigoQuery extends CatalogBranchQuery {
  @IsString() @MinLength(1) @MaxLength(80) codigo!: string;
}
export class UpdateProductDto {
  @IsOptional() @IsBoolean() generateInternalBarcode?: boolean;
  @IsOptional() @IsString() @MaxLength(120) brand?: string | null;
  @IsOptional() @IsBoolean() isMedication?: boolean;
  @IsOptional() @IsBoolean() isGeneric?: boolean;
  @IsOptional() @IsBoolean() sinLote?: boolean;
  @IsOptional() @IsBoolean() sinVencimiento?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(1000000) priceDivisor?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(1000000) priceMarkupBps?: number;
  @IsOptional() @IsInt() @Min(0) @Max(999999999999) priceBaseMinor?:
    number | null;
  @IsOptional() @IsString() @MaxLength(82000) imageDataUrl?: string | null;
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() categoryId?: string | null;
  @IsOptional() @IsString() laboratoryId?: string | null;
  @IsOptional() @IsString() barcode?: string;
  @IsOptional() @IsInt() @Min(0) priceMinor?: number;
  @IsOptional() @IsString() activeIngredient?: string;
  @IsOptional() @IsString() pharmaceuticalForm?: string;
  @IsOptional() @IsString() concentration?: string;
  @IsOptional() @IsString() presentation?: string;
  @IsOptional()
  @IsIn(["official", "preciosderemedios", "alfabeta", "listas"])
  externalReferenceSource?:
    "official" | "preciosderemedios" | "alfabeta" | "listas" | null;
  @IsOptional() @IsString() @MinLength(2) externalReferenceName?: string | null;
  @IsOptional() @IsString() externalReferencePresentation?: string | null;
  @IsOptional() @IsString() externalReferenceBarcode?: string | null;
  @IsOptional() @IsInt() @Min(0) externalReferencePriceMinor?: number | null;
  @IsOptional() @IsIn(["BOX", "BLISTER", "UNIT"]) saleUnit?: SaleUnitValue;
  @IsOptional() @IsString() description?: string;
  /** La que ve el cliente en el catálogo online (SISTEMA-204). */
  @IsOptional() @IsString() @MaxLength(2000) descripcionCatalogo?: string;
  @IsOptional() @IsBoolean() prescriptionRequired?: boolean;
  @IsOptional() @IsBoolean() priceManual?: boolean;
  /**
   * PVP con el que se puso `priceMinor` (SISTEMA-205): el precio lo sigue en esa
   * proporción. null: igual al PVP.
   */
  @IsOptional() @IsInt() @Min(1) @Max(999999999999) aumentoPvpMinor?:
    number | null;
  /** Costo a mano mientras el producto no tiene compras (SISTEMA-132, de DRO-17). */
  @IsOptional() @IsInt() @Min(0) @Max(999999999999) manualCostMinor?:
    number | null;
  /** IVA del producto (SISTEMA-132): con él factura una empresa inscripta. */
  @IsOptional() @IsIn([...ALICUOTAS_IVA, null]) vatRate?: AlicuotaIva | null;
  @IsOptional() @IsUUID() splitTargetProductId?: string | null;
  @IsOptional() @IsInt() @Min(2) @Max(1000) splitFactor?: number | null;
}
@Controller("organizations/:organizationId/catalog")
@UseGuards(JwtAccessGuard)
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly priceRefresh: CatalogPriceRefreshService,
    private readonly priceUpdates: PriceListUpdates,
    private readonly ajusteMasivo: AjusteMasivoPrecios,
  ) {}
  /** Versión de cada parte del catálogo, para que la PC pida sólo lo que cambió. */
  @Get("products/versiones") catalogVersions(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: CatalogVersionsQuery,
  ) {
    return this.catalog.catalogVersions(
      request.auth!.sub,
      id,
      query.branchId,
      query.diccionario,
    );
  }
  /** Productos de algunas partes del catálogo (SISTEMA-74). */
  @Get("products/partes") catalogParts(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: CatalogPartsQuery,
  ) {
    let partes: string[];
    try {
      partes = partesPedidas(query.partes);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "Partes inválidas.",
      );
    }
    return this.catalog.catalogParts(
      request.auth!.sub,
      id,
      query.branchId,
      partes,
    );
  }
  /** Ficha de venta por partes, para buscar y vender sin conexión (SISTEMA-177). */
  @Get("ficha/versiones") fichaVersiones(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: FichaVersionesQuery,
  ) {
    return this.catalog.fichaVersiones(
      request.auth!.sub,
      id,
      query.branchId,
      query.diccionario,
    );
  }
  @Get("ficha/partes") fichaPartes(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: FichaPartesQuery,
  ) {
    return this.catalog.fichaPartes(request.auth!.sub, id, query.branchId, [
      ...new Set(query.partes.split(",")),
    ]);
  }
  /** Una página del catálogo filtrada, contada y ordenada (SISTEMA-177). */
  @Get("products/buscar") buscarProductos(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: BuscarProductosQuery,
  ) {
    const { conOferta, generico, orden, agrupar, ...resto } = query;
    return this.catalog.buscarProductos(request.auth!.sub, id, {
      ...resto,
      agrupar: agrupar === "modelo",
      conOferta: conOferta === "1",
      generico: generico === "1",
      inventario: orden === "inventario",
    });
  }
  /** Candidatos para reconocer los renglones de una factura (SISTEMA-177). */
  @AllowWhenReadOnly()
  @Post("products/reconocer")
  reconocerProductos(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: ReconocerProductosDto,
  ) {
    return this.catalog.candidatosParaReconocer(
      request.auth!.sub,
      id,
      body.branchId,
      body.codigos,
      body.nombres,
    );
  }
  /** Avisos de stock de la campanita (SISTEMA-177). */
  @Get("products/alertas") alertasDeStock(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: AlertasDeStockQuery,
  ) {
    return this.catalog.alertasDeStock(
      request.auth!.sub,
      id,
      query.branchId,
      // Sin mínimo, el de cada producto en la sucursal (SISTEMA-178).
      query.minimo,
    );
  }
  /** Indicadores de Productos de la sucursal (SISTEMA-177). */
  @Get("products/metricas") metricasProductos(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.catalog.metricasProductos(request.auth!.sub, id, branchId);
  }
  /** Productos por id, para carritos, renglones e historiales (SISTEMA-177). */
  @Get("products/por-ids") productosPorIds(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: ProductosPorIdsQuery,
  ) {
    return this.catalog.productosPorIds(request.auth!.sub, id, query.branchId, [
      ...new Set(query.ids.toLowerCase().split(",")),
    ]);
  }
  /** El producto de un código de barras, o null (SISTEMA-177). */
  @Get("products/por-codigo") async productoPorCodigo(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: ProductoPorCodigoQuery,
  ) {
    return {
      producto: await this.catalog.productoPorCodigo(
        request.auth!.sub,
        id,
        query.branchId,
        query.codigo,
      ),
    };
  }
  @Get("products") list(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: CatalogBranchQuery,
  ) {
    return this.catalog.list(request.auth!.sub, id, query.branchId);
  }
  @Patch("branches/:branchId/products/:productId/state") branchProductState(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Body() body: BranchProductChangeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.changeBranchProduct(
      request.auth!.sub,
      organizationId,
      branchId,
      productId,
      body,
    );
  }
  @Post("branches/:branchId/aperturas-nuevas") abrirEnPresentacionNueva(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Body() body: AbrirEnPresentacionNuevaDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.abrirEnPresentacionNueva(
      request.auth!.sub,
      organizationId,
      branchId,
      body,
    );
  }
  @Get("options") options(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.options(request.auth!.sub, id);
  }
  // Sólo propone el código para verlo e imprimirlo: no guarda nada. Es POST
  // para que la copia sin conexión no repita una propuesta vieja.
  @Post("internal-barcode/propuesta") @HttpCode(200) proponerCodigoInterno(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: ProponerCodigoInternoDto,
  ) {
    return this.catalog.proponerCodigoInterno(
      request.auth!.sub,
      organizationId,
      body.productId,
    );
  }
  @Get("products/:productId/internal-barcode") internalBarcode(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.internalBarcode(
      request.auth!.sub,
      organizationId,
      productId,
      false,
    );
  }
  // Códigos equivalentes (SISTEMA-20): EAN de un envase importado del mismo
  // medicamento, asociado al producto nacional.
  @Post("products/:productId/equivalent-barcodes") addEquivalentBarcode(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Body() body: EquivalentBarcodeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.addEquivalentBarcode(
      request.auth!.sub,
      organizationId,
      productId,
      body.code,
    );
  }
  @Delete("products/:productId/equivalent-barcodes/:code")
  removeEquivalentBarcode(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Param("code") code: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.removeEquivalentBarcode(
      request.auth!.sub,
      organizationId,
      productId,
      code,
    );
  }
  @Get("products/:productId/image")
  @Header("Cache-Control", "private, no-store")
  productImage(
    @Param("organizationId") organizationId: string,
    @Param("productId", new ParseUUIDPipe()) productId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.productImage(
      request.auth!.sub,
      organizationId,
      productId,
    );
  }
  @AllowWhenReadOnly()
  @Post("default-categories")
  ensureDefaultCategories(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.ensureDefaultCategories(request.auth!.sub, id);
  }
  @Get("medicine-status") async medicineStatus(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.catalog.assertPermission(request.auth!.sub, id, "CATALOG_READ");
    return this.priceRefresh.medicineCatalogStatus();
  }
  @Post("price-references/refresh") async refreshPriceReferences(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      id,
      "CATALOG_MANAGE",
    );
    return this.priceRefresh.refreshAll(id);
  }
  @Get("price-lists") priceLists(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query("sinPrecios") sinPrecios?: string,
  ) {
    return this.catalog.priceLists(request.auth!.sub, id, sinPrecios === "1");
  }
  /** Productos de una lista con su precio, por página (SISTEMA-177). */
  @Get("price-lists/:priceListId/productos") productosDeLista(
    @Param("organizationId") id: string,
    @Param("priceListId", ParseUUIDPipe) priceListId: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: ProductosDeListaQuery,
  ) {
    const {
      conOferta,
      fuera,
      generico,
      orden: _orden,
      agrupar: _agrupar,
      ...resto
    } = query;
    void _orden;
    void _agrupar;
    return this.catalog.productosDeLista(request.auth!.sub, id, priceListId, {
      ...resto,
      conOferta: conOferta === "1",
      generico: generico === "1",
      fuera: fuera === "1",
    });
  }
  /** Renglones del PDF de una lista (SISTEMA-177). */
  @Get("price-lists/:priceListId/exportar") exportarLista(
    @Param("organizationId") id: string,
    @Param("priceListId", ParseUUIDPipe) priceListId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.exportarLista(request.auth!.sub, id, priceListId);
  }
  @Get("effective-prices") effectivePrices(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Query("customerId") customerId?: string,
    @Query("priceListId") priceListId?: string,
    @Query("productIds") productIds?: string,
  ) {
    const ids = idsDeProductos(productIds);
    return this.priceUpdates.effective(
      request.auth!.sub,
      id,
      customerId,
      priceListId,
      ids,
    );
  }
  @AllowWhenReadOnly()
  @Post("price-lists/:priceListId/preview")
  previewPrices(
    @Param("organizationId") id: string,
    @Param("priceListId") listId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: PricePreviewDto,
  ) {
    return this.priceUpdates.preview(request.auth!.sub, id, listId, body);
  }
  /** Ajuste masivo hecho por la base (SISTEMA-175): cuántos y ejemplos. */
  @AllowWhenReadOnly()
  @Post("price-lists/:priceListId/ajuste/vista-previa")
  vistaPreviaAjuste(
    @Param("organizationId") id: string,
    @Param("priceListId") listId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: AjusteMasivoDto,
  ) {
    return this.ajusteMasivo.vistaPrevia(request.auth!.sub, id, listId, body);
  }
  @Post("price-lists/:priceListId/ajuste") aplicarAjuste(
    @Param("organizationId") id: string,
    @Param("priceListId") listId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: AplicarAjusteDto,
  ) {
    return this.ajusteMasivo.aplicar(request.auth!.sub, id, listId, body);
  }
  @Post("price-lists/:priceListId/changes") savePrices(
    @Param("organizationId") id: string,
    @Param("priceListId") listId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: PriceChangesDto,
  ) {
    return this.priceUpdates.save(request.auth!.sub, id, listId, body);
  }
  @Post("price-lists") createPriceList(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: CreatePriceListDto,
  ) {
    return this.catalog.createPriceList(
      request.auth!.sub,
      id,
      body.name,
      body.includeAll,
    );
  }
  @Patch("price-lists/:priceListId") renamePriceList(
    @Param("organizationId") id: string,
    @Param("priceListId", ParseUUIDPipe) listId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdatePriceListDto,
  ) {
    return this.catalog.renamePriceList(
      request.auth!.sub,
      id,
      listId,
      body.name,
      body.fallbackPriceListId,
    );
  }
  @Patch("price-lists/:priceListId/products/:productId") setPrice(
    @Param("organizationId") id: string,
    @Param("priceListId") priceListId: string,
    @Param("productId") productId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: SetPriceDto,
  ) {
    return this.priceUpdates.single(
      request.auth!.sub,
      id,
      priceListId,
      productId,
      body.amountMinor,
    );
  }
  @Patch("products/:productId") updateProductStatus(
    @Param("organizationId") id: string,
    @Param("productId") productId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdateProductStatusDto,
  ) {
    return this.catalog.updateProductStatus(
      request.auth!.sub,
      id,
      productId,
      body.active,
    );
  }
  @Patch("products/:productId/details") updateProduct(
    @Param("organizationId") id: string,
    @Param("productId") productId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdateProductDto,
  ) {
    return this.catalog.updateProduct(request.auth!.sub, id, productId, body);
  }
  @Get("products/:productId/eliminacion") resumenDeEliminacion(
    @Param("organizationId", ParseUUIDPipe) id: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.resumenDeEliminacion(request.auth!.sub, id, productId);
  }
  @Delete("products/:productId") removeProduct(
    @Param("organizationId", ParseUUIDPipe) id: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: EliminarProductoQuery,
  ) {
    return this.catalog.eliminarProducto(
      request.auth!.sub,
      id,
      productId,
      query.stockConfirmado,
    );
  }
  @Post("categories") createCategory(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateCategoryDto,
  ) {
    return this.catalog.createCategory(
      request.auth!.sub,
      id,
      body.name,
      body.icon,
      body.color,
      body.parentId,
    );
  }
  @Patch("categories/:itemId/icon")
  categoryIcon(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("itemId", ParseUUIDPipe) itemId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: CategoryIconDto,
  ) {
    return this.catalog.categoryIcon(
      request.auth!.sub,
      organizationId,
      itemId,
      body.icon,
      body.color,
    );
  }
  @Patch("categories/:itemId") editCategory(
    @Param("organizationId") organizationId: string,
    @Param("itemId") itemId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateCategoryDto,
  ) {
    return this.catalog.changeNamedItem(
      request.auth!.sub,
      organizationId,
      "categories",
      itemId,
      body.name,
      body.parentId,
    );
  }
  @Delete("categories/:itemId") deleteCategory(
    @Param("organizationId") organizationId: string,
    @Param("itemId") itemId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.changeNamedItem(
      request.auth!.sub,
      organizationId,
      "categories",
      itemId,
    );
  }
  @Patch("laboratories/:itemId") editLaboratory(
    @Param("organizationId") organizationId: string,
    @Param("itemId") itemId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateNamedCatalogItemDto,
  ) {
    return this.catalog.changeNamedItem(
      request.auth!.sub,
      organizationId,
      "laboratories",
      itemId,
      body.name,
    );
  }
  @Delete("laboratories/:itemId") deleteLaboratory(
    @Param("organizationId") organizationId: string,
    @Param("itemId") itemId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.changeNamedItem(
      request.auth!.sub,
      organizationId,
      "laboratories",
      itemId,
    );
  }
  @Post("laboratories") createLaboratory(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateNamedCatalogItemDto,
  ) {
    return this.catalog.createLaboratory(request.auth!.sub, id, body.name);
  }
  @Get("laboratories/:itemId/logo")
  @Header("Cache-Control", "private, no-store")
  laboratoryLogo(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("itemId", ParseUUIDPipe) itemId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.laboratoryLogo(
      request.auth!.sub,
      organizationId,
      itemId,
    );
  }
  @Patch("laboratories/:itemId/logo")
  saveLaboratoryLogo(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("itemId", ParseUUIDPipe) itemId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: LaboratoryLogoDto,
  ) {
    return this.catalog.saveLaboratoryLogo(
      request.auth!.sub,
      organizationId,
      itemId,
      body.dataUrl,
    );
  }
  @Delete("laboratories/:itemId/logo")
  removeLaboratoryLogo(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("itemId", ParseUUIDPipe) itemId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.saveLaboratoryLogo(
      request.auth!.sub,
      organizationId,
      itemId,
      null,
    );
  }
  @Post("products") create(
    @Param("organizationId") id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: AltaDeProductoDto,
  ) {
    const { stockInicial, ...producto } = body;
    return this.catalog.create(request.auth!.sub, id, producto, stockInicial);
  }
}
