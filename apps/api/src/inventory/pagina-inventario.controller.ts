import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { BranchAccessGuard } from "../auth/branch-access.guard";
import type {
  FiltroStock,
  FiltroVencimiento,
} from "../catalog/busqueda-productos";
import { CatalogService } from "../catalog/catalog.service";
import { InventoryService } from "./inventory.service";

class FiltrosInventario {
  @IsOptional() @IsString() @MaxLength(200) texto?: string;
  @IsOptional() @IsString() @MaxLength(60) lote?: string;
  @IsOptional() @IsIn(["available", "out", "low"]) stock?: FiltroStock;
  @IsOptional()
  @IsIn(["expired", "expiring", "expiring-60", "expiring-30", "undated"])
  vencimiento?: FiltroVencimiento;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) pagina!: number;
}

/** Conserva los mismos controles de catálogo, sucursal, existencias y costos.
 * Sólo el servidor elige los productos cuyos lotes se devuelven. */
@Controller("organizations/:organizationId/branches/:branchId/inventory")
@UseGuards(JwtAccessGuard, BranchAccessGuard)
export class PaginaInventarioController {
  constructor(
    private readonly catalogo: CatalogService,
    private readonly inventario: InventoryService,
  ) {}
  @Get("pagina")
  async pagina(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) sucursal: string,
    @Query() filtros: FiltrosInventario,
  ) {
    const actor = req.auth!.sub;
    const { items, total } = await this.catalogo.buscarProductos(actor, org, {
      ...filtros,
      branchId: sucursal,
      inventario: true,
      porPagina: 10,
    });
    const lotes = await this.inventario.stock(
      actor,
      org,
      sucursal,
      items.map((p) => p.id),
    );
    return {
      productos: items,
      lotes,
      total,
    } satisfies import("@gestion/contracts").PaginaDeInventario<
      (typeof items)[number],
      (typeof lotes)[number]
    >;
  }
}
