import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { periodoDeFecha, rangoDePeriodo } from "./asientos-reglas";
import { accesoFinanzas, exigir } from "./finanzas-acceso";
import type {
  ConfigFiscalDto,
  EscalaMonotributoDto,
  IvaCompraDto,
} from "./finanzas.dto";
import { datosFiscalesDelMes, escalaMonotributo } from "./impuestos-datos";
import {
  evaluarMonotributo,
  impuestoIibb,
  mensajeMonotributo,
  posicionIva,
  validarIvaCompra,
  type Categoria,
} from "./impuestos-reglas";
import { fechaCivilArgentina } from "./tesoreria-reglas";
import { bloquearFinanzas, configFinanzas } from "./tesoreria-sincronizar";

/** Los últimos `cantidad` meses hasta el actual, del más viejo al más nuevo. */
function ultimosMeses(hoy: string, cantidad: number): string[] {
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  return Array.from({ length: cantidad }, (_, indice) =>
    new Date(Date.UTC(anio, mes - cantidad + indice, 1))
      .toISOString()
      .slice(0, 7),
  );
}

/** Rango de varios meses seguidos. */
function rangoDeMeses(meses: readonly string[]) {
  const primero = rangoDePeriodo(meses[0]!);
  const ultimo = rangoDePeriodo(meses.at(-1)!);
  return {
    desde: primero.desde,
    hasta: ultimo.hasta,
    primerDia: primero.primerDia,
    ultimoDia: ultimo.ultimoDia,
  };
}

const texto = (valor: bigint) => valor.toString();

type MesFiscal = {
  periodo: string;
  enCurso: boolean;
  ventasNetasMinor: string;
  facturadoMinor: string;
  debitoMinor: string;
  sinAlicuotaMinor: string;
  creditoMinor: string;
  percepcionIvaMinor: string;
  percepcionIibbMinor: string;
  comprasSinIva: number;
  ivaAPagarMinor: string;
  ivaSaldoAFavorMinor: string;
  baseIibbMinor: string;
  iibbMinor: string;
};

