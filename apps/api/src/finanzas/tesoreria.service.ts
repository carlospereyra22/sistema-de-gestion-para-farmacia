import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { AuditService } from "../audit/audit.service";
import { conceptoTesoreria } from "../cash/cash-movement-category";
import { efectivoEsperado } from "../cash/efectivo-esperado";
import { lockCashSession } from "../cash/lock-cash-session";
import { formatCashMinor } from "../cash/cash-movement-category";
import { MercadoPagoLiquidacionesService } from "../mercado-pago/liquidaciones.service";
import { PrismaService } from "../prisma/prisma.service";
import { accesoFinanzas, exigir, type AccesoFinanzas } from "./finanzas-acceso";
import type {
  CierresQueryDto,
  CrearCuentaDto,
  EditarCuentaDto,
  LiquidacionesMpQueryDto,
  MovimientosQueryDto,
  OperacionDto,
  RetiroDto,
} from "./finanzas.dto";
import {
  bloquearFinanzas,
  configFinanzas,
  sincronizarTesoreria,
} from "./tesoreria-sincronizar";
import {
  CUENTA_POR_DEFECTO,
  NOMBRE_TIPO_MOVIMIENTO,
  TIPOS_MOVIMIENTO,
  inicioDelDiaArgentina,
  instanteDeFechaCivil,
  netoDeLiquidacion,
  salidaSinSaldo,
  type TipoMovimiento,
} from "./tesoreria-reglas";

type Tx = Prisma.TransactionClient;
const POR_PAGINA = 50;

type Cuenta = Prisma.CuentaTesoreriaGetPayload<object>;

