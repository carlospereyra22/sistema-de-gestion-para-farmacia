import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  NOMBRE_ORIGEN,
  ORIGENES_ASIENTO,
  ORIGENES_DE_CIERRE,
  asientoDeRefundicion,
  balanceado,
  ejercicioDeFecha,
  rangoDeEjercicio,
  periodoDeFecha,
  rangoDePeriodo,
  revertir,
  validarAsientoManual,
  type LineaAsiento,
  type OrigenAsiento,
} from "./asientos-reglas";
import { documentosDelPeriodo } from "./contabilidad-documentos";
import { accesoFinanzas, exigir } from "./finanzas-acceso";
import type {
  AsientoManualDto,
  CrearCuentaContableDto,
  DiarioQueryDto,
  EditarCuentaContableDto,
  MayorQueryDto,
  SumasQueryDto,
} from "./finanzas.dto";
import {
  PLAN_INICIAL,
  TIPOS_CUENTA_CONTABLE,
  codigoLibre,
  codigoPadre,
  esImputable,
  saldoNatural,
  validarCodigo,
  type TipoCuentaContable,
} from "./plan-de-cuentas";
import { fechaCivilArgentina } from "./tesoreria-reglas";
import {
  bloquearFinanzas,
  configFinanzas,
  sincronizarTesoreria,
} from "./tesoreria-sincronizar";

type Tx = Prisma.TransactionClient;
const POR_PAGINA = 50;

/** Orden del plan: 1.2 antes que 1.10. */
export function compararCodigos(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diferencia = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (diferencia) return diferencia;
  }
  return 0;
}