/** Impuestos de la farmacia (SISTEMA-151). Ver docs/FINANZAS.md. */
@Injectable()
export class ImpuestosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async acceso(
    actorId: string,
    organizationId: string,
    operar: boolean,
  ) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    if (operar) exigir(acceso, "ACCOUNTING_MANAGE");
    else exigir(acceso, "ACCOUNTING_READ", "ACCOUNTING_MANAGE");
    return acceso;
  }

  /** Condición fiscal, monotributo o IVA mes a mes e ingresos brutos. */
  async resumen(actorId: string, organizationId: string) {
    await this.acceso(actorId, organizationId, false);
    const hoy = fechaCivilArgentina(new Date());
    const meses = ultimosMeses(hoy, 12);
    return this.prisma.$transaction(
      async (tx) => {
        const config = await configFinanzas(tx, organizationId);
        const escala = await escalaMonotributo(tx, organizationId);
        const ri = config.condicionFiscal === "RESPONSABLE_INSCRIPTO";
        const porMes: MesFiscal[] = [];
        let saldoAFavor = 0n;
        for (const periodo of meses) {
          const datos = await datosFiscalesDelMes(
            tx,
            organizationId,
            rangoDePeriodo(periodo),
          );
          const debito =
            datos.debitoVentasMinor - datos.debitoDevolucionesMinor;
          const posicion = posicionIva({
            debitoMinor: debito,
            creditoMinor: datos.creditoMinor,
            percepcionesMinor: datos.percepcionIvaMinor,
            saldoAFavorAnteriorMinor: saldoAFavor,
          });
          saldoAFavor = posicion.saldoAFavorMinor;
          const baseIibb = ri
            ? datos.ventasNetasMinor - debito
            : datos.ventasNetasMinor;
          porMes.push({
            periodo,
            enCurso: periodo === hoy.slice(0, 7),
            ventasNetasMinor: texto(datos.ventasNetasMinor),
            facturadoMinor: texto(datos.facturadoMinor),
            debitoMinor: texto(debito),
            sinAlicuotaMinor: texto(datos.sinAlicuotaMinor),
            creditoMinor: texto(datos.creditoMinor),
            percepcionIvaMinor: texto(datos.percepcionIvaMinor),
            percepcionIibbMinor: texto(datos.percepcionIibbMinor),
            comprasSinIva: datos.comprasSinIva,
            ivaAPagarMinor: texto(posicion.aPagarMinor),
            ivaSaldoAFavorMinor: texto(posicion.saldoAFavorMinor),
            baseIibbMinor: texto(baseIibb),
            iibbMinor: texto(
              impuestoIibb(baseIibb, config.alicuotaIibbBp ?? 0),
            ),
          });
        }
        const suma = (campo: "facturadoMinor" | "ventasNetasMinor") =>
          porMes.reduce((total, mes) => total + BigInt(mes[campo]), 0n);
        const facturado = suma("facturadoMinor");
        const vendido = suma("ventasNetasMinor");
        const categoria = config.categoriaMonotributo as Categoria | null;
        const evaluar = (ingresos: bigint) =>
          evaluarMonotributo({
            ingresos12MesesMinor: ingresos,
            promedioMensualMinor: ingresos / 12n,
            categoriaActual: categoria,
            escala,
          });
        const porFacturado = evaluar(facturado);
        const porVentas = evaluar(vendido);
        const serializar = (
          evaluacion: ReturnType<typeof evaluarMonotributo>,
        ) => ({
          ...evaluacion,
          topeMinor: texto(evaluacion.topeMinor),
          margenMinor: texto(evaluacion.margenMinor),
          cuotaMinor:
            evaluacion.cuotaMinor === null
              ? null
              : texto(evaluacion.cuotaMinor),
          mensaje: mensajeMonotributo(evaluacion),
        });
        return {
          condicionFiscal: config.condicionFiscal,
          categoriaMonotributo: categoria,
          alicuotaIibbBp: config.alicuotaIibbBp,
          escala: escala.map((item) => ({
            categoria: item.categoria,
            topeMinor: texto(item.topeMinor),
            cuotaMinor: texto(item.cuotaMinor),
            vigenteDesde: item.vigenteDesde,
          })),
          meses: porMes,
          monotributo: {
            facturado12MesesMinor: texto(facturado),
            ventas12MesesMinor: texto(vendido),
            porFacturado: serializar(porFacturado),
            porVentas: serializar(porVentas),
          },
        };
      },
      { timeout: 120_000 },
    );
  }

  /**
   * Aviso corto para las pantallas de venta: sólo monotributo y sólo desde el
   * 80 % del tope. Sin permiso de contabilidad, no hay aviso.
   */
  async aviso(actorId: string, organizationId: string) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    if (
      !["ACCOUNTING_READ", "ACCOUNTING_MANAGE"].some((code) =>
        acceso.codes.has(code),
      )
    )
      return { nivel: "OK", mensaje: null };
    // El aviso de Inicio conserva los valores iniciales del esquema sin fijar
    // la fecha desde la que Tesorería tiene que incorporar movimientos.
    const config = await this.prisma.finanzasConfig.findUnique({
      where: { organizationId },
      select: { condicionFiscal: true, categoriaMonotributo: true },
    });
    if (config && config.condicionFiscal !== "MONOTRIBUTO")
      return { nivel: "OK", mensaje: null };
    const hoy = fechaCivilArgentina(new Date());
    return this.prisma.$transaction(async (tx) => {
      const escala = await escalaMonotributo(tx, organizationId, "soloLectura");
      const datos = await datosFiscalesDelMes(
        tx,
        organizationId,
        rangoDeMeses(ultimosMeses(hoy, 12)),
      );
      // Lo que ARCA ve es lo facturado; si se vendió más sin facturar, también cuenta.
      const ingresos =
        datos.ventasNetasMinor > datos.facturadoMinor
          ? datos.ventasNetasMinor
          : datos.facturadoMinor;
      const evaluacion = evaluarMonotributo({
        ingresos12MesesMinor: ingresos,
        promedioMensualMinor: ingresos / 12n,
        categoriaActual: (config?.categoriaMonotributo ??
          null) as Categoria | null,
        escala,
      });
      return {
        nivel: evaluacion.nivel,
        mensaje: mensajeMonotributo(evaluacion),
        usoBp: evaluacion.usoBp,
      };
    });
  }

  async configurar(
    actorId: string,
    organizationId: string,
    input: ConfigFiscalDto,
  ) {
    await this.acceso(actorId, organizationId, true);
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const previo = await configFinanzas(tx, organizationId);
      const datos = {
        condicionFiscal: input.condicionFiscal,
        categoriaMonotributo:
          input.condicionFiscal === "MONOTRIBUTO"
            ? (input.categoriaMonotributo ?? null)
            : null,
        alicuotaIibbBp: input.alicuotaIibbBp ?? null,
      };
      await tx.finanzasConfig.update({
        where: { organizationId },
        data: datos,
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTABILIDAD",
        action: "CONDICION_FISCAL",
        before: {
          condicionFiscal: previo.condicionFiscal,
          categoriaMonotributo: previo.categoriaMonotributo,
          alicuotaIibbBp: previo.alicuotaIibbBp,
        },
        after: datos,
      });
      return datos;
    });
  }

  /** Actualiza la escala cuando ARCA publica la nueva. */
  async guardarEscala(
    actorId: string,
    organizationId: string,
    input: EscalaMonotributoDto,
  ) {
    await this.acceso(actorId, organizationId, true);
    const categorias = new Set(input.categorias.map((item) => item.categoria));
    if (categorias.size !== input.categorias.length)
      throw new BadRequestException("Hay categorías repetidas.");
    const ordenadas = [...input.categorias].sort((a, b) =>
      a.categoria.localeCompare(b.categoria),
    );
    for (let i = 1; i < ordenadas.length; i += 1)
      if (
        BigInt(ordenadas[i]!.topeMinor) <= BigInt(ordenadas[i - 1]!.topeMinor)
      )
        throw new BadRequestException(
          `El tope de la ${ordenadas[i]!.categoria} tiene que ser mayor que el de la ${ordenadas[i - 1]!.categoria}.`,
        );
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      await escalaMonotributo(tx, organizationId);
      for (const item of input.categorias)
        await tx.categoriaMonotributo.update({
          where: {
            organizationId_categoria: {
              organizationId,
              categoria: item.categoria,
            },
          },
          data: {
            topeMinor: BigInt(item.topeMinor),
            cuotaMinor: BigInt(item.cuotaMinor),
            vigenteDesde: new Date(`${input.vigenteDesde}T00:00:00.000Z`),
          },
        });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTABILIDAD",
        action: "ESCALA_MONOTRIBUTO",
        after: {
          vigenteDesde: input.vigenteDesde,
          categorias: input.categorias.map((item) => ({
            categoria: item.categoria,
            topeMinor: item.topeMinor,
            cuotaMinor: item.cuotaMinor,
          })),
        },
      });
      return { vigenteDesde: input.vigenteDesde };
    });
  }

  /** Libro IVA compras de un mes: facturas de proveedor con su IVA cargado. */
  async ivaCompras(actorId: string, organizationId: string, periodo: string) {
    await this.acceso(actorId, organizationId, false);
    const rango = rangoDePeriodo(periodo);
    const facturas = await this.prisma.supplierPayableInvoice.findMany({
      where: {
        organizationId,
        amountMinor: { gt: 0 },
        issuedOn: {
          gte: new Date(`${rango.primerDia}T00:00:00.000Z`),
          lte: new Date(`${rango.ultimoDia}T00:00:00.000Z`),
        },
      },
      include: { supplier: { select: { name: true } }, ivaCompra: true },
      orderBy: [{ issuedOn: "asc" }, { createdAt: "asc" }],
    });
    const contabilizadas = new Set(
      (
        await this.prisma.asientoContable.findMany({
          where: {
            organizationId,
            origenTipo: "IVA_COMPRA",
            origenId: { in: facturas.map((factura) => factura.id) },
          },
          select: { origenId: true },
        })
      ).map((asiento) => asiento.origenId),
    );
    return facturas.map((factura) => ({
      id: factura.id,
      fecha: factura.issuedOn.toISOString().slice(0, 10),
      proveedor: factura.supplier.name,
      comprobante: `${factura.documentType} ${factura.pointOfSale}-${factura.documentNumber}`,
      totalMinor: texto(factura.amountMinor),
      contabilizada: contabilizadas.has(factura.id),
      iva: factura.ivaCompra
        ? {
            netoGravadoMinor: texto(factura.ivaCompra.netoGravadoMinor),
            ivaMinor: texto(factura.ivaCompra.ivaMinor),
            percepcionIvaMinor: texto(factura.ivaCompra.percepcionIvaMinor),
            percepcionIibbMinor: texto(factura.ivaCompra.percepcionIibbMinor),
            noGravadoMinor: texto(factura.ivaCompra.noGravadoMinor),
          }
        : null,
    }));
  }

  async guardarIvaCompra(
    actorId: string,
    organizationId: string,
    invoiceId: string,
    input: IvaCompraDto,
  ) {
    await this.acceso(actorId, organizationId, true);
    return this.prisma.$transaction(async (tx) => {
      await bloquearFinanzas(tx, organizationId);
      const factura = await tx.supplierPayableInvoice.findFirst({
        where: { id: invoiceId, organizationId },
        include: { ivaCompra: true },
      });
      if (!factura) throw new NotFoundException("La factura no existe.");
      const fecha = factura.issuedOn.toISOString().slice(0, 10);
      if (
        await tx.periodoContable.findUnique({
          where: {
            organizationId_periodo: {
              organizationId,
              periodo: periodoDeFecha(fecha),
            },
          },
        })
      )
        throw new BadRequestException("El mes de la factura está cerrado.");
      if (
        await tx.asientoContable.findFirst({
          where: {
            organizationId,
            origenTipo: "IVA_COMPRA",
            origenId: invoiceId,
          },
        })
      )
        throw new ConflictException(
          "El IVA de esta factura ya está contabilizado: corregilo con un asiento manual.",
        );
      const importes = {
        netoGravadoMinor: BigInt(input.netoGravadoMinor),
        ivaMinor: BigInt(input.ivaMinor),
        percepcionIvaMinor: BigInt(input.percepcionIvaMinor ?? "0"),
        percepcionIibbMinor: BigInt(input.percepcionIibbMinor ?? "0"),
        noGravadoMinor: BigInt(input.noGravadoMinor ?? "0"),
      };
      const error = validarIvaCompra({
        totalMinor: factura.amountMinor,
        ...importes,
      });
      if (error) throw new BadRequestException(error);
      await tx.ivaCompra.upsert({
        where: { invoiceId },
        create: { invoiceId, organizationId, actorId, ...importes },
        update: { actorId, ...importes },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "IVA_COMPRA",
        entityId: invoiceId,
        action: factura.ivaCompra ? "UPDATED" : "CREATED",
        after: Object.fromEntries(
          Object.entries(importes).map(([clave, valor]) => [
            clave,
            valor.toString(),
          ]),
        ),
      });
      return { invoiceId };
    });
  }
}
