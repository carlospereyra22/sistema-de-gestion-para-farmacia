import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  ControlDeConexion,
  DatosDeOtraEmpresa,
  EventoFiscal,
  ModalidadFiscal,
  ResultadoDeControl,
  VinculoArca,
} from "@gestion/contracts";
import type { FiscalLink, Prisma } from "@prisma/client";
import {
  readFiscalProfile,
  validateFiscalDraft,
} from "../organizations/fiscal-profile";
import { datosFiscalesQueFaltan } from "../organizations/fiscal-readiness";
import { OrganizationsService } from "../organizations/organizations.service";
import { PrismaService } from "../prisma/prisma.service";
import { empresasDelDueno } from "../transfers/empresas-del-dueno";
import {
  ArcaConnectionService,
  AutorizacionNegada,
  PermisoDemorado,
} from "./arca-connection.service";
import {
  PROBLEMA_DEL_PROVEEDOR,
  buscarConexion,
  hayConexion,
  type ConexionFiscal,
} from "./conexion-fiscal";
import {
  ARCHIVO_DE_CONSTANCIA,
  CONSTANCIAS_MAXIMAS,
  DATOS_DE_CONSTANCIA,
  constanciaDe,
  leerConstancia,
} from "./constancia-arca";
import { facturasDePrueba } from "./facturas-de-prueba";
import { ambienteDelAlta, type FiscalEnvironment } from "./fiscal-environment";
import { historialFiscal } from "./historial-fiscal";
import { PadronService } from "./padron.service";
import { esRechazo } from "./permisos-arca.service";
import { productionIssuanceAvailable } from "./production-issuance";
import { SISTEMA_PARA_CREARLO, type CondicionIva } from "./puntos-arca";
import { sucursalesConPunto } from "./puntos-fiscales.service";

type Tx = Prisma.TransactionClient;

/** Todavía falta saber cómo terminaron, o salir. */
const SIN_RESOLVER = ["QUEUED", "HELD", "PENDING", "UNCERTAIN", "REVIEW"];

/** Miembro con permiso para configurar la facturación. */
const PUEDE_CONFIGURAR = {
  active: true,
  roles: {
    some: {
      role: {
        permissions: { some: { permission: { code: "FISCAL_MANAGE" } } },
      },
    },
  },
} as const satisfies Prisma.UserOrganizationWhereInput;

export const controlDe = ({
  checkCode,
  checkDetail,
  checkedAt,
}: Pick<
  FiscalLink,
  "checkCode" | "checkDetail" | "checkedAt"
>): ControlDeConexion | null =>
  checkCode && checkedAt
    ? {
        resultado: checkCode as ResultadoDeControl,
        detalle: checkDetail,
        fecha: checkedAt.toISOString(),
      }
    : null;

/**
 * Alta de la facturación de una empresa (SISTEMA-207): con qué se conecta a
 * ARCA y en qué paso del trámite está. La empresa declara, la plataforma
 * aprueba y ARCA responde: son tres cosas distintas y ninguna reemplaza a otra.
 */
