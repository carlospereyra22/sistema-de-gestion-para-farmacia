import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";

import { aplicacionDeMercadoPago } from "./aplicacion";
import { AuditService } from "../audit/audit.service";
import { BuscadorDeDirecciones } from "../catalogo-online/direcciones";
import { CredentialVault } from "../fiscal/credential-vault";
import { PrismaService } from "../prisma/prisma.service";
import {
  MercadoPagoCliente,
  MercadoPagoError,
  type TokensMp,
  type UbicacionMp,
} from "./mercado-pago-cliente";
import {
  ciudadesDe,
  direccionParaMercadoPago,
  provinciaDe,
  PROVINCIAS,
} from "./ubicaciones";
import {
  ordenarPendientes,
  rechazoEnPalabras,
  textoDelPendiente,
  type PendienteDeCuenta,
} from "./reglas";

const MINUTOS_AUTORIZACION = 15;
const RESERVA_RENOVACION_MS = 2 * 60_000;
const DIA_MS = 24 * 60 * 60_000;

const hash = (texto: string) =>
  createHash("sha256").update(texto).digest("hex");

/** Error de Mercado Pago en palabras del cajero. El detalle va al registro. */
export function errorParaUsuario(causa: unknown): Error {
  if (!(causa instanceof MercadoPagoError))
    return causa instanceof Error ? causa : new Error("Error desconocido");
  if (causa.incierto)
    return new ServiceUnavailableException({
      error: "MERCADO_PAGO_SIN_RESPUESTA",
      message:
        "Mercado Pago no está respondiendo. Esperá un momento y volvé a intentarlo.",
    });
  return new BadGatewayException({
    error: "MERCADO_PAGO_RECHAZO",
    message: rechazoEnPalabras(causa.message),
  });
}

/**
 * Cuenta de Mercado Pago de cada farmacia (SISTEMA-136): la vincula con su
 * permiso (OAuth con PKCE), guarda las credenciales cifradas, las renueva y da
 * de alta las sucursales. Ningún token sale de acá hacia la web ni los logs.
 */
