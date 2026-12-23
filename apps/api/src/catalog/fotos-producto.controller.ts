import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { FOTOS_MAXIMAS, FotosProductoService } from "./fotos-producto.service";

class FotoDto {
  /** «principal» o el id de una de las otras. */
  @IsOptional()
  @Matches(/^(principal|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/)
  id?: string;
  @IsOptional() @IsString() @MaxLength(82000) imageDataUrl?: string;
}

class FotosDto {
  @IsArray()
  @ArrayMaxSize(FOTOS_MAXIMAS)
  @ValidateNested({ each: true })
  @Type(() => FotoDto)
  fotos!: FotoDto[];
}

/** Las fotos de un producto, en orden (SISTEMA-184). */
@Controller("organizations/:organizationId/catalog/products/:productId/fotos")
@UseGuards(JwtAccessGuard)
export class FotosProductoController {
  constructor(private readonly fotos: FotosProductoService) {}

  @Get() @Header("Cache-Control", "private, no-store") ver(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.fotos.ver(request.auth!.sub, organizationId, productId);
  }

  @Put() guardar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: FotosDto,
  ) {
    return this.fotos.guardar(
      request.auth!.sub,
      organizationId,
      productId,
      body.fotos,
    );
  }
}