@Injectable()
export class VinculosFiscalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly connection: ArcaConnectionService,
    private readonly padron: PadronService,
  ) {}

  async estado(actor: string, org: string): Promise<VinculoArca> {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const environment = ambienteDelAlta();
    const [
      organizacion,
      vinculo,
      actual,
      credencial,
      sucursales,
      sinResolver,
      buscaEnArca,
      pruebas,
    ] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: org },
        select: { fiscalProfile: true, vatConfirmedAt: true },
      }),
      this.prisma.fiscalLink.findUnique({
        where: {
          organizationId_environment: { organizationId: org, environment },
        },
        include: {
          provider: true,
          receipts: {
            select: DATOS_DE_CONSTANCIA,
            orderBy: { createdAt: "desc" },
          },
        },
      }),
      this.prisma.fiscalProvider.findFirst({
        where: { environment, current: true },
      }),
      this.prisma.fiscalCredential.findUnique({
        where: {
          organizationId_environment: { organizationId: org, environment },
        },
        select: {
          certificate: true,
          expiresAt: true,
          verifiedAt: true,
          representedCuit: true,
        },
      }),
      sucursalesConPunto(this.prisma, org, environment),
      this.prisma.fiscalDocument.count({
        where: {
          organizationId: org,
          environment,
          status: { in: SIN_RESOLVER },
        },
      }),
      this.padron.disponible(org),
      environment === "HOMOLOGATION"
        ? facturasDePrueba(this.prisma, org)
        : null,
    ]);
    const perfil = readFiscalProfile(organizacion.fiscalProfile);
    // Ya autorizó a alguien: se sigue mostrando a quién, aunque cambie el actual.
    const proveedor =
      vinculo?.declaredAt || vinculo?.approvedAt ? vinculo.provider : actual;
    const esteCuit = (cuit: string | null | undefined) =>
      Boolean(cuit) && cuit === perfil.cuit;
    return {
      ambiente: environment,
      proveedor: proveedor && {
        cuit: proveedor.cuit,
        nombre: proveedor.legalName,
      },
      perfil: {
        cuit: perfil.cuit,
        razonSocial: perfil.legalName,
        condicionIva: perfil.vatCondition,
        // En real los comprobantes llevan también Ingresos Brutos.
        faltan: [
          ...datosFiscalesQueFaltan(perfil),
          ...(environment === "PRODUCTION" && !perfil.grossIncomeId
            ? ["Ingresos Brutos"]
            : []),
        ],
      },
      iva:
        perfil.vatCondition === "REGISTERED"
          ? {
              confirmado: organizacion.vatConfirmedAt?.toISOString() ?? null,
            }
          : null,
      modalidad: (vinculo?.mode ?? "OWN") as ModalidadFiscal,
      certificadoPropio:
        credencial?.certificate && credencial.expiresAt
          ? {
              vence: credencial.expiresAt.toISOString(),
              vigente: credencial.expiresAt.getTime() > Date.now(),
              comprobado:
                Boolean(credencial.verifiedAt) &&
                esteCuit(credencial.representedCuit),
            }
          : null,
      certificadoPedido: Boolean(credencial && !credencial.certificate),
      autorizacion: vinculo && {
        avisada: esteCuit(vinculo.declaredCuit)
          ? vinculo.declaredAt!.toISOString()
          : null,
        aprobada: esteCuit(vinculo.approvedCuit)
          ? vinculo.approvedAt!.toISOString()
          : null,
        cambioDeCuit: Boolean(
          vinculo.approvedCuit && vinculo.approvedCuit !== perfil.cuit,
        ),
        nota: vinculo.approvedCuit ? null : vinculo.approvalNote,
        conexion: vinculo.connection as "PENDING" | "CONNECTED" | "DENIED",
        conectadaDesde: vinculo.connectedAt?.toISOString() ?? null,
        control: controlDe(vinculo),
        pausada: vinculo.suspendedAt && { motivo: vinculo.suspendedReason },
        constancias: vinculo.receipts.map(constanciaDe),
      },
      mismoCuitYaAutorizado: perfil.cuit
        ? await this.mismoCuitYaAutorizado(actor, org, environment, perfil.cuit)
        : null,
      sucursales,
      sistemaDelPunto:
        SISTEMA_PARA_CREARLO[perfil.vatCondition as CondicionIva] ?? null,
      buscaEnArca,
      prueba: pruebas && {
        autorizada: pruebas.autorizada,
        ultima: pruebas.ultima?.status ?? null,
      },
      activacionDisponible:
        productionIssuanceAvailable() &&
        process.env.FISCAL_RECOVERY_VERIFIED === "yes",
      sinResolver,
    };
  }

  /** Otra empresa del mismo dueño con ese CUIT ya aprobado. */
  private async mismoCuitYaAutorizado(
    actor: string,
    org: string,
    environment: FiscalEnvironment,
    cuit: string,
  ) {
    const hermanas = (await empresasDelDueno(this.prisma, org)).filter(
      ({ mismoCuit }) => mismoCuit,
    );
    if (!hermanas.length) return null;
    const vinculo = await this.prisma.fiscalLink.findFirst({
      where: {
        environment,
        approvedCuit: cuit,
        provider: { current: true },
        // Si ARCA la niega, en ARCA sí hay algo que hacer.
        connection: { not: "DENIED" },
        organizationId: { in: hermanas.map(({ id }) => id) },
      },
      select: { organizationId: true },
    });
    if (!vinculo) return null;
    const trabajaAhi = await this.prisma.userOrganization.findFirst({
      where: {
        userId: actor,
        organizationId: vinculo.organizationId,
        active: true,
      },
      select: { id: true },
    });
    return {
      empresa: trabajaAhi
        ? (hermanas.find(({ id }) => id === vinculo.organizationId)?.name ??
          null)
        : null,
    };
  }

  /**
   * Con qué arranca cada cobro de una sucursal. Quien cobra lo cambia en esa
   * venta.
   */
  async elegirComprobanteHabitual(
    actor: string,
    org: string,
    branchId: string,
    factura: boolean,
  ) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const sucursal = await this.prisma.branch.findFirst({
      where: {
        id: branchId,
        organizationId: org,
        active: true,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!sucursal)
      throw new NotFoundException("La sucursal no está disponible.");
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.branch.updateMany({
        where: {
          id: branchId,
          organizationId: org,
          invoiceByDefault: !factura,
        },
        data: { invoiceByDefault: factura },
      });
      if (!count) return;
      await tx.auditLog.create({
        data: {
          organizationId: org,
          branchId,
          actorId: actor,
          entityType: "BRANCH",
          entityId: branchId,
          action: "COMPROBANTE_HABITUAL_CAMBIADO",
          before: { factura: !factura },
          after: { factura },
        },
      });
    });
    return this.estado(actor, org);
  }

  /**
   * Elegir con qué se conecta la empresa. Quien ya factura con su certificado
   * sigue con él hasta que la autorización esté lista: nunca se corta ni se
   * cambia solo. Elegir el certificado retira lo que había avisado y todavía no
   * se revisó.
   */
  async elegirModalidad(actor: string, org: string, modo: ModalidadFiscal) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const environment = ambienteDelAlta();
    const [enUso, propia, autorizada] = await Promise.all([
      this.prisma.fiscalLink.findUnique({
        where: {
          organizationId_environment: { organizationId: org, environment },
        },
        select: { mode: true, declaredCuit: true, approvedCuit: true },
      }),
      buscarConexion(this.prisma, org, environment, "OWN"),
      buscarConexion(this.prisma, org, environment, "DELEGATED"),
    ]);
    // Sin vínculo ya se usa el certificado propio.
    const cambia = (enUso?.mode ?? "OWN") !== modo;
    const retira =
      modo === "OWN" && Boolean(enUso?.declaredCuit && !enUso.approvedCuit);
    if (modo === "OWN" && !cambia && !retira) return this.estado(actor, org);
    const lista =
      hayConexion(autorizada) && Boolean(autorizada.vinculo?.conectado);
    if (modo === "OWN" && cambia && hayConexion(propia))
      await this.comprobarCertificadoPropio(org, propia);
    await this.prisma.$transaction(async (tx) => {
      const vinculo = await this.asegurar(tx, org, environment);
      const facturando = await tx.fiscalProductionConfiguration.count({
        where: { organizationId: org, enabled: true },
      });
      if (modo === "OWN" && facturando && !hayConexion(propia))
        throw new ConflictException(
          "Para volver a facturar con un certificado propio cargá primero uno vigente. Hasta entonces seguís con la autorización.",
        );
      const siguiente: ModalidadFiscal =
        modo === "OWN"
          ? "OWN"
          : lista || !hayConexion(propia)
            ? "DELEGATED"
            : (vinculo.mode as ModalidadFiscal);
      if (retira) {
        await tx.fiscalLink.update({
          where: { id: vinculo.id },
          data: { declaredCuit: null, declaredAt: null, declaredById: null },
        });
        await this.auditar(tx, actor, vinculo, "AVISO_RETIRADO", {
          before: { cuit: vinculo.declaredCuit },
        });
      }
      if (siguiente === vinculo.mode) return;
      await tx.fiscalLink.update({
        where: { id: vinculo.id },
        data: { mode: siguiente },
      });
      await this.auditar(tx, actor, vinculo, "MODALIDAD_CAMBIADA", {
        before: { mode: vinculo.mode },
        after: { mode: siguiente },
      });
    });
    return this.estado(actor, org);
  }

  /** ARCA tiene que contestar con el certificado antes de volver a usarlo. */
  private async comprobarCertificadoPropio(
    organizationId: string,
    conexion: ConexionFiscal,
  ) {
    await this.connection.puntos(
      await this.connection.abrir(conexion, organizationId, { insistir: true }),
    );
    await this.connection.anotarCertificado(
      organizationId,
      conexion.ambiente,
      conexion,
    );
  }

  /** «Ya hice la autorización en ARCA»: avisa a la plataforma, no habilita. */
  async avisar(actor: string, org: string) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const environment = ambienteDelAlta();
    await this.prisma.$transaction(async (tx) => {
      const { cuit } = await this.perfilCompleto(tx, org);
      const vinculo = await this.asegurar(tx, org, environment);
      if (vinculo.declaredCuit === cuit || vinculo.approvedCuit === cuit)
        return;
      const actual = await tx.fiscalProvider.findFirstOrThrow({
        where: { environment, current: true },
      });
      await tx.fiscalLink.update({
        where: { id: vinculo.id },
        data: {
          providerId: actual.id,
          declaredCuit: cuit,
          declaredAt: new Date(),
          declaredById: actor,
          approvalNote: null,
          // Lo que se hizo en ARCA para otro CUIT no sirve para éste.
          ...(vinculo.approvedCuit ? SIN_APROBAR : {}),
        },
      });
      await this.auditar(tx, actor, vinculo, "AUTORIZACION_AVISADA", {
        after: { cuit, proveedor: actual.cuit },
      });
    });
    return this.estado(actor, org);
  }

  async subirConstancia(
    actor: string,
    org: string,
    nombre: string,
    contenido: Buffer,
  ) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const archivo = leerConstancia(nombre, contenido);
    await this.prisma.$transaction(async (tx) => {
      const { cuit } = await this.perfilCompleto(tx, org);
      const vinculo = await this.asegurar(tx, org, ambienteDelAlta());
      const subidas = await tx.fiscalLinkReceipt.count({
        where: { linkId: vinculo.id },
      });
      if (subidas >= CONSTANCIAS_MAXIMAS)
        throw new ConflictException(
          "Ya subiste diez archivos. Escribinos para revisar el trámite.",
        );
      const { id } = await tx.fiscalLinkReceipt.create({
        data: {
          organizationId: org,
          linkId: vinculo.id,
          cuit,
          ...archivo,
          uploadedById: actor,
        },
        select: { id: true },
      });
      await this.auditar(tx, actor, vinculo, "CONSTANCIA_SUBIDA", {
        after: { constancia: id, cuit, nombre: archivo.fileName },
      });
    });
    return this.estado(actor, org);
  }

  /** Los bytes de una constancia de esta empresa. */
  async constancia(actor: string, org: string, id: string) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const recibo = await this.prisma.fiscalLinkReceipt.findFirst({
      where: { id, organizationId: org },
      select: ARCHIVO_DE_CONSTANCIA,
    });
    if (!recibo) throw new NotFoundException("No encontramos ese archivo.");
    return recibo;
  }

  async historial(actor: string, org: string): Promise<EventoFiscal[]> {
    await this.organizations.authorizeFiscalManagement(actor, org);
    return historialFiscal(this.prisma, org);
  }

  /**
   * Datos fiscales de las otras empresas del dueño, para no cargarlos dos veces.
   * Sólo de las que esta persona también puede configurar.
   */
  async datosDeOtrasEmpresas(
    actor: string,
    org: string,
  ): Promise<DatosDeOtraEmpresa[]> {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const hermanas = await empresasDelDueno(this.prisma, org);
    const administradas = await this.prisma.organization.findMany({
      where: {
        id: { in: hermanas.map(({ id }) => id) },
        userMemberships: { some: { userId: actor, ...PUEDE_CONFIGURAR } },
      },
      select: { id: true, fiscalProfile: true },
    });
    return hermanas.flatMap(({ id, name }) => {
      const empresa = administradas.find((una) => una.id === id);
      const perfil = readFiscalProfile(empresa?.fiscalProfile);
      if (!perfil.cuit || !perfil.legalName) return [];
      return [
        {
          id,
          nombre: name,
          cuit: perfil.cuit,
          razonSocial: perfil.legalName,
          condicionIva: perfil.vatCondition,
          aConRetencion: perfil.aConRetencion === true,
          ingresosBrutos: perfil.grossIncomeId,
          inicioActividades: perfil.activityStart,
          domicilio: perfil.address,
          localidad: perfil.city,
          provincia: perfil.province,
          codigoPostal: perfil.postalCode,
        },
      ];
    });
  }

  async verificar(actor: string, org: string) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    await this.comprobar(org, ambienteDelAlta());
    return this.estado(actor, org);
  }

  /**
   * Le pregunta a ARCA si reconoce la autorización, sin emitir nada. No revisa
   * permisos: también la usa la plataforma. Sólo mira empresas ya aprobadas, así
   * nadie consulta por el CUIT de otro.
   */
  async comprobar(
    organizationId: string,
    environment: FiscalEnvironment,
  ): Promise<ResultadoDeControl> {
    const conexion = await buscarConexion(
      this.prisma,
      organizationId,
      environment,
      "DELEGATED",
    );
    if (!hayConexion(conexion)) throw new BadRequestException(conexion.motivo);
    let resultado: ResultadoDeControl = "CONECTADA";
    let detalle: string | null = null;
    try {
      const access = await this.connection.abrir(conexion, organizationId, {
        insistir: true,
        reciente: true,
      });
      await this.connection.puntos(access);
    } catch (error) {
      [resultado, detalle] = this.explicar(error);
    }
    await this.prisma.fiscalLink.update({
      where: { id: conexion.vinculo!.id },
      data: {
        checkedAt: new Date(),
        checkCode: resultado,
        checkDetail: detalle?.slice(0, 600) ?? null,
      },
    });
    return resultado;
  }

  private explicar(error: unknown): [ResultadoDeControl, string] {
    if (error instanceof AutorizacionNegada)
      return [
        "NEGADA",
        "Contestó que ese CUIT no tiene hecha la autorización. Si se hizo recién, puede tardar unos minutos.",
      ];
    if (error instanceof PermisoDemorado) return ["ESPERAR", error.message];
    if (esRechazo(error)) return ["PROVEEDOR", PROBLEMA_DEL_PROVEEDOR];
    if (error instanceof BadGatewayException)
      return [
        "SIN_RESPUESTA",
        "ARCA no respondió. No cambia nada de lo que ya hiciste: probá de nuevo en unos minutos.",
      ];
    if (error instanceof HttpException) return ["ERROR", error.message];
    throw error;
  }

  /**
   * Deja de usar la autorización: frena las facturas nuevas y conserva las
   * hechas. No vuelve sola al certificado propio.
   */
  async desvincular(actor: string, org: string) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    await this.prisma.$transaction(async (tx) => {
      const vinculo = await tx.fiscalLink.findUnique({
        where: {
          organizationId_environment: {
            organizationId: org,
            environment: ambienteDelAlta(),
          },
        },
      });
      if (!vinculo?.approvedCuit && !vinculo?.declaredCuit) return;
      await tx.fiscalLink.update({
        where: { id: vinculo.id },
        data: {
          ...SIN_APROBAR,
          declaredCuit: null,
          declaredAt: null,
          declaredById: null,
          approvalNote: null,
        },
      });
      await this.auditar(tx, actor, vinculo, "DESVINCULADA", {
        before: { cuit: vinculo.approvedCuit ?? vinculo.declaredCuit },
      });
    });
    return this.estado(actor, org);
  }

  /** El vínculo de la empresa; si no tiene lo crea con el proveedor actual. */
  private async asegurar(
    tx: Tx,
    organizationId: string,
    environment: FiscalEnvironment,
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`fiscal-link:${environment}:${organizationId}`},0))`;
    const vinculo = await tx.fiscalLink.findUnique({
      where: { organizationId_environment: { organizationId, environment } },
    });
    if (vinculo) return vinculo;
    const actual = await tx.fiscalProvider.findFirst({
      where: { environment, current: true },
      select: { id: true },
    });
    if (!actual)
      throw new ConflictException(
        "Todavía no está disponible la conexión con autorización. Escribinos y te avisamos.",
      );
    const propia = await buscarConexion(tx, organizationId, environment, "OWN");
    return tx.fiscalLink.create({
      data: {
        organizationId,
        environment,
        providerId: actual.id,
        mode: hayConexion(propia) ? "OWN" : "DELEGATED",
      },
    });
  }

  private async perfilCompleto(tx: Tx, org: string) {
    const { fiscalProfile } = await tx.organization.findUniqueOrThrow({
      where: { id: org },
      select: { fiscalProfile: true },
    });
    const perfil = readFiscalProfile(fiscalProfile);
    validateFiscalDraft(perfil);
    if (!perfil.cuit || !perfil.legalName)
      throw new BadRequestException(
        "Completá primero el CUIT y la razón social de la empresa.",
      );
    return perfil;
  }

  private auditar(
    tx: Tx,
    actorId: string,
    { id, organizationId, environment }: FiscalLink,
    action: string,
    { before, after }: { before?: object; after?: object },
  ) {
    return tx.auditLog.create({
      data: {
        organizationId,
        actorId,
        entityType: "FISCAL_LINK",
        entityId: id,
        action,
        ...(before ? { before } : {}),
        after: { environment, ...after },
      },
    });
  }
}

/** La aprobación y lo que respondió ARCA dejan de valer. */
const SIN_APROBAR = {
  approvedCuit: null,
  approvedAt: null,
  approvedById: null,
  designationAcceptedAt: null,
  computerLinkedAt: null,
  connection: "PENDING",
  connectedAt: null,
  checkedAt: null,
  checkCode: null,
  checkDetail: null,
} as const;