@Injectable()
export class MercadoPagoConexionService {
  private readonly logger = new Logger("MercadoPago");

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly vault: CredentialVault,
    private readonly cliente: MercadoPagoCliente,
    private readonly direcciones: BuscadorDeDirecciones,
  ) {}

  private app() {
    return aplicacionDeMercadoPago();
  }

  private contexto(org: string, que: "acceso" | "renovacion") {
    return `mercado-pago:v1:${que}:${org}`;
  }

  async autorizar(actor: string, org: string, permiso: string) {
    const rol = await this.prisma.userOrganization.findFirst({
      where: {
        userId: actor,
        organizationId: org,
        active: true,
        roles: {
          some: {
            role: {
              permissions: { some: { permission: { code: permiso } } },
            },
          },
        },
      },
      select: { userId: true },
    });
    if (!rol)
      throw new ForbiddenException(
        "No tenés permiso para esta acción de Mercado Pago.",
      );
  }

  private async exigirModulo(org: string) {
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: org },
      select: { mercadoPagoEnabled: true },
    });
    if (!organizacion?.mercadoPagoEnabled)
      throw new ForbiddenException(
        "El cobro con Mercado Pago no está habilitado para esta empresa.",
      );
  }

  /** Lo que muestra la pantalla de configuración. */
  async detalle(actor: string, org: string) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    const [organizacion, conexion, sucursales, cobro] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: org },
        select: { mercadoPagoEnabled: true },
      }),
      this.prisma.mercadoPagoConexion.findUnique({
        where: { organizationId: org },
      }),
      this.prisma.branch.findMany({
        where: { organizationId: org, active: true, deletedAt: null },
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          province: true,
          mercadoPagoCaja: true,
        },
        orderBy: { name: "asc" },
      }),
      this.prisma.mercadoPagoCobro.findFirst({
        where: { organizationId: org, saleId: { not: null } },
        select: { id: true },
      }),
    ]);
    const conectada = conexion && conexion.estado !== "DESCONECTADA";
    return {
      habilitado: organizacion.mercadoPagoEnabled,
      /** El servidor tiene cargada la aplicación de Mercado Pago. */
      disponible: Boolean(this.app()),
      conexion: conectada
        ? {
            estado: conexion.estado,
            nombre: conexion.nombre,
            cuenta: conexion.mpUserId,
            esPrueba: conexion.esPrueba,
            conectadaAt: conexion.createdAt.toISOString(),
            venceAt: conexion.tokenExpiresAt?.toISOString() ?? null,
            // Catálogo online (SISTEMA-179): aparte del QR.
            conClavePublica: Boolean(conexion.publicKey),
            catalogo: conexion.catalogEnabled,
          }
        : null,
      /** Ya hizo al menos una venta con QR: último paso de la guía. */
      primerCobro: Boolean(cobro),
      provincias: PROVINCIAS.map(({ nombre }) => nombre),
      sucursales: sucursales.map(({ mercadoPagoCaja: caja, ...sucursal }) => ({
        ...sucursal,
        // Una caja de otra cuenta no sirve: hay que darla de alta de nuevo.
        alta: Boolean(conectada && caja?.mpUserId === conexion.mpUserId),
        activa: Boolean(
          conectada && caja?.activa && caja.mpUserId === conexion.mpUserId,
        ),
        ubicacion: caja?.ubicacion ?? null,
      })),
    };
  }

  async ciudades(actor: string, org: string, provincia: string) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    return { ciudades: await ciudadesDe(provincia) };
  }

  /** La dirección de un punto del mapa, para completar el alta (SISTEMA-218). */
  async direccionDelPunto(
    actor: string,
    org: string,
    punto: { latitud: number; longitud: number },
  ) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    const lugar = await this.direcciones.lugar(punto, `mercado-pago:${org}`);
    const provincia = lugar && provinciaDe(lugar);
    if (!provincia) return { direccion: null };
    return {
      direccion: direccionParaMercadoPago(
        lugar,
        // Sin la lista se completa el resto y la ciudad se elige a mano.
        await ciudadesDe(provincia).catch(() => []),
      ),
    };
  }

  /** Primer paso: la dirección de Mercado Pago donde el dueño da el permiso. */
  async conectar(actor: string, org: string) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    await this.exigirModulo(org);
    const app = this.app();
    if (!app)
      throw new ServiceUnavailableException(
        "Falta configurar la aplicación de Mercado Pago en el servidor. Avisale al soporte de Farmatec.",
      );
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    await this.prisma.mercadoPagoAutorizacion.create({
      data: {
        organizationId: org,
        actorId: actor,
        stateHash: hash(state),
        encryptedVerifier: await this.vault.seal(
          verifier,
          `mercado-pago:v1:pkce:${org}`,
        ),
        expiresAt: new Date(Date.now() + MINUTOS_AUTORIZACION * 60_000),
      },
    });
    // Con el dominio argentino va directo al ingreso, sin preguntar el país.
    const url = new URL("https://auth.mercadopago.com.ar/authorization");
    url.search = new URLSearchParams({
      client_id: app.id,
      response_type: "code",
      platform_id: "mp",
      state,
      redirect_uri: app.vuelta,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    }).toString();
    return { url: url.toString() };
  }

  /**
   * Segundo paso: vuelve el dueño con el código. Sólo sirve para la misma
   * persona y farmacia que empezó, una vez y dentro de los 15 minutos.
   */
  async vincular(
    actor: string,
    org: string,
    input: { code: string; state: string },
  ) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    await this.exigirModulo(org);
    const app = this.app();
    if (!app)
      throw new ServiceUnavailableException("Mercado Pago sin configurar.");
    const pedido = await this.prisma.mercadoPagoAutorizacion.findUnique({
      where: { stateHash: hash(input.state) },
    });
    const tomado =
      pedido?.organizationId === org && pedido.actorId === actor
        ? await this.prisma.mercadoPagoAutorizacion.updateMany({
            where: {
              id: pedido.id,
              usedAt: null,
              expiresAt: { gt: new Date() },
            },
            data: { usedAt: new Date() },
          })
        : { count: 0 };
    if (!pedido || !tomado.count)
      throw new BadRequestException(
        "El permiso venció o ya se usó. Volvé a tocar «Conectar con Mercado Pago».",
      );
    let tokens: TokensMp;
    try {
      tokens = await this.cliente.tokens(
        {
          grant_type: "authorization_code",
          code: input.code,
          redirect_uri: app.vuelta,
          code_verifier: await this.vault.open(
            pedido.encryptedVerifier,
            `mercado-pago:v1:pkce:${org}`,
          ),
        },
        app,
      );
    } catch (causa) {
      throw errorParaUsuario(causa);
    }
    await this.guardarCuenta(actor, org, tokens);
    return this.detalle(actor, org);
  }

  /** Guarda la cuenta. También la usa el comando de prueba de la PC. */
  async guardarCuenta(actor: string, org: string, tokens: TokensMp) {
    let cuenta;
    try {
      cuenta = await this.cliente.cuenta(tokens.access_token);
    } catch (causa) {
      throw errorParaUsuario(causa);
    }
    const mpUserId = String(cuenta.id);
    const datos = {
      mpUserId,
      // Si no viene (conexión de prueba por comando), queda la que había.
      ...(tokens.public_key?.trim()
        ? { publicKey: tokens.public_key.trim().slice(0, 120) }
        : {}),
      nombre: cuenta.nickname?.slice(0, 160) ?? null,
      ...(await this.cifrar(org, tokens)),
      estado: "ACTIVA",
      esPrueba: cuenta.tags?.includes("test_user") ?? false,
      renovandoHasta: null,
      conectadaPorId: actor,
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${org}::uuid FOR UPDATE`;
      const antes = await tx.mercadoPagoConexion.findUnique({
        where: { organizationId: org },
      });
      const otraCuenta = Boolean(antes && antes.mpUserId !== mpUserId);
      if (otraCuenta) await this.exigirSinPendientes(tx, org);
      await tx.mercadoPagoConexion.upsert({
        where: { organizationId: org },
        create: { organizationId: org, ...datos },
        // Otra cuenta no hereda la clave pública ni la habilitación del
        // catálogo: cobrar con ella se activa de nuevo, a propósito.
        update: otraCuenta
          ? { publicKey: null, catalogEnabled: false, ...datos }
          : datos,
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "MERCADO_PAGO",
        entityId: org,
        action: "CUENTA_CONECTADA",
        before: antes ? { cuenta: antes.mpUserId, estado: antes.estado } : {},
        after: { cuenta: mpUserId, esPrueba: datos.esPrueba },
      });
    });
  }

  private async cifrar(org: string, tokens: TokensMp) {
    return {
      encryptedAccessToken: await this.vault.seal(
        tokens.access_token,
        this.contexto(org, "acceso"),
      ),
      encryptedRefreshToken: tokens.refresh_token
        ? await this.vault.seal(
            tokens.refresh_token,
            this.contexto(org, "renovacion"),
          )
        : null,
      tokenExpiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000)
        : null,
    };
  }

  /** Cambiar o soltar la cuenta con plata en el medio la dejaría sin dueño. */
  /**
   * Qué impide cambiar o desconectar la cuenta (SISTEMA-182): cobros con QR
   * sin venta o devoluciones de Ventas, y cada pedido del catálogo con un
   * cobro de esta cuenta sin terminar (una devolución tiene que salir de ésta).
   */
  private async buscarPendientes(
    db: Prisma.TransactionClient | PrismaService,
    org: string,
  ) {
    const [cobros, devoluciones, pagos, devolucionesOnline] = await Promise.all(
      [
        db.mercadoPagoCobro.count({
          where: {
            organizationId: org,
            saleId: null,
            estado: { in: ["CREANDO", "PENDIENTE", "PAGADO"] },
          },
        }),
        db.mercadoPagoDevolucion.count({
          where: { organizationId: org, estado: "PENDIENTE" },
        }),
        db.catalogPayment.findMany({
          where: {
            organizationId: org,
            provider: "MERCADO_PAGO",
            OR: [
              {
                status: {
                  in: ["CREANDO", "PENDIENTE", "VALIDANDO", "REVISAR"],
                },
              },
              { status: "PAGADO", saleId: null },
            ],
          },
          select: {
            status: true,
            expiresAt: true,
            order: { select: { id: true, number: true } },
          },
          take: 50,
        }),
        db.catalogPaymentRefund.findMany({
          where: {
            organizationId: org,
            status: "PENDIENTE",
            payment: { provider: "MERCADO_PAGO" },
          },
          select: {
            payment: {
              select: { order: { select: { id: true, number: true } } },
            },
          },
          take: 50,
        }),
      ],
    );
    const pedidos: PendienteDeCuenta[] = [
      ...pagos.map((pago): PendienteDeCuenta => ({
        tipo:
          pago.status === "REVISAR"
            ? "REVISAR"
            : pago.status === "PAGADO"
              ? "PAGADO_SIN_ENTREGAR"
              : "COBRO_EN_CURSO",
        orderId: pago.order.id,
        numero: pago.order.number,
        hasta:
          pago.status === "REVISAR" || pago.status === "PAGADO"
            ? null
            : pago.expiresAt.toISOString(),
      })),
      ...devolucionesOnline.map((devolucion): PendienteDeCuenta => ({
        tipo: "DEVOLUCION",
        orderId: devolucion.payment.order.id,
        numero: devolucion.payment.order.number,
        hasta: null,
      })),
    ];
    return {
      enVentas: cobros + devoluciones,
      pedidos: ordenarPendientes(pedidos),
    };
  }

  /** Para el diálogo de desconectar: qué lo impide y qué hacer (SISTEMA-182). */
  async pendientesDeCuenta(actor: string, org: string) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    const { enVentas, pedidos } = await this.buscarPendientes(this.prisma, org);
    return {
      enVentas,
      pedidos: pedidos.map((item) => ({
        ...item,
        texto: textoDelPendiente(item),
      })),
    };
  }

  private async exigirSinPendientes(tx: Prisma.TransactionClient, org: string) {
    const { enVentas, pedidos } = await this.buscarPendientes(tx, org);
    if (enVentas)
      throw new ConflictException(
        "Hay cobros de Mercado Pago sin venta o devoluciones pendientes. Resolvelos en Ventas antes de cambiar la cuenta.",
      );
    if (pedidos.length)
      throw new ConflictException(
        `Todavía no se puede cambiar la cuenta: ${pedidos
          .slice(0, 5)
          .map(textoDelPendiente)
          .join(" ")}`,
      );
  }

  async desconectar(actor: string, org: string) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${org}::uuid FOR UPDATE`;
      const antes = await tx.mercadoPagoConexion.findUnique({
        where: { organizationId: org },
      });
      if (!antes || antes.estado === "DESCONECTADA") return;
      await this.exigirSinPendientes(tx, org);
      await tx.mercadoPagoConexion.update({
        where: { organizationId: org },
        data: {
          estado: "DESCONECTADA",
          catalogEnabled: false,
          encryptedAccessToken: null,
          encryptedRefreshToken: null,
          tokenExpiresAt: null,
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "MERCADO_PAGO",
        entityId: org,
        action: "CUENTA_DESCONECTADA",
        before: { cuenta: antes.mpUserId },
      });
    });
    return this.detalle(actor, org);
  }

  /** Alta de la sucursal en Mercado Pago: un local y una caja para sus QR. */
  async activarSucursal(
    actor: string,
    org: string,
    branchId: string,
    ubicacion: UbicacionMp,
  ) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    await this.exigirModulo(org);
    const sucursal = await this.prisma.branch.findFirst({
      where: { id: branchId, organizationId: org, active: true },
      select: { name: true },
    });
    if (!sucursal) throw new NotFoundException("No encontramos esa sucursal.");
    const { mpUserId } = await this.conCuenta(org, async (token, cuenta) => {
      // Ids propios y nuevos en cada alta: si una quedó a medias no choca.
      const externalId = randomUUID().replaceAll("-", "");
      const storeId = await this.cliente.crearLocal(token, cuenta, {
        nombre: sucursal.name,
        externalId: `SUC${externalId}`,
        ubicacion,
      });
      const posExternalId = `CAJA${externalId}`;
      const posId = await this.cliente.crearCaja(token, {
        nombre: sucursal.name,
        storeId,
        externalId: posExternalId,
      });
      const datos = {
        mpUserId: cuenta,
        storeId,
        posId,
        posExternalId,
        ubicacion: { ...ubicacion },
        activa: true,
      };
      await this.prisma.mercadoPagoCaja.upsert({
        where: { branchId },
        create: { branchId, organizationId: org, ...datos },
        update: datos,
      });
      return { mpUserId: cuenta };
    }).catch((causa: unknown) => {
      throw errorParaUsuario(causa);
    });
    await this.audit.record({
      organizationId: org,
      branchId,
      actorId: actor,
      entityType: "MERCADO_PAGO",
      entityId: branchId,
      action: "SUCURSAL_ACTIVADA",
      after: { cuenta: mpUserId, ubicacion: { ...ubicacion } },
    });
    return this.detalle(actor, org);
  }

  /**
   * «Habilitar en el catálogo» (SISTEMA-179): la cuenta conectada cobra
   * también las compras del catálogo online. Es aparte del QR y no pide caja.
   * Apagarlo sólo frena los cobros nuevos: los que están en curso terminan.
   */
  async cambiarCatalogo(actor: string, org: string, habilitar: boolean) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    if (habilitar) await this.exigirModulo(org);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${org}::uuid FOR UPDATE`;
      const conexion = await tx.mercadoPagoConexion.findUnique({
        where: { organizationId: org },
      });
      if (!conexion || conexion.estado === "DESCONECTADA")
        throw new ConflictException(
          "Primero conectá la cuenta de Mercado Pago.",
        );
      if (habilitar && !conexion.publicKey)
        throw new ConflictException(
          "Falta la clave pública de la cuenta: tocá «Volver a conectar» para que Mercado Pago la envíe.",
        );
      if (conexion.catalogEnabled === habilitar) return;
      await tx.mercadoPagoConexion.update({
        where: { organizationId: org },
        data: { catalogEnabled: habilitar },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "MERCADO_PAGO",
        entityId: org,
        action: habilitar ? "CATALOGO_HABILITADO" : "CATALOGO_DESHABILITADO",
        after: { cuenta: conexion.mpUserId },
      });
    });
    return this.detalle(actor, org);
  }

  /**
   * «Probar conexión» (SISTEMA-179): consulta la cuenta sin hacer ningún cargo
   * y dice qué le falta para cobrar en el catálogo.
   */
  async probar(actor: string, org: string) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    const conexion = await this.prisma.mercadoPagoConexion.findUnique({
      where: { organizationId: org },
      select: { publicKey: true, estado: true },
    });
    if (!conexion || conexion.estado === "DESCONECTADA")
      throw new ConflictException("Primero conectá la cuenta de Mercado Pago.");
    const cuenta = await this.conCuenta(org, (token) =>
      this.cliente.cuenta(token),
    ).catch((causa: unknown) => {
      throw errorParaUsuario(causa);
    });
    return {
      cuenta: String(cuenta.id),
      nombre: cuenta.nickname ?? null,
      esPrueba: cuenta.tags?.includes("test_user") ?? false,
      conClavePublica: Boolean(conexion.publicKey),
      probadaAt: new Date().toISOString(),
    };
  }

  /** Prende o apaga el QR de una sucursal ya dada de alta. */
  async cambiarSucursal(
    actor: string,
    org: string,
    branchId: string,
    activa: boolean,
  ) {
    await this.autorizar(actor, org, "MERCADO_PAGO_MANAGE");
    const { count } = await this.prisma.mercadoPagoCaja.updateMany({
      where: { branchId, organizationId: org },
      data: { activa },
    });
    if (!count)
      throw new NotFoundException("Primero activá el cobro en esa sucursal.");
    await this.audit.record({
      organizationId: org,
      branchId,
      actorId: actor,
      entityType: "MERCADO_PAGO",
      entityId: branchId,
      action: activa ? "SUCURSAL_ACTIVADA" : "SUCURSAL_APAGADA",
    });
    return this.detalle(actor, org);
  }

  /** ¿Esta sucursal puede cobrar con QR ahora? Lo pregunta Ventas. */
  async disponibilidad(org: string, branchId: string) {
    const [organizacion, conexion, caja] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: org },
        select: { mercadoPagoEnabled: true, name: true },
      }),
      this.prisma.mercadoPagoConexion.findUnique({
        where: { organizationId: org },
        select: { estado: true, mpUserId: true },
      }),
      this.prisma.mercadoPagoCaja.findFirst({
        where: { branchId, organizationId: org, activa: true },
        select: { mpUserId: true, posExternalId: true },
      }),
    ]);
    const visible = Boolean(
      organizacion.mercadoPagoEnabled &&
      conexion &&
      conexion.estado !== "DESCONECTADA" &&
      caja?.mpUserId === conexion.mpUserId,
    );
    return {
      farmacia: organizacion.name,
      caja: visible ? caja : null,
      /** Se muestra en el cobro. */
      visible,
      motivo:
        visible && conexion?.estado === "REVINCULAR"
          ? "Mercado Pago pide volver a conectar la cuenta. Avisale al dueño de la empresa."
          : null,
    };
  }

  /**
   * Ejecuta algo con el token de la farmacia. Si Mercado Pago lo rechaza, la
   * conexión queda marcada para volver a vincularla.
   */
  async conCuenta<T>(
    org: string,
    hacer: (token: string, mpUserId: string) => Promise<T>,
  ): Promise<T> {
    const conexion = await this.prisma.mercadoPagoConexion.findUnique({
      where: { organizationId: org },
    });
    if (!conexion?.encryptedAccessToken)
      throw new ConflictException(
        "La empresa no tiene una cuenta de Mercado Pago conectada.",
      );
    const token = await this.vault.open(
      conexion.encryptedAccessToken,
      this.contexto(org, "acceso"),
    );
    try {
      const resultado = await hacer(token, conexion.mpUserId);
      if (conexion.estado === "REVINCULAR")
        await this.marcar(org, conexion.encryptedAccessToken, "ACTIVA");
      return resultado;
    } catch (causa) {
      if (causa instanceof MercadoPagoError && causa.status === 401) {
        await this.marcar(org, conexion.encryptedAccessToken, "REVINCULAR");
        throw new ConflictException({
          error: "MERCADO_PAGO_REVINCULAR",
          message:
            "Mercado Pago pide volver a conectar la cuenta de la empresa.",
        });
      }
      throw causa;
    }
  }

  /** Sólo si las credenciales siguen siendo las mismas que se probaron. */
  private marcar(org: string, encryptedAccessToken: string, estado: string) {
    return this.prisma.mercadoPagoConexion.updateMany({
      where: {
        organizationId: org,
        encryptedAccessToken,
        estado: { not: "DESCONECTADA" },
      },
      data: { estado },
    });
  }

  /**
   * Renueva los permisos que vencen dentro de 30 días (duran 180). Corre en el
   * worker; la reserva evita que dos procesos gasten el mismo refresh token.
   */
  async renovarVencimientos(ahora = new Date()): Promise<number> {
    const app = this.app();
    if (!app) return 0;
    const porVencer = await this.prisma.mercadoPagoConexion.findMany({
      where: {
        estado: "ACTIVA",
        encryptedRefreshToken: { not: null },
        tokenExpiresAt: { lt: new Date(ahora.getTime() + 30 * DIA_MS) },
      },
      take: 50,
    });
    let renovadas = 0;
    for (const conexion of porVencer) {
      const org = conexion.organizationId;
      const { count } = await this.prisma.mercadoPagoConexion.updateMany({
        where: {
          organizationId: org,
          encryptedRefreshToken: conexion.encryptedRefreshToken,
          OR: [{ renovandoHasta: null }, { renovandoHasta: { lt: ahora } }],
        },
        data: {
          renovandoHasta: new Date(ahora.getTime() + RESERVA_RENOVACION_MS),
        },
      });
      if (!count) continue;
      try {
        const tokens = await this.cliente.tokens(
          {
            grant_type: "refresh_token",
            refresh_token: await this.vault.open(
              conexion.encryptedRefreshToken!,
              this.contexto(org, "renovacion"),
            ),
          },
          app,
        );
        const nuevos = {
          ...(await this.cifrar(org, tokens)),
          // Las conexiones de antes completan acá su clave pública (SISTEMA-179).
          ...(tokens.public_key?.trim()
            ? { publicKey: tokens.public_key.trim().slice(0, 120) }
            : {}),
        };
        await this.prisma.mercadoPagoConexion.updateMany({
          where: {
            organizationId: org,
            encryptedRefreshToken: conexion.encryptedRefreshToken,
          },
          data: {
            ...nuevos,
            encryptedRefreshToken:
              nuevos.encryptedRefreshToken ?? conexion.encryptedRefreshToken,
            renovandoHasta: null,
          },
        });
        renovadas += 1;
      } catch (causa) {
        // El permiso actual sigue sirviendo hasta que venza: se vuelve a probar
        // en la próxima vuelta (una por hora) y sólo se avisa si ya venció.
        this.logger.warn(
          `No se pudo renovar el permiso de la empresa ${org}: ${causa instanceof MercadoPagoError ? causa.codigo : "error interno"}.`,
        );
        if (conexion.tokenExpiresAt && conexion.tokenExpiresAt <= ahora)
          await this.marcar(org, conexion.encryptedAccessToken!, "REVINCULAR");
      }
    }
    return renovadas;
  }
}
