import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { hash } from "@node-rs/argon2";
import { Prisma } from "@prisma/client";

import { EnvironmentService } from "../config/environment.service";
import { CorreoService } from "../correo/correo.service";
import {
  correoConfirmarRegistro,
  correoRecuperarContrasena,
  correoYaTenesCuenta,
} from "../correo/plantillas-correo";
import { PrismaService } from "../prisma/prisma.service";
import { correoNormalizado } from "./catalogo-reglas";
import { CatalogoPublicoService } from "./catalogo-publico.service";
import { googleClientId, VerificadorGoogle } from "./google-portal";
import { clavesDeCorreo, LimiteDeCorreos } from "./limite-correos";
import { abrirSesion } from "./portal-sesion";
import {
  DURACION_RECUPERACION_MS,
  DURACION_REGISTRO_MS,
  MARGEN_LIMPIEZA_MS,
  decisionGoogle,
  errorDeContrasena,
  hashDelToken,
  linkDelCatalogo,
  notaDelClienteRegistrado,
  nuevoToken,
  validarRegistro,
  type DatosDeRegistro,
} from "./registro-portal";

const REGISTRO_CERRADO =
  "Esta farmacia no tiene el registro abierto. Pedile tu usuario a la farmacia.";
const SIN_CORREO = "Por ahora no podemos mandar correos. Probá más tarde.";
const LINK_VENCIDO =
  "El link venció o ya se usó. Pedí uno nuevo y abrilo desde el último correo.";

type Catalogo = Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>;

/**
 * Registro de clientes desde el catálogo (SISTEMA-172): alta con correo y
 * contraseña (confirmando el correo), ingreso con Google y "Olvidé mi
 * contraseña". Al confirmar se crea un Cliente de la farmacia sin lista propia
 * ni cuenta corriente: compra con la lista del catálogo, como un visitante.
 * Ver docs/CATALOGO_ONLINE.md.
 */
