import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { CobroConexion, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";

import { AuditService } from "../audit/audit.service";
import { CredentialVault } from "../fiscal/credential-vault";
import { textoDelPendiente } from "../mercado-pago/reglas";
import { PrismaService } from "../prisma/prisma.service";
import { entornoDeCobros, type EntornoDeCobros } from "./entorno";
import { FallaDeCobros } from "./http";
import { ModoCliente, type AccesoModo } from "./modo-cliente";
import { nombreParaModo } from "./modo-reglas";
import { PaywayCliente } from "./payway-cliente";
import { pedidosPendientesDe } from "./pendientes";
import { ProveedorError } from "./proveedor";

/** Proveedores que la empresa conecta escribiendo las claves de su cuenta. */
export const PROVEEDORES_CON_CLAVES = ["PAYWAY", "MODO"] as const;
export type ProveedorConClaves = (typeof PROVEEDORES_CON_CLAVES)[number];

export const NOMBRE_DE_PROVEEDOR: Record<ProveedorConClaves, string> = {
  PAYWAY: "Payway",
  MODO: "MODO",
};

/**
 * Con cuáles ya se cobra en la tienda. La cuenta de Payway se puede conectar y
 * probar, pero el cobro se programa cuando estén sus claves de prueba: hasta
 * entonces no se deja prender.
 */
export const COBRA_EN_LA_TIENDA: Record<ProveedorConClaves, boolean> = {
  PAYWAY: false,
  MODO: true,
};

/** Lo que escribe la empresa. La clave se puede dejar vacía si ya está guardada. */
export type DatosDeConexion = {
  /** Site ID de Payway o usuario de MODO. */
  cuenta: string;
  /** Clave privada de Payway o contraseña de MODO. */
  clave?: string;
  /** Sólo Payway. */
  clavePublica?: string;
  /** Sólo MODO. */
  procesador?: string;
};

const HORA_MS = 60 * 60_000;
const SEMANA_MS = 7 * 24 * HORA_MS;
const RESERVA_MS = 30_000;
/** MODO acepta 10 pedidos de permiso cada 10 minutos: no se prueba dos veces seguidas. */
const PROBADA_HACE_POCO_MS = 60_000;
/** Importe del pago que comprueba el código de procesador: nadie lo paga. */
const IMPORTE_DE_PRUEBA = 50_000n;

const dormir = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

/**
 * Cuentas de Payway y de MODO de cada empresa (SISTEMA-225): las conecta la
 * empresa con las claves que le da el proveedor, se guardan cifradas y se
 * prueban sin cobrar. Ninguna clave vuelve a la web ni a los registros.
 */
@Injectable()
export class CobrosConexionesService {
  private readonly logger = new Logger("CobrosConexiones");

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly vault: CredentialVault,
    private readonly modo: ModoCliente,
    private readonly payway: PaywayCliente,
  ) {}

  /** El entorno va en el contexto: una clave real no se abre como de prueba. */
  private contexto(
    org: string,
    proveedor: ProveedorConClaves,
    entorno: string,
    que: "claves" | "acceso",
  ) {
    return `${proveedor.toLowerCase()}:v1:${entorno}:${que}:${org}`;
  }

  private async autorizar(actor: string, org: string) {
    const miembro = await this.prisma.userOrganization.findFirst({
      where: {
        userId: actor,
        organizationId: org,
        active: true,
        roles: {
          some: {
            role: {
              permissions: {
                some: { permission: { code: "MERCADO_PAGO_MANAGE" } },
              },
            },
          },
        },
      },
      select: { userId: true },
    });
    if (!miembro)
      throw new ForbiddenException(
        "No tenés permiso para conectar medios de cobro.",
      );
  }

  private async modulo(org: string, proveedor: ProveedorConClaves) {
    const empresa = await this.prisma.organization.findUniqueOrThrow({
      where: { id: org },
      select: { name: true, paywayEnabled: true, modoEnabled: true },
    });
    return {
      nombre: empresa.name,
      habilitado:
        proveedor === "PAYWAY" ? empresa.paywayEnabled : empresa.modoEnabled,
    };
  }

  private async exigirModulo(org: string, proveedor: ProveedorConClaves) {
    const { nombre, habilitado } = await this.modulo(org, proveedor);
    if (!habilitado)
      throw new ForbiddenException(
        `${NOMBRE_DE_PROVEEDOR[proveedor]} no está habilitado para esta empresa.`,
      );
    return nombre;
  }

  private buscar(
    db: Prisma.TransactionClient | PrismaService,
    org: string,
    proveedor: ProveedorConClaves,
  ) {
    return db.cobroConexion.findUnique({
      where: {
        organizationId_provider: { organizationId: org, provider: proveedor },
      },
    });
  }

  /** Lo que muestra la pantalla de configuración. Nunca una clave. */
  async detalle(actor: string, org: string, proveedor: ProveedorConClaves) {
    await this.autorizar(actor, org);
    const [{ habilitado }, conexion, cobro] = await Promise.all([
      this.modulo(org, proveedor),
      this.buscar(this.prisma, org, proveedor),
      this.prisma.catalogPayment.findFirst({
        where: {
          organizationId: org,
          provider: proveedor,
          paidAt: { not: null },
        },
        select: { id: true },
      }),
    ]);
    const entorno = entornoDeCobros();
    return {
      proveedor,
      habilitado,
      /** Con este proveedor ya se puede cobrar en la tienda. */
      cobraEnLaTienda: COBRA_EN_LA_TIENDA[proveedor],
      /** Qué cuentas acepta este servidor: de prueba o reales. */
      entorno,
      conexion:
        conexion && conexion.estado !== "DESCONECTADA"
          ? {
              // Una cuenta de otro entorno no sirve acá: hay que cargarla de nuevo.
              estado:
                conexion.entorno === entorno ? conexion.estado : "REVINCULAR",
              cuenta: conexion.cuenta,
              procesador: conexion.procesador,
              clavePublica: conexion.publicKey,
              conectadaAt: conexion.createdAt.toISOString(),
              verificadaAt: conexion.verificadaAt?.toISOString() ?? null,
              catalogo: conexion.catalogEnabled,
            }
          : null,
      /** Ya cobró al menos una vez en la tienda: último paso de la guía. */
      primerCobro: Boolean(cobro),
    };
  }

  /**
   * Conecta la cuenta o cambia sus claves. Primero las prueba el proveedor (sin
   * cobrar) y recién después se guardan.
   */
  async conectar(
    actor: string,
    org: string,
    proveedor: ProveedorConClaves,
    escrito: DatosDeConexion,
  ) {
    await this.autorizar(actor, org);
    const nombre = await this.exigirModulo(org, proveedor);
    const entorno = entornoDeCobros();
    const datos = datosLimpios(proveedor, escrito);
    const guardada = await this.buscar(this.prisma, org, proveedor);
    const misma =
      guardada?.cuenta === datos.cuenta && guardada.entorno === entorno;
    const clave =
      datos.clave ??
      (misma && guardada.encryptedCredentials
        ? await this.vault.open(
            guardada.encryptedCredentials,
            this.contexto(org, proveedor, entorno, "claves"),
          )
        : undefined);
    if (!clave)
      throw new BadRequestException(
        proveedor === "MODO"
          ? "Escribí la contraseña de MODO."
          : "Escribí la clave privada de Payway.",
      );
    const permiso = await this.comprobar(proveedor, {
      entorno,
      comercio: nombre,
      cuenta: datos.cuenta,
      clave,
      clavePublica: datos.clavePublica,
      procesador: datos.procesador,
    });
    const nuevos = {
      entorno,
      cuenta: datos.cuenta,
      procesador: datos.procesador ?? null,
      publicKey: datos.clavePublica ?? null,
      encryptedCredentials: await this.vault.seal(
        clave,
        this.contexto(org, proveedor, entorno, "claves"),
      ),
      ...(await this.permisoCifrado(org, entorno, permiso)),
      estado: "ACTIVA",
      verificadaAt: new Date(),
      conectadaPorId: actor,
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${org}::uuid FOR UPDATE`;
      const antes = await this.buscar(tx, org, proveedor);
      const otraCuenta = Boolean(
        antes && (antes.cuenta !== datos.cuenta || antes.entorno !== entorno),
      );
      if (otraCuenta) await this.exigirSinPendientes(tx, org, proveedor);
      await tx.cobroConexion.upsert({
        where: {
          organizationId_provider: { organizationId: org, provider: proveedor },
        },
        create: { organizationId: org, provider: proveedor, ...nuevos },
        // Otra cuenta no hereda la habilitación: cobrar con ella se prende de
        // nuevo, a propósito.
        update: otraCuenta ? { ...nuevos, catalogEnabled: false } : nuevos,
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "COBRO_ONLINE",
        entityId: org,
        action: "CUENTA_CONECTADA",
        before: antes
          ? { proveedor, cuenta: antes.cuenta, estado: antes.estado }
          : {},
        after: {
          proveedor,
          entorno,
          cuenta: datos.cuenta,
          ...(datos.procesador ? { procesador: datos.procesador } : {}),
        },
      });
    });
    return this.detalle(actor, org, proveedor);
  }

  /** «Probar conexión»: con las claves guardadas y sin cobrar. */
  async probar(actor: string, org: string, proveedor: ProveedorConClaves) {
    await this.autorizar(actor, org);
    const nombre = await this.exigirModulo(org, proveedor);
    const conexion = await this.conectada(org, proveedor);
    if (
      conexion.estado === "ACTIVA" &&
      conexion.verificadaAt &&
      Date.now() - conexion.verificadaAt.getTime() < PROBADA_HACE_POCO_MS
    )
      return this.detalle(actor, org, proveedor);
    const clave = await this.vault.open(
      conexion.encryptedCredentials!,
      this.contexto(org, proveedor, conexion.entorno, "claves"),
    );
    let permiso: Permiso | null;
    try {
      permiso = await this.comprobar(proveedor, {
        entorno: conexion.entorno as EntornoDeCobros,
        comercio: nombre,
        cuenta: conexion.cuenta,
        clave,
        clavePublica: conexion.publicKey ?? undefined,
        procesador: conexion.procesador ?? undefined,
      });
    } catch (causa) {
      if (causa instanceof ConflictException)
        await this.marcar(conexion, "REVINCULAR");
      throw causa;
    }
    await this.prisma.cobroConexion.updateMany({
      where: {
        organizationId: org,
        provider: proveedor,
        encryptedCredentials: conexion.encryptedCredentials,
      },
      data: {
        ...(await this.permisoCifrado(
          org,
          conexion.entorno as EntornoDeCobros,
          permiso,
        )),
        estado: "ACTIVA",
        verificadaAt: new Date(),
      },
    });
    return this.detalle(actor, org, proveedor);
  }

  /** «Cobrar en la tienda online». Apagarlo sólo frena los cobros nuevos. */
  async cambiarCatalogo(
    actor: string,
    org: string,
    proveedor: ProveedorConClaves,
    habilitar: boolean,
  ) {
    await this.autorizar(actor, org);
    if (habilitar) {
      await this.exigirModulo(org, proveedor);
      if (!COBRA_EN_LA_TIENDA[proveedor])
        throw new ConflictException(
          `La tienda online todavía no cobra con ${NOMBRE_DE_PROVEEDOR[proveedor]}. La cuenta queda conectada para cuando esté.`,
        );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${org}::uuid FOR UPDATE`;
      const conexion = await this.buscar(tx, org, proveedor);
      if (!conexion || conexion.estado === "DESCONECTADA")
        throw new ConflictException(
          `Primero conectá la cuenta de ${NOMBRE_DE_PROVEEDOR[proveedor]}.`,
        );
      if (conexion.catalogEnabled === habilitar) return;
      await tx.cobroConexion.update({
        where: {
          organizationId_provider: { organizationId: org, provider: proveedor },
        },
        data: { catalogEnabled: habilitar },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "COBRO_ONLINE",
        entityId: org,
        action: habilitar ? "CATALOGO_HABILITADO" : "CATALOGO_DESHABILITADO",
        after: { proveedor, cuenta: conexion.cuenta },
      });
    });
    return this.detalle(actor, org, proveedor);
  }

  /** Para el diálogo de desconectar: qué lo impide y qué hacer. */
  async pendientes(actor: string, org: string, proveedor: ProveedorConClaves) {
    await this.autorizar(actor, org);
    const pedidos = await pedidosPendientesDe(this.prisma, org, proveedor);
    return {
      pedidos: pedidos.map((item) => ({
        ...item,
        texto: textoDelPendiente(item),
      })),
    };
  }

  private async exigirSinPendientes(
    tx: Prisma.TransactionClient,
    org: string,
    proveedor: ProveedorConClaves,
  ) {
    const pedidos = await pedidosPendientesDe(tx, org, proveedor);
    if (pedidos.length)
      throw new ConflictException(
        `Todavía no se puede cambiar la cuenta: ${pedidos
          .slice(0, 5)
          .map(textoDelPendiente)
          .join(" ")}`,
      );
  }

  async desconectar(actor: string, org: string, proveedor: ProveedorConClaves) {
    await this.autorizar(actor, org);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${org}::uuid FOR UPDATE`;
      const antes = await this.buscar(tx, org, proveedor);
      if (!antes || antes.estado === "DESCONECTADA") return;
      await this.exigirSinPendientes(tx, org, proveedor);
      await tx.cobroConexion.update({
        where: {
          organizationId_provider: { organizationId: org, provider: proveedor },
        },
        data: {
          estado: "DESCONECTADA",
          catalogEnabled: false,
          encryptedCredentials: null,
          encryptedToken: null,
          tokenExpiresAt: null,
          renovandoHasta: null,
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "COBRO_ONLINE",
        entityId: org,
        action: "CUENTA_DESCONECTADA",
        before: { proveedor, cuenta: antes.cuenta },
      });
    });
    return this.detalle(actor, org, proveedor);
  }

  // ───────────────────────── Uso de la cuenta ─────────────────────────

  private async conectada(org: string, proveedor: ProveedorConClaves) {
    const conexion = await this.buscar(this.prisma, org, proveedor);
    if (!conexion?.encryptedCredentials)
      throw new ConflictException(
        `La empresa no tiene una cuenta de ${NOMBRE_DE_PROVEEDOR[proveedor]} conectada.`,
      );
    if (conexion.entorno !== entornoDeCobros())
      throw new ConflictException(
        `La cuenta de ${NOMBRE_DE_PROVEEDOR[proveedor]} es de otro entorno. Volvé a conectarla.`,
      );
    return conexion;
  }

  /** Sólo si las claves siguen siendo las mismas que se usaron. */
  private marcar(conexion: CobroConexion, estado: "ACTIVA" | "REVINCULAR") {
    return this.prisma.cobroConexion.updateMany({
      where: {
        organizationId: conexion.organizationId,
        provider: conexion.provider,
        encryptedCredentials: conexion.encryptedCredentials,
        estado: { not: "DESCONECTADA" },
      },
      data: { estado },
    });
  }

  /**
   * Ejecuta algo con la cuenta de MODO de la empresa. El permiso guardado se
   * reusa; si MODO lo rechaza se pide otro una vez, y si rechaza las claves la
   * cuenta queda marcada para volver a conectarla.
   */
  async conModo<T>(
    org: string,
    hacer: (
      acceso: AccesoModo,
      cuenta: { cuenta: string; procesador: string },
    ) => Promise<T>,
  ): Promise<T> {
    const conexion = await this.conectada(org, "MODO");
    const { nombre } = await this.modulo(org, "MODO");
    const acceso = {
      entorno: conexion.entorno as EntornoDeCobros,
      comercio: nombreParaModo(nombre),
    };
    const cuenta = {
      cuenta: conexion.cuenta,
      procesador: conexion.procesador!,
    };
    const token = await this.permisoDeModo(conexion, acceso);
    try {
      return await hacer({ ...acceso, token }, cuenta);
    } catch (causa) {
      if (!(causa instanceof FallaDeCobros) || causa.status !== 401)
        throw causa;
      // MODO contestó que el permiso no vale: no hizo nada y se puede repetir.
      await this.prisma.cobroConexion.updateMany({
        where: {
          organizationId: org,
          provider: "MODO",
          encryptedToken: conexion.encryptedToken,
        },
        data: { encryptedToken: null, tokenExpiresAt: null },
      });
      const nuevo = await this.permisoDeModo(
        await this.conectada(org, "MODO"),
        acceso,
      );
      return hacer({ ...acceso, token: nuevo }, cuenta);
    }
  }

  /** El permiso guardado o, si venció, uno nuevo que se pide una sola vez. */
  private async permisoDeModo(
    conexion: CobroConexion,
    acceso: Omit<AccesoModo, "token">,
  ): Promise<string> {
    const org = conexion.organizationId;
    let actual = conexion;
    for (let vuelta = 0; vuelta < 20; vuelta += 1) {
      const ahora = new Date();
      if (
        actual.encryptedToken &&
        actual.tokenExpiresAt &&
        actual.tokenExpiresAt.getTime() > ahora.getTime() + HORA_MS
      )
        return this.vault.open(
          actual.encryptedToken,
          this.contexto(org, "MODO", actual.entorno, "acceso"),
        );
      const { count } = await this.prisma.cobroConexion.updateMany({
        where: {
          organizationId: org,
          provider: "MODO",
          encryptedCredentials: actual.encryptedCredentials,
          encryptedToken: actual.encryptedToken,
          OR: [{ renovandoHasta: null }, { renovandoHasta: { lt: ahora } }],
        },
        data: { renovandoHasta: new Date(ahora.getTime() + RESERVA_MS) },
      });
      if (count) return this.pedirPermiso(actual, acceso);
      // Lo está pidiendo otro proceso: se espera el suyo.
      await dormir(500);
      actual = await this.conectada(org, "MODO");
    }
    throw new FallaDeCobros(0, "sin_permiso", "MODO no respondió.", true);
  }

  private async pedirPermiso(
    conexion: CobroConexion,
    acceso: Omit<AccesoModo, "token">,
  ): Promise<string> {
    const org = conexion.organizationId;
    const donde = {
      organizationId: org,
      provider: "MODO",
      encryptedCredentials: conexion.encryptedCredentials,
    };
    try {
      const permiso = await this.modo.acceso(acceso, {
        usuario: conexion.cuenta,
        clave: await this.vault.open(
          conexion.encryptedCredentials!,
          this.contexto(org, "MODO", conexion.entorno, "claves"),
        ),
      });
      await this.prisma.cobroConexion.updateMany({
        where: donde,
        data: {
          ...(await this.permisoCifrado(org, acceso.entorno, permiso)),
          estado: "ACTIVA",
          verificadaAt: new Date(),
        },
      });
      return permiso.access_token;
    } catch (causa) {
      await this.prisma.cobroConexion.updateMany({
        where: donde,
        data: { renovandoHasta: null },
      });
      if (causa instanceof FallaDeCobros && causa.status === 401) {
        this.logger.warn(`MODO rechazó las claves de la empresa ${org}.`);
        await this.marcar(conexion, "REVINCULAR");
        throw new ConflictException(
          "MODO rechazó las claves de la empresa: hay que volver a conectar la cuenta.",
        );
      }
      throw causa;
    }
  }

  private async permisoCifrado(
    org: string,
    entorno: EntornoDeCobros,
    permiso: Permiso | null,
  ) {
    return {
      encryptedToken: permiso
        ? await this.vault.seal(
            permiso.access_token,
            this.contexto(org, "MODO", entorno, "acceso"),
          )
        : null,
      tokenExpiresAt: permiso
        ? new Date(
            Date.now() +
              (permiso.expires_in ? permiso.expires_in * 1000 : SEMANA_MS),
          )
        : null,
      renovandoHasta: null,
    };
  }

  /**
   * Prueba las claves con el proveedor, sin cobrar. MODO no tiene cómo
   * preguntar por el código de procesador: se abre un pago que nadie ve y que
   * vence solo a los 10 minutos. Devuelve el permiso de MODO, para no pedir otro.
   */
  private async comprobar(
    proveedor: ProveedorConClaves,
    datos: {
      entorno: EntornoDeCobros;
      comercio: string;
      cuenta: string;
      clave: string;
      clavePublica?: string;
      procesador?: string;
    },
  ): Promise<Permiso | null> {
    try {
      if (proveedor === "PAYWAY") {
        const mal = await this.payway.claveRechazada(datos.entorno, {
          publica: datos.clavePublica!,
          privada: datos.clave,
        });
        if (mal)
          throw new ConflictException(
            `Payway no reconoce la clave ${mal}. Copiala de nuevo${datos.entorno === "PRUEBA" ? "; en este servidor sólo sirven las de prueba" : ""}.`,
          );
        return null;
      }
      const acceso = {
        entorno: datos.entorno,
        comercio: nombreParaModo(datos.comercio),
      };
      const permiso = await this.modo
        .acceso(acceso, { usuario: datos.cuenta, clave: datos.clave })
        .catch((causa: unknown) => {
          if (
            causa instanceof FallaDeCobros &&
            [400, 401, 403].includes(causa.status)
          )
            throw new ConflictException(
              `MODO no reconoce ese usuario y contraseña. Revisalos${datos.entorno === "PRUEBA" ? "; en este servidor sólo sirven los de prueba" : ""}.`,
            );
          throw causa;
        });
      await this.modo
        .crearPago(
          { ...acceso, token: permiso.access_token },
          {
            id: randomUUID(),
            amountMinor: IMPORTE_DE_PRUEBA,
            descripcion: "Prueba de conexión: no se cobra",
            procesador: datos.procesador!,
          },
        )
        .catch((causa: unknown) => {
          if (causa instanceof FallaDeCobros && !causa.incierto)
            throw new ConflictException(
              "El usuario y la contraseña están bien, pero MODO no dejó abrir un pago con ese código de procesador. Revisalo.",
            );
          throw causa;
        });
      return permiso;
    } catch (causa) {
      throw errorDeConexion(causa, NOMBRE_DE_PROVEEDOR[proveedor]);
    }
  }
}

type Permiso = { access_token: string; expires_in?: number };

/** Lo que escribió la empresa, sin espacios pegados y completo. */
export function datosLimpios(
  proveedor: ProveedorConClaves,
  escrito: DatosDeConexion,
): DatosDeConexion {
  const cuenta = escrito.cuenta.trim();
  const clave = escrito.clave?.trim() || undefined;
  if (proveedor === "MODO") {
    const procesador = escrito.procesador?.trim();
    if (!cuenta) throw new BadRequestException("Escribí el usuario de MODO.");
    if (!procesador)
      throw new BadRequestException("Escribí el código de procesador de MODO.");
    return { cuenta, clave, procesador };
  }
  const clavePublica = escrito.clavePublica?.trim();
  if (!/^\d{1,20}$/.test(cuenta))
    throw new BadRequestException("El Site ID de Payway lleva sólo números.");
  if (!clavePublica)
    throw new BadRequestException("Escribí la clave pública de Payway.");
  if (clave && clave === clavePublica)
    throw new BadRequestException(
      "La clave pública y la privada no pueden ser la misma. Revisá cuál es cuál.",
    );
  return { cuenta, clave, clavePublica };
}

/** Falla del proveedor en palabras de quien conecta la cuenta. */
function errorDeConexion(causa: unknown, nombre: string): Error {
  if (causa instanceof FallaDeCobros)
    return causa.status === 429
      ? new ServiceUnavailableException(
          `${nombre} pide esperar unos minutos antes de probar otra vez.`,
        )
      : causa.incierto
        ? new ServiceUnavailableException(
            `${nombre} no está respondiendo. Esperá un momento y volvé a intentarlo.`,
          )
        : new BadGatewayException(
            `${nombre} no aceptó la conexión. Revisá los datos y probá de nuevo.`,
          );
  return causa instanceof Error ? causa : new Error("Error desconocido");
}

/** Lo mismo, como falla de un cobro o una devolución. */
export function aProveedorError(
  causa: unknown,
  nombre: string,
): ProveedorError {
  if (causa instanceof ProveedorError) return causa;
  if (causa instanceof FallaDeCobros)
    return new ProveedorError(
      causa.incierto
        ? `${nombre} no está respondiendo.`
        : `${nombre} no aceptó el pedido: ${causa.message}`,
      causa.incierto,
    );
  if (causa instanceof ConflictException)
    return new ProveedorError(causa.message, false);
  return new ProveedorError("Error interno con el proveedor de pagos.", true);
}
