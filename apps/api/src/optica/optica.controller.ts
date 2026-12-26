import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AVISOS_DE_OPTICA, type AvisoDeOptica } from "@gestion/contracts";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import { AvisosDeOpticaService } from "./avisos.service";
import {
  AjustesDto,
  AvisoDto,
  AvisosQuery,
  CambioDeRecetaDto,
  CambioDeTrabajoDto,
  CobroQuery,
  EstadoDeTrabajoDto,
  LibroQuery,
  ListaDeRecetasQuery,
  ListaDeTrabajosQuery,
  MotivoDto,
  NuevaRecetaDto,
  NuevoTrabajoDto,
  SucursalQuery,
} from "./optica.dto";
import { RecetasService } from "./recetas.service";
import { TrabajosService } from "./trabajos.service";

const AVISO = new ParseEnumPipe(
  Object.fromEntries(AVISOS_DE_OPTICA.map((aviso) => [aviso, aviso])),
);

/** Recetas, trabajos y libro recetario de una óptica (SISTEMA-206). */
@Controller("organizations/:organizationId/optica")
@UseGuards(JwtAccessGuard)
@RequiereModulo("OPTICA")
export class OpticaController {
  constructor(
    private readonly recetas: RecetasService,
    private readonly trabajos: TrabajosService,
    private readonly avisos: AvisosDeOpticaService,
  ) {}

  @Get("recetas") listaDeRecetas(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() filtros: ListaDeRecetasQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.recetas.lista(req.auth!.sub, organizationId, filtros);
  }

  @Post("recetas") crearReceta(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: NuevaRecetaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.recetas.crear(req.auth!.sub, organizationId, datos);
  }

  @Patch("recetas/:id") cambiarReceta(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: CambioDeRecetaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.recetas.cambiar(req.auth!.sub, organizationId, id, datos);
  }

  @Post("recetas/:id/anular") anularReceta(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { motivo }: MotivoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.recetas.anular(req.auth!.sub, organizationId, id, motivo);
  }

  @Get("trabajos") listaDeTrabajos(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() filtros: ListaDeTrabajosQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.lista(req.auth!.sub, organizationId, filtros);
  }

  @Post("trabajos") crearTrabajo(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: NuevoTrabajoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.crear(req.auth!.sub, organizationId, datos);
  }

  @Get("trabajos/:id") ficha(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.ficha(req.auth!.sub, organizationId, id);
  }

  @Patch("trabajos/:id") cambiarTrabajo(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: CambioDeTrabajoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.cambiar(req.auth!.sub, organizationId, id, datos);
  }

  @Post("trabajos/:id/estado") estado(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: EstadoDeTrabajoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.pasarA(req.auth!.sub, organizationId, id, datos);
  }

  @Post("trabajos/:id/anular") anularTrabajo(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { motivo }: MotivoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.anular(req.auth!.sub, organizationId, id, motivo);
  }

  @Get("cobro") cobro(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() consulta: CobroQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.trabajos.cobro(req.auth!.sub, organizationId, consulta);
  }

  @Get("avisos") listaDeAvisos(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() filtros: AvisosQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.avisos.lista(req.auth!.sub, organizationId, filtros);
  }

  @Post("avisos/:aviso/:id") marcarAviso(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("aviso", AVISO) aviso: AvisoDeOptica,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { que }: AvisoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.avisos.marcar(req.auth!.sub, organizationId, aviso, id, que);
  }

  @Get("coberturas") coberturas(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() { branchId }: SucursalQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.avisos.coberturas(req.auth!.sub, organizationId, branchId);
  }

  @Get("libro") libro(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() consulta: LibroQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.avisos.libro(req.auth!.sub, organizationId, consulta);
  }

  @Get("ajustes") ajustes(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() { branchId }: SucursalQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.avisos.ajustes(req.auth!.sub, organizationId, branchId);
  }

  @Put("ajustes") guardarAjustes(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: AjustesDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.avisos.guardarAjustes(req.auth!.sub, organizationId, datos);
  }
}