@Injectable()
export class RegistroPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publico: CatalogoPublicoService,
    private readonly correo: CorreoService,
    private readonly limite: LimiteDeCorreos,
    private readonly google: VerificadorGoogle,
    private readonly env: EnvironmentService,
  ) {}

  /** Origen del sitio del catálogo para los links de los correos. */
  origenDelCatalogo = () => this.env.catalogoOrigin;
  /** `GOOGLE_CLIENT_ID`; los tests lo reemplazan. */
  clienteGoogle = () => googleClientId();

  /**
   * Se anota y le llega el link. Siempre responde lo mismo: si el correo ya
   * tiene usuario, el aviso va por correo y no se dice en pantalla.
   */
  async registrarse(slug: string, datos: DatosDeRegistro) {
    const catalogo = await this.publico.catalogo(slug);
    if (!catalogo.selfSignupEnabled)
      throw new ForbiddenException(REGISTRO_CERRADO);
    if (!this.correo.disponible())
      throw new ServiceUnavailableException(SIN_CORREO);
    const valido = validarRegistro(datos);
    if (!valido.ok) throw new BadRequestException(valido.error);
    const { name, email } = valido;
    this.limite.contar(
      clavesDeCorreo("registro", catalogo.organizationId, email),
    );
    const ahora = new Date();
    await this.limpiarVencidos(ahora);
    const existente = await this.prisma.catalogPortalUser.findUnique({
      where: {
        organizationId_email: {
          organizationId: catalogo.organizationId,
          email,
        },
      },
      select: { name: true },
    });
    const origen = this.origenDelCatalogo();
    if (existente) {
      this.correo.enviarSinEsperar({
        para: email,
        nombreRemitente: catalogo.displayName,
        ...correoYaTenesCuenta({
          farmacia: catalogo.displayName,
          nombre: existente.name,
          linkIngresar: linkDelCatalogo(origen, catalogo.slug, "ingresar"),
          linkRecuperar: linkDelCatalogo(origen, catalogo.slug, "olvide"),
        }),
      });
      return { email };
    }
    const { token, hash: tokenHash } = nuevoToken();
    const passwordHash = await hash(datos.password);
    const valores = {
      name,
      passwordHash,
      tokenHash,
      expiresAt: new Date(ahora.getTime() + DURACION_REGISTRO_MS),
    };
    // Registrarse otra vez con el mismo correo reemplaza el pendiente: sólo
    // sirve el link del último correo.
    await this.prisma.catalogPortalSignup.upsert({
      where: {
        organizationId_email: {
          organizationId: catalogo.organizationId,
          email,
        },
      },
      create: { organizationId: catalogo.organizationId, email, ...valores },
      update: { ...valores, createdAt: ahora },
    });
    this.correo.enviarSinEsperar({
      para: email,
      nombreRemitente: catalogo.displayName,
      ...correoConfirmarRegistro({
        farmacia: catalogo.displayName,
        nombre: name,
        link: linkDelCatalogo(origen, catalogo.slug, "confirmar", token),
      }),
    });
    return { email };
  }

  /**
   * Abrió el link: se crean el Cliente y el usuario del portal y queda
   * ingresado. Devuelve el valor de la cookie.
   */
  async confirmarRegistro(slug: string, token: string) {
    const catalogo = await this.publico.catalogo(slug);
    if (!catalogo.selfSignupEnabled)
      throw new ForbiddenException(REGISTRO_CERRADO);
    const tokenHash = hashDelToken(token);
    if (!tokenHash) throw new BadRequestException(LINK_VENCIDO);
    const ahora = new Date();
    return this.prisma.$transaction(async (tx) => {
      const pendiente = await tx.catalogPortalSignup.findFirst({
        where: {
          organizationId: catalogo.organizationId,
          tokenHash,
          expiresAt: { gt: ahora },
        },
      });
      if (!pendiente) throw new BadRequestException(LINK_VENCIDO);
      // Borrarlo primero: si dos pestañas abren el mismo link, la segunda no
      // encuentra nada que borrar y no crea otro cliente.
      const borrado = await tx.catalogPortalSignup.deleteMany({
        where: { id: pendiente.id },
      });
      if (borrado.count === 0) throw new BadRequestException(LINK_VENCIDO);
      const yaExiste = await tx.catalogPortalUser.findUnique({
        where: {
          organizationId_email: {
            organizationId: catalogo.organizationId,
            email: pendiente.email,
          },
        },
        select: { id: true },
      });
      if (yaExiste)
        throw new ConflictException(
          "Ese correo ya tiene usuario. Ingresá con tu contraseña o con Google.",
        );
      const usuarioId = await this.crearClienteYUsuario(tx, catalogo, {
        name: pendiente.name,
        email: pendiente.email,
        passwordHash: pendiente.passwordHash,
        googleSub: null,
        via: "EMAIL",
        ahora,
      });
      return abrirSesion(tx, usuarioId, ahora);
    });
  }

  /** Ingreso con Google: entra, vincula la cuenta o se registra. */
  async ingresarConGoogle(slug: string, credential: string) {
    const catalogo = await this.publico.catalogo(slug);
    const clientId = this.clienteGoogle();
    if (!clientId)
      throw new ServiceUnavailableException(
        "El ingreso con Google no está disponible.",
      );
    const perfil = await this.google.verificar(credential, clientId);
    if (!perfil.emailVerificado)
      throw new UnauthorizedException(
        "Tu cuenta de Google no tiene el correo confirmado.",
      );
    const email = correoNormalizado(perfil.email);
    const organizationId = catalogo.organizationId;
    const ahora = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const [porCuenta, porCorreo] = await Promise.all([
          tx.catalogPortalUser.findUnique({
            where: {
              organizationId_googleSub: {
                organizationId,
                googleSub: perfil.sub,
              },
            },
            include: { customer: { select: { active: true } } },
          }),
          tx.catalogPortalUser.findUnique({
            where: { organizationId_email: { organizationId, email } },
            include: { customer: { select: { active: true } } },
          }),
        ]);
        const decision = decisionGoogle({
          porCuenta,
          porCorreo,
          registroAbierto: catalogo.selfSignupEnabled,
        });
        if (decision.tipo === "CERRADO")
          throw new ForbiddenException(REGISTRO_CERRADO);
        if (decision.tipo === "OTRA_CUENTA")
          throw new ConflictException(
            "Ese correo ya está vinculado a otra cuenta de Google. Ingresá con esa o con tu contraseña.",
          );
        if (decision.tipo === "CREAR") {
          const usuarioId = await this.crearClienteYUsuario(tx, catalogo, {
            name: perfil.nombre ?? email.split("@")[0]!,
            email,
            passwordHash: null,
            googleSub: perfil.sub,
            via: "GOOGLE",
            ahora,
          });
          return abrirSesion(tx, usuarioId, ahora);
        }
        const usuario = decision.tipo === "INGRESAR" ? porCuenta! : porCorreo!;
        if (!usuario.active || !usuario.customer.active)
          throw new UnauthorizedException(
            "Tu usuario está desactivado. Consultá con la farmacia.",
          );
        if (decision.tipo === "VINCULAR") {
          await tx.catalogPortalUser.update({
            where: { id: usuario.id },
            data: { googleSub: perfil.sub },
          });
          await tx.auditLog.create({
            data: {
              organizationId,
              actorId: null,
              entityType: "CatalogPortalUser",
              entityId: usuario.id,
              action: "CATALOG_PORTAL_GOOGLE_LINKED",
              after: { email, portalUserId: usuario.id },
            },
          });
        }
        return abrirSesion(tx, usuario.id, ahora);
      });
    } catch (error) {
      // Dos clics a la vez con la misma cuenta: el segundo choca con el único.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Probá ingresar de nuevo.");
      throw error;
    }
  }

  /**
   * "Olvidé mi contraseña": si el correo tiene usuario activo, le llega el
   * link. Responde lo mismo exista o no.
   */
  async pedirRecuperacion(slug: string, emailRecibido: string) {
    const catalogo = await this.publico.catalogo(slug);
    if (!this.correo.disponible())
      throw new ServiceUnavailableException(SIN_CORREO);
    const email = correoNormalizado(emailRecibido);
    this.limite.contar(
      clavesDeCorreo("recuperar", catalogo.organizationId, email),
    );
    const ahora = new Date();
    await this.limpiarVencidos(ahora);
    const usuario = await this.prisma.catalogPortalUser.findUnique({
      where: {
        organizationId_email: {
          organizationId: catalogo.organizationId,
          email,
        },
      },
      include: { customer: { select: { active: true } } },
    });
    if (!usuario?.active || !usuario.customer.active) return { email };
    const { token, hash: tokenHash } = nuevoToken();
    await this.prisma.catalogPortalToken.create({
      data: {
        portalUserId: usuario.id,
        tokenHash,
        expiresAt: new Date(ahora.getTime() + DURACION_RECUPERACION_MS),
      },
    });
    this.correo.enviarSinEsperar({
      para: email,
      nombreRemitente: catalogo.displayName,
      ...correoRecuperarContrasena({
        farmacia: catalogo.displayName,
        nombre: usuario.name,
        link: linkDelCatalogo(
          this.origenDelCatalogo(),
          catalogo.slug,
          "restablecer",
          token,
        ),
      }),
    });
    return { email };
  }

  /**
   * Contraseña nueva con el link: cierra las demás sesiones, usa el link (no
   * sirve otra vez) y deja ingresado. Devuelve el valor de la cookie.
   */
  async restablecer(slug: string, token: string, password: string) {
    const catalogo = await this.publico.catalogo(slug);
    const error = errorDeContrasena(password);
    if (error) throw new BadRequestException(error);
    const tokenHash = hashDelToken(token);
    if (!tokenHash) throw new BadRequestException(LINK_VENCIDO);
    const passwordHash = await hash(password);
    const ahora = new Date();
    return this.prisma.$transaction(async (tx) => {
      const link = await tx.catalogPortalToken.findFirst({
        where: {
          tokenHash,
          usedAt: null,
          expiresAt: { gt: ahora },
          portalUser: {
            organizationId: catalogo.organizationId,
            active: true,
            customer: { active: true },
          },
        },
        select: { id: true, portalUserId: true },
      });
      if (!link) throw new BadRequestException(LINK_VENCIDO);
      // Marcarlo usado sólo si nadie lo usó en el medio.
      const usado = await tx.catalogPortalToken.updateMany({
        where: { id: link.id, usedAt: null },
        data: { usedAt: ahora },
      });
      if (usado.count === 0) throw new BadRequestException(LINK_VENCIDO);
      await tx.catalogPortalUser.update({
        where: { id: link.portalUserId },
        data: { passwordHash },
      });
      // Los demás links pendientes y las sesiones abiertas dejan de servir.
      await tx.catalogPortalToken.updateMany({
        where: { portalUserId: link.portalUserId, usedAt: null },
        data: { usedAt: ahora },
      });
      await tx.catalogPortalSession.updateMany({
        where: { portalUserId: link.portalUserId, revokedAt: null },
        data: { revokedAt: ahora },
      });
      await tx.auditLog.create({
        data: {
          organizationId: catalogo.organizationId,
          actorId: null,
          entityType: "CatalogPortalUser",
          entityId: link.portalUserId,
          action: "CATALOG_PORTAL_PASSWORD_RESET",
          after: { portalUserId: link.portalUserId },
        },
      });
      return abrirSesion(tx, link.portalUserId, ahora);
    });
  }

  /**
   * Cliente nuevo de la farmacia y su usuario del portal, con la auditoría de
   * los dos (sin actor: lo hizo el cliente desde el catálogo).
   */
  private async crearClienteYUsuario(
    tx: Prisma.TransactionClient,
    catalogo: Catalogo,
    datos: {
      name: string;
      email: string;
      passwordHash: string | null;
      googleSub: string | null;
      via: "EMAIL" | "GOOGLE";
      ahora: Date;
    },
  ): Promise<string> {
    const organizationId = catalogo.organizationId;
    const name = datos.name.trim().slice(0, 120);
    const cliente = await tx.customer.create({
      data: {
        organizationId,
        name,
        billingEmail: datos.email,
        notes: notaDelClienteRegistrado(datos.ahora, datos.via),
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        organizationId,
        actorId: null,
        entityType: "CUSTOMER",
        entityId: cliente.id,
        action: "CUSTOMER_CREATED",
        after: { name, origen: "CATALOGO", via: datos.via },
      },
    });
    const usuario = await tx.catalogPortalUser.create({
      data: {
        organizationId,
        customerId: cliente.id,
        name,
        email: datos.email,
        passwordHash: datos.passwordHash,
        googleSub: datos.googleSub,
        signupSource: datos.via,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        organizationId,
        actorId: null,
        entityType: "CatalogPortalUser",
        entityId: usuario.id,
        action: "CATALOG_PORTAL_USER_SIGNED_UP",
        after: {
          email: datos.email,
          customerId: cliente.id,
          name,
          via: datos.via,
        },
      },
    });
    return usuario.id;
  }

  /**
   * Borra los registros pendientes y los links de recuperación vencidos hace
   * más de un día (de todas las farmacias): no se acumulan.
   */
  private async limpiarVencidos(ahora: Date) {
    const antes = new Date(ahora.getTime() - MARGEN_LIMPIEZA_MS);
    await this.prisma.$transaction([
      this.prisma.catalogPortalSignup.deleteMany({
        where: { expiresAt: { lt: antes } },
      }),
      this.prisma.catalogPortalToken.deleteMany({
        where: { expiresAt: { lt: antes } },
      }),
    ]);
  }
}
