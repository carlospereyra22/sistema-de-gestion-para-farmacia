import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { hash, verify } from "@node-rs/argon2";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { LimiteDeLogin } from "../auth/limite-login";
import { assertQuotaAvailable } from "../platform/subscription-quota";
import { resolveSubscriptionAccess } from "../platform/subscription-access";
import { PrismaService } from "../prisma/prisma.service";
import {
  CODIGOS_ROL_CONTADOR,
  MENSAJE_DE_ESTADO,
  accesoDeRoles,
  rolContador,
  tesoreriaDeRoles,
  estadoDeInvitacion,
  huellaDeCodigo,
  nuevoCodigo,
  vencimientoDesde,
  type AccesoContador,
} from "./contador-reglas";
import { accesoFinanzas } from "./finanzas-acceso";

type Tx = Prisma.TransactionClient;

/**
 * El contador de la farmacia (SISTEMA-151): el dueño genera un link, el
 * contador lo abre y crea su usuario (o usa el que ya tiene si atiende otras
 * farmacias) y entra sólo a Finanzas. Gestionarlo pide USER_MANAGE: es dar
 * acceso a una persona.
 */
@Injectable()
export class ContadorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly limite: LimiteDeLogin,
  ) {}

  private async gestionar(actorId: string, organizationId: string) {
    const acceso = await accesoFinanzas(this.prisma, actorId, organizationId);
    if (!acceso.codes.has("USER_MANAGE"))
      throw new ForbiddenException(
        "Para invitar al contador hace falta el permiso de administrar usuarios.",
      );
    return acceso;
  }

  /**
   * El contador es externo y no ocupa lugar en el plan (SISTEMA-152): con el
   * cupo lleno igual entra (SISTEMA-194). Quien además vuelve con sus roles de
   * empleado sí necesita lugar.
   */
  private async exigirLugar(
    tx: Tx,
    organizationId: string,
    roles: readonly { role: { code: string } }[],
  ) {
    if (roles.some(({ role }) => !CODIGOS_ROL_CONTADOR.includes(role.code)))
      await assertQuotaAvailable(tx, organizationId, "users");
  }

  /**
   * El rol del contador para un acceso, con o sin Tesorería (SISTEMA-160),
   * creado la primera vez que hace falta y siempre con los permisos de su
   * definición: sólo Finanzas.
   */
  private async rolDeContador(
    tx: Tx,
    organizationId: string,
    acceso: AccesoContador,
    conTesoreria: boolean,
  ) {
    const definicion = rolContador(acceso, conTesoreria);
    const permisos = await tx.permission.findMany({
      where: { code: { in: definicion.permisos } },
      select: { id: true },
    });
    const existente = await tx.role.findUnique({
      where: {
        organizationId_code: { organizationId, code: definicion.code },
      },
      select: { id: true },
    });
    if (existente) {
      await tx.rolePermission.deleteMany({
        where: {
          roleId: existente.id,
          permissionId: { notIn: permisos.map((permiso) => permiso.id) },
        },
      });
      await tx.rolePermission.createMany({
        data: permisos.map((permiso) => ({
          roleId: existente.id,
          permissionId: permiso.id,
        })),
        skipDuplicates: true,
      });
      return existente.id;
    }
    const rol = await tx.role.create({
      data: {
        organizationId,
        code: definicion.code,
        name: definicion.name,
        description: definicion.description,
        permissions: {
          create: permisos.map((permiso) => ({ permissionId: permiso.id })),
        },
      },
    });
    return rol.id;
  }

  async listar(actorId: string, organizationId: string) {
    await this.gestionar(actorId, organizationId);
    const miembros = await this.prisma.userOrganization.findMany({
      where: {
        organizationId,
        roles: { some: { role: { code: { in: CODIGOS_ROL_CONTADOR } } } },
      },
      include: {
        user: { select: { email: true, active: true } },
        roles: { include: { role: { select: { code: true } } } },
      },
      orderBy: { createdAt: "asc" },
    });
    const ahora = new Date();
    const invitaciones = await this.prisma.invitacionContador.findMany({
      where: {
        organizationId,
        usadaAt: null,
        revocadaAt: null,
        expiraAt: { gt: ahora },
      },
      orderBy: { createdAt: "desc" },
    });
    return {
      contadores: miembros.map((miembro) => ({
        userId: miembro.userId,
        email: miembro.user.email,
        nombre: miembro.displayName,
        acceso: accesoDeRoles(miembro.roles.map(({ role }) => role.code)),
        conTesoreria: tesoreriaDeRoles(
          miembro.roles.map(({ role }) => role.code),
        ),
        activo: miembro.active && miembro.user.active,
        // Con otros roles además del de contador, se administra desde Usuarios.
        otrosRoles: miembro.roles.some(
          ({ role }) => !CODIGOS_ROL_CONTADOR.includes(role.code),
        ),
        desde: miembro.createdAt.toISOString(),
      })),
      invitaciones: invitaciones.map((invitacion) => ({
        id: invitacion.id,
        acceso: invitacion.acceso as AccesoContador,
        conTesoreria: invitacion.conTesoreria,
        creadoPor: invitacion.creadoPorNombre,
        creadaAt: invitacion.createdAt.toISOString(),
        expiraAt: invitacion.expiraAt.toISOString(),
      })),
    };
  }

  async invitar(
    actorId: string,
    organizationId: string,
    acceso: AccesoContador,
    conTesoreria = true,
  ) {
    const actor = await this.gestionar(actorId, organizationId);
    const codigo = nuevoCodigo();
    return this.prisma.$transaction(async (tx) => {
      const invitacion = await tx.invitacionContador.create({
        data: {
          organizationId,
          tokenHash: huellaDeCodigo(codigo),
          acceso,
          conTesoreria,
          creadoPorId: actorId,
          creadoPorNombre: actor.nombre,
          expiraAt: vencimientoDesde(new Date()),
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "INVITACION_CONTADOR",
        entityId: invitacion.id,
        action: "CREATED",
        after: {
          acceso,
          conTesoreria,
          expiraAt: invitacion.expiraAt.toISOString(),
        },
      });
      // El código se muestra esta única vez: no se puede volver a leer.
      return {
        id: invitacion.id,
        codigo,
        acceso,
        conTesoreria,
        expiraAt: invitacion.expiraAt.toISOString(),
      };
    });
  }

  async anularInvitacion(
    actorId: string,
    organizationId: string,
    invitacionId: string,
  ) {
    await this.gestionar(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      const invitacion = await tx.invitacionContador.findFirst({
        where: { id: invitacionId, organizationId },
      });
      if (!invitacion) throw new NotFoundException("No existe ese link.");
      if (estadoDeInvitacion(invitacion) !== "VIGENTE")
        return { id: invitacion.id };
      await tx.invitacionContador.update({
        where: { id: invitacion.id },
        data: { revocadaAt: new Date() },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "INVITACION_CONTADOR",
        entityId: invitacion.id,
        action: "REVOKED",
      });
      return { id: invitacion.id };
    });
  }

  /** Cambia entre «sólo ver» y «puede modificar», o le quita el acceso. */
  async cambiarAcceso(
    actorId: string,
    organizationId: string,
    userId: string,
    acceso: AccesoContador | null,
    /** Sin decir, queda como estaba (SISTEMA-160). */
    conTesoreria?: boolean,
  ) {
    await this.gestionar(actorId, organizationId);
    if (userId === actorId)
      throw new BadRequestException("No podés cambiar tu propio acceso.");
    return this.prisma.$transaction(async (tx) => {
      const miembro = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        include: { roles: { include: { role: true } } },
      });
      const anterior = accesoDeRoles(
        miembro?.roles.map(({ role }) => role.code) ?? [],
      );
      if (!miembro || !anterior)
        throw new NotFoundException(
          "Ese usuario no es contador de la empresa.",
        );
      const deContador = miembro.roles.filter(({ role }) =>
        CODIGOS_ROL_CONTADOR.includes(role.code),
      );
      const otros = miembro.roles.length - deContador.length;
      const teniaTesoreria = tesoreriaDeRoles(
        miembro.roles.map(({ role }) => role.code),
      );
      const tesoreria = conTesoreria ?? teniaTesoreria;
      await tx.userOrganizationRole.deleteMany({
        where: {
          membershipId: miembro.id,
          roleId: { in: deContador.map(({ roleId }) => roleId) },
        },
      });
      if (acceso) {
        await tx.userOrganizationRole.create({
          data: {
            membershipId: miembro.id,
            roleId: await this.rolDeContador(
              tx,
              organizationId,
              acceso,
              tesoreria,
            ),
          },
        });
        if (!miembro.active) {
          await this.exigirLugar(tx, organizationId, miembro.roles);
          await tx.userOrganization.update({
            where: { id: miembro.id },
            data: { active: true },
          });
        }
      } else if (!otros) {
        // Sin el rol de contador no le queda nada: deja de entrar a la farmacia.
        // El usuario y su historial no se borran.
        await tx.userOrganization.update({
          where: { id: miembro.id },
          data: { active: false },
        });
        // Un usuario necesita algún rol: queda el de sólo ver, inactivo.
        await tx.userOrganizationRole.create({
          data: {
            membershipId: miembro.id,
            roleId: await this.rolDeContador(
              tx,
              organizationId,
              "VER",
              teniaTesoreria,
            ),
          },
        });
      }
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTADOR",
        entityId: userId,
        action: acceso ? "ACCESS_CHANGED" : "ACCESS_REMOVED",
        before: {
          acceso: miembro.active ? anterior : null,
          conTesoreria: teniaTesoreria,
        },
        after: { acceso, conTesoreria: acceso ? tesoreria : null },
      });
      return { userId, acceso, conTesoreria: tesoreria };
    });
  }

  /**
   * Saca al contador de la farmacia (SISTEMA-153): deja de figurar en la
   * lista. Se borra sólo su acceso a esta farmacia (rol de contador,
   * sucursales y membresía); su usuario, que puede atender otras farmacias,
   * y lo que registró (asientos, auditoría) quedan. Con un link nuevo puede
   * volver. Si además tiene otros roles acá, sólo pierde los de contador:
   * su membresía se maneja desde Usuarios.
   */
  async quitar(actorId: string, organizationId: string, userId: string) {
    await this.gestionar(actorId, organizationId);
    if (userId === actorId)
      throw new BadRequestException("No podés quitarte a vos.");
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "UserOrganization" WHERE "userId"=${userId}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
      const miembro = await tx.userOrganization.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        include: { roles: { include: { role: true } } },
      });
      const anterior = accesoDeRoles(
        miembro?.roles.map(({ role }) => role.code) ?? [],
      );
      if (!miembro || !anterior)
        throw new NotFoundException(
          "Ese usuario no es contador de la empresa.",
        );
      const deContador = miembro.roles.filter(({ role }) =>
        CODIGOS_ROL_CONTADOR.includes(role.code),
      );
      const otrosRoles = miembro.roles.length > deContador.length;
      await tx.userOrganizationRole.deleteMany({
        where: {
          membershipId: miembro.id,
          roleId: { in: deContador.map(({ roleId }) => roleId) },
        },
      });
      if (!otrosRoles) {
        await tx.userBranch.deleteMany({
          where: { userId, branch: { organizationId } },
        });
        await tx.userOrganization.delete({ where: { id: miembro.id } });
      }
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId,
        entityType: "CONTADOR",
        entityId: userId,
        action: "REMOVED",
        before: { acceso: miembro.active ? anterior : null },
        after: { acceso: null, conservaOtrosRoles: otrosRoles },
      });
      return { userId, quitado: true, conservaOtrosRoles: otrosRoles };
    });
  }

  // --- Lo que hace el contador con el link (sin sesión) ---

  private async invitacionVigente(tx: Tx | PrismaService, codigo: string) {
    const invitacion = await tx.invitacionContador.findUnique({
      where: { tokenHash: huellaDeCodigo(codigo) },
    });
    if (!invitacion)
      throw new NotFoundException(
        "Este link no existe. Revisá que esté completo o pedile uno nuevo a la empresa.",
      );
    const estado = estadoDeInvitacion(invitacion);
    if (estado !== "VIGENTE")
      throw new GoneException(MENSAJE_DE_ESTADO[estado]);
    return invitacion;
  }

  async verInvitacion(codigo: string) {
    const invitacion = await this.invitacionVigente(this.prisma, codigo);
    const farmacia = await this.prisma.organization.findUnique({
      where: { id: invitacion.organizationId },
      select: { name: true, active: true },
    });
    if (!farmacia?.active)
      throw new GoneException("La empresa de este link ya no está activa.");
    // La ruta es pública: el corte del servicio no la alcanza, se aplica acá
    // (sumar un usuario a una farmacia cortada o en sólo lectura no se puede).
    const suscripcion = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId: invitacion.organizationId },
      select: {
        exempt: true,
        suspendedAt: true,
        cancelledAt: true,
        trialEndsAt: true,
        paidThrough: true,
        extendedUntil: true,
      },
    });
    if (
      suscripcion &&
      resolveSubscriptionAccess(suscripcion, new Date()).access !== "FULL"
    )
      throw new GoneException(
        "La empresa no puede sumar usuarios en este momento. Avisale a la empresa.",
      );
    return {
      farmacia: farmacia.name,
      acceso: invitacion.acceso as AccesoContador,
      conTesoreria: invitacion.conTesoreria,
      expiraAt: invitacion.expiraAt.toISOString(),
    };
  }

  /**
   * El contador acepta: con un email nuevo se crea su usuario; con uno que ya
   * existe tiene que poner su contraseña de siempre. Queda con el rol del
   * acceso elegido y todas las sucursales (las cajas son por sucursal).
   */
  async aceptar(
    codigo: string,
    datos: { email: string; password: string; nombre?: string },
  ) {
    const email = datos.email.trim().toLowerCase();
    this.limite.comprobar(email);
    // Link vigente, farmacia activa y con el servicio al día; dentro de la
    // transacción se vuelve a controlar el link, ya bloqueado.
    await this.verInvitacion(codigo);
    const existente = await this.prisma.user.findUnique({ where: { email } });
    if (existente) {
      if (!(await verify(existente.passwordHash, datos.password))) {
        this.limite.registrarFallo(email);
        throw new UnauthorizedException(
          "Ese email ya tiene usuario y la contraseña no coincide. Usá la contraseña con la que ya entrás al sistema.",
        );
      }
      if (!existente.active)
        throw new ForbiddenException(
          "Ese usuario está desactivado. Escribinos o usá otro email.",
        );
      this.limite.registrarExito(email);
    } else if (datos.password.length < 12)
      throw new BadRequestException(
        "La contraseña tiene que tener al menos 12 caracteres.",
      );
    const passwordHash = existente ? null : await hash(datos.password);
    return this.prisma.$transaction(async (tx) => {
      // Se bloquea el link: dos aceptaciones a la vez no pueden usarlo dos veces.
      const [bloqueo] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "InvitacionContador"
        WHERE "tokenHash" = ${huellaDeCodigo(codigo)} FOR UPDATE`;
      if (!bloqueo)
        throw new NotFoundException(
          "Este link no existe. Pedile uno nuevo a la empresa.",
        );
      const invitacion = await this.invitacionVigente(tx, codigo);
      const organizationId = invitacion.organizationId;
      const acceso = invitacion.acceso as AccesoContador;
      const roleId = await this.rolDeContador(
        tx,
        organizationId,
        acceso,
        invitacion.conTesoreria,
      );
      const usuario =
        existente ??
        (await tx.user.create({
          data: { email, passwordHash: passwordHash! },
        }));
      const miembro = await tx.userOrganization.findUnique({
        where: {
          userId_organizationId: { userId: usuario.id, organizationId },
        },
        include: { roles: { include: { role: true } } },
      });
      if (miembro?.active) {
        const otros = miembro.roles.some(
          ({ role }) => !CODIGOS_ROL_CONTADOR.includes(role.code),
        );
        if (otros)
          throw new ConflictException(
            "Ese usuario ya trabaja en el local con otro rol. Pedile al dueño que le sume el rol de contador desde Usuarios.",
          );
      } else if (miembro)
        await this.exigirLugar(tx, organizationId, miembro.roles);
      const membresia = miembro
        ? await tx.userOrganization.update({
            where: { id: miembro.id },
            data: {
              active: true,
              ...(datos.nombre?.trim()
                ? { displayName: datos.nombre.trim() }
                : {}),
            },
          })
        : await tx.userOrganization.create({
            data: {
              userId: usuario.id,
              organizationId,
              displayName: datos.nombre?.trim() || null,
            },
          });
      await tx.userOrganizationRole.deleteMany({
        where: {
          membershipId: membresia.id,
          role: { code: { in: CODIGOS_ROL_CONTADOR } },
        },
      });
      await tx.userOrganizationRole.create({
        data: { membershipId: membresia.id, roleId },
      });
      const sucursales = await tx.branch.findMany({
        where: { organizationId, active: true, deletedAt: null },
        select: { id: true },
      });
      await tx.userBranch.createMany({
        data: sucursales.map((sucursal) => ({
          userId: usuario.id,
          branchId: sucursal.id,
        })),
        skipDuplicates: true,
      });
      await tx.invitacionContador.update({
        where: { id: invitacion.id },
        data: { usadaAt: new Date(), usadaPorId: usuario.id },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        actorId: usuario.id,
        entityType: "INVITACION_CONTADOR",
        entityId: invitacion.id,
        action: "ACCEPTED",
        after: { email, acceso, usuarioNuevo: !existente },
      });
      return { email, usuarioNuevo: !existente };
    });
  }
}
