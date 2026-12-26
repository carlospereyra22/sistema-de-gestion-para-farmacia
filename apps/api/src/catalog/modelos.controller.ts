import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { COMBINACIONES_MAXIMAS, LARGO_DE_TALLE } from "./modelos";
import { ModelosService } from "./modelos.service";

const IMPORTE_MAXIMO = 999_999_999_999;

class CombinacionDto {
  @IsOptional() @IsString() @MaxLength(LARGO_DE_TALLE) talle?: string;
  @IsOptional() @IsString() @MaxLength(LARGO_DE_TALLE) color?: string;
  @IsOptional() @IsInt() @Min(0) @Max(IMPORTE_MAXIMO) priceMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(IMPORTE_MAXIMO) costMinor?: number;
  @IsOptional() @IsString() @MaxLength(80) barcode?: string;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) quantity?: number;
}

class CambioDeCombinacionDto {
  @IsUUID() productId!: string;
  @IsOptional() @IsInt() @Min(0) @Max(IMPORTE_MAXIMO) priceMinor?: number;
  /** Vacío lo quita. */
  @IsOptional() @IsString() @MaxLength(80) barcode?: string;
}

class IngresoDeModeloDto {
  @IsOptional() @IsUUID() branchId?: string;
  // null: Sin proveedor.
  @IsOptional() @IsUUID() supplierId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(IMPORTE_MAXIMO) unitCostMinor?: number;
  @IsOptional() @IsBoolean() generarCodigos?: boolean;
}

class AltaDeModeloDto extends IngresoDeModeloDto {
  /** Lo propone la PC: un reintento con el mismo id no carga dos veces. */
  @IsUUID() id!: string;
  @IsString() @MinLength(2) @MaxLength(120) nombre!: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() laboratoryId?: string;
  @IsInt() @Min(0) @Max(IMPORTE_MAXIMO) priceMinor!: number;
  @IsOptional() @IsInt() @Min(0) @Max(IMPORTE_MAXIMO) manualCostMinor?:
    number | null;
  @IsOptional() @IsIn(["IVA_21", "IVA_10_5", "EXENTO"]) vatRate?:
    "IVA_21" | "IVA_10_5" | "EXENTO";
  @IsOptional() @IsIn(["BOX", "UNIT"]) saleUnit?: "BOX" | "UNIT";
  /** La que ve el cliente en el catálogo online (SISTEMA-204). */
  @IsOptional() @IsString() @MaxLength(2000) descripcionCatalogo?: string;
  @IsOptional() @IsString() @MaxLength(82000) imageDataUrl?: string;
  @IsArray()
  @ArrayMaxSize(COMBINACIONES_MAXIMAS)
  @ValidateNested({ each: true })
  @Type(() => CombinacionDto)
  combinaciones!: CombinacionDto[];
}

class EdicionDeModeloDto extends IngresoDeModeloDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) nombre?: string;
  @ValidateIf((_, valor) => valor != null) @IsUUID() categoryId?: string | null;
  @ValidateIf((_, valor) => valor != null) @IsUUID() laboratoryId?:
    string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(COMBINACIONES_MAXIMAS)
  @ValidateNested({ each: true })
  @Type(() => CambioDeCombinacionDto)
  cambios?: CambioDeCombinacionDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(COMBINACIONES_MAXIMAS)
  @ValidateNested({ each: true })
  @Type(() => CombinacionDto)
  nuevas?: CombinacionDto[];
}

class CodigosDto {
  @IsInt() @Min(1) @Max(COMBINACIONES_MAXIMAS) cantidad!: number;
}

class SucursalQuery {
  @IsOptional() @IsUUID() branchId?: string;
}

/** Modelos con talles y colores (SISTEMA-184). Ver docs/TALLES_Y_COLORES.md. */
@Controller("organizations/:organizationId/catalog/modelos")
@UseGuards(JwtAccessGuard)
export class ModelosController {
  constructor(private readonly modelos: ModelosService) {}

  @Get(":id") ver(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Query() query: SucursalQuery,
  ) {
    return this.modelos.ver(
      request.auth!.sub,
      organizationId,
      id,
      query.branchId,
    );
  }

  @Post() crear(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: AltaDeModeloDto,
  ) {
    return this.modelos.crear(request.auth!.sub, organizationId, body);
  }

  /** Los códigos internos que van a tener, para verlos antes de guardar. */
  @Post("codigos") @HttpCode(200) proponerCodigos(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
    @Body() { cantidad }: CodigosDto,
  ) {
    return this.modelos.proponerCodigos(
      request.auth!.sub,
      organizationId,
      cantidad,
    );
  }

  @Put(":id") editar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: EdicionDeModeloDto,
  ) {
    return this.modelos.editar(request.auth!.sub, organizationId, id, body);
  }
}
