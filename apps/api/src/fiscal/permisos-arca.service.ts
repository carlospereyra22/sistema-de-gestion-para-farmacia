import { randomUUID } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from "@nestjs/common";
import type { FiscalAccessTicket } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ArcaSoap, arcaCaida, obj, signedLogin, str } from "./arca-soap";
import type { Firmante } from "./conexion-fiscal";
import { CredentialVault } from "./credential-vault";
import {
  esperaEntrePermisos,
  esperaTrasError,
  leerPermiso,
  sigueVigente,
  yaDioUnPermiso,
  type PermisoArca,
} from "./permiso-arca";

/** Más que lo que puede tardar ARCA: si el proceso se cae, el turno vence solo. */
const TURNO_SEGUNDOS = 30;
/** Cuánto se espera a que otro proceso termine de pedirlo. */
const ESPERA_MAXIMA_MS = 25_000;
const CADA_MS = 300;
/** Los permisos duran 12 horas: lo que no se toca hace una semana ya no sirve. */
const GUARDAR_DIAS = 7;

export type PedidoDePermiso = {
  /** No le pide nada a ARCA: sólo sirve si ya hay uno vigente. */
  soloGuardado?: boolean;
  /** Lo pide una persona que ya corrigió algo en ARCA: no espera el reintento. */
  insistir?: boolean;
};

/**
 * Permisos de acceso de ARCA (SISTEMA-207). Uno por certificado y servicio,
 * compartido por todos los procesos y por todas las empresas que usan ese
 * certificado. Lo renueva uno solo por vez, con el turno guardado en la base:
 * nunca hay una transacción abierta mientras se espera a ARCA.
 */