/** Contabilidad (SISTEMA-151). Ver docs/FINANZAS.md. */
@Injectable()
export class ContabilidadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** La primera vez, carga el plan de cuentas inicial. */
  static async asegurarPlan(tx: Tx, organizationId: string) {
    const existentes = await tx.cuentaContable.findMany({
      where: { organizationId },
      select: { id: true, codigo: true, sistema: true, imputable: true },
    });
    if (existentes.length) {
      await ContabilidadService.completarCuentasDeSistema(
        tx,
        organizationId,
        existentes,
      );
      return;
    }
    const ids = new Map<string, string>();
    for (const cuenta of PLAN_INICIAL) ids.set(cuenta.codigo, randomUUID());
    await tx.cuentaContable.createMany({
      data: PLAN_INICIAL.map((cuenta) => {
        const padre = codigoPadre(cuenta.codigo);
        return {
          id: ids.get(cuenta.codigo)!,
          organizationId,
          codigo: cuenta.codigo,
          nombre: cuenta.nombre,
          tipo: cuenta.tipo,
          imputable: esImputable(cuenta.codigo, PLAN_INICIAL),
          padreId: padre ? ids.get(padre)! : null,
          sistema: cuenta.sistema ?? null,
        };
      }),
    });
  }

  /**
   * Un plan ya cargado recibe las cuentas que se agregaron después al plan
   * inicial (impuestos, amortizaciones, préstamos…): si el código está libre
   * y su madre existe y agrupa, se crea. Una cuenta de sistema cuyo código ya
   * existe sin marca recibe la marca, salvo las que buscan lugar: ésas se crean
   * en el siguiente código libre y la cuenta de la empresa queda como estaba.
   * Los códigos no se editan ni las cuentas se borran, así que un código libre
   * es una cuenta que nunca existió.
   */
  private static async completarCuentasDeSistema(
    tx: Tx,
    organizationId: string,
    existentes: {
      id: string;
      codigo: string;
      sistema: string | null;
      imputable: boolean;
    }[],
  ) {
    const marcas = new Set(existentes.map((cuenta) => cuenta.sistema));
    const porCodigo = new Map(
      existentes.map((cuenta) => [cuenta.codigo, cuenta]),
    );
    // El plan inicial lista cada madre antes que sus hijas.
    for (const cuenta of PLAN_INICIAL) {
      if (cuenta.sistema && marcas.has(cuenta.sistema)) continue;
      const actual = porCodigo.get(cuenta.codigo);
      if (actual && !cuenta.buscaLugar) {
        if (cuenta.sistema && !actual.sistema && actual.imputable)
          await tx.cuentaContable.update({
            where: { id: actual.id },
            data: { sistema: cuenta.sistema },
          });
        continue;
      }
      const codigoDeLaMadre = codigoPadre(cuenta.codigo);
      const padre = codigoDeLaMadre
        ? porCodigo.get(codigoDeLaMadre)
        : undefined;
      // Los grupos principales (1, 2, 3…) no tienen madre.
      if (codigoDeLaMadre && (!padre || padre.imputable)) continue;
      const imputable = esImputable(cuenta.codigo, PLAN_INICIAL);
      const creada = await tx.cuentaContable.create({
        data: {
          organizationId,
          codigo: codigoLibre(cuenta.codigo, porCodigo),
          nombre: cuenta.nombre,
          tipo: cuenta.tipo,
          imputable,
          padreId: padre?.id ?? null,
          sistema: cuenta.sistema ?? null,
        },
        select: { id: true, codigo: true, sistema: true, imputable: true },
      });
      porCodigo.set(creada.codigo, creada);
    }
  }

  private async preparar(organizationId: string) {
    await this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      await configFinanzas(tx, organizationId);
      await ContabilidadService.asegurarPlan(tx, organizationId);
    });
  }

  private async acceso(
    actorId: string,
    organizationId: string,
    modo: "leer" | "operar" | "contrapartidas",
  ) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    if (modo === "operar") exigir(acceso, "ACCOUNTING_MANAGE");
    else if (modo === "leer")
      exigir(acceso, "ACCOUNTING_READ", "ACCOUNTING_MANAGE");
    // Tesorería elige contrapartidas del plan sin ver la contabilidad.
    else
      exigir(
        acceso,
        "ACCOUNTING_READ",
        "ACCOUNTING_MANAGE",
        "TREASURY_READ",
        "TREASURY_MANAGE",
      );
    await this.preparar(organizationId);
    return acceso;
  }

  // --- Plan de cuentas ---

  async plan(actorId: string, organizationId: string, contrapartidas = false) {
    await this.acceso(
      actorId,
      organizationId,
      contrapartidas ? "contrapartidas" : "leer",
    );
    const cuentas = await this.prisma.cuentaContable.findMany({
      where: { organizationId },
      include: { _count: { select: { lineas: true } } },
    });
    return cuentas
      .sort((a, b) => compararCodigos(a.codigo, b.codigo))
      .map((cuenta) => ({
        id: cuenta.id,
        codigo: cuenta.codigo,
        nombre: cuenta.nombre,
        tipo: cuenta.tipo,
        imputable: cuenta.imputable,
        nivel: cuenta.codigo.split(".").length,
        padreId: cuenta.padreId,
        sistema: cuenta.sistema,
        activa: cuenta.activa,
        usada: cuenta._count.lineas > 0,
      }));
  }

  async crearCuenta(
    actorId: string,
    organizationId: string,
    input: CrearCuentaContableDto,
  ) {
    await this.acceso(actorId, organizationId, "operar");
    const codigo = input.codigo.trim();
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const padreCodigo = codigoPadre(codigo);
      const error = validarCodigo(codigo, padreCodigo);
      if (error) throw new BadRequestException(error);
      if (
        await tx.cuentaContable.findUnique({
          where: { organizationId_codigo: { organizationId, codigo } },
        })
      )
        throw new ConflictException("Ya hay una cuenta con ese código.");
      let tipo = input.tipo as TipoCuentaContable | undefined;
      let padreId: string | null = null;
      if (padreCodigo) {
        const padre = await tx.cuentaContable.findUnique({
          where: {
            organizationId_codigo: { organizationId, codigo: padreCodigo },
          },
          include: { _count: { select: { lineas: true } } },
        });
        if (!padre)
          throw new BadRequestException(
            `No existe la cuenta ${padreCodigo}: creala primero.`,
          );
        if (padre._count.lineas > 0)
          throw new BadRequestException(
            `${padre.codigo} ${padre.nombre} ya tiene asientos: no puede tener subcuentas.`,
          );
        if (padre.sistema)
          throw new BadRequestException(
            `${padre.nombre} la usan los asientos automáticos: no puede tener subcuentas.`,
          );
        if (!padre.activa)
          throw new BadRequestException(`${padre.nombre} está desactivada.`);
        tipo = padre.tipo as TipoCuentaContable;
        padreId = padre.id;
        if (padre.imputable)
          await tx.cuentaContable.update({
            where: { id: padre.id },
            data: { imputable: false },
          });
      } else if (!tipo || !TIPOS_CUENTA_CONTABLE.includes(tipo))
        throw new BadRequestException("Elegí el tipo de la cuenta.");
      const cuenta = await tx.cuentaContable.create({
        data: {
          organizationId,
          codigo,
          nombre: input.nombre.trim(),
          tipo: tipo!,
          imputable: true,
          padreId,
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CUENTA_CONTABLE",
        entityId: cuenta.id,
        action: "CREATED",
        after: { codigo, nombre: cuenta.nombre, tipo: cuenta.tipo },
      });
      return { id: cuenta.id };
    });
  }

  async editarCuenta(
    actorId: string,
    organizationId: string,
    cuentaId: string,
    input: EditarCuentaContableDto,
  ) {
    await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const cuenta = await tx.cuentaContable.findFirst({
        where: { id: cuentaId, organizationId },
        include: { hijas: { where: { activa: true }, select: { id: true } } },
      });
      if (!cuenta) throw new NotFoundException("La cuenta no existe.");
      if (input.activa === false && cuenta.activa) {
        if (cuenta.sistema)
          throw new BadRequestException(
            "Esta cuenta la usan los asientos automáticos: se puede renombrar pero no desactivar.",
          );
        if (cuenta.hijas.length)
          throw new BadRequestException("Desactivá primero sus subcuentas.");
        if (
          await tx.cuentaTesoreria.findFirst({
            where: {
              organizationId,
              cuentaContableId: cuenta.id,
              activa: true,
            },
          })
        )
          throw new BadRequestException(
            "Una cuenta de Tesorería usa esta cuenta. Cambiala allá primero.",
          );
      }
      if (input.activa === true && cuenta.padreId) {
        const padre = await tx.cuentaContable.findUnique({
          where: { id: cuenta.padreId },
        });
        if (padre && !padre.activa)
          throw new BadRequestException(`Activá primero ${padre.nombre}.`);
      }
      const actualizada = await tx.cuentaContable.update({
        where: { id: cuenta.id },
        data: {
          ...(input.nombre !== undefined
            ? { nombre: input.nombre.trim() }
            : {}),
          ...(input.activa !== undefined ? { activa: input.activa } : {}),
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CUENTA_CONTABLE",
        entityId: cuenta.id,
        action: "UPDATED",
        before: { nombre: cuenta.nombre, activa: cuenta.activa },
        after: { nombre: actualizada.nombre, activa: actualizada.activa },
      });
      return { id: actualizada.id };
    });
  }

  // --- Generación de asientos ---

  private async periodoCerrado(
    tx: Tx,
    organizationId: string,
    periodo: string,
  ) {
    return Boolean(
      await tx.periodoContable.findUnique({
        where: { organizationId_periodo: { organizationId, periodo } },
      }),
    );
  }

  /** Documentos del período que todavía no tienen asiento. */
  private async faltantes(tx: Tx, organizationId: string, periodo: string) {
    const rango = rangoDePeriodo(periodo);
    const documentos = await documentosDelPeriodo(tx, organizationId, rango);
    if (!documentos.length) return [];
    const hechos = await tx.asientoContable.findMany({
      where: {
        organizationId,
        origenId: { in: [...new Set(documentos.map((d) => d.origenId))] },
      },
      select: { origenTipo: true, origenId: true },
    });
    const claves = new Set(hechos.map((a) => `${a.origenTipo}|${a.origenId}`));
    return documentos.filter(
      (documento) =>
        !claves.has(`${documento.origenTipo}|${documento.origenId}`) &&
        // Un documento con la fecha de otro mes (factura cargada tarde) va en su mes.
        periodoDeFecha(documento.fecha) === periodo,
    );
  }

  /** No ejecutar preparar() en segundo plano. El plan y la fecha de inicio
   * se siguen creando exclusivamente al acceder al módulo. */
  async vistaPrevia(
    actorId: string,
    organizationId: string,
  ): Promise<
    import("@gestion/contracts").VistaContabilidad<
      Awaited<ReturnType<ContabilidadService["diario"]>>
    >
  > {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    exigir(acceso, "ACCOUNTING_READ", "ACCOUNTING_MANAGE");
    const config = await this.prisma.finanzasConfig.findUnique({
      where: { organizationId },
      select: { organizationId: true },
    });
    if (!config) return { diario: null, periodos: [] };
    const diario = await this.leerDiario(organizationId, {});
    if (!diario.total) return { diario: null, periodos: [] };
    const { periodos } = await this.leerPendientes(organizationId);
    return { diario, periodos };
  }

  /** Meses recientes con documentos sin asiento, para el aviso del diario. */
  async pendientes(actorId: string, organizationId: string) {
    await this.acceso(actorId, organizationId, "leer");
    return this.leerPendientes(organizationId);
  }

  private async leerPendientes(organizationId: string) {
    const hoy = fechaCivilArgentina(new Date());
    const periodos: string[] = [];
    const anio = Number(hoy.slice(0, 4));
    const mes = Number(hoy.slice(5, 7));
    for (let atras = 0; atras < 3; atras += 1) {
      const fecha = new Date(Date.UTC(anio, mes - 1 - atras, 1));
      periodos.push(fecha.toISOString().slice(0, 7));
    }
    return this.prisma.$transaction(
      async (tx) => {
        const resultado = [];
        for (const periodo of periodos) {
          const cerrado = await this.periodoCerrado(
            tx,
            organizationId,
            periodo,
          );
          const faltan = cerrado
            ? []
            : await this.faltantes(tx, organizationId, periodo);
          resultado.push({ periodo, cerrado, cantidad: faltan.length });
        }
        return { periodos: resultado };
      },
      { timeout: 60_000 },
    );
  }

  async generar(actorId: string, organizationId: string, periodo: string) {
    const acceso = await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(
      async (tx) => {
        await bloquearFinanzas(tx, organizationId);
        if (await this.periodoCerrado(tx, organizationId, periodo))
          throw new BadRequestException(`El período ${periodo} está cerrado.`);
        // Las cuentas de caja y medios tienen que existir para ubicar la plata.
        await sincronizarTesoreria(tx, organizationId);
        const documentos = await this.faltantes(tx, organizationId, periodo);
        const sistema = await this.cuentasDeSistema(tx, organizationId);
        const armados: {
          documento: (typeof documentos)[number];
          lineas: {
            cuentaId: string;
            debeMinor: bigint;
            haberMinor: bigint;
            detalle: string | null;
          }[];
        }[] = [];
        let desbalanceados = 0;
        for (const documento of documentos) {
          if (!balanceado(documento.lineas)) {
            desbalanceados += 1;
            continue;
          }
          armados.push({
            documento,
            lineas: documento.lineas.map((linea) => ({
              cuentaId: this.resolver(linea, sistema),
              debeMinor: linea.debeMinor,
              haberMinor: linea.haberMinor,
              detalle: linea.detalle ?? null,
            })),
          });
        }
        armados.sort(
          (a, b) =>
            a.documento.fecha.localeCompare(b.documento.fecha) ||
            a.documento.origenTipo.localeCompare(b.documento.origenTipo) ||
            a.documento.origenId.localeCompare(b.documento.origenId),
        );
        const primero = await this.reservarNumeros(
          tx,
          organizationId,
          armados.length,
        );
        const asientos: Prisma.AsientoContableCreateManyInput[] = [];
        const lineas: Prisma.AsientoLineaCreateManyInput[] = [];
        armados.forEach((armado, indice) => {
          const id = randomUUID();
          asientos.push({
            id,
            organizationId,
            numero: primero + indice,
            fecha: new Date(`${armado.documento.fecha}T00:00:00.000Z`),
            descripcion: armado.documento.descripcion.slice(0, 300),
            origenTipo: armado.documento.origenTipo,
            origenId: armado.documento.origenId,
            branchId: armado.documento.branchId,
            totalMinor: armado.lineas.reduce(
              (suma, l) => suma + l.debeMinor,
              0n,
            ),
            actorId,
            actorNombre: acceso.nombre,
          });
          armado.lineas.forEach((linea, orden) =>
            lineas.push({ asientoId: id, orden, ...linea }),
          );
        });
        for (let i = 0; i < asientos.length; i += 500)
          await tx.asientoContable.createMany({
            data: asientos.slice(i, i + 500),
          });
        for (let i = 0; i < lineas.length; i += 2000)
          await tx.asientoLinea.createMany({ data: lineas.slice(i, i + 2000) });
        const ventasSinCosto = armados.filter(
          (armado) => (armado.documento.sinCosto ?? 0) > 0,
        ).length;
        await this.audit.recordInTransaction(tx, {
          organizationId,
          actorId,
          entityType: "CONTABILIDAD",
          action: "ASIENTOS_GENERADOS",
          after: {
            periodo,
            generados: asientos.length,
            desbalanceados,
            ventasSinCosto,
          },
        });
        return {
          periodo,
          generados: asientos.length,
          desbalanceados,
          ventasSinCosto,
        };
      },
      { timeout: 120_000 },
    );
  }

  private async cuentasDeSistema(tx: Tx, organizationId: string) {
    const cuentas = await tx.cuentaContable.findMany({
      where: { organizationId, sistema: { not: null } },
      select: { id: true, sistema: true },
    });
    return new Map(cuentas.map((cuenta) => [cuenta.sistema!, cuenta.id]));
  }

  private resolver(linea: LineaAsiento, sistema: Map<string, string>) {
    if ("id" in linea.cuenta) return linea.cuenta.id;
    const id = sistema.get(linea.cuenta.sistema);
    if (!id)
      throw new ConflictException(
        `Falta la cuenta del plan para ${linea.cuenta.sistema}. Revisá el plan de cuentas.`,
      );
    return id;
  }

  /** Bloquea la numeración y devuelve el primer número libre. */
  private async reservarNumeros(
    tx: Tx,
    organizationId: string,
    cantidad: number,
  ) {
    await tx.$queryRaw`SELECT "organizationId" FROM "FinanzasConfig" WHERE "organizationId" = ${organizationId}::uuid FOR UPDATE`;
    const config = await tx.finanzasConfig.update({
      where: { organizationId },
      data: { ultimoAsiento: { increment: cantidad } },
    });
    return config.ultimoAsiento - cantidad + 1;
  }

  // --- Asientos manuales ---

  async asientoManual(
    actorId: string,
    organizationId: string,
    input: AsientoManualDto,
  ) {
    const acceso = await this.acceso(actorId, organizationId, "operar");
    const lineas = input.lineas.map((linea) => ({
      cuentaId: linea.cuentaId,
      debeMinor: BigInt(linea.debeMinor),
      haberMinor: BigInt(linea.haberMinor),
      detalle: linea.detalle?.trim() || null,
    }));
    const error = validarAsientoManual(lineas);
    if (error) throw new BadRequestException(error);
    if (input.fecha > fechaCivilArgentina(new Date()))
      throw new BadRequestException("La fecha no puede ser futura.");
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const previo = await tx.asientoContable.findUnique({
        where: {
          organizationId_requestId: {
            organizationId,
            requestId: input.requestId,
          },
        },
      });
      if (previo) return { id: previo.id, numero: previo.numero };
      const periodo = periodoDeFecha(input.fecha);
      if (await this.periodoCerrado(tx, organizationId, periodo))
        throw new BadRequestException(`El período ${periodo} está cerrado.`);
      const ids = [...new Set(lineas.map((linea) => linea.cuentaId))];
      const cuentas = await tx.cuentaContable.findMany({
        where: {
          organizationId,
          id: { in: ids },
          imputable: true,
          activa: true,
        },
        select: { id: true },
      });
      if (cuentas.length !== ids.length)
        throw new BadRequestException(
          "Usá cuentas imputables y activas del plan (las que no tienen subcuentas).",
        );
      const [numero] = [await this.reservarNumeros(tx, organizationId, 1)];
      const asiento = await tx.asientoContable.create({
        data: {
          organizationId,
          numero,
          fecha: new Date(`${input.fecha}T00:00:00.000Z`),
          descripcion: input.descripcion.trim(),
          origenTipo: "MANUAL",
          totalMinor: lineas.reduce(
            (suma, linea) => suma + linea.debeMinor,
            0n,
          ),
          requestId: input.requestId,
          actorId,
          actorNombre: acceso.nombre,
          lineas: {
            create: lineas.map((linea, orden) => ({ ...linea, orden })),
          },
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "ASIENTO_CONTABLE",
        entityId: asiento.id,
        action: "CREATED",
        after: {
          numero,
          fecha: input.fecha,
          descripcion: asiento.descripcion,
          lineas: lineas.map((linea) => ({
            ...linea,
            debeMinor: linea.debeMinor.toString(),
            haberMinor: linea.haberMinor.toString(),
          })),
        },
      });
      return { id: asiento.id, numero };
    });
  }

  /** Anula un asiento manual con un contraasiento de hoy. */
  async anular(
    actorId: string,
    organizationId: string,
    asientoId: string,
    motivo: string,
  ) {
    const acceso = await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const asiento = await tx.asientoContable.findFirst({
        where: { id: asientoId, organizationId },
        include: { lineas: { orderBy: { orden: "asc" } } },
      });
      if (!asiento) throw new NotFoundException("El asiento no existe.");
      if (asiento.origenTipo !== "MANUAL")
        throw new BadRequestException(
          "Sólo se anulan asientos manuales. Los automáticos se corrigen en su documento (anulando la venta, el pago...).",
        );
      if (
        await tx.asientoContable.findUnique({
          where: { revierteId: asiento.id },
        })
      )
        throw new ConflictException("Ese asiento ya está anulado.");
      const hoy = fechaCivilArgentina(new Date());
      if (await this.periodoCerrado(tx, organizationId, periodoDeFecha(hoy)))
        throw new BadRequestException("El período actual está cerrado.");
      const contra = revertir(
        asiento.lineas.map((linea) => ({
          cuenta: { id: linea.cuentaId },
          debeMinor: linea.debeMinor,
          haberMinor: linea.haberMinor,
          detalle: linea.detalle ?? undefined,
        })),
      );
      const numero = await this.reservarNumeros(tx, organizationId, 1);
      const anulacion = await tx.asientoContable.create({
        data: {
          organizationId,
          numero,
          fecha: new Date(`${hoy}T00:00:00.000Z`),
          descripcion:
            `Anulación del asiento ${asiento.numero}: ${motivo.trim()}`.slice(
              0,
              300,
            ),
          origenTipo: "ANULACION_MANUAL",
          origenId: asiento.id,
          totalMinor: asiento.totalMinor,
          revierteId: asiento.id,
          actorId,
          actorNombre: acceso.nombre,
          lineas: {
            create: contra.map((linea, orden) => ({
              cuentaId: "id" in linea.cuenta ? linea.cuenta.id : "",
              debeMinor: linea.debeMinor,
              haberMinor: linea.haberMinor,
              detalle: linea.detalle ?? null,
              orden,
            })),
          },
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "ASIENTO_CONTABLE",
        entityId: asiento.id,
        action: "ANULADO",
        after: { anulacionId: anulacion.id, numero, motivo: motivo.trim() },
      });
      return { id: anulacion.id, numero };
    });
  }

  // --- Consultas ---

  async diario(actorId: string, organizationId: string, query: DiarioQueryDto) {
    await this.acceso(actorId, organizationId, "leer");
    return this.leerDiario(organizationId, query);
  }

  private async leerDiario(organizationId: string, query: DiarioQueryDto) {
    const pagina = Number(query.pagina ?? 1);
    const origenes = (query.origenes ?? "")
      .split(",")
      .filter((origen): origen is OrigenAsiento =>
        (ORIGENES_ASIENTO as readonly string[]).includes(origen),
      );
    const buscar = query.buscar?.trim();
    const where: Prisma.AsientoContableWhereInput = {
      organizationId,
      ...(query.desde || query.hasta
        ? {
            fecha: {
              ...(query.desde
                ? { gte: new Date(`${query.desde}T00:00:00.000Z`) }
                : {}),
              ...(query.hasta
                ? { lte: new Date(`${query.hasta}T00:00:00.000Z`) }
                : {}),
            },
          }
        : {}),
      ...(origenes.length ? { origenTipo: { in: origenes } } : {}),
      ...(buscar
        ? {
            OR: [
              { descripcion: { contains: buscar, mode: "insensitive" } },
              ...(/^\d{1,9}$/.test(buscar) ? [{ numero: Number(buscar) }] : []),
            ],
          }
        : {}),
    };
    const [total, asientos, anulados] = await Promise.all([
      this.prisma.asientoContable.count({ where }),
      this.prisma.asientoContable.findMany({
        where,
        orderBy: [{ fecha: "desc" }, { numero: "desc" }],
        skip: (pagina - 1) * POR_PAGINA,
        take: POR_PAGINA,
        include: {
          lineas: {
            orderBy: { orden: "asc" },
            include: { cuenta: { select: { codigo: true, nombre: true } } },
          },
        },
      }),
      this.prisma.asientoContable.findMany({
        where: { organizationId, revierteId: { not: null } },
        select: { revierteId: true, numero: true },
      }),
    ]);
    const anuladoPor = new Map(anulados.map((a) => [a.revierteId!, a.numero]));
    return {
      pagina,
      porPagina: POR_PAGINA,
      total,
      asientos: asientos.map((asiento) => ({
        id: asiento.id,
        numero: asiento.numero,
        fecha: asiento.fecha.toISOString().slice(0, 10),
        descripcion: asiento.descripcion,
        origenTipo: asiento.origenTipo,
        origenNombre:
          NOMBRE_ORIGEN[asiento.origenTipo as OrigenAsiento] ??
          asiento.origenTipo,
        totalMinor: asiento.totalMinor.toString(),
        actorNombre: asiento.actorNombre,
        anuladoPorNumero: anuladoPor.get(asiento.id) ?? null,
        lineas: asiento.lineas.map((linea) => ({
          cuentaId: linea.cuentaId,
          codigo: linea.cuenta.codigo,
          cuenta: linea.cuenta.nombre,
          debeMinor: linea.debeMinor.toString(),
          haberMinor: linea.haberMinor.toString(),
          detalle: linea.detalle,
        })),
      })),
    };
  }

  /**
   * Balance de sumas y saldos entre dos fechas, como lo arma un contador:
   * saldo anterior (todo lo previo a `desde`; las cuentas de resultado vuelven
   * a cero con cada refundición), debe y haber del período y saldo final. Los
   * asientos de cierre de ejercicio dentro del rango no cuentan como
   * movimiento, así el estado de resultados muestra lo ganado o perdido.
   */
  async sumasYSaldos(
    actorId: string,
    organizationId: string,
    query: SumasQueryDto,
  ) {
    await this.acceso(actorId, organizationId, "leer");
    if (query.desde > query.hasta)
      throw new BadRequestException(
        "La fecha desde no puede ser posterior a la hasta.",
      );
    const cuentas = await this.prisma.cuentaContable.findMany({
      where: { organizationId },
    });
    const cierres = Prisma.join(
      ORIGENES_DE_CIERRE.map((origen) => Prisma.sql`${origen}`),
    );
    const sumas = await this.prisma.$queryRaw<
      {
        cuentaId: string;
        anteriorDebe: bigint;
        anteriorHaber: bigint;
        debe: bigint;
        haber: bigint;
      }[]
    >`
      SELECT l."cuentaId",
        coalesce(sum(l."debeMinor") FILTER (WHERE a.fecha < ${query.desde}::date), 0)::bigint AS "anteriorDebe",
        coalesce(sum(l."haberMinor") FILTER (WHERE a.fecha < ${query.desde}::date), 0)::bigint AS "anteriorHaber",
        coalesce(sum(l."debeMinor") FILTER (WHERE a.fecha >= ${query.desde}::date), 0)::bigint AS debe,
        coalesce(sum(l."haberMinor") FILTER (WHERE a.fecha >= ${query.desde}::date), 0)::bigint AS haber
      FROM "AsientoLinea" l JOIN "AsientoContable" a ON a.id = l."asientoId"
      WHERE a."organizationId" = ${organizationId}::uuid
        AND a.fecha <= ${query.hasta}::date
        AND (a.fecha < ${query.desde}::date OR a."origenTipo" NOT IN (${cierres}))
      GROUP BY l."cuentaId"`;
    const porCodigo = new Map(cuentas.map((cuenta) => [cuenta.codigo, cuenta]));
    const porId = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
    type Acumulado = { anterior: bigint; debe: bigint; haber: bigint };
    const acumulado = new Map<string, Acumulado>();
    for (const suma of sumas) {
      let cuenta = porId.get(suma.cuentaId);
      // Cada importe sube a todas las cuentas madre.
      while (cuenta) {
        const previo = acumulado.get(cuenta.id) ?? {
          anterior: 0n,
          debe: 0n,
          haber: 0n,
        };
        acumulado.set(cuenta.id, {
          anterior: previo.anterior + suma.anteriorDebe - suma.anteriorHaber,
          debe: previo.debe + suma.debe,
          haber: previo.haber + suma.haber,
        });
        const padre = codigoPadre(cuenta.codigo);
        cuenta = padre ? porCodigo.get(padre) : undefined;
      }
    }
    const totales = { debe: 0n, haber: 0n, deudor: 0n, acreedor: 0n };
    let resultadoPeriodo = 0n;
    let resultadoEjercicio = 0n;
    const filas = cuentas
      .sort((a, b) => compararCodigos(a.codigo, b.codigo))
      .map((cuenta) => {
        const { anterior, debe, haber } = acumulado.get(cuenta.id) ?? {
          anterior: 0n,
          debe: 0n,
          haber: 0n,
        };
        const saldo = anterior + debe - haber;
        if (cuenta.imputable) {
          totales.debe += debe;
          totales.haber += haber;
          if (saldo > 0n) totales.deudor += saldo;
          else totales.acreedor -= saldo;
          if (cuenta.tipo === "INGRESO" || cuenta.tipo === "GASTO") {
            resultadoPeriodo += haber - debe;
            resultadoEjercicio -= saldo;
          }
        }
        return {
          id: cuenta.id,
          codigo: cuenta.codigo,
          nombre: cuenta.nombre,
          tipo: cuenta.tipo,
          nivel: cuenta.codigo.split(".").length,
          imputable: cuenta.imputable,
          saldoAnteriorMinor: anterior.toString(),
          debeMinor: debe.toString(),
          haberMinor: haber.toString(),
          saldoDeudorMinor: (saldo > 0n ? saldo : 0n).toString(),
          saldoAcreedorMinor: (saldo < 0n ? -saldo : 0n).toString(),
          saldoNaturalMinor: saldoNatural(
            cuenta.tipo as TipoCuentaContable,
            saldo > 0n ? saldo : 0n,
            saldo < 0n ? -saldo : 0n,
          ).toString(),
        };
      })
      .filter(
        (fila) =>
          query.soloConMovimiento === "NO" ||
          fila.saldoAnteriorMinor !== "0" ||
          fila.debeMinor !== "0" ||
          fila.haberMinor !== "0",
      );
    // Ejercicios terminados antes de `hasta`, con asientos y sin cerrar: sus
    // resultados siguen sumando y el balance lo avisa.
    const config = await configFinanzas(this.prisma, organizationId);
    const cerrados = new Set(
      (
        await this.prisma.ejercicioContable.findMany({
          where: { organizationId },
          select: { anio: true },
        })
      ).map((e) => e.anio),
    );
    const primero = await this.prisma.asientoContable.findFirst({
      where: { organizationId },
      orderBy: { fecha: "asc" },
      select: { fecha: true },
    });
    const ejerciciosSinCerrar: number[] = [];
    if (primero) {
      const desdeAnio = ejercicioDeFecha(
        primero.fecha.toISOString().slice(0, 10),
        config.mesCierreEjercicio,
      );
      const hastaAnio = ejercicioDeFecha(
        query.hasta,
        config.mesCierreEjercicio,
      );
      for (let anio = desdeAnio; anio < hastaAnio; anio += 1)
        if (!cerrados.has(anio)) ejerciciosSinCerrar.push(anio);
    }
    return {
      desde: query.desde,
      hasta: query.hasta,
      cuentas: filas,
      totalDebeMinor: totales.debe.toString(),
      totalHaberMinor: totales.haber.toString(),
      totalDeudorMinor: totales.deudor.toString(),
      totalAcreedorMinor: totales.acreedor.toString(),
      resultadoMinor: resultadoPeriodo.toString(),
      resultadoEjercicioMinor: resultadoEjercicio.toString(),
      mesCierreEjercicio: config.mesCierreEjercicio,
      ejerciciosSinCerrar,
    };
  }

  /** Mayor de una cuenta imputable: sus líneas y el saldo que van dejando. */
  async mayor(
    actorId: string,
    organizationId: string,
    cuentaId: string,
    query: MayorQueryDto,
  ) {
    await this.acceso(actorId, organizationId, "leer");
    const cuenta = await this.prisma.cuentaContable.findFirst({
      where: { id: cuentaId, organizationId },
    });
    if (!cuenta) throw new NotFoundException("La cuenta no existe.");
    const anterior = await this.prisma.$queryRaw<
      { debe: bigint; haber: bigint }[]
    >`
      SELECT coalesce(sum(l."debeMinor"), 0)::bigint AS debe, coalesce(sum(l."haberMinor"), 0)::bigint AS haber
      FROM "AsientoLinea" l JOIN "AsientoContable" a ON a.id = l."asientoId"
      WHERE a."organizationId" = ${organizationId}::uuid AND l."cuentaId" = ${cuenta.id}::uuid
        AND a.fecha < ${query.desde}::date`;
    const lineas = await this.prisma.asientoLinea.findMany({
      where: {
        cuentaId: cuenta.id,
        asiento: {
          organizationId,
          fecha: {
            gte: new Date(`${query.desde}T00:00:00.000Z`),
            lte: new Date(`${query.hasta}T00:00:00.000Z`),
          },
        },
      },
      include: {
        asiento: { select: { numero: true, fecha: true, descripcion: true } },
      },
      orderBy: [
        { asiento: { fecha: "asc" } },
        { asiento: { numero: "asc" } },
        { orden: "asc" },
      ],
      take: 2000,
    });
    const tipo = cuenta.tipo as TipoCuentaContable;
    const inicial = saldoNatural(
      tipo,
      anterior[0]?.debe ?? 0n,
      anterior[0]?.haber ?? 0n,
    );
    let saldo = inicial;
    return {
      cuenta: {
        id: cuenta.id,
        codigo: cuenta.codigo,
        nombre: cuenta.nombre,
        tipo,
      },
      saldoAnteriorMinor: inicial.toString(),
      lineas: lineas.map((linea) => {
        saldo += saldoNatural(tipo, linea.debeMinor, linea.haberMinor);
        return {
          numero: linea.asiento.numero,
          fecha: linea.asiento.fecha.toISOString().slice(0, 10),
          descripcion: linea.asiento.descripcion,
          debeMinor: linea.debeMinor.toString(),
          haberMinor: linea.haberMinor.toString(),
          saldoMinor: saldo.toString(),
        };
      }),
    };
  }

  // --- Períodos ---

  async periodos(actorId: string, organizationId: string) {
    await this.acceso(actorId, organizationId, "leer");
    const cerrados = await this.prisma.periodoContable.findMany({
      where: { organizationId },
      orderBy: { periodo: "desc" },
    });
    return cerrados.map((p) => ({
      periodo: p.periodo,
      cerradoAt: p.cerradoAt.toISOString(),
      cerradoPor: p.cerradoPorNombre,
    }));
  }

  async cerrarPeriodo(
    actorId: string,
    organizationId: string,
    periodo: string,
  ) {
    const acceso = await this.acceso(actorId, organizationId, "operar");
    if (periodo >= fechaCivilArgentina(new Date()).slice(0, 7))
      throw new BadRequestException("Sólo se cierran meses terminados.");
    return this.prisma.$transaction(
      async (tx) => {
        await bloquearFinanzas(tx, organizationId);
        if (await this.periodoCerrado(tx, organizationId, periodo))
          return { periodo };
        const faltan = await this.faltantes(tx, organizationId, periodo);
        if (faltan.length)
          throw new BadRequestException(
            `Hay ${faltan.length} documentos sin asiento en ${periodo}. Generalos antes de cerrar.`,
          );
        await tx.periodoContable.create({
          data: {
            organizationId,
            periodo,
            cerradoPorId: actorId,
            cerradoPorNombre: acceso.nombre,
          },
        });
        await this.audit.recordInTransaction(tx, {
          organizationId,
          actorId,
          entityType: "CONTABILIDAD",
          action: "PERIODO_CERRADO",
          after: { periodo },
        });
        return { periodo };
      },
      { timeout: 60_000 },
    );
  }

  async reabrirPeriodo(
    actorId: string,
    organizationId: string,
    periodo: string,
  ) {
    await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const cerrado = await tx.periodoContable.findUnique({
        where: { organizationId_periodo: { organizationId, periodo } },
      });
      if (!cerrado) return { periodo };
      const { mesCierreEjercicio } = await configFinanzas(tx, organizationId);
      const anio = ejercicioDeFecha(`${periodo}-01`, mesCierreEjercicio);
      if (
        await tx.ejercicioContable.findUnique({
          where: { organizationId_anio: { organizationId, anio } },
        })
      )
        throw new BadRequestException(
          `${periodo} es del ejercicio ${anio}, que está cerrado: reabrí el ejercicio primero.`,
        );
      await tx.periodoContable.delete({
        where: { organizationId_periodo: { organizationId, periodo } },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTABILIDAD",
        action: "PERIODO_REABIERTO",
        before: { periodo, cerradoPor: cerrado.cerradoPorNombre },
      });
      return { periodo };
    });
  }

  // --- Ejercicio contable ---

  /** El ejercicio en curso y los dos anteriores, con su estado. */
  async ejercicios(actorId: string, organizationId: string) {
    await this.acceso(actorId, organizationId, "leer");
    const config = await configFinanzas(this.prisma, organizationId);
    const hoy = fechaCivilArgentina(new Date());
    const actual = ejercicioDeFecha(hoy, config.mesCierreEjercicio);
    const cerrados = await this.prisma.ejercicioContable.findMany({
      where: { organizationId },
      orderBy: { anio: "desc" },
    });
    const anios = [
      ...new Set([
        actual,
        actual - 1,
        actual - 2,
        ...cerrados.map((e) => e.anio),
      ]),
    ].sort((a, b) => b - a);
    const ejercicios = await Promise.all(
      anios.map(async (anio) => {
        const rango = rangoDeEjercicio(anio, config.mesCierreEjercicio);
        const cerrado = cerrados.find((e) => e.anio === anio);
        const asientos = await this.prisma.asientoContable.count({
          where: {
            organizationId,
            fecha: {
              gte: new Date(`${rango.desde}T00:00:00.000Z`),
              lte: new Date(`${rango.hasta}T00:00:00.000Z`),
            },
          },
        });
        return {
          anio,
          desde: rango.desde,
          hasta: rango.hasta,
          terminado: rango.hasta < hoy,
          asientos,
          cerradoAt: cerrado?.cerradoAt.toISOString() ?? null,
          cerradoPor: cerrado?.cerradoPorNombre ?? null,
        };
      }),
    );
    return {
      mesCierreEjercicio: config.mesCierreEjercicio,
      // Con un ejercicio cerrado el mes de cierre ya no se cambia.
      puedeCambiarMes: cerrados.length === 0,
      // Los años vacíos de antes de usar el sistema no se muestran: no hay
      // nada que cerrar en ellos.
      ejercicios: ejercicios.filter(
        (ejercicio) =>
          ejercicio.anio === actual ||
          ejercicio.asientos > 0 ||
          ejercicio.cerradoAt !== null,
      ),
    };
  }

  async configurar(
    actorId: string,
    organizationId: string,
    mesCierreEjercicio: number,
  ) {
    await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      if (await tx.ejercicioContable.findFirst({ where: { organizationId } }))
        throw new BadRequestException(
          "Ya hay un ejercicio cerrado: el mes de cierre no se puede cambiar.",
        );
      const previo = await configFinanzas(tx, organizationId);
      await tx.finanzasConfig.update({
        where: { organizationId },
        data: { mesCierreEjercicio },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTABILIDAD",
        action: "MES_DE_CIERRE",
        before: { mesCierreEjercicio: previo.mesCierreEjercicio },
        after: { mesCierreEjercicio },
      });
      return { mesCierreEjercicio };
    });
  }

  /**
   * Cierra el ejercicio que termina en `anio`: exige que haya terminado, que
   * el anterior (si tuvo asientos) esté cerrado y que no queden documentos sin
   * asiento; cierra sus meses y registra la refundición de resultados el
   * último día.
   */
  async cerrarEjercicio(actorId: string, organizationId: string, anio: number) {
    const acceso = await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(
      async (tx) => {
        await bloquearFinanzas(tx, organizationId);
        const config = await configFinanzas(tx, organizationId);
        const rango = rangoDeEjercicio(anio, config.mesCierreEjercicio);
        const hoy = fechaCivilArgentina(new Date());
        if (rango.hasta >= hoy)
          throw new BadRequestException(
            `El ejercicio ${anio} termina el ${rango.hasta}: se cierra después de esa fecha.`,
          );
        if (
          await tx.ejercicioContable.findUnique({
            where: { organizationId_anio: { organizationId, anio } },
          })
        )
          throw new ConflictException(`El ejercicio ${anio} ya está cerrado.`);
        const asientosDelEjercicio = await tx.asientoContable.count({
          where: {
            organizationId,
            fecha: {
              gte: new Date(`${rango.desde}T00:00:00.000Z`),
              lte: new Date(`${rango.hasta}T00:00:00.000Z`),
            },
          },
        });
        if (!asientosDelEjercicio) {
          let pendientes = 0;
          for (const periodo of rango.periodos)
            pendientes += (await this.faltantes(tx, organizationId, periodo))
              .length;
          if (!pendientes)
            throw new BadRequestException(
              `El ejercicio ${anio} no tiene movimientos: no hace falta cerrarlo.`,
            );
        }
        const anterior = rangoDeEjercicio(anio - 1, config.mesCierreEjercicio);
        const conAsientosAntes = await tx.asientoContable.count({
          where: {
            organizationId,
            fecha: { lte: new Date(`${anterior.hasta}T00:00:00.000Z`) },
          },
        });
        if (
          conAsientosAntes &&
          !(await tx.ejercicioContable.findUnique({
            where: { organizationId_anio: { organizationId, anio: anio - 1 } },
          }))
        )
          throw new BadRequestException(
            `Cerrá primero el ejercicio ${anio - 1}: los ejercicios se cierran en orden.`,
          );
        for (const periodo of rango.periodos) {
          if (await this.periodoCerrado(tx, organizationId, periodo)) continue;
          const faltan = await this.faltantes(tx, organizationId, periodo);
          if (faltan.length)
            throw new BadRequestException(
              `Hay ${faltan.length} documentos sin asiento en ${periodo}. Generalos antes de cerrar el ejercicio.`,
            );
          await tx.periodoContable.create({
            data: {
              organizationId,
              periodo,
              cerradoPorId: actorId,
              cerradoPorNombre: acceso.nombre,
            },
          });
        }
        const saldos = await tx.$queryRaw<
          { cuentaId: string; debeMinor: bigint; haberMinor: bigint }[]
        >`
          SELECT l."cuentaId", sum(l."debeMinor")::bigint AS "debeMinor",
            sum(l."haberMinor")::bigint AS "haberMinor"
          FROM "AsientoLinea" l
          JOIN "AsientoContable" a ON a.id = l."asientoId"
          JOIN "CuentaContable" c ON c.id = l."cuentaId"
          WHERE a."organizationId" = ${organizationId}::uuid
            AND a.fecha >= ${rango.desde}::date AND a.fecha <= ${rango.hasta}::date
            AND c.tipo IN ('INGRESO', 'GASTO')
          GROUP BY l."cuentaId"
          ORDER BY l."cuentaId"`;
        const lineas = asientoDeRefundicion(saldos);
        let asientoCierreId: string | null = null;
        if (lineas.length) {
          const sistema = await this.cuentasDeSistema(tx, organizationId);
          const numero = await this.reservarNumeros(tx, organizationId, 1);
          const cierre = await tx.asientoContable.create({
            data: {
              organizationId,
              numero,
              fecha: new Date(`${rango.hasta}T00:00:00.000Z`),
              descripcion: `Cierre del ejercicio ${anio}: refundición de cuentas de resultado`,
              origenTipo: "CIERRE_EJERCICIO",
              totalMinor: lineas.reduce(
                (suma, linea) => suma + linea.debeMinor,
                0n,
              ),
              actorId,
              actorNombre: acceso.nombre,
              lineas: {
                create: lineas.map((linea, orden) => ({
                  cuentaId: this.resolver(linea, sistema),
                  debeMinor: linea.debeMinor,
                  haberMinor: linea.haberMinor,
                  detalle: linea.detalle ?? null,
                  orden,
                })),
              },
            },
          });
          asientoCierreId = cierre.id;
        }
        await tx.ejercicioContable.create({
          data: {
            organizationId,
            anio,
            desde: new Date(`${rango.desde}T00:00:00.000Z`),
            hasta: new Date(`${rango.hasta}T00:00:00.000Z`),
            asientoCierreId,
            cerradoPorId: actorId,
            cerradoPorNombre: acceso.nombre,
          },
        });
        await this.audit.recordInTransaction(tx, {
          organizationId,
          actorId,
          entityType: "CONTABILIDAD",
          action: "EJERCICIO_CERRADO",
          after: {
            anio,
            desde: rango.desde,
            hasta: rango.hasta,
            asientoCierreId,
          },
        });
        return { anio, asientoCierreId };
      },
      { timeout: 120_000 },
    );
  }

  /**
   * Reabre el último ejercicio cerrado: un contraasiento deja sin efecto la
   * refundición (nada se borra) y se reabre su último mes para corregir.
   */
  async reabrirEjercicio(
    actorId: string,
    organizationId: string,
    anio: number,
  ) {
    const acceso = await this.acceso(actorId, organizationId, "operar");
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const ejercicio = await tx.ejercicioContable.findUnique({
        where: { organizationId_anio: { organizationId, anio } },
      });
      if (!ejercicio) return { anio };
      if (
        await tx.ejercicioContable.findFirst({
          where: { organizationId, anio: { gt: anio } },
        })
      )
        throw new BadRequestException(
          "Sólo se reabre el último ejercicio cerrado: reabrí primero los posteriores.",
        );
      const hasta = ejercicio.hasta.toISOString().slice(0, 10);
      let reaperturaId: string | null = null;
      if (ejercicio.asientoCierreId) {
        const cierre = await tx.asientoContable.findUniqueOrThrow({
          where: { id: ejercicio.asientoCierreId },
          include: { lineas: { orderBy: { orden: "asc" } } },
        });
        const numero = await this.reservarNumeros(tx, organizationId, 1);
        const reapertura = await tx.asientoContable.create({
          data: {
            organizationId,
            numero,
            fecha: ejercicio.hasta,
            descripcion: `Reapertura del ejercicio ${anio}: anula el asiento ${cierre.numero}`,
            origenTipo: "REAPERTURA_EJERCICIO",
            origenId: cierre.id,
            totalMinor: cierre.totalMinor,
            revierteId: cierre.id,
            actorId,
            actorNombre: acceso.nombre,
            lineas: {
              create: cierre.lineas.map((linea, orden) => ({
                cuentaId: linea.cuentaId,
                debeMinor: linea.haberMinor,
                haberMinor: linea.debeMinor,
                detalle: linea.detalle,
                orden,
              })),
            },
          },
        });
        reaperturaId = reapertura.id;
      }
      await tx.ejercicioContable.delete({
        where: { organizationId_anio: { organizationId, anio } },
      });
      await tx.periodoContable.deleteMany({
        where: { organizationId, periodo: hasta.slice(0, 7) },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTABILIDAD",
        action: "EJERCICIO_REABIERTO",
        before: {
          anio,
          cerradoPor: ejercicio.cerradoPorNombre,
          asientoCierreId: ejercicio.asientoCierreId,
        },
        after: { reaperturaId },
      });
      return { anio };
    });
  }
}
