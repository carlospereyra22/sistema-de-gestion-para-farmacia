import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type FiscalDocument } from "@prisma/client";
import type { SaleFiscalOptions } from "@gestion/contracts";
import {
  esTipoDeFactura,
  llevaIva,
  notaDeDebitoDe,
  tipoDeFactura,
  type AlicuotaIva,
} from "@gestion/fiscal";
import { PrismaService } from "../prisma/prisma.service";
import {
  emisorDelPerfil,
  readFiscalProfile,
} from "../organizations/fiscal-profile";
import { datosFiscalesQueFaltan } from "../organizations/fiscal-readiness";
import { OrganizationsService } from "../organizations/organizations.service";
import { organizationTicketStore } from "../organizations/ticket-header";
import { renglonImpreso } from "../sales/renglon-impreso";
import {
  actorAuditoria,
  esAutomatico,
  origenAuditoria,
  type FiscalActor,
} from "./actor-fiscal";
import {
  ArcaConnectionService,
  authXml,
  pedidoDeUltimo,
  ultimoEnArca,
  type ArcaAccess,
} from "./arca-connection.service";
import { ArcaSoap, arcaMessages, obj, str } from "./arca-soap";
import { ENVIO_EN_CURSO_MS } from "./cola-fiscal-plan";
import {
  TOPE_COMPROBANTE_MINOR,
  consultaCoincide,
  contenidoFiscal,
  esOtroComprobante,
  huellaFiscal,
  pedidoDeCae,
  respuestaAutorizada,
  respuestaRechazada,
  type ContenidoFiscal,
} from "./comprobante-arca";
import { ConfiguracionFiscalService } from "./configuracion-fiscal.service";
import { destinatarioParaReintento } from "./destinatario-reintento";
import { COMPROBANTE_DE_LA_VENTA } from "./factura-de-la-venta";
import { estadoInicial, type FacturaDiferida } from "./factura-diferida";
import {
  type FiscalEnvironment,
  assertFiscalEnvironment,
} from "./fiscal-environment";
import { fiscalQrUrl } from "./fiscal-qr";
import {
  alicuotaDe,
  conNetos,
  conceptoDe,
  importesSegunLetra,
} from "./importes-del-comprobante";
import { argentinaDate } from "./fecha-fiscal";
import { assertProductionIssuance } from "./production-issuance";
import {
  ESPERA_PARA_LIBERAR_MS,
  comprobanteInexistente,
  decidirIncierto,
  listaDeCodigos,
  minutosRestantes,
  ultimoAutorizado,
} from "./resolucion-incierta";
import { exigirLaLetraVista, saleFiscalRecipient } from "./sale-fiscal-options";
import { serieTrabada, tomarTurno } from "./turno-de-numeracion";

/** Desde este total ARCA pide identificar al consumidor final: $10.000.000. */
const IDENTIFICAR_DESDE_MINOR = 1_000_000_000n;
/** Resueltos o que esperan a una persona: la cola y «consultar» no los tocan. */
const NO_SE_PROCESA = ["AUTHORIZED", "REJECTED", "HELD", "REVIEW"];
export const DIFERENCIA_DE_NUMERACION =
  "Hay una diferencia de numeración. El encargado debe revisar esta serie.";

type RenglonVendido = {
  productId: string | null;
  description?: string | null;
  quantity: number;
  unitPriceMinor: bigint;
  discountMinor: bigint;
  listUnitPriceMinor?: bigint | null;
  /** IVA con el que se vendió; sin el dato se usa el del producto. */
  vatRate?: AlicuotaIva | null;
  isService?: boolean;
};

/** La venta que se factura, tal como quedó registrada. */
export type VentaAFacturar = {
  saleId: string;
  customerId?: string;
  totalMinor: bigint;
  items: RenglonVendido[];
  /** Cuándo se vendió; por defecto, ahora. */
  fecha?: Date;
  opciones?: SaleFiscalOptions;
  /** Venta hecha sin conexión: se encola aunque la emisión esté apagada. */
  soloEnCola?: boolean;
  /** Factura que no sale en el momento de la venta (SISTEMA-65). */
  diferida?: FacturaDiferida;
};

/** La venta que registró una nota de débito y la que corrige. */
export type NotaDeDebito = {
  saleId: string;
  /** La venta de la factura a la que se suma. */
  originalSaleId: string;
  ambiente: FiscalEnvironment;
  totalMinor: bigint;
  items: RenglonVendido[];
  /** Se hizo interna y se manda a ARCA después (SISTEMA-65). */
  diferida?: FacturaDiferida;
};

type Envio = { doc: FiscalDocument; contenido: ContenidoFiscal };
type Final = {
  estado: "AUTHORIZED" | "REJECTED" | "UNCERTAIN" | "REVIEW";
  detalle: string;
  cae?: { cae: string; caeExpires: string };
  codigos?: string;
  /** ARCA confirmó que el número no se usó: no es un rechazo de ella. */
  noEmitido?: boolean;
  /** Resuelto por una persona: su motivo queda en la auditoría. */
  motivo?: string;
};