@Injectable()
export class PermisosArcaService {
  private readonly logger = new Logger("PermisosArca");

  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: CredentialVault,
    private readonly soap: ArcaSoap,
  ) {}

  /** El permiso vigente o, si no hay, uno nuevo. */
  async obtener(
    firmante: Firmante,
    servicio: string,
    { soloGuardado, insistir }: PedidoDePermiso = {},
  ): Promise<PermisoArca> {
    const key = `${firmante.clave}:${servicio}`;
    const limite = Date.now() + ESPERA_MAXIMA_MS;
    for (;;) {
      const fila = await this.fila(key, firmante);
      const guardado = await this.abrir(fila);
      if (guardado) return guardado;
      if (soloGuardado)
        throw new BadRequestException(
          "Primero comprobá el certificado para iniciar la conexión con ARCA.",
        );
      this.respetarEspera(fila, insistir);
      const nuevo = await this.pedir(key, firmante, servicio, fila);
      if (nuevo) return nuevo;
      await this.esperarTurno(limite);
    }
  }

  /** Un respiro mientras otro proceso termina de pedirlo. */
  private async esperarTurno(limite: number) {
    if (Date.now() > limite)
      throw new BadGatewayException(
        "ARCA está demorando en dar el acceso. Probá de nuevo en un minuto.",
      );
    await new Promise((listo) => setTimeout(listo, CADA_MS));
  }

  /**
   * Pide un permiso más nuevo que éste, para que ARCA incluya una autorización
   * recién hecha. Si todavía no lo da, dice desde cuándo volver a probar.
   */
  async renovar(
    firmante: Firmante,
    servicio: string,
    actual: PermisoArca,
  ): Promise<PermisoArca | { desde: Date }> {
    const key = `${firmante.clave}:${servicio}`;
    const lapso = esperaEntrePermisos(firmante.ambiente);
    const limite = Date.now() + ESPERA_MAXIMA_MS;
    for (;;) {
      const fila = await this.fila(key, firmante);
      const guardado = await this.abrir(fila);
      // Otro proceso ya lo renovó.
      if (guardado && guardado.emitido > actual.emitido) return guardado;
      const desde = new Date(
        Math.max(
          actual.emitido.getTime() + lapso,
          fila?.retryAt && yaDioUnPermiso(fila.errorCode ?? "")
            ? fila.retryAt.getTime()
            : 0,
        ),
      );
      if (desde.getTime() > Date.now()) return { desde };
      try {
        const nuevo = await this.pedir(key, firmante, servicio, fila);
        if (nuevo) return nuevo;
      } catch (error) {
        if (yaDioUnPermiso(codigoDe(error)))
          return { desde: new Date(Date.now() + lapso) };
        throw error;
      }
      // Lo está renovando otro proceso: se espera el suyo, no sirve el anterior.
      await this.esperarTurno(limite);
    }
  }

  /** Último problema al pedir el permiso, para el panel. Sin secretos. */
  async problema(firmante: Firmante, servicio: string) {
    const fila = await this.prisma.fiscalAccessTicket.findUnique({
      where: { key: `${firmante.clave}:${servicio}` },
      select: {
        expiresAt: true,
        errorCode: true,
        errorDetail: true,
        updatedAt: true,
      },
    });
    return fila?.errorDetail && !sigueVigente(fila.expiresAt)
      ? {
          codigo: fila.errorCode,
          detalle: fila.errorDetail,
          desde: fila.updatedAt,
        }
      : null;
  }

  private async fila(key: string, { anterior }: Firmante) {
    const fila = await this.prisma.fiscalAccessTicket.findUnique({
      where: { key },
    });
    if (fila || !anterior || !sigueVigente(anterior.vence)) return fila;
    return this.aprovechar(key, anterior);
  }

  /**
   * Pasa a la tabla nueva el permiso que dejó la versión anterior. Si no se
   * puede leer no importa: se pide uno nuevo.
   */
  private async aprovechar(
    key: string,
    { cifrado, contexto, vence }: NonNullable<Firmante["anterior"]>,
  ) {
    const datos = await this.vault
      .open(cifrado, contexto)
      .then((texto) => obj(JSON.parse(texto) as unknown))
      .catch(() => null);
    if (!datos || !str(datos.token) || !str(datos.sign)) return null;
    return this.prisma.fiscalAccessTicket.upsert({
      where: { key },
      update: {},
      create: {
        key,
        encryptedTicket: await this.cerrar(key, {
          token: str(datos.token),
          sign: str(datos.sign),
        }),
        // No se guardaba: ARCA los da por 12 horas.
        issuedAt: new Date(vence.getTime() - 12 * 3_600_000),
        expiresAt: vence,
      },
    });
  }

  private cerrar(key: string, datos: { token: string; sign: string }) {
    return this.vault.seal(JSON.stringify(datos), `fiscal-permiso:v1:${key}`);
  }

  private async abrir(
    fila: FiscalAccessTicket | null,
  ): Promise<PermisoArca | null> {
    if (
      !fila?.encryptedTicket ||
      !fila.issuedAt ||
      !sigueVigente(fila.expiresAt)
    )
      return null;
    const datos = obj(
      JSON.parse(
        await this.vault.open(
          fila.encryptedTicket,
          `fiscal-permiso:v1:${fila.key}`,
        ),
      ) as unknown,
    );
    return {
      token: str(datos.token),
      sign: str(datos.sign),
      emitido: fila.issuedAt,
      vence: fila.expiresAt!,
    };
  }

  /** Después de un error no se insiste con ARCA hasta la hora anotada. */
  private respetarEspera(fila: FiscalAccessTicket | null, insistir = false) {
    if (!fila?.retryAt || !fila.errorDetail) return;
    const faltan = fila.retryAt.getTime() - Date.now();
    const codigo = fila.errorCode ?? "";
    if (faltan <= 0 || (insistir && !yaDioUnPermiso(codigo))) return;
    throw conCodigo(
      new BadGatewayException(
        yaDioUnPermiso(codigo)
          ? `ARCA dio un permiso hace un momento y no lo repite enseguida. Probá de nuevo en ${Math.ceil(faltan / 60_000)} min.`
          : fila.errorDetail,
      ),
      codigo,
    );
  }

  /**
   * Toma el turno y le pide el permiso a ARCA. Devuelve null si lo está pidiendo
   * otro proceso o si alguien lo renovó recién.
   */
  private async pedir(
    key: string,
    firmante: Firmante,
    servicio: string,
    leida: FiscalAccessTicket | null,
  ): Promise<PermisoArca | null> {
    const turno = randomUUID();
    const tomado = await this.prisma.$queryRaw<{ key: string }[]>`
      INSERT INTO "FiscalAccessTicket" ("key", "leaseId", "leaseUntil", "updatedAt")
      VALUES (${key}, ${turno}::uuid, clock_timestamp() + make_interval(secs => ${TURNO_SEGUNDOS}), clock_timestamp())
      ON CONFLICT ("key") DO UPDATE
        SET "leaseId" = EXCLUDED."leaseId", "leaseUntil" = EXCLUDED."leaseUntil"
        WHERE ("FiscalAccessTicket"."leaseUntil" IS NULL OR "FiscalAccessTicket"."leaseUntil" < clock_timestamp())
          AND "FiscalAccessTicket"."issuedAt" IS NOT DISTINCT FROM ${leida?.issuedAt ?? null}::timestamptz
      RETURNING "key"`;
    if (!tomado.length) return null;
    try {
      const privada = await this.vault.open(
        firmante.clavePrivada.cifrada,
        firmante.clavePrivada.contexto,
      );
      const permiso = leerPermiso(
        await this.soap.call(
          "wsaa",
          "loginCms",
          `<in0>${signedLogin(firmante.certificado, privada, servicio)}</in0>`,
          firmante.ambiente,
        ),
      );
      await this.soltar(key, turno, {
        encryptedTicket: await this.cerrar(key, permiso),
        issuedAt: permiso.emitido,
        expiresAt: permiso.vence,
        errorCode: null,
        errorDetail: null,
        retryAt: null,
      });
      await this.prisma.fiscalAccessTicket.deleteMany({
        where: {
          updatedAt: { lt: new Date(Date.now() - GUARDAR_DIAS * 86_400_000) },
        },
      });
      return permiso;
    } catch (error) {
      const codigo = codigoDe(error);
      const espera = esperaTrasError(codigo, firmante.ambiente);
      await this.soltar(key, turno, {
        errorCode: codigo.slice(0, 160) || null,
        errorDetail: (error instanceof Error
          ? error.message
          : "No se pudo pedir el acceso a ARCA."
        ).slice(0, 600),
        retryAt: new Date(Date.now() + espera),
      });
      this.logger.warn(
        `ARCA no dio el permiso a ${firmante.deQuien} (${firmante.ambiente}): ${codigo || "sin respuesta"}.`,
      );
      throw error;
    }
  }

  /** Guarda sólo si el turno sigue siendo de este proceso. */
  private soltar(
    key: string,
    leaseId: string,
    data: Partial<
      Pick<
        FiscalAccessTicket,
        | "encryptedTicket"
        | "issuedAt"
        | "expiresAt"
        | "errorCode"
        | "errorDetail"
        | "retryAt"
      >
    >,
  ) {
    return this.prisma.fiscalAccessTicket.updateMany({
      where: { key, leaseId },
      data: { ...data, leaseId: null, leaseUntil: null },
    });
  }
}

/** Código de falla de ARCA que trae el error (por ejemplo coe.notAuthorized). */
export const codigoDe = (error: unknown) => {
  const codigo = (error as { arcaFault?: unknown } | null)?.arcaFault;
  return typeof codigo === "string" ? codigo : "";
};

/** ¿ARCA rechazó a quien firma? Que esté caída no es un rechazo. */
export const esRechazo = (error: unknown) => {
  const codigo = codigoDe(error);
  return Boolean(codigo) && !arcaCaida(codigo);
};

const conCodigo = <T extends Error>(error: T, arcaFault: string): T =>
  arcaFault ? Object.assign(error, { arcaFault }) : error;
