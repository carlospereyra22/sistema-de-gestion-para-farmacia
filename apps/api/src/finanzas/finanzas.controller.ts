import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import { ContabilidadService } from "./contabilidad.service";
import { ImpuestosService } from "./impuestos.service";
import {
  AnularAsientoDto,
  AsientoManualDto,
  CierresQueryDto,
  ConciliarDto,
  CrearCuentaContableDto,
  CrearCuentaDto,
  DiarioQueryDto,
  EditarCuentaContableDto,
  EditarCuentaDto,
  MayorQueryDto,
  MovimientosQueryDto,
  OperacionDto,
  PeriodoDto,
  ConfigFiscalDto,
  EscalaMonotributoDto,
  IvaCompraDto,
  IvaComprasQueryDto,
  EjercicioDto,
  ConfigContableDto,
  LiquidacionesMpQueryDto,
  RetiroDto,
  SumasQueryDto,
} from "./finanzas.dto";
import { TesoreriaService } from "./tesoreria.service";

/** Finanzas (SISTEMA-151): Tesorería y Contabilidad de toda la farmacia. */
@Controller("organizations/:organizationId/finanzas")
@UseGuards(JwtAccessGuard)
@RequiereModulo("FINANZAS")
export class FinanzasController {
  constructor(
    private readonly tesoreria: TesoreriaService,
    private readonly contabilidad: ContabilidadService,
    private readonly impuestos: ImpuestosService,
  ) {}

  // Lecturas de presentación. Las rutas habituales mantienen la sincronización.
  @Get("tesoreria/vista-previa") vistaTesoreria(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.tesoreria.vistaPrevia(req.auth!.sub, org);
  }

  @Get("contabilidad/vista-previa") vistaContabilidad(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contabilidad.vistaPrevia(req.auth!.sub, org);
  }

  // --- Tesorería ---

  @Get("tesoreria/cuentas") cuentas(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.tesoreria.cuentas(req.auth!.sub, org);
  }