/** Cómo se nombra cada comprobante en los avisos. */
const EL_COMPROBANTE: Record<string, string> = {
  INVOICE: "la factura",
  DEBIT_NOTE: "la nota de débito",
  CREDIT_NOTE: "la nota de crédito",
};

const numeroImpreso = (point: number, number: number) =>
  `${String(point).padStart(5, "0")}-${String(number).padStart(8, "0")}`;

/** Los mensajes de nuestros errores son para la farmacia; los demás, no. */
const mensajeDe = (error: unknown, siNo: string) =>
  (error instanceof HttpException ? error.message : siNo).slice(0, 1000);

/**
 * Motor único de facturación (SISTEMA-207): guarda el comprobante junto con la
 * venta, lo numera, lo manda a ARCA y, si no hubo respuesta segura, averigua
 * qué pasó antes de volver a emitir. Es el mismo en homologación y producción;
 * el ambiente sale del comprobante. Nunca hay una transacción abierta mientras
 * se espera a ARCA.
 */
@Injectable()
export class EmisionFiscalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuracion: ConfiguracionFiscalService,
    private readonly connection: ArcaConnectionService,
    private readonly soap: ArcaSoap,
    private readonly organizations: OrganizationsService,
  ) {}

  /** Deja la factura en cola (o esperando la caja) dentro de la venta. */
  async enqueue(
    tx: Prisma.TransactionClient,
    actor: string,
    org: string,
    branch: string,
    ambiente: FiscalEnvironment,
    venta: VentaAFacturar,
  ) {
    const { saleId, customerId, totalMinor, items, diferida } = venta;
    const { organization, profile, point } = await this.configuracion.emisor(
      tx,
      org,
      branch,
      ambiente,
      { requireIssuance: !venta.soloEnCola },
    );
    if (totalMinor <= 0n || totalMinor > TOPE_COMPROBANTE_MINOR)
      throw new BadRequestException(
        "El total no entra en una factura de ARCA. Revisá los importes.",
      );
    const customer = customerId
      ? await tx.customer.findFirstOrThrow({
          where: { id: customerId, organizationId: org, active: true },
        })
      : null;
    const recipient = saleFiscalRecipient(
      customer,
      venta.opciones ?? { recipient: "FINAL_CONSUMER" },
    );
    const voucherType = tipoDeFactura(
      emisorDelPerfil(profile),
      recipient.vatId,
    );
    // Sin conexión la venta ya se hizo: sale con la letra que corresponde.
    if (!venta.soloEnCola)
      exigirLaLetraVista(venta.opciones?.voucherType, voucherType);
    if (totalMinor >= IDENTIFICAR_DESDE_MINOR && recipient.docType === 99)
      throw new BadRequestException(
        "Identificá al consumidor final con DNI o CUIT para ventas de $10.000.000 o más.",
      );
    const branchRecord = await tx.branch.findFirstOrThrow({
      where: { id: branch, organizationId: org, active: true },
    });
    const cashier = await tx.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId: diferida?.cajeroId ?? actor,
          organizationId: org,
        },
      },
      select: { displayName: true },
    });
    const renglones = await this.renglones(tx, org, items);
    const { columnas, netos } = importesSegunLetra(voucherType, renglones);
    const document = await tx.fiscalDocument.create({
      data: {
        organizationId: org,
        branchId: branch,
        sourceSaleId: saleId,
        requestId: saleId,
        kind: "INVOICE",
        environment: ambiente,
        status: estadoInicial(diferida),
        deferredReason: diferida?.motivo ?? null,
        issuerCuit: profile.cuit,
        point,
        voucherType,
        date: argentinaDate(),
        totalMinor,
        ...columnas,
        ...conceptoDe(items, argentinaDate(venta.fecha)),
        docType: recipient.docType,
        docNumber: recipient.docNumber,
        recipientVatId: recipient.vatId,
        issuer: { ...profile },
        saleSnapshot: {
          store: { ...organizationTicketStore(organization) },
          branchName: branchRecord.name,
          branchId: branch,
          cashier: cashier?.displayName ?? "",
          recipient,
          items: conNetos(renglones, netos),
        },
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: org,
        branchId: branch,
        actorId: actor,
        entityType: "FISCAL_DOCUMENT",
        entityId: document.id,
        action: diferida?.enEspera ? "SALE_HELD" : "SALE_QUEUED",
        after: {
          saleId,
          environment: ambiente,
          point,
          voucherType,
          totalMinor: String(totalMinor),
          ...(diferida ? { deferredReason: diferida.motivo } : {}),
        },
      },
    });
  }

  /**
   * Deja en cola una nota de débito: un cargo que se suma a una factura ya
   * autorizada. Sale en su mismo ambiente, con su punto y su receptor.
   */
  async enqueueDebit(
    tx: Prisma.TransactionClient,
    actor: string,
    org: string,
    branch: string,
    nota: NotaDeDebito,
  ) {
    const { saleId, originalSaleId, ambiente, totalMinor, items, diferida } =
      nota;
    const original = await tx.fiscalDocument.findFirst({
      where: {
        organizationId: org,
        branchId: branch,
        sourceSaleId: originalSaleId,
        environment: ambiente,
        kind: "INVOICE",
        status: "AUTHORIZED",
      },
    });
    if (!original?.number || !esTipoDeFactura(original.voucherType))
      throw new BadRequestException(
        "La nota de débito necesita una factura autorizada por ARCA.",
      );
    if (ambiente === "PRODUCTION")
      await this.configuracion.validate(tx, org, branch);
    if (totalMinor <= 0n || totalMinor > TOPE_COMPROBANTE_MINOR)
      throw new BadRequestException(
        "El importe no entra en un comprobante de ARCA. Revisalo.",
      );
    if (totalMinor >= IDENTIFICAR_DESDE_MINOR && original.docType === 99)
      throw new BadRequestException(
        "La factura salió a consumidor final sin identificar: la nota de débito tiene que ser menor a $10.000.000.",
      );
    const voucherType = notaDeDebitoDe(original.voucherType);
    if (llevaIva(voucherType) && items.some((item) => !item.vatRate))
      throw new BadRequestException("Elegí el IVA de la nota de débito.");
    const renglones = await this.renglones(tx, org, items);
    const { columnas, netos } = importesSegunLetra(voucherType, renglones);
    const cajero = await tx.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId: diferida?.cajeroId ?? actor,
          organizationId: org,
        },
      },
      select: { displayName: true },
    });
    const document = await tx.fiscalDocument.create({
      data: {
        organizationId: org,
        branchId: branch,
        sourceSaleId: saleId,
        requestId: saleId,
        kind: "DEBIT_NOTE",
        originalId: original.id,
        environment: ambiente,
        status: estadoInicial(diferida),
        deferredReason: diferida?.motivo ?? null,
        issuerCuit: original.issuerCuit,
        point: original.point,
        voucherType,
        date: argentinaDate(),
        totalMinor,
        ...columnas,
        ...conceptoDe(items, original.serviceDate ?? original.date),
        docType: original.docType,
        docNumber: original.docNumber,
        recipientVatId: original.recipientVatId,
        issuer: original.issuer as Prisma.InputJsonValue,
        saleSnapshot: {
          ...(original.saleSnapshot as Prisma.InputJsonObject),
          cashier: cajero?.displayName ?? "",
          items: conNetos(renglones, netos),
          originalNumber: numeroImpreso(original.point, original.number),
        },
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: org,
        branchId: branch,
        actorId: actor,
        entityType: "FISCAL_DOCUMENT",
        entityId: document.id,
        action: "DEBIT_QUEUED",
        after: {
          saleId,
          originalSaleId,
          originalId: original.id,
          environment: ambiente,
          point: original.point,
          voucherType,
          totalMinor: String(totalMinor),
          ...(diferida ? { deferredReason: diferida.motivo } : {}),
        },
      },
    });
  }

  /** Los renglones de la venta como van en la factura, cada uno con su IVA. */
  private async renglones(
    tx: Prisma.TransactionClient,
    org: string,
    items: RenglonVendido[],
  ) {
    const products = await tx.product.findMany({
      where: {
        organizationId: org,
        id: {
          in: items.flatMap((item) => (item.productId ? [item.productId] : [])),
        },
      },
      select: { id: true, name: true, vatRate: true, isMedication: true },
    });
    const productos = new Map(products.map((p) => [p.id, p]));
    return items.map((item) => {
      const producto = productos.get(item.productId ?? "");
      // Lo que rebajó la cajera se ve como descuento (SISTEMA-184); el importe
      // del renglón es el mismo.
      const impreso = renglonImpreso(item);
      return {
        productId: item.productId,
        name:
          item.description ?? producto?.name ?? item.productId ?? "Concepto",
        quantity: item.quantity,
        unitPriceMinor: impreso.unitPriceMinor.toString(),
        discountMinor: impreso.discountMinor.toString(),
        amountMinor: String(
          item.unitPriceMinor * BigInt(item.quantity) - item.discountMinor,
        ),
        vatRate: item.vatRate ?? alicuotaDe(producto),
      };
    });
  }

  /**
   * Una venta anterior a SISTEMA-207 no guardó el IVA de cada renglón. Al
   * facturarla queda fijo el que tiene hoy el producto, para que sus notas de
   * crédito usen el mismo.
   */
  async fijarAlicuotas(tx: Prisma.TransactionClient, saleId: string) {
    await tx.$executeRaw`
      UPDATE "SaleItem" si
      SET "vatRate" = coalesce(p."vatRate",
        CASE WHEN p."isMedication" THEN 'EXENTO' ELSE 'IVA_21' END::"AlicuotaIva")
      FROM "SaleItem" x LEFT JOIN "Product" p ON p.id = x."productId"
      WHERE x.id = si.id AND si."saleId" = ${saleId}::uuid AND si."vatRate" IS NULL`;
  }

  /**
   * Al volver a emitir se usan los datos fiscales de hoy de la empresa, si es el
   * mismo CUIT: corregir la condición frente al IVA y reintentar alcanza. Si con
   * eso o con el cliente cambia la letra, se rehacen los importes.
   */
  private async cambiosAlReintentar(
    tx: Prisma.TransactionClient,
    doc: FiscalDocument,
    receptor: number,
    letraVista: number | undefined,
  ) {
    const { fiscalProfile } = await tx.organization.findUniqueOrThrow({
      where: { id: doc.organizationId },
      select: { fiscalProfile: true },
    });
    const actual = readFiscalProfile(fiscalProfile);
    const sirve =
      actual.cuit === doc.issuerCuit && !datosFiscalesQueFaltan(actual).length;
    const emisor = sirve ? actual : readFiscalProfile(doc.issuer);
    const voucherType = tipoDeFactura(emisorDelPerfil(emisor), receptor);
    exigirLaLetraVista(letraVista, voucherType);
    if (voucherType === doc.voucherType)
      return { cambios: { issuer: { ...emisor } }, items: undefined };
    await this.fijarAlicuotas(tx, doc.sourceSaleId);
    const renglones = await this.renglones(
      tx,
      doc.organizationId,
      await tx.saleItem.findMany({
        where: { saleId: doc.sourceSaleId },
        orderBy: { createdAt: "asc" },
      }),
    );
    const { columnas, netos } = importesSegunLetra(voucherType, renglones);
    return {
      cambios: { issuer: { ...emisor }, voucherType, ...columnas },
      items: conNetos(renglones, netos),
    };
  }

  /** El comprobante para la web: total en número y QR sólo si es real. */
  present(document: FiscalDocument) {
    const { environment, status, cae, number, date } = document;
    return {
      ...document,
      totalMinor: Number(document.totalMinor),
      // Van juntos en vatDetail; un BigInt no se puede mandar como JSON.
      netMinor: undefined,
      vatMinor: undefined,
      exemptMinor: undefined,
      contentHash: undefined,
      attemptCount: undefined,
      retryCount: undefined,
      nextAttemptAt: undefined,
      qrUrl:
        environment === "PRODUCTION" && status === "AUTHORIZED" && cae && number
          ? fiscalQrUrl({
              environment,
              status,
              date: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
              issuerCuit: document.issuerCuit,
              point: document.point,
              voucherType: document.voucherType,
              number,
              totalMinor: document.totalMinor,
              currency: "PES",
              cae,
              recipient: {
                docType: document.docType,
                docNumber: document.docNumber,
              },
            })
          : null,
    };
  }

  /**
   * Hace avanzar un comprobante de la venta: si está en cola lo envía; si se
   * envió y no hay respuesta segura, le pregunta a ARCA. Sin `documentId` es la
   * factura, o la nota de débito si la venta es una.
   */
  async process(
    actor: FiscalActor,
    org: string,
    branch: string,
    saleId: string,
    documentId?: string,
  ) {
    if (!esAutomatico(actor))
      await this.organizations.authorizeFiscalSale(actor, org);
    // Los dos ambientes: el comprobante dice cuál es el suyo.
    const doc = await this.prisma.fiscalDocument.findFirst({
      where: {
        organizationId: org,
        branchId: branch,
        sourceSaleId: saleId,
        ...(documentId
          ? { id: documentId }
          : { kind: COMPROBANTE_DE_LA_VENTA }),
      },
    });
    if (!doc) throw new BadRequestException("Comprobante no encontrado.");
    if (NO_SE_PROCESA.includes(doc.status)) return this.present(doc);
    if (doc.status !== "QUEUED")
      return this.present(await this.conciliar(actor, doc));
    const ambiente = this.ambienteDe(doc);
    if (ambiente === "PRODUCTION") assertProductionIssuance();
    await this.exigirVentaVigente(this.prisma, doc);
    try {
      if (ambiente === "PRODUCTION")
        await this.configuracion.validate(this.prisma, org, branch, {
          volverAProbar: true,
        });
      const access = await this.acceso(actor, doc, "sale");
      const points = await this.connection.points(access);
      // Homologación puede no devolver el listado; producción tiene que darlo.
      if (
        !points.some((p) => p.number === doc.point) &&
        (ambiente === "PRODUCTION" || points.length)
      )
        throw new BadRequestException(
          "El punto de la venta no está habilitado por ARCA para CAE.",
        );
      const envio = await this.reservar(doc);
      return this.present(
        envio
          ? await this.enviar(actor, access, envio)
          : await this.releer(doc.id),
      );
    } catch (error) {
      await this.prisma.fiscalDocument.updateMany({
        where: { id: doc.id, environment: ambiente, status: "QUEUED" },
        data: {
          detail: mensajeDe(
            error,
            "No se pudo preparar el envío. La venta ya está registrada; no la repitas.",
          ),
        },
      });
      return this.present(await this.releer(doc.id));
    }
  }

  private ambienteDe(doc: FiscalDocument): FiscalEnvironment {
    assertFiscalEnvironment(doc.environment);
    return doc.environment;
  }

  private releer(id: string) {
    return this.prisma.fiscalDocument.findUniqueOrThrow({ where: { id } });
  }

  private async exigirVentaVigente(
    tx: Prisma.TransactionClient,
    doc: FiscalDocument,
  ) {
    const sale = await tx.sale.findUniqueOrThrow({
      where: { id: doc.sourceSaleId },
      select: { status: true },
    });
    if (sale.status !== "COMPLETED")
      throw new BadRequestException(
        "La venta está anulada; no se envía una factura nueva.",
      );
  }

  /** Permiso de ARCA del mismo ambiente y CUIT que el comprobante. */
  private async acceso(
    actor: FiscalActor,
    doc: FiscalDocument,
    para: "sale" | "setup",
  ) {
    const ambiente = this.ambienteDe(doc);
    const access = await this.connection.access(
      actor,
      doc.organizationId,
      para,
      ambiente,
    );
    if (
      (access.environment ?? "HOMOLOGATION") !== ambiente ||
      access.cuit !== doc.issuerCuit
    )
      throw new ConflictException(
        "El comprobante es de otro CUIT. Restaurá la configuración fiscal con la que se hizo la venta.",
      );
    return access;
  }

  /**
   * Toma el turno del punto y reserva el envío. Devuelve null si otro proceso
   * ya se ocupó del comprobante.
   */
  private async reservar(doc: FiscalDocument): Promise<Envio | null> {
    return this.prisma.$transaction(async (tx) => {
      await tomarTurno(tx, doc);
      await tx.$queryRaw`SELECT id FROM "Sale" WHERE id=${doc.sourceSaleId}::uuid FOR UPDATE`;
      await this.exigirVentaVigente(tx, doc);
      if (doc.environment === "PRODUCTION")
        await this.configuracion.validate(
          tx,
          doc.organizationId,
          doc.branchId,
          { volverAProbar: true },
        );
      const { original, ...actual } = await tx.fiscalDocument.findUniqueOrThrow(
        { where: { id: doc.id }, include: { original: true } },
      );
      if (actual.status !== "QUEUED") return null;
      if (await serieTrabada(tx, actual))
        throw new ConflictException(
          "Hay un comprobante sin confirmar en este punto. Consultá su resultado antes de emitir otro.",
        );
      const date = argentinaDate();
      const contenido = contenidoFiscal({ ...actual, date }, original);
      return {
        contenido,
        doc: await tx.fiscalDocument.update({
          where: { id: doc.id },
          data: {
            status: "PENDING",
            date,
            detail: null,
            contentHash: huellaFiscal(contenido),
            attemptCount: { increment: 1 },
            retryCount: 0,
            nextAttemptAt: null,
          },
        }),
      };
    });
  }

  /** Numera y manda. Hasta que tiene número, cualquier falla vuelve a la cola. */
  private async enviar(
    actor: FiscalActor,
    access: ArcaAccess,
    envio: Envio,
  ): Promise<FiscalDocument> {
    const { doc, contenido } = envio;
    let numero: number;
    try {
      const ultimo = await ultimoEnArca(this.soap, access, doc);
      await this.revisarNumeracion(actor, doc, ultimo);
      numero = ultimo + 1;
      if (!(await this.numerar(actor, access, envio, numero)))
        return await this.releer(doc.id);
    } catch (error) {
      return this.volverALaCola(
        doc,
        mensajeDe(
          error,
          "No se pudo numerar el comprobante. No se envió nada a ARCA: se vuelve a intentar solo.",
        ),
      );
    }
    const numerado = { ...doc, number: numero };
    let respuesta: Record<string, unknown>;
    try {
      respuesta = await this.soap.call(
        "wsfe",
        "FECAESolicitar",
        authXml(access) + pedidoDeCae(contenido, numero),
        contenido.ambiente,
      );
    } catch {
      return this.terminar(actor, numerado, {
        estado: "UNCERTAIN",
        detalle:
          "Se interrumpió el envío o su confirmación. Consultá el resultado en ARCA; si no llegó, en 10 minutos se libera para volver a emitir.",
      });
    }
    const detail = obj(obj(respuesta.FeDetResp).FECAEDetResponse);
    const mensajes = arcaMessages(respuesta) || arcaMessages(detail);
    const codigos = listaDeCodigos(respuesta, detail);
    const cae = respuestaAutorizada(respuesta, contenido, numero);
    if (cae)
      return this.terminar(actor, numerado, {
        estado: "AUTHORIZED",
        detalle: arcaMessages(detail),
        cae,
        codigos,
      });
    if (respuestaRechazada(respuesta, contenido, numero))
      return this.terminar(actor, numerado, {
        estado: "REJECTED",
        detalle:
          mensajes ||
          "ARCA rechazó el comprobante. La venta permanece registrada.",
        codigos,
      });
    // Una respuesta sólo con errores tampoco libera el número: se confirma
    // con FECompConsultar y FECompUltimoAutorizado al conciliar.
    return this.terminar(actor, numerado, {
      estado: "UNCERTAIN",
      detalle: arcaMessages(respuesta)
        ? `ARCA respondió: ${arcaMessages(respuesta).slice(0, 700)}. Consultá el resultado en 10 minutos; no repitas la venta.`
        : "Respuesta no confirmada. Consultá el resultado; no repitas la venta.",
      codigos,
    });
  }

  /**
   * Compara el último número de ARCA con el nuestro. Si ARCA va por uno menor
   * que el último que nos autorizó, no se numera hasta que alguien lo revise.
   * Si va por uno mayor, otro sistema usó el punto: se sigue y queda anotado.
   * En homologación no se mira, porque ARCA puede reiniciar esa cuenta.
   */
  private async revisarNumeracion(
    actor: FiscalActor,
    doc: FiscalDocument,
    ultimoEnArca: number,
  ) {
    if (doc.environment !== "PRODUCTION") return;
    const { environment, issuerCuit, point, voucherType } = doc;
    const ultimo = await this.prisma.fiscalDocument.findFirst({
      where: {
        environment,
        issuerCuit,
        point,
        voucherType,
        status: "AUTHORIZED",
      },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    const ultimoPropio = ultimo?.number;
    if (!ultimoPropio || ultimoPropio === ultimoEnArca) return;
    if (ultimoEnArca < ultimoPropio)
      throw new ConflictException(DIFERENCIA_DE_NUMERACION);
    await this.prisma.auditLog.create({
      data: {
        organizationId: doc.organizationId,
        branchId: doc.branchId,
        actorId: actorAuditoria(actor),
        entityType: "FISCAL_DOCUMENT",
        entityId: doc.id,
        action: "SALTO_DE_NUMERACION",
        after: { environment, point, voucherType, ultimoPropio, ultimoEnArca },
      },
    });
  }

  /**
   * Asigna el número y deja anotado qué se va a mandar. Devuelve false si el
   * envío tardó tanto que otro proceso ya devolvió el comprobante a la cola:
   * en ese caso no se manda.
   */
  private async numerar(
    actor: FiscalActor,
    access: ArcaAccess,
    envio: Envio,
    numero: number,
  ) {
    const { doc, contenido } = envio;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fiscalDocument.updateMany({
        where: {
          id: doc.id,
          environment: doc.environment,
          status: "PENDING",
          attemptCount: doc.attemptCount,
          number: null,
        },
        data: { number: numero },
      });
      if (!count) return false;
      await tx.fiscalAttempt.create({
        data: {
          organizationId: doc.organizationId,
          documentId: doc.id,
          sequence: doc.attemptCount,
          number: numero,
          content: contenido,
          contentHash: huellaFiscal(contenido),
          signer: access.signer ?? null,
          actorId: actorAuditoria(actor),
        },
      });
      return true;
    });
  }

  /** No se mandó nada: el comprobante queda como estaba, con el motivo. */
  private async volverALaCola(doc: FiscalDocument, detalle: string) {
    await this.prisma.fiscalDocument.updateMany({
      where: {
        id: doc.id,
        environment: doc.environment,
        status: { in: ["PENDING", "UNCERTAIN"] },
        attemptCount: doc.attemptCount,
        number: null,
      },
      data: { status: "QUEUED", contentHash: null, detail: detalle },
    });
    return this.releer(doc.id);
  }

  /**
   * Guarda cómo terminó un envío. Sólo cambia el comprobante si sigue siendo
   * ese envío: una respuesta que llega cuando ya se resolvió de otra forma
   * queda en su intento y en la auditoría, sin pisar nada.
   */
  private async terminar(
    actor: FiscalActor,
    doc: FiscalDocument,
    final: Final,
  ): Promise<FiscalDocument> {
    const { estado, detalle, cae, codigos, noEmitido, motivo } = final;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fiscalDocument.updateMany({
        where: {
          id: doc.id,
          environment: doc.environment,
          status: motivo ? "REVIEW" : { in: ["PENDING", "UNCERTAIN"] },
          attemptCount: doc.attemptCount,
          number: doc.number,
        },
        data: {
          status: estado,
          detail: detalle,
          cae: cae?.cae ?? null,
          caeExpires: cae?.caeExpires ?? null,
        },
      });
      const actual = await tx.fiscalDocument.findUniqueOrThrow({
        where: { id: doc.id },
      });
      // Otro proceso ya lo resolvió. Sólo importa si ARCA autorizó este envío y
      // el comprobante dice otra cosa.
      if (!count && (!cae || actual.cae === cae.cae)) return actual;
      await tx.fiscalAttempt.updateMany({
        where: { documentId: doc.id, sequence: doc.attemptCount },
        data: {
          result: noEmitido ? "NOT_ISSUED" : estado,
          detail: detalle,
          finishedAt: new Date(),
          ...(codigos ? { codes: codigos } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: doc.organizationId,
          branchId: doc.branchId,
          actorId: actorAuditoria(actor),
          entityType: "FISCAL_DOCUMENT",
          entityId: doc.id,
          action: count ? estado : "RESPUESTA_TARDIA",
          after: {
            environment: doc.environment,
            point: doc.point,
            voucherType: doc.voucherType,
            number: doc.number,
            cae: cae?.cae ?? null,
            ...(motivo ? { motivo } : {}),
            // Motivo de ARCA: queda guardado aunque después se reintente
            // (SISTEMA-129).
            ...(estado === "AUTHORIZED" ? {} : { detail: detalle }),
            ...origenAuditoria(actor),
          },
        },
      });
      return actual;
    });
  }

  /** Qué tiene ARCA con el número de este comprobante. No emite nada. */
  private async consultar(
    actor: FiscalActor,
    doc: FiscalDocument,
    para: "sale" | "setup",
  ) {
    const access = await this.acceso(actor, doc, para);
    const original = doc.originalId
      ? await this.prisma.fiscalDocument.findUnique({
          where: { id: doc.originalId },
        })
      : null;
    const contenido = contenidoFiscal(doc, original);
    const respuesta = await this.soap.call(
      "wsfe",
      "FECompConsultar",
      `${authXml(access)}<FeCompConsReq><CbteTipo>${doc.voucherType}</CbteTipo><CbteNro>${doc.number}</CbteNro><PtoVta>${doc.point}</PtoVta></FeCompConsReq>`,
      contenido.ambiente,
    );
    return {
      contenido,
      result: obj(respuesta.ResultGet),
      inexistente: comprobanteInexistente(respuesta),
      ultimo: async () =>
        ultimoAutorizado(
          await this.soap.call(
            "wsfe",
            "FECompUltimoAutorizado",
            pedidoDeUltimo(access, doc),
            contenido.ambiente,
          ),
          doc.point,
          doc.voucherType,
        ),
    };
  }

  /**
   * Averigua cómo terminó un envío sin respuesta segura. Sigue disponible con
   * la emisión apagada: sólo consulta.
   */
  private async conciliar(
    actor: FiscalActor,
    doc: FiscalDocument,
  ): Promise<FiscalDocument> {
    if (
      doc.status === "PENDING" &&
      Date.now() - doc.updatedAt.getTime() < ENVIO_EN_CURSO_MS
    )
      throw new ConflictException(
        "La solicitud puede seguir en curso. Esperá dos minutos antes de consultar.",
      );
    if (!doc.number)
      return this.volverALaCola(
        doc,
        "El envío se interrumpió antes de tener número. No se mandó nada a ARCA: se vuelve a intentar solo.",
      );
    const consulta = await this.consultar(actor, doc, "sale");
    const cae = consultaCoincide(
      consulta.result,
      consulta.contenido,
      doc.number,
    );
    if (cae)
      return this.terminar(actor, doc, {
        estado: "AUTHORIZED",
        detalle: "Autorización recuperada de ARCA.",
        cae,
      });
    if (esOtroComprobante(consulta.result, consulta.contenido, doc.number))
      return this.terminar(actor, doc, {
        estado: "REVIEW",
        detalle: `ARCA tiene el número ${numeroImpreso(doc.point, doc.number)} con otros datos (total ${str(consulta.result.ImpTotal)}, fecha ${str(consulta.result.CbteFch)}, documento ${str(consulta.result.DocNro)}). ${DIFERENCIA_DE_NUMERACION} No repitas la venta.`,
      });
    const intento = await this.prisma.fiscalAttempt.findFirst({
      where: { documentId: doc.id, sequence: doc.attemptCount },
      select: { sentAt: true },
    });
    const esperaMs = Date.now() - (intento?.sentAt ?? doc.updatedAt).getTime();
    if (
      decidirIncierto({
        esperaMs,
        consultaInexistente: consulta.inexistente,
        ultimoAutorizado:
          consulta.inexistente && esperaMs >= ESPERA_PARA_LIBERAR_MS
            ? await consulta.ultimo()
            : null,
        numeroReservado: doc.number,
      }) === "NO_EMITIDO"
    )
      return this.terminar(actor, doc, this.noLlego(doc, doc.number));
    const detalle = consulta.inexistente
      ? `ARCA todavía no muestra el comprobante ${doc.number}. Volvé a consultar en ${minutosRestantes(esperaMs)} min; si sigue sin aparecer, se libera el número para volver a emitir.`
      : "ARCA no confirmó una coincidencia exacta. El número sigue reservado; requiere revisión, no otra venta.";
    await this.prisma.fiscalAttempt.updateMany({
      where: { documentId: doc.id, sequence: doc.attemptCount },
      data: { checks: { increment: 1 }, lastCheckAt: new Date() },
    });
    // Sin novedades no se toca el comprobante: así no se reinicia la espera.
    if (doc.status === "UNCERTAIN") return { ...doc, detail: detalle };
    return this.terminar(actor, doc, { estado: "UNCERTAIN", detalle });
  }

  private noLlego(doc: FiscalDocument, numero: number): Final {
    return {
      estado: "REJECTED",
      noEmitido: true,
      detalle: `No llegó a ARCA: el número ${numero} no se usó. Podés volver a emitir ${EL_COMPROBANTE[doc.kind]}.`,
    };
  }

  /**
   * Resuelve un comprobante en revisión: vuelve a mirar qué tiene ARCA y lo
   * confirma o lo libera. Sólo con permiso fiscal, y queda el motivo.
   */
  async resolverRevision(
    actor: string,
    org: string,
    documentId: string,
    motivo: string,
  ) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const razon = motivo.trim();
    if (razon.length < 5)
      throw new BadRequestException("Escribí en pocas palabras qué revisaste.");
    // Los dos ambientes: el comprobante dice cuál es el suyo.
    const doc = await this.prisma.fiscalDocument.findFirst({
      where: { id: documentId, organizationId: org },
    });
    if (!doc) throw new NotFoundException("No encontramos ese comprobante.");
    if (doc.status !== "REVIEW" || !doc.number)
      throw new ConflictException("Ese comprobante no está en revisión.");
    const consulta = await this.consultar(actor, doc, "setup");
    const cae = consultaCoincide(
      consulta.result,
      consulta.contenido,
      doc.number,
    );
    let final: Final | null = null;
    if (cae)
      final = {
        estado: "AUTHORIZED",
        detalle: "Autorización recuperada de ARCA.",
        cae,
      };
    else if (esOtroComprobante(consulta.result, consulta.contenido, doc.number))
      final = {
        estado: "REJECTED",
        noEmitido: true,
        detalle: `El número ${numeroImpreso(doc.point, doc.number)} lo usó otro comprobante; éste no se emitió. Podés volver a emitirlo.`,
      };
    else if (consulta.inexistente) {
      const ultimo = await consulta.ultimo();
      if (ultimo !== null && ultimo < doc.number)
        final = this.noLlego(doc, doc.number);
    }
    if (!final)
      throw new ConflictException(
        "ARCA no dio una respuesta clara. Probá de nuevo en unos minutos.",
      );
    return this.present(
      await this.terminar(actor, doc, { ...final, motivo: razon }),
    );
  }

  /**
   * Vuelve a poner en cola un comprobante rechazado (por ARCA o porque no
   * llegó), en el mismo registro: la venta conserva una sola factura.
   */
  async requeue(
    actor: string,
    org: string,
    branch: string,
    saleId: string,
    /** Nota de crédito de la venta; sin esto, la factura. */
    creditId?: string,
    /** A quién facturar al reintentar (SISTEMA-129); sin esto, como estaba. */
    opciones?: SaleFiscalOptions,
  ) {
    await this.organizations.authorizeFiscalSale(actor, org);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Sale" WHERE id=${saleId}::uuid FOR UPDATE`;
      const sale = await tx.sale.findFirst({
        where: { id: saleId, organizationId: org, branchId: branch },
      });
      if (!sale) throw new BadRequestException("Venta no encontrada.");
      if (sale.status !== "COMPLETED")
        throw new BadRequestException(
          "La venta está anulada; no se vuelve a emitir su factura.",
        );
      // Los dos ambientes: el comprobante conserva el suyo.
      const doc = await tx.fiscalDocument.findFirst({
        where: {
          organizationId: org,
          branchId: branch,
          sourceSaleId: saleId,
          ...(creditId
            ? { id: creditId, kind: "CREDIT_NOTE" }
            : { kind: COMPROBANTE_DE_LA_VENTA }),
        },
      });
      if (!doc) throw new BadRequestException("Comprobante no encontrado.");
      // Una nota sale siempre con los datos del comprobante que corrige.
      const esNota = doc.kind !== "INVOICE";
      if (doc.status !== "REJECTED")
        throw new ConflictException(
          esNota
            ? "Sólo se puede volver a emitir una nota rechazada o que no llegó a ARCA."
            : "Sólo se puede volver a emitir una factura rechazada o que no llegó a ARCA.",
        );
      // La factura toma los datos fiscales de hoy del cliente (SISTEMA-129).
      const destinatario = esNota
        ? null
        : await destinatarioParaReintento(
            tx,
            org,
            sale.customerId,
            doc.saleSnapshot,
            opciones,
          );
      const { cambios, items } = esNota
        ? { cambios: {}, items: undefined }
        : await this.cambiosAlReintentar(
            tx,
            doc,
            destinatario?.recipient.vatId ?? doc.recipientVatId,
            opciones?.voucherType,
          );
      await tx.fiscalDocument.update({
        where: { id: doc.id },
        data: {
          status: "QUEUED",
          number: null,
          cae: null,
          caeExpires: null,
          detail: null,
          contentHash: null,
          retryCount: 0,
          nextAttemptAt: null,
          ...cambios,
          ...(destinatario
            ? {
                docType: destinatario.recipient.docType,
                docNumber: destinatario.recipient.docNumber,
                recipientVatId: destinatario.recipient.vatId,
              }
            : {}),
          ...(destinatario || items
            ? {
                saleSnapshot: {
                  ...(destinatario?.snapshot ??
                    (doc.saleSnapshot as Prisma.InputJsonObject)),
                  ...(items ? { items } : {}),
                },
              }
            : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          branchId: branch,
          actorId: actor,
          entityType: "FISCAL_DOCUMENT",
          entityId: doc.id,
          action: "REENCOLADO",
          before: {
            status: doc.status,
            number: doc.number,
            detail: doc.detail,
          },
          after: { status: "QUEUED", environment: doc.environment },
        },
      });
    });
  }
}