/** Tesorería (SISTEMA-151). Ver docs/FINANZAS.md. */
@Injectable()
export class TesoreriaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly liquidaciones: MercadoPagoLiquidacionesService,
  ) {}

  // --- Mercado Pago (SISTEMA-179) ---

  /** Cobros de Mercado Pago del período con su liquidación y el tarifario. */
  async liquidacionesMp(
    actorId: string,
    organizationId: string,
    query: LiquidacionesMpQueryDto,
  ) {
    await this.leer(actorId, organizationId);
    const hoy = inicioDelDiaArgentina(new Date());
    const desde = query.desde
      ? instanteDeFechaCivil(query.desde)
      : new Date(hoy.getTime() - 30 * 86_400_000);
    const hasta = query.hasta
      ? new Date(instanteDeFechaCivil(query.hasta).getTime() + 86_400_000)
      : new Date(hoy.getTime() + 86_400_000);
    if (hasta <= desde)
      throw new BadRequestException("La fecha hasta es anterior a la desde.");
    return this.liquidaciones.vista(
      organizationId,
      { desde, hasta },
      Number(query.pagina ?? 1),
    );
  }

  /** «Actualizar ahora»: consulta en Mercado Pago lo que falta o no se liberó. */
  async actualizarLiquidacionesMp(actorId: string, organizationId: string) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    exigir(acceso, "TREASURY_READ", "TREASURY_MANAGE");
    const consultados = await this.liquidaciones.actualizar(organizationId);
    // Lo que descontó Mercado Pago pasa a la cuenta enseguida.
    await this.sincronizar(organizationId);
    return { consultados };
  }

  /** Copia a Tesorería lo nuevo de Ventas, Caja, Cuentas corrientes y Proveedores. */
  async sincronizar(organizationId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await bloquearFinanzas(tx, organizationId);
        return sincronizarTesoreria(tx, organizationId);
      },
      { timeout: 60_000 },
    );
  }

  private async leer(actorId: string, organizationId: string) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    exigir(acceso, "TREASURY_READ", "TREASURY_MANAGE");
    await this.sincronizar(organizationId);
    return acceso;
  }

  private async operar(actorId: string, organizationId: string) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    exigir(acceso, "TREASURY_MANAGE");
    return acceso;
  }

  // --- Cuentas ---

  /** Sólo para dibujar saldos ya registrados. No activa ni sincroniza Tesorería. */
  async vistaPrevia(
    actorId: string,
    organizationId: string,
  ): Promise<
    import("@gestion/contracts").VistaTesoreria<
      Awaited<ReturnType<TesoreriaService["cuentas"]>>
    >
  > {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    exigir(acceso, "TREASURY_READ", "TREASURY_MANAGE");
    const config = await this.prisma.finanzasConfig.findUnique({
      where: { organizationId },
      select: { tesoreriaDesde: true },
    });
    if (!config) return { resumen: null };
    const resumen = await this.resumenDeCuentas(
      organizationId,
      config.tesoreriaDesde,
    );
    return { resumen: resumen.cuentas.length ? resumen : null };
  }

  async cuentas(actorId: string, organizationId: string) {
    await this.leer(actorId, organizationId);
    const config = await configFinanzas(this.prisma, organizationId);
    return this.resumenDeCuentas(organizationId, config.tesoreriaDesde);
  }

  private async resumenDeCuentas(organizationId: string, desde: Date) {
    const cuentas = await this.prisma.cuentaTesoreria.findMany({
      where: { organizationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const inicioDeHoy = inicioDelDiaArgentina(new Date());
    const saldos = await this.prisma.$queryRaw<
      {
        cuentaId: string;
        saldo: bigint;
        ingresos: bigint;
        egresos: bigint;
        ultimo: Date | null;
        inicial: boolean;
      }[]
    >`
      SELECT "cuentaId", sum("importeMinor")::bigint AS saldo,
        coalesce(sum("importeMinor") FILTER (WHERE fecha >= ${inicioDeHoy} AND "importeMinor" > 0), 0)::bigint AS ingresos,
        coalesce(-sum("importeMinor") FILTER (WHERE fecha >= ${inicioDeHoy} AND "importeMinor" < 0), 0)::bigint AS egresos,
        max(fecha) AS ultimo,
        bool_or(tipo = 'SALDO_INICIAL') AS inicial
      FROM "MovimientoTesoreria" WHERE "organizationId" = ${organizationId}::uuid
      GROUP BY "cuentaId"`;
    const cajas = await this.prisma.cashRegister.findMany({
      where: {
        id: {
          in: cuentas.flatMap((cuenta) =>
            cuenta.cashRegisterId ? [cuenta.cashRegisterId] : [],
          ),
        },
      },
      select: {
        id: true,
        name: true,
        active: true,
        branchId: true,
      },
    });
    const sucursales = await this.prisma.branch.findMany({
      where: { organizationId },
      select: { id: true, name: true },
    });
    const abiertas = await this.prisma.cashSession.findMany({
      where: {
        closedAt: null,
        cashRegisterId: { in: cajas.map((caja) => caja.id) },
      },
      select: { id: true, cashRegisterId: true },
    });
    const filas = cuentas.map((cuenta) => {
      const saldo = saldos.find((fila) => fila.cuentaId === cuenta.id);
      const caja = cajas.find((fila) => fila.id === cuenta.cashRegisterId);
      return {
        id: cuenta.id,
        tipo: cuenta.tipo,
        nombre: cuenta.nombre,
        detalle: cuenta.detalle,
        rol: cuenta.rol,
        activa: cuenta.activa && (caja ? caja.active : true),
        cuentaContableId: cuenta.cuentaContableId,
        cashRegisterId: cuenta.cashRegisterId,
        sucursal:
          sucursales.find((sucursal) => sucursal.id === caja?.branchId)?.name ??
          null,
        cajaAbierta: Boolean(
          abiertas.find(
            (sesion) => sesion.cashRegisterId === cuenta.cashRegisterId,
          ),
        ),
        saldoMinor: (saldo?.saldo ?? 0n).toString(),
        ingresosHoyMinor: (saldo?.ingresos ?? 0n).toString(),
        egresosHoyMinor: (saldo?.egresos ?? 0n).toString(),
        ultimoMovimiento: saldo?.ultimo?.toISOString() ?? null,
        tieneSaldoInicial: (saldo?.inicial ?? false) || cuenta.saldoInicialCero,
      };
    });
    const suma = (
      campo: "saldoMinor" | "ingresosHoyMinor" | "egresosHoyMinor",
    ) =>
      filas
        .filter((fila) => fila.activa || fila.saldoMinor !== "0")
        .reduce((total, fila) => total + BigInt(fila[campo]), 0n)
        .toString();
    return {
      desde: desde.toISOString(),
      saldoTotalMinor: suma("saldoMinor"),
      ingresosHoyMinor: suma("ingresosHoyMinor"),
      egresosHoyMinor: suma("egresosHoyMinor"),
      cuentas: filas,
    };
  }

  /**
   * Cuentas de las que puede salir un pago a proveedor: las activas, salvo
   * tarjetas a acreditar. La pide Cuentas por pagar con PAYABLE_PAY, sin
   * hacer falta ver Tesorería.
   */
  async cuentasParaPagar(actorId: string, organizationId: string) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    if (
      !["PAYABLE_PAY", "TREASURY_READ", "TREASURY_MANAGE"].some((codigo) =>
        acceso.codes.has(codigo),
      )
    )
      throw new ForbiddenException("No tenés permiso para registrar pagos.");
    await this.sincronizar(organizationId);
    const cuentas = await this.prisma.cuentaTesoreria.findMany({
      where: { organizationId, activa: true, tipo: { not: "TARJETAS" } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        tipo: true,
        nombre: true,
        branchId: true,
        rol: true,
        cashRegisterId: true,
      },
    });
    const abiertas = await this.prisma.cashSession.findMany({
      where: {
        closedAt: null,
        cashRegisterId: {
          in: cuentas.flatMap((c) =>
            c.cashRegisterId ? [c.cashRegisterId] : [],
          ),
        },
      },
      select: { cashRegisterId: true },
    });
    return cuentas.map((cuenta) => ({
      id: cuenta.id,
      tipo: cuenta.tipo,
      nombre: cuenta.nombre,
      branchId: cuenta.branchId,
      rol: cuenta.rol,
      cajaAbierta: abiertas.some(
        (a) => a.cashRegisterId === cuenta.cashRegisterId,
      ),
    }));
  }

  async crearCuenta(
    actorId: string,
    organizationId: string,
    input: CrearCuentaDto,
  ) {
    await this.operar(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      await configFinanzas(tx, organizationId);
      const nombre = input.nombre.trim();
      await this.nombreLibre(tx, organizationId, nombre);
      const cuenta = await tx.cuentaTesoreria.create({
        data: {
          organizationId,
          tipo: input.tipo,
          nombre,
          detalle: input.detalle?.trim() || null,
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CUENTA_TESORERIA",
        entityId: cuenta.id,
        action: "CREATED",
        after: {
          tipo: cuenta.tipo,
          nombre: cuenta.nombre,
          detalle: cuenta.detalle,
        },
      });
      return { id: cuenta.id };
    });
  }

  private async nombreLibre(
    tx: Tx,
    organizationId: string,
    nombre: string,
    salvo?: string,
  ) {
    const repetida = await tx.cuentaTesoreria.findFirst({
      where: {
        organizationId,
        nombre: { equals: nombre, mode: "insensitive" },
        ...(salvo ? { id: { not: salvo } } : {}),
      },
      select: { id: true },
    });
    if (repetida)
      throw new ConflictException("Ya hay una cuenta con ese nombre.");
  }

  /** La cuenta empezó sin plata: su saldo inicial queda revisado en cero. */
  async saldoInicialCero(
    actorId: string,
    organizationId: string,
    cuentaId: string,
  ) {
    await this.operar(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const cuenta = await this.cuenta(tx, organizationId, cuentaId);
      if (cuenta.saldoInicialCero) return { id: cuenta.id };
      if (cuenta.tipo === "CAJA")
        throw new BadRequestException(
          "El efectivo de una caja sale de Caja: no lleva saldo inicial.",
        );
      const yaTiene = await tx.movimientoTesoreria.findFirst({
        where: { organizationId, cuentaId: cuenta.id, tipo: "SALDO_INICIAL" },
        select: { id: true },
      });
      if (yaTiene)
        throw new ConflictException(
          "La cuenta ya tiene saldo inicial. Para corregirlo, usá Ajustar.",
        );
      await tx.cuentaTesoreria.update({
        where: { id: cuenta.id },
        data: { saldoInicialCero: true },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CUENTA_TESORERIA",
        entityId: cuenta.id,
        action: "SALDO_INICIAL_CERO",
        after: { saldoInicialCero: true },
      });
      return { id: cuenta.id };
    });
  }

  async editarCuenta(
    actorId: string,
    organizationId: string,
    cuentaId: string,
    input: EditarCuentaDto,
  ) {
    await this.operar(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const cuenta = await this.cuenta(tx, organizationId, cuentaId);
      const datos: Prisma.CuentaTesoreriaUpdateInput = {};
      if (input.nombre !== undefined) {
        const nombre = input.nombre.trim();
        await this.nombreLibre(tx, organizationId, nombre, cuenta.id);
        datos.nombre = nombre;
      }
      if (input.detalle !== undefined)
        datos.detalle = input.detalle?.trim() || null;
      if (input.cuentaContableId !== undefined) {
        if (input.cuentaContableId) {
          const contable = await tx.cuentaContable.findFirst({
            where: {
              id: input.cuentaContableId,
              organizationId,
              imputable: true,
              activa: true,
              tipo: "ACTIVO",
            },
          });
          if (!contable)
            throw new BadRequestException(
              "Elegí una cuenta de activo imputable del plan de cuentas.",
            );
          datos.cuentaContable = { connect: { id: contable.id } };
        } else datos.cuentaContable = { disconnect: true };
      }
      if (input.rol !== undefined && input.rol !== cuenta.rol) {
        if (cuenta.tipo === "CAJA")
          throw new BadRequestException(
            "Las cuentas de caja reciben el efectivo de su caja: no se les asigna otro medio.",
          );
        if (input.rol === null)
          throw new BadRequestException(
            `Para dejar de usarla, elegí otra cuenta para ${CUENTA_POR_DEFECTO[cuenta.rol as keyof typeof CUENTA_POR_DEFECTO]?.nombre ?? "ese medio"}.`,
          );
        if (cuenta.rol)
          throw new BadRequestException(
            "Esta cuenta ya recibe otro medio. Asigná ese medio a otra cuenta primero.",
          );
        if (!cuenta.activa)
          throw new BadRequestException("La cuenta está desactivada.");
        // El medio pasa de su cuenta anterior a esta.
        await tx.cuentaTesoreria.updateMany({
          where: { organizationId, rol: input.rol },
          data: { rol: null },
        });
        datos.rol = input.rol;
      }
      if (input.activa !== undefined && input.activa !== cuenta.activa) {
        if (!input.activa) {
          if (cuenta.rol)
            throw new BadRequestException(
              "Esta cuenta recibe cobros por defecto. Asigná ese medio a otra cuenta antes de desactivarla.",
            );
          if (cuenta.tipo === "CAJA")
            throw new BadRequestException(
              "Las cuentas de caja se desactivan junto con la caja, desde Caja.",
            );
          const saldo = await this.saldo(tx, organizationId, cuenta.id);
          if (saldo !== 0n)
            throw new BadRequestException(
              `La cuenta tiene un saldo de ${formatCashMinor(saldo)}. Transferilo o ajustalo a cero antes de desactivarla.`,
            );
        }
        datos.activa = input.activa;
      }
      // La cuenta de una caja eliminada se ve desactivada por la caja, no por
      // ella misma: activarla no cambiaba nada y se podía repetir sin fin
      // (SISTEMA-160). Se restaura restaurando la caja.
      if (input.activa === true && cuenta.cashRegisterId) {
        const caja = await tx.cashRegister.findFirst({
          where: { id: cuenta.cashRegisterId },
          select: { active: true, name: true },
        });
        if (caja && !caja.active)
          throw new BadRequestException(
            `La caja ${caja.name} está eliminada. Restaurala desde Caja › Configurar cajas y su cuenta vuelve sola.`,
          );
      }
      const actualizada = await tx.cuentaTesoreria.update({
        where: { id: cuenta.id },
        data: datos,
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CUENTA_TESORERIA",
        entityId: cuenta.id,
        action: "UPDATED",
        before: {
          nombre: cuenta.nombre,
          detalle: cuenta.detalle,
          activa: cuenta.activa,
          rol: cuenta.rol,
          cuentaContableId: cuenta.cuentaContableId,
        },
        after: {
          nombre: actualizada.nombre,
          detalle: actualizada.detalle,
          activa: actualizada.activa,
          rol: actualizada.rol,
          cuentaContableId: actualizada.cuentaContableId,
        },
      });
      return { id: actualizada.id };
    });
  }

  private async cuenta(tx: Tx, organizationId: string, id: string) {
    const cuenta = await tx.cuentaTesoreria.findFirst({
      where: { id, organizationId },
    });
    if (!cuenta) throw new NotFoundException("La cuenta no existe.");
    return cuenta;
  }

  private async saldo(tx: Tx, organizationId: string, cuentaId: string) {
    const total = await tx.movimientoTesoreria.aggregate({
      where: { organizationId, cuentaId },
      _sum: { importeMinor: true },
    });
    return total._sum.importeMinor ?? 0n;
  }

  // --- Movimientos ---

  async movimientos(
    actorId: string,
    organizationId: string,
    query: MovimientosQueryDto,
  ) {
    await this.leer(actorId, organizationId);
    const uuid = /^[0-9a-f-]{36}$/i;
    const cuentas = (query.cuentas ?? "")
      .split(",")
      .filter((id) => uuid.test(id));
    const tipos = (query.tipos ?? "")
      .split(",")
      .filter((tipo): tipo is TipoMovimiento =>
        (TIPOS_MOVIMIENTO as readonly string[]).includes(tipo),
      );
    const pagina = Number(query.pagina ?? 1);
    const filtros: Prisma.Sql[] = [Prisma.sql`TRUE`];
    if (cuentas.length)
      filtros.push(Prisma.sql`m."cuentaId" = ANY(${cuentas}::uuid[])`);
    if (tipos.length) filtros.push(Prisma.sql`m.tipo = ANY(${tipos}::text[])`);
    if (query.conciliado)
      filtros.push(Prisma.sql`m.conciliado = ${query.conciliado === "SI"}`);
    if (query.desde)
      filtros.push(Prisma.sql`m.fecha >= ${instanteDeFechaCivil(query.desde)}`);
    if (query.hasta)
      filtros.push(
        Prisma.sql`m.fecha < ${new Date(instanteDeFechaCivil(query.hasta).getTime() + 86_400_000)}`,
      );
    const buscar = query.buscar?.trim();
    if (buscar) {
      const patron = `%${buscar.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      filtros.push(
        Prisma.sql`(m.descripcion ILIKE ${patron} OR m.contraparte ILIKE ${patron} OR c.nombre ILIKE ${patron})`,
      );
    }
    const donde = Prisma.join(filtros, " AND ");
    const filas = await this.prisma.$queryRaw<
      {
        id: string;
        fecha: Date;
        cuentaId: string;
        cuenta: string;
        cuentaTipo: string;
        importe: bigint;
        saldo: bigint;
        tipo: string;
        descripcion: string;
        contraparte: string | null;
        conciliado: boolean;
        operacionId: string | null;
        total: bigint;
      }[]
    >`
      WITH m AS (
        SELECT mt.*, sum(mt."importeMinor") OVER (
          PARTITION BY mt."cuentaId" ORDER BY mt.fecha, mt."createdAt", mt.id
        )::bigint AS saldo
        FROM "MovimientoTesoreria" mt WHERE mt."organizationId" = ${organizationId}::uuid
      )
      SELECT m.id, m.fecha, m."cuentaId", c.nombre AS cuenta, c.tipo AS "cuentaTipo",
        m."importeMinor" AS importe, m.saldo, m.tipo, m.descripcion, m.contraparte,
        m.conciliado, m."operacionId", count(*) OVER ()::bigint AS total
      FROM m JOIN "CuentaTesoreria" c ON c.id = m."cuentaId"
      WHERE ${donde}
      ORDER BY m.fecha DESC, m."createdAt" DESC, m.id DESC
      LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`;
    return {
      pagina,
      porPagina: POR_PAGINA,
      total: Number(filas[0]?.total ?? 0),
      movimientos: filas.map((fila) => ({
        id: fila.id,
        fecha: fila.fecha.toISOString(),
        cuentaId: fila.cuentaId,
        cuenta: fila.cuenta,
        cuentaTipo: fila.cuentaTipo,
        entradaMinor: fila.importe > 0n ? fila.importe.toString() : null,
        salidaMinor: fila.importe < 0n ? (-fila.importe).toString() : null,
        saldoMinor: fila.saldo.toString(),
        tipo: fila.tipo,
        tipoNombre:
          NOMBRE_TIPO_MOVIMIENTO[fila.tipo as TipoMovimiento] ?? fila.tipo,
        descripcion: fila.descripcion,
        contraparte: fila.contraparte,
        conciliado: fila.conciliado,
        operacionId: fila.operacionId,
      })),
    };
  }

  async conciliar(
    actorId: string,
    organizationId: string,
    movimientoId: string,
    conciliado: boolean,
  ) {
    await this.operar(actorId, organizationId);
    const movimiento = await this.prisma.movimientoTesoreria.findFirst({
      where: { id: movimientoId, organizationId },
    });
    if (!movimiento) throw new NotFoundException("El movimiento no existe.");
    if (movimiento.conciliado === conciliado)
      return { id: movimiento.id, conciliado };
    await this.prisma.movimientoTesoreria.update({
      where: { id: movimiento.id },
      data: conciliado
        ? { conciliado, conciliadoAt: new Date(), conciliadoPorId: actorId }
        : { conciliado, conciliadoAt: null, conciliadoPorId: null },
    });
    return { id: movimiento.id, conciliado };
  }

  // --- Operaciones ---

  async operacion(
    actorId: string,
    organizationId: string,
    input: OperacionDto,
  ) {
    const acceso = await this.operar(actorId, organizationId);
    const huella = createHash("sha256")
      .update(JSON.stringify({ ...input, requestId: undefined }))
      .digest("hex");
    return this.prisma.$transaction(
      async (tx) => {
        await bloquearFinanzas(tx, organizationId);
        const previa = await tx.operacionTesoreria.findUnique({
          where: {
            organizationId_requestId: {
              organizationId,
              requestId: input.requestId,
            },
          },
        });
        if (previa) {
          if (previa.requestHash !== huella)
            throw new ConflictException(
              "Esta solicitud ya se usó con otros datos. Volvé a cargar la operación.",
            );
          return { id: previa.id };
        }
        // Lo de Ventas y Caja tiene que estar antes de ajustar o mirar saldos.
        await sincronizarTesoreria(tx, organizationId);
        const config = await configFinanzas(tx, organizationId);
        const cuenta = await this.cuenta(tx, organizationId, input.cuentaId);
        if (!cuenta.activa)
          throw new BadRequestException("La cuenta está desactivada.");
        const ahora = new Date();
        const fecha = this.fechaDeOperacion(
          input.fecha,
          ahora,
          config.tesoreriaDesde,
        );
        const descripcion = input.descripcion.trim();
        const contraparte = input.contraparte?.trim() || null;
        const contrapartida = input.cuentaContableId
          ? await this.contrapartida(tx, organizationId, input.cuentaContableId)
          : null;
        const crear = (datos: {
          tipo: string;
          importeMinor: bigint;
          fecha?: Date;
          comisionMinor?: bigint;
          retencionesMinor?: bigint;
        }) =>
          tx.operacionTesoreria.create({
            data: {
              organizationId,
              requestId: input.requestId,
              requestHash: huella,
              tipo: datos.tipo,
              fecha: datos.fecha ?? fecha,
              descripcion,
              contraparte,
              importeMinor: datos.importeMinor,
              comisionMinor: datos.comisionMinor ?? 0n,
              retencionesMinor: datos.retencionesMinor ?? 0n,
              cuentaContableId: contrapartida,
              actorId,
              actorNombre: acceso.nombre,
            },
          });
        let operacion: { id: string } | undefined;
        switch (input.tipo) {
          case "INGRESO":
          case "EGRESO": {
            const importe = this.importe(input.importeMinor);
            operacion = await crear({
              tipo: input.tipo,
              importeMinor: importe,
            });
            await this.mover(tx, acceso, {
              organizationId,
              cuenta,
              operacionId: operacion.id,
              importeMinor: input.tipo === "INGRESO" ? importe : -importe,
              tipo: input.tipo,
              descripcion,
              contraparte,
              fecha,
              clave: "CUENTA",
            });
            break;
          }
          case "TRANSFERENCIA": {
            const importe = this.importe(input.importeMinor);
            const destino = await this.destino(
              tx,
              organizationId,
              cuenta,
              input.cuentaDestinoId,
            );
            operacion = await crear({
              tipo: "TRANSFERENCIA",
              importeMinor: importe,
            });
            await this.mover(tx, acceso, {
              organizationId,
              cuenta,
              operacionId: operacion.id,
              importeMinor: -importe,
              tipo: "TRANSFERENCIA",
              descripcion: `${descripcion} · a ${destino.nombre}`,
              contraparte,
              fecha,
              clave: "ORIGEN",
            });
            await this.mover(tx, acceso, {
              organizationId,
              cuenta: destino,
              operacionId: operacion.id,
              importeMinor: importe,
              tipo: "TRANSFERENCIA",
              descripcion: `${descripcion} · desde ${cuenta.nombre}`,
              contraparte,
              fecha,
              clave: "DESTINO",
            });
            break;
          }
          case "LIQUIDACION": {
            if (cuenta.tipo !== "TARJETAS")
              throw new BadRequestException(
                "La liquidación sale de una cuenta de tarjetas a acreditar.",
              );
            const bruto = this.importe(input.importeMinor);
            const comision = BigInt(input.comisionMinor ?? "0");
            const retenciones = BigInt(input.retencionesMinor ?? "0");
            let neto: bigint;
            try {
              neto = netoDeLiquidacion({
                brutoMinor: bruto,
                comisionMinor: comision,
                retencionesMinor: retenciones,
              });
            } catch (error) {
              throw new BadRequestException((error as Error).message);
            }
            const destino = await this.destino(
              tx,
              organizationId,
              cuenta,
              input.cuentaDestinoId,
            );
            if (destino.tipo === "CAJA")
              throw new BadRequestException(
                "La liquidación se acredita en un banco o una billetera, no en una caja.",
              );
            operacion = await crear({
              tipo: "LIQUIDACION",
              importeMinor: bruto,
              comisionMinor: comision,
              retencionesMinor: retenciones,
            });
            await this.mover(tx, acceso, {
              organizationId,
              cuenta,
              operacionId: operacion.id,
              importeMinor: -bruto,
              tipo: "LIQUIDACION",
              descripcion,
              contraparte,
              fecha,
              clave: "ORIGEN",
            });
            await this.mover(tx, acceso, {
              organizationId,
              cuenta: destino,
              operacionId: operacion.id,
              importeMinor: neto,
              tipo: "LIQUIDACION",
              descripcion: `${descripcion} · neto de comisión y retenciones`,
              contraparte,
              fecha,
              clave: "DESTINO",
            });
            break;
          }
          case "AJUSTE": {
            if (
              input.saldoMinor === undefined ||
              input.saldoEsperadoMinor === undefined
            )
              throw new BadRequestException(
                "Indicá el saldo real de la cuenta.",
              );
            const actual = await this.saldo(tx, organizationId, cuenta.id);
            if (actual !== BigInt(input.saldoEsperadoMinor))
              throw new ConflictException(
                "El saldo de la cuenta cambió mientras ajustabas. Revisalo y volvé a confirmar.",
              );
            const diferencia = BigInt(input.saldoMinor) - actual;
            if (diferencia === 0n)
              throw new BadRequestException(
                "El saldo real coincide: no hay nada que ajustar.",
              );
            operacion = await crear({
              tipo: "AJUSTE",
              importeMinor: diferencia < 0n ? -diferencia : diferencia,
            });
            await this.escribir(tx, {
              organizationId,
              cuenta,
              operacionId: operacion.id,
              importeMinor: diferencia,
              tipo: "AJUSTE",
              descripcion,
              contraparte,
              fecha,
              clave: "CUENTA",
            });
            break;
          }
          case "SALDO_INICIAL": {
            if (input.saldoMinor === undefined)
              throw new BadRequestException("Indicá el saldo inicial.");
            const saldo = BigInt(input.saldoMinor);
            if (saldo === 0n)
              throw new BadRequestException(
                "El saldo inicial no puede ser cero.",
              );
            const yaTiene = await tx.movimientoTesoreria.findFirst({
              where: {
                organizationId,
                cuentaId: cuenta.id,
                tipo: "SALDO_INICIAL",
              },
              select: { id: true },
            });
            if (yaTiene || cuenta.saldoInicialCero)
              throw new ConflictException(
                "La cuenta ya tiene saldo inicial. Para corregirlo, usá Ajustar.",
              );
            // Va un instante antes de que Tesorería empiece a registrar.
            const alInicio = new Date(config.tesoreriaDesde.getTime() - 1000);
            operacion = await crear({
              tipo: "SALDO_INICIAL",
              importeMinor: saldo < 0n ? -saldo : saldo,
              fecha: alInicio,
            });
            await this.escribir(tx, {
              organizationId,
              cuenta,
              operacionId: operacion.id,
              importeMinor: saldo,
              tipo: "SALDO_INICIAL",
              descripcion,
              contraparte,
              fecha: alInicio,
              clave: "CUENTA",
            });
            break;
          }
        }
        if (!operacion) throw new BadRequestException("Operación desconocida.");
        await this.audit.recordInTransaction(tx, {
          organizationId,
          actorId,
          entityType: "OPERACION_TESORERIA",
          entityId: operacion.id,
          action: input.tipo,
          after: { ...input, cuentaContableId: contrapartida },
        });
        return { id: operacion.id };
      },
      { timeout: 60_000 },
    );
  }

  private importe(valor: string | undefined): bigint {
    const importe = BigInt(valor ?? "0");
    if (importe <= 0n)
      throw new BadRequestException("Ingresá un importe mayor a cero.");
    return importe;
  }

  private fechaDeOperacion(
    fecha: string | undefined,
    ahora: Date,
    desde: Date,
  ) {
    if (!fecha) return ahora;
    const inicio = instanteDeFechaCivil(fecha);
    if (inicio.getTime() > ahora.getTime())
      throw new BadRequestException("La fecha no puede ser futura.");
    // Hoy: la hora real. Otro día: el mediodía de ese día.
    const instante =
      inicio.getTime() === inicioDelDiaArgentina(ahora).getTime()
        ? ahora
        : new Date(inicio.getTime() + 12 * 3600_000);
    if (instante < desde)
      throw new BadRequestException(
        `Tesorería registra desde el ${desde.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}. Lo anterior va en el saldo inicial.`,
      );
    return instante;
  }

  private async contrapartida(tx: Tx, organizationId: string, id: string) {
    const cuenta = await tx.cuentaContable.findFirst({
      where: { id, organizationId, imputable: true, activa: true },
      select: { id: true },
    });
    if (!cuenta)
      throw new BadRequestException(
        "Elegí una cuenta imputable y activa del plan de cuentas.",
      );
    return cuenta.id;
  }

  private async destino(
    tx: Tx,
    organizationId: string,
    origen: Cuenta,
    destinoId: string | undefined,
  ) {
    if (!destinoId)
      throw new BadRequestException("Elegí la cuenta de destino.");
    if (destinoId === origen.id)
      throw new BadRequestException(
        "El origen y el destino tienen que ser cuentas distintas.",
      );
    const destino = await this.cuenta(tx, organizationId, destinoId);
    if (!destino.activa)
      throw new BadRequestException("La cuenta de destino está desactivada.");
    return destino;
  }

  /**
   * Mueve plata de una cuenta. En una caja, la caja tiene que estar abierta y
   * el movimiento entra también en su sesión (así el esperado del cierre lo
   * cuenta); nunca se saca más efectivo del que hay.
   */
  private async mover(
    tx: Tx,
    acceso: AccesoFinanzas,
    datos: Parameters<TesoreriaService["escribir"]>[1],
  ) {
    const { cuenta } = datos;
    if (cuenta.tipo !== "CAJA" || !cuenta.cashRegisterId) {
      if (datos.importeMinor < 0n) {
        const motivo = salidaSinSaldo({
          tipo: cuenta.tipo,
          nombre: cuenta.nombre,
          saldoMinor: await this.saldo(tx, datos.organizationId, cuenta.id),
          salidaMinor: -datos.importeMinor,
        });
        if (motivo) throw new BadRequestException(motivo);
      }
      return this.escribir(tx, datos);
    }
    if (!cuenta.branchId || !acceso.sucursales.has(cuenta.branchId))
      throw new ForbiddenException(
        `No tenés asignada la sucursal de ${cuenta.nombre}.`,
      );
    const sesion = await tx.cashSession.findFirst({
      where: { cashRegisterId: cuenta.cashRegisterId, closedAt: null },
      select: { id: true },
    });
    if (!sesion)
      throw new BadRequestException(
        `${cuenta.nombre} está cerrada. Abrila en Caja para mover efectivo, o registrá el retiro en su cierre.`,
      );
    await lockCashSession(tx, sesion.id);
    const abierta = await tx.cashSession.findFirst({
      where: { id: sesion.id, closedAt: null },
    });
    if (!abierta)
      throw new ConflictException(
        `${cuenta.nombre} se cerró recién. Actualizá y volvé a intentarlo.`,
      );
    const importe =
      datos.importeMinor < 0n ? -datos.importeMinor : datos.importeMinor;
    if (datos.importeMinor < 0n) {
      const disponible = await efectivoEsperado(tx, abierta);
      if (importe > disponible)
        throw new BadRequestException(
          `${cuenta.nombre} tiene ${formatCashMinor(disponible)} en efectivo: no alcanza para sacar ${formatCashMinor(importe)}.`,
        );
    }
    const movimiento = await tx.cashMovement.create({
      data: {
        cashSessionId: abierta.id,
        type: datos.importeMinor < 0n ? "OUT" : "IN",
        amountMinor: importe,
        reason: conceptoTesoreria(datos.descripcion, datos.operacionId),
        actorId: acceso.actorId,
      },
    });
    // La copia de Tesorería se escribe ya, con su operación: la
    // sincronización la reconoce por el movimiento de caja y no la repite.
    return this.escribir(tx, {
      ...datos,
      fecha: movimiento.createdAt,
      origenTipo: "CASH_MOVEMENT",
      origenId: movimiento.id,
      clave: "",
    });
  }

  private async escribir(
    tx: Tx,
    datos: {
      organizationId: string;
      cuenta: Cuenta;
      operacionId: string;
      importeMinor: bigint;
      tipo: TipoMovimiento;
      descripcion: string;
      contraparte: string | null;
      fecha: Date;
      clave: string;
      origenTipo?: string;
      origenId?: string;
    },
  ) {
    return tx.movimientoTesoreria.create({
      data: {
        organizationId: datos.organizationId,
        branchId: datos.cuenta.branchId,
        cuentaId: datos.cuenta.id,
        fecha: datos.fecha,
        importeMinor: datos.importeMinor,
        tipo: datos.tipo,
        descripcion: datos.descripcion.slice(0, 300),
        contraparte: datos.contraparte,
        origenTipo: datos.origenTipo ?? "OPERACION",
        origenId: datos.origenId ?? datos.operacionId,
        clave: datos.clave,
        operacionId: datos.operacionId,
      },
    });
  }

  // --- Cierres de caja ---

  async cierres(
    actorId: string,
    organizationId: string,
    query: CierresQueryDto,
  ) {
    await this.leer(actorId, organizationId);
    const pagina = Number(query.pagina ?? 1);
    const filtros: Prisma.Sql[] = [
      Prisma.sql`b."organizationId" = ${organizationId}::uuid`,
      Prisma.sql`cs."closedAt" IS NOT NULL`,
    ];
    if (query.desde)
      filtros.push(
        Prisma.sql`cs."closedAt" >= ${instanteDeFechaCivil(query.desde)}`,
      );
    if (query.hasta)
      filtros.push(
        Prisma.sql`cs."closedAt" < ${new Date(instanteDeFechaCivil(query.hasta).getTime() + 86_400_000)}`,
      );
    if (query.cuentaId)
      filtros.push(
        Prisma.sql`cr.id = (SELECT "cashRegisterId" FROM "CuentaTesoreria" WHERE id = ${query.cuentaId}::uuid AND "organizationId" = ${organizationId}::uuid)`,
      );
    const buscar = query.buscar?.trim();
    if (buscar) {
      const patron = `%${buscar.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      filtros.push(
        Prisma.sql`(cr.name ILIKE ${patron} OR b.name ILIKE ${patron} OR a.after->>'closedByName' ILIKE ${patron})`,
      );
    }
    const filas = await this.prisma.$queryRaw<
      {
        id: string;
        cerrada: Date;
        abierta: Date;
        caja: string;
        sucursal: string;
        cerro: string | null;
        esperado: string | null;
        contado: bigint | null;
        motivo: string | null;
        archivada: boolean;
        retirado: bigint | null;
        destino: string | null;
        cuentaId: string | null;
        total: bigint;
      }[]
    >`
      SELECT cs.id, cs."closedAt" AS cerrada, cs."openedAt" AS abierta,
        coalesce(a.after->>'cashRegisterName', cr.name) AS caja, b.name AS sucursal,
        a.after->>'closedByName' AS cerro, a.after->>'expectedAmountMinor' AS esperado,
        cs."closingAmountMinor" AS contado, a.after->>'reason' AS motivo,
        cs."archivedAt" IS NOT NULL AS archivada,
        o."importeMinor" AS retirado, dest.nombre AS destino, ct.id AS "cuentaId",
        count(*) OVER ()::bigint AS total
      FROM "CashSession" cs
      JOIN "CashRegister" cr ON cr.id = cs."cashRegisterId"
      JOIN "Branch" b ON b.id = cr."branchId"
      LEFT JOIN "CuentaTesoreria" ct ON ct."cashRegisterId" = cr.id
      LEFT JOIN LATERAL (SELECT al.after FROM "AuditLog" al WHERE al."entityType" = 'CASH_SESSION'
        AND al."entityId" = cs.id AND al.action = 'CLOSED'
        ORDER BY al."createdAt" DESC LIMIT 1) a ON true
      LEFT JOIN "OperacionTesoreria" o ON o."retiroSesionId" = cs.id
      LEFT JOIN LATERAL (SELECT c.nombre FROM "MovimientoTesoreria" mt
        JOIN "CuentaTesoreria" c ON c.id = mt."cuentaId"
        WHERE mt."operacionId" = o.id AND mt.clave = 'DESTINO' LIMIT 1) dest ON true
      WHERE ${Prisma.join(filtros, " AND ")}
      ORDER BY cs."closedAt" DESC, cs.id DESC
      LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`;
    const config = await configFinanzas(this.prisma, organizationId);
    return {
      pagina,
      porPagina: POR_PAGINA,
      total: Number(filas[0]?.total ?? 0),
      desde: config.tesoreriaDesde.toISOString(),
      cierres: filas.map((fila, indice) => {
        const esperado = fila.esperado !== null ? BigInt(fila.esperado) : null;
        return {
          numero: Number(fila.total) - ((pagina - 1) * POR_PAGINA + indice),
          id: fila.id,
          cerradaAt: fila.cerrada.toISOString(),
          abiertaAt: fila.abierta.toISOString(),
          caja: fila.caja,
          cuentaId: fila.cuentaId,
          sucursal: fila.sucursal,
          cerro: fila.cerro,
          esperadoMinor: esperado?.toString() ?? null,
          contadoMinor: fila.contado?.toString() ?? null,
          diferenciaMinor:
            esperado !== null && fila.contado !== null
              ? (fila.contado - esperado).toString()
              : null,
          motivo: fila.motivo,
          archivada: fila.archivada,
          retiradoMinor: fila.retirado?.toString() ?? null,
          retiradoA: fila.destino,
          puedeRetirar:
            fila.retirado === null &&
            fila.contado !== null &&
            fila.contado > 0n &&
            fila.cerrada >= config.tesoreriaDesde,
        };
      }),
    };
  }

  /**
   * Lo que se sacó de la caja al cerrarla (para depositar o guardar): sale de
   * la cuenta de la caja y entra en la de destino. Uno por cierre.
   */
  async retiro(
    actorId: string,
    organizationId: string,
    sessionId: string,
    input: RetiroDto,
  ) {
    const acceso = await this.operar(actorId, organizationId);
    return this.prisma.$transaction(
      async (tx) => {
        await bloquearFinanzas(tx, organizationId);
        const previa = await tx.operacionTesoreria.findUnique({
          where: {
            organizationId_requestId: {
              organizationId,
              requestId: input.requestId,
            },
          },
        });
        if (previa) {
          if (previa.retiroSesionId !== sessionId)
            throw new ConflictException(
              "Esta solicitud ya se usó con otros datos.",
            );
          return { id: previa.id };
        }
        await sincronizarTesoreria(tx, organizationId);
        const config = await configFinanzas(tx, organizationId);
        const sesion = await tx.cashSession.findUnique({
          where: { id: sessionId },
        });
        const caja = sesion
          ? await tx.cashRegister.findFirst({
              where: {
                id: sesion.cashRegisterId,
                branchId: {
                  in: (
                    await tx.branch.findMany({
                      where: { organizationId },
                      select: { id: true },
                    })
                  ).map((sucursal) => sucursal.id),
                },
              },
            })
          : null;
        if (!sesion || !caja)
          throw new NotFoundException("El cierre no existe.");
        if (!sesion.closedAt || sesion.closingAmountMinor === null)
          throw new BadRequestException("La caja todavía no se cerró.");
        if (!acceso.sucursales.has(caja.branchId))
          throw new ForbiddenException(
            "No tenés asignada la sucursal de esa caja.",
          );
        if (sesion.closedAt < config.tesoreriaDesde)
          throw new BadRequestException(
            "Ese cierre es anterior a Tesorería: lo que había entra en el saldo inicial.",
          );
        if (
          await tx.operacionTesoreria.findUnique({
            where: { retiroSesionId: sesion.id },
          })
        )
          throw new ConflictException(
            "Ese cierre ya tiene su retiro registrado.",
          );
        const importe = this.importe(input.importeMinor);
        if (importe > sesion.closingAmountMinor)
          throw new BadRequestException(
            `No se puede retirar más de lo contado (${formatCashMinor(sesion.closingAmountMinor)}).`,
          );
        const cuentaCaja = await tx.cuentaTesoreria.findUniqueOrThrow({
          where: { cashRegisterId: caja.id },
        });
        const destino = await this.destino(
          tx,
          organizationId,
          cuentaCaja,
          input.cuentaDestinoId,
        );
        if (destino.tipo === "CAJA")
          throw new BadRequestException(
            "El retiro va a un banco o a otra cuenta (por ejemplo, la caja fuerte), no a otra caja.",
          );
        // Después del cierre: sale de lo que quedó contado.
        const fecha = new Date(
          Math.max(sesion.closedAt.getTime() + 1000, Date.now()),
        );
        const descripcion = `Retiro del cierre de ${caja.name}`;
        const operacion = await tx.operacionTesoreria.create({
          data: {
            organizationId,
            requestId: input.requestId,
            requestHash: createHash("sha256")
              .update(JSON.stringify(input))
              .digest("hex"),
            tipo: "RETIRO",
            fecha,
            descripcion,
            importeMinor: importe,
            retiroSesionId: sesion.id,
            actorId,
            actorNombre: acceso.nombre,
          },
        });
        await this.escribir(tx, {
          organizationId,
          cuenta: cuentaCaja,
          operacionId: operacion.id,
          importeMinor: -importe,
          tipo: "RETIRO",
          descripcion: `${descripcion} · a ${destino.nombre}`,
          contraparte: null,
          fecha,
          clave: "ORIGEN",
        });
        await this.escribir(tx, {
          organizationId,
          cuenta: destino,
          operacionId: operacion.id,
          importeMinor: importe,
          tipo: "RETIRO",
          descripcion,
          contraparte: null,
          fecha,
          clave: "DESTINO",
        });
        await this.audit.recordInTransaction(tx, {
          organizationId,
          branchId: caja.branchId,
          actorId,
          entityType: "OPERACION_TESORERIA",
          entityId: operacion.id,
          action: "RETIRO",
          after: {
            sessionId: sesion.id,
            importeMinor: importe.toString(),
            cuentaDestinoId: destino.id,
          },
        });
        return { id: operacion.id };
      },
      { timeout: 60_000 },
    );
  }
}
