import { randomUUID } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CertificadoDelProveedor,
  ProveedorFiscal,
  PruebaDeCertificado,
} from "@gestion/contracts";
import {
  Prisma,
  type FiscalProvider,
  type FiscalProviderCertificate,
} from "@prisma/client";
import {
  ArcaConnectionService,
  SERVICIO_FACTURA,
} from "../fiscal/arca-connection.service";
import {
  createCertificateRequest,
  inspectCertificate,
} from "../fiscal/certificate-files";
import {
  contextoDelProveedor,
  firmanteDelProveedor,
} from "../fiscal/conexion-fiscal";
import { CredentialVault } from "../fiscal/credential-vault";
import {
  ambienteDelAlta,
  type FiscalEnvironment,
} from "../fiscal/fiscal-environment";
import { PADRON_SERVICE } from "../fiscal/arca-soap";
import { cuitsDelPermiso } from "../fiscal/permiso-arca";
import { PermisosArcaService } from "../fiscal/permisos-arca.service";
import {
  readFiscalProfile,
  validateFiscalDraft,
} from "../organizations/fiscal-profile";
import { PrismaService } from "../prisma/prisma.service";
import { recordPlatformAudit } from "./platform-audit";

type Certificado = FiscalProviderCertificate;
/** Todavía no está en uso: hay uno solo por vez. */
const PREPARADO = ["REQUESTED", "READY"];

const describir = (certificado: Certificado): CertificadoDelProveedor => ({
  id: certificado.id,
  alias: certificado.alias,
  estado: certificado.status as CertificadoDelProveedor["estado"],
  huella: certificado.fingerprint,
  vence: certificado.expiresAt?.toISOString() ?? null,
  creado: certificado.createdAt.toISOString(),
  activado: certificado.activatedAt?.toISOString() ?? null,
  retirado: certificado.retiredAt?.toISOString() ?? null,
});

const vigente = ({ certificate, expiresAt }: Certificado) =>
  Boolean(certificate && expiresAt && expiresAt.getTime() > Date.now());

/**
 * Quien firma por las empresas que lo autorizaron en ARCA y sus certificados
 * (SISTEMA-207). La clave privada se genera acá, queda cifrada y nunca sale del
 * servidor. En cada instalación hay un solo ambiente: el de su alta.
 */