  @Get("tesoreria/cuentas-para-pagar") cuentasParaPagar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.tesoreria.cuentasParaPagar(req.auth!.sub, org);
  }

  @Post("tesoreria/cuentas") crearCuenta(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: CrearCuentaDto,
  ) {
    return this.tesoreria.crearCuenta(req.auth!.sub, org, body);
  }

  @Post("tesoreria/cuentas/:cuentaId/saldo-inicial-cero") saldoInicialCero(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("cuentaId", ParseUUIDPipe) cuentaId: string,
  ) {
    return this.tesoreria.saldoInicialCero(req.auth!.sub, org, cuentaId);
  }

  @Patch("tesoreria/cuentas/:cuentaId") editarCuenta(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("cuentaId", ParseUUIDPipe) cuentaId: string,
    @Body() body: EditarCuentaDto,
  ) {
    return this.tesoreria.editarCuenta(req.auth!.sub, org, cuentaId, body);
  }

  @Get("tesoreria/movimientos") movimientos(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() query: MovimientosQueryDto,
  ) {
    return this.tesoreria.movimientos(req.auth!.sub, org, query);
  }

  @Post("tesoreria/operaciones") operacion(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: OperacionDto,
  ) {
    return this.tesoreria.operacion(req.auth!.sub, org, body);
  }

  @Patch("tesoreria/movimientos/:movimientoId/conciliado") conciliar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("movimientoId", ParseUUIDPipe) movimientoId: string,
    @Body() body: ConciliarDto,
  ) {
    return this.tesoreria.conciliar(
      req.auth!.sub,
      org,
      movimientoId,
      body.conciliado,
    );
  }

  @Get("tesoreria/mercado-pago") liquidacionesMp(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() query: LiquidacionesMpQueryDto,
  ) {
    return this.tesoreria.liquidacionesMp(req.auth!.sub, org, query);
  }

  @Post("tesoreria/mercado-pago/actualizar") actualizarLiquidacionesMp(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.tesoreria.actualizarLiquidacionesMp(req.auth!.sub, org);
  }

  @Get("tesoreria/cierres") cierres(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() query: CierresQueryDto,
  ) {
    return this.tesoreria.cierres(req.auth!.sub, org, query);
  }

  @Post("tesoreria/cierres/:sessionId/retiro") retiro(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("sessionId", ParseUUIDPipe) sessionId: string,
    @Body() body: RetiroDto,
  ) {
    return this.tesoreria.retiro(req.auth!.sub, org, sessionId, body);
  }

  /** Cuentas del plan para elegir contrapartida desde Tesorería. */
  @Get("tesoreria/contrapartidas") contrapartidas(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contabilidad.plan(req.auth!.sub, org, true);
  }

  // --- Contabilidad ---

  @Get("contabilidad/plan") plan(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contabilidad.plan(req.auth!.sub, org);
  }

  @Post("contabilidad/plan") crearCuentaContable(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: CrearCuentaContableDto,
  ) {
    return this.contabilidad.crearCuenta(req.auth!.sub, org, body);
  }

  @Patch("contabilidad/plan/:cuentaId") editarCuentaContable(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("cuentaId", ParseUUIDPipe) cuentaId: string,
    @Body() body: EditarCuentaContableDto,
  ) {
    return this.contabilidad.editarCuenta(req.auth!.sub, org, cuentaId, body);
  }

  @Get("contabilidad/plan/:cuentaId/mayor") mayor(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("cuentaId", ParseUUIDPipe) cuentaId: string,
    @Query() query: MayorQueryDto,
  ) {
    return this.contabilidad.mayor(req.auth!.sub, org, cuentaId, query);
  }

  @Get("contabilidad/asientos") diario(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() query: DiarioQueryDto,
  ) {
    return this.contabilidad.diario(req.auth!.sub, org, query);
  }

  @Get("contabilidad/pendientes") pendientes(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contabilidad.pendientes(req.auth!.sub, org);
  }

  @Post("contabilidad/generar") generar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: PeriodoDto,
  ) {
    return this.contabilidad.generar(req.auth!.sub, org, body.periodo);
  }

  @Post("contabilidad/asientos") asientoManual(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: AsientoManualDto,
  ) {
    return this.contabilidad.asientoManual(req.auth!.sub, org, body);
  }

  @Post("contabilidad/asientos/:asientoId/anular") anular(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("asientoId", ParseUUIDPipe) asientoId: string,
    @Body() body: AnularAsientoDto,
  ) {
    return this.contabilidad.anular(req.auth!.sub, org, asientoId, body.motivo);
  }

  @Get("contabilidad/sumas-y-saldos") sumasYSaldos(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() query: SumasQueryDto,
  ) {
    return this.contabilidad.sumasYSaldos(req.auth!.sub, org, query);
  }

  @Get("contabilidad/periodos") periodos(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contabilidad.periodos(req.auth!.sub, org);
  }

  @Post("contabilidad/periodos/cerrar") cerrarPeriodo(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: PeriodoDto,
  ) {
    return this.contabilidad.cerrarPeriodo(req.auth!.sub, org, body.periodo);
  }

  @Post("contabilidad/periodos/reabrir") reabrirPeriodo(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: PeriodoDto,
  ) {
    return this.contabilidad.reabrirPeriodo(req.auth!.sub, org, body.periodo);
  }

  @Get("contabilidad/ejercicios") ejercicios(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contabilidad.ejercicios(req.auth!.sub, org);
  }

  @Patch("contabilidad/config") configurar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: ConfigContableDto,
  ) {
    return this.contabilidad.configurar(
      req.auth!.sub,
      org,
      body.mesCierreEjercicio,
    );
  }

  @Post("contabilidad/ejercicios/cerrar") cerrarEjercicio(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: EjercicioDto,
  ) {
    return this.contabilidad.cerrarEjercicio(req.auth!.sub, org, body.anio);
  }

  @Post("contabilidad/ejercicios/reabrir") reabrirEjercicio(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: EjercicioDto,
  ) {
    return this.contabilidad.reabrirEjercicio(req.auth!.sub, org, body.anio);
  }

  // --- Impuestos ---

  @Get("contabilidad/impuestos") impuestosResumen(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.impuestos.resumen(req.auth!.sub, org);
  }

  @Get("contabilidad/impuestos/aviso") avisoFiscal(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.impuestos.aviso(req.auth!.sub, org);
  }

  @Patch("contabilidad/impuestos/config") configurarImpuestos(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: ConfigFiscalDto,
  ) {
    return this.impuestos.configurar(req.auth!.sub, org, body);
  }

  @Post("contabilidad/impuestos/escala") guardarEscala(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: EscalaMonotributoDto,
  ) {
    return this.impuestos.guardarEscala(req.auth!.sub, org, body);
  }

  @Get("contabilidad/iva-compras") ivaCompras(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() query: IvaComprasQueryDto,
  ) {
    return this.impuestos.ivaCompras(req.auth!.sub, org, query.periodo);
  }

  @Post("contabilidad/iva-compras/:invoiceId") guardarIvaCompra(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("invoiceId", ParseUUIDPipe) invoiceId: string,
    @Body() body: IvaCompraDto,
  ) {
    return this.impuestos.guardarIvaCompra(req.auth!.sub, org, invoiceId, body);
  }
}