@Injectable()
export class PlatformProveedorFiscalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: CredentialVault,
    private readonly permisos: PermisosArcaService,
    private readonly connection: ArcaConnectionService,
  ) {}

  async estado(): Promise<ProveedorFiscal> {
    const ambiente = ambienteDelAlta();
    const proveedor = await this.prisma.fiscalProvider.findFirst({
      where: { environment: ambiente, current: true },
      include: { certificates: { orderBy: { createdAt: "desc" } } },
    });
    const certificados = proveedor?.certificates ?? [];
    const enUso = certificados.find(({ status }) => status === "ACTIVE");
    const preparado = certificados.find(({ status }) =>
      PREPARADO.includes(status),
    );
    const problema =
      enUso &&
      (await this.permisos.problema(
        firmanteDelProveedor(ambiente, enUso),
        SERVICIO_FACTURA,
      ));
    return {
      ambiente,
      puedeGuardarClaves: this.hayCustodia(ambiente),
      proveedor: proveedor && {
        cuit: proveedor.cuit,
        nombre: proveedor.legalName,
      },
      frenado: proveedor?.suspendedAt
        ? {
            desde: proveedor.suspendedAt.toISOString(),
            motivo: proveedor.suspendedReason,
          }
        : null,
      enUso: enUso ? describir(enUso) : null,
      preparado: preparado ? describir(preparado) : null,
      anteriores: certificados
        .filter(
          (certificado) =>
            certificado.status === "RETIRED" && vigente(certificado),
        )
        .map(describir),
      problema: problema
        ? { detalle: problema.detalle, desde: problema.desde.toISOString() }
        : null,
    };
  }

  /** ¿Anda la factura electrónica de ARCA en este momento? */
  async arcaAnda() {
    return { anda: await this.connection.estadoDeArca(ambienteDelAlta()) };
  }

  /**
   * A nombre de quién autorizan las empresas. Con otro CUIT empieza de nuevo:
   * las que ya autorizaron al anterior siguen con ése hasta que cambien.
   */
  async guardarIdentidad(
    actorId: string,
    {
      cuit,
      nombre,
      confirmarOtroCuit,
    }: { cuit: string; nombre: string; confirmarOtroCuit?: boolean },
  ) {
    validateFiscalDraft({ ...readFiscalProfile(null), cuit });
    const legalName = nombre.trim();
    if (!legalName)
      throw new BadRequestException(
        "Escribí el nombre como figura en ARCA: es el que van a ver las empresas.",
      );
    const environment = ambienteDelAlta();
    await this.prisma.$transaction(async (tx) => {
      await this.reservar(tx, environment);
      const actual = await tx.fiscalProvider.findFirst({
        where: { environment, current: true },
        include: {
          _count: {
            select: { links: { where: { approvedCuit: { not: null } } } },
          },
        },
      });
      if (actual?.cuit === cuit) {
        if (actual.legalName === legalName) return;
        await tx.fiscalProvider.update({
          where: { id: actual.id },
          data: { legalName },
        });
      } else {
        if (actual?._count.links && !confirmarOtroCuit)
          throw new ConflictException({
            error: "OTRO_CUIT",
            message: `Hay ${actual._count.links} ${actual._count.links === 1 ? "empresa que autorizó" : "empresas que autorizaron"} al CUIT ${actual.cuit}. Siguen facturando con ése; las altas nuevas van a autorizar al ${cuit}, y el certificado hay que sacarlo de nuevo.`,
          });
        if (actual)
          await tx.fiscalProvider.update({
            where: { id: actual.id },
            data: { current: false },
          });
        await tx.fiscalProvider.upsert({
          where: { environment_cuit: { environment, cuit } },
          create: { environment, cuit, legalName },
          update: { legalName, current: true },
        });
      }
      await this.auditar(tx, actorId, "FISCAL_PROVEEDOR_GUARDADO", {
        before: actual && { cuit: actual.cuit, nombre: actual.legalName },
        after: { cuit, nombre: legalName },
      });
    });
    return this.estado();
  }

  /** Genera la clave y la solicitud para llevar a ARCA. */
  async preparar(
    actorId: string,
    { alias, reemplazar }: { alias: string; reemplazar?: boolean },
  ) {
    const environment = ambienteDelAlta();
    if (!this.hayCustodia(environment))
      throw new BadRequestException(
        "Este servidor no puede guardar la clave cifrada: falta configurar el custodio fiscal.",
      );
    const proveedor = await this.actual();
    const previo = await this.prisma.fiscalProviderCertificate.findFirst({
      where: { providerId: proveedor.id, status: { in: PREPARADO } },
    });
    if (previo && !reemplazar)
      throw new ConflictException({
        error: "YA_HAY_SOLICITUD",
        message:
          "Ya hay una solicitud preparada. Si generás otra, el certificado que hayas sacado con la anterior deja de servir.",
      });
    // La clave tarda en generarse: queda fuera de la transacción.
    const generado = await createCertificateRequest(
      proveedor.legalName,
      proveedor.cuit,
      alias,
    );
    const id = randomUUID();
    const encryptedPrivateKey = await this.vault.seal(
      generado.privateKey,
      contextoDelProveedor(environment, id),
    );
    await this.sinRepetir(
      this.prisma.$transaction(async (tx) => {
        await this.reservar(tx, environment);
        if (previo)
          await tx.fiscalProviderCertificate.updateMany({
            where: { id: previo.id, status: { in: PREPARADO } },
            data: { status: "RETIRED", retiredAt: new Date() },
          });
        await tx.fiscalProviderCertificate.create({
          data: {
            id,
            providerId: proveedor.id,
            alias,
            encryptedPrivateKey,
            csr: generado.csr,
          },
        });
        await this.auditar(tx, actorId, "FISCAL_CERTIFICADO_SOLICITUD", {
          entityId: id,
          after: { alias, cuit: proveedor.cuit },
        });
      }),
    );
    return this.estado();
  }

  /** La solicitud, para subirla a ARCA. No es secreta. */
  async solicitud(id: string) {
    const { csr, alias } = await this.certificado(id);
    return { csr, filename: `solicitud-${alias}.csr` };
  }

  /** Carga lo que devolvió ARCA. Todavía no se usa: falta probarlo. */
  async cargar(actorId: string, id: string, archivo: string) {
    const environment = ambienteDelAlta();
    const { status, encryptedPrivateKey, provider } =
      await this.certificado(id);
    if (!PREPARADO.includes(status))
      throw new ConflictException(
        "Ese certificado ya se usó. Generá una solicitud nueva.",
      );
    const revisado = inspectCertificate(
      archivo,
      await this.vault.open(
        encryptedPrivateKey,
        contextoDelProveedor(environment, id),
      ),
      provider.cuit,
    );
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fiscalProviderCertificate.updateMany({
        where: { id, status: { in: PREPARADO } },
        data: {
          status: "READY",
          certificate: revisado.certificate,
          fingerprint: revisado.fingerprint,
          expiresAt: revisado.expiresAt,
        },
      });
      if (!count)
        throw new ConflictException(
          "La solicitud cambió. Actualizá la pantalla antes de seguir.",
        );
      await this.auditar(tx, actorId, "FISCAL_CERTIFICADO_CARGADO", {
        entityId: id,
        after: {
          huella: revisado.fingerprint,
          vence: revisado.expiresAt.toISOString(),
        },
      });
    });
    return this.estado();
  }

  /**
   * Le pide el acceso a ARCA con ese certificado, sin emitir nada, y revisa que
   * alcance para todas las empresas que hoy facturan con el proveedor.
   */
  async probar(id: string): Promise<PruebaDeCertificado> {
    // Con un permiso vigente lo demás no la llama, y quien prueba quiere saber
    // si ahora contesta.
    const { anda } = await this.arcaAnda();
    if (!anda)
      throw new BadGatewayException(
        "ARCA avisa que su facturación electrónica no está funcionando. Probá de nuevo más tarde.",
      );
    const { firmante, ...alcance } = await this.alcance(id);
    // El padrón es otro servicio: se autoriza aparte y sin él se factura igual.
    const padron = await this.permisos
      .obtener(firmante, PADRON_SERVICE, { insistir: true })
      .then(() => true)
      .catch(() => false);
    return { ...alcance, padron };
  }

  /** Con qué firma y por cuáles empresas puede facturar, según ARCA. */
  private async alcance(id: string) {
    const certificado = await this.certificado(id);
    if (!vigente(certificado))
      throw new BadRequestException(
        "Ese certificado no está cargado o ya venció.",
      );
    const firmante = firmanteDelProveedor(ambienteDelAlta(), certificado);
    const conectadas = await this.prisma.fiscalLink.findMany({
      where: {
        providerId: certificado.providerId,
        mode: "DELEGATED",
        connection: "CONNECTED",
        approvedCuit: { not: null },
      },
      select: {
        approvedCuit: true,
        organization: { select: { name: true } },
      },
      orderBy: { organization: { name: "asc" } },
    });
    const revisar = (token: string) => {
      const autorizados = cuitsDelPermiso(token);
      return {
        firmante,
        autorizados: autorizados?.size ?? null,
        faltan: autorizados
          ? conectadas
              .filter(({ approvedCuit }) => !autorizados.has(approvedCuit!))
              .map(({ organization }) => organization.name)
          : [],
      };
    };
    const permiso = await this.permisos.obtener(firmante, SERVICIO_FACTURA, {
      insistir: true,
    });
    const primera = revisar(permiso.token);
    if (!primera.faltan.length) return primera;
    // El permiso guardado puede ser anterior a lo que se asoció recién.
    const nuevo = await this.permisos.renovar(
      firmante,
      SERVICIO_FACTURA,
      permiso,
    );
    return "desde" in nuevo ? primera : revisar(nuevo.token);
  }

  /**
   * Empieza a firmar con ese certificado; el anterior queda guardado para
   * volver. Antes ARCA tiene que aceptarlo y alcanzar para todas.
   */
  async activar(
    actorId: string,
    id: string,
    { confirmarFaltantes }: { confirmarFaltantes?: boolean },
  ) {
    const { faltan } = await this.alcance(id);
    if (faltan.length && !confirmarFaltantes)
      throw new ConflictException({
        error: "FALTAN_EMPRESAS",
        message: `Con este certificado ${faltan.length === 1 ? "dejaría de facturar una empresa" : `dejarían de facturar ${faltan.length} empresas`}: ${faltan.join(", ")}. Asociá primero el certificado nuevo en ARCA.`,
        details: { faltan },
      });
    await this.sinRepetir(
      this.prisma.$transaction(async (tx) => {
        await this.reservar(tx, ambienteDelAlta());
        const certificado =
          await tx.fiscalProviderCertificate.findUniqueOrThrow({
            where: { id },
          });
        if (certificado.status === "ACTIVE") return;
        if (!vigente(certificado))
          throw new BadRequestException("Ese certificado ya venció.");
        const ahora = new Date();
        await tx.fiscalProviderCertificate.updateMany({
          where: { providerId: certificado.providerId, status: "ACTIVE" },
          data: { status: "RETIRED", retiredAt: ahora },
        });
        await tx.fiscalProviderCertificate.update({
          where: { id },
          data: { status: "ACTIVE", activatedAt: ahora, retiredAt: null },
        });
        await this.auditar(tx, actorId, "FISCAL_CERTIFICADO_ACTIVADO", {
          entityId: id,
          after: {
            alias: certificado.alias,
            huella: certificado.fingerprint,
            ...(faltan.length ? { faltan } : {}),
          },
        });
      }),
    );
    return this.estado();
  }

  /** Freno de emergencia: ninguna empresa que lo autorizó factura. */
  async frenar(actorId: string, motivo: string) {
    const { id } = await this.actual();
    await this.cambiarFreno(actorId, id, motivo);
    return this.estado();
  }

  async reanudar(actorId: string) {
    const { id } = await this.actual();
    await this.cambiarFreno(actorId, id, null);
    return this.estado();
  }

  private cambiarFreno(actorId: string, id: string, motivo: string | null) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fiscalProvider.updateMany({
        where: { id, suspendedAt: motivo ? null : { not: null } },
        data: {
          suspendedAt: motivo ? new Date() : null,
          suspendedReason: motivo,
        },
      });
      if (count)
        await this.auditar(
          tx,
          actorId,
          motivo
            ? "FISCAL_FACTURACION_FRENADA"
            : "FISCAL_FACTURACION_REANUDADA",
          { entityId: id, after: motivo ? { motivo } : {} },
        );
    });
  }

  /** En real, sólo con el custodio cifrado y recuperable del servidor. */
  private hayCustodia(environment: FiscalEnvironment) {
    const custodio = this.vault.provider();
    return (
      custodio === "AES256_GCM" ||
      (environment === "HOMOLOGATION" && custodio !== "UNAVAILABLE")
    );
  }

  private async actual(): Promise<FiscalProvider> {
    const proveedor = await this.prisma.fiscalProvider.findFirst({
      where: { environment: ambienteDelAlta(), current: true },
    });
    if (!proveedor)
      throw new BadRequestException("Cargá primero tu CUIT y tu nombre.");
    return proveedor;
  }

  private async certificado(id: string) {
    const certificado = await this.prisma.fiscalProviderCertificate.findFirst({
      where: { id, provider: { environment: ambienteDelAlta() } },
      include: { provider: true },
    });
    if (!certificado)
      throw new NotFoundException("No encontramos ese certificado.");
    return certificado;
  }

  /** Un cambio por vez sobre el proveedor y sus certificados. */
  private reservar(tx: Prisma.TransactionClient, environment: string) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`fiscal-provider:${environment}`},0))`;
  }

  /** Dos personas a la vez: la segunda recibe un aviso y no un error interno. */
  private async sinRepetir(cambio: Promise<void>) {
    try {
      await cambio;
    } catch (cause) {
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2002"
      )
        throw new ConflictException(
          "Otra persona cambió el certificado recién. Actualizá la pantalla.",
        );
      throw cause;
    }
  }

  private auditar(
    tx: Prisma.TransactionClient,
    actorId: string,
    action: string,
    {
      entityId,
      before,
      after,
    }: {
      entityId?: string;
      before?: Prisma.InputJsonObject | null;
      after: Prisma.InputJsonObject;
    },
  ) {
    return recordPlatformAudit(tx, {
      actorId,
      action,
      entityType: "FISCAL_PROVIDER",
      ...(entityId ? { entityId } : {}),
      ...(before ? { before } : {}),
      after: { ambiente: ambienteDelAlta(), ...after },
    });
  }
}
