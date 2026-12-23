import { randomInt } from "node:crypto";

import { Injectable, NotFoundException } from "@nestjs/common";
import type { ContactoDelCatalogo, TipoDeContacto } from "@gestion/contracts";

import { PrismaService } from "../prisma/prisma.service";
import { CatalogoOnlineService } from "./catalogo-online.service";
import { CatalogoPublicoService } from "./catalogo-publico.service";
import { leerDiseno } from "./catalogo-diseno";
import { LimiteDeCorreos } from "./limite-correos";

const PERMISO = ["CATALOGO_ONLINE_MANAGE"] as const;
export const CONTACTOS_POR_PAGINA = 20;
/** Por ventana de 15 minutos: de un mismo mail y de toda la empresa. */
const POR_MAIL = 3;
const POR_EMPRESA = 60;

/** Sin letras ni números que se confundan al dictarlos (0/O, 1/I). */
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const codigoDeTramite = () =>
  `A-${Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join("")}`;

/** Lo escribe cualquiera: en un renglón y sin espacios de más. */
const limpio = (texto: string | undefined) =>
  (texto ?? "").replace(/\s+/g, " ").trim() || null;

/**
 * Lo que un cliente deja en el pie del catálogo (SISTEMA-189): su mail para las
 * novedades o un pedido de arrepentimiento. Sólo se guarda y se muestra en la
 * gestión: no manda correos, no cancela pedidos ni devuelve plata.
 */
@Injectable()
export class CatalogoContactosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publico: CatalogoPublicoService,
    private readonly catalogo: CatalogoOnlineService,
    private readonly limite: LimiteDeCorreos,
  ) {}

  /** Responde lo mismo si el mail ya estaba: no dice quién está anotado. */
  async sumarANovedades(slug: string, mail: string) {
    const { organizationId } = await this.publico.catalogo(slug);
    const email = mail.trim().toLowerCase();
    this.contar("novedades", organizationId, email);
    await this.prisma.catalogContact.createMany({
      data: [{ organizationId, kind: "NOVEDADES", email }],
      skipDuplicates: true,
    });
    return { ok: true as const };
  }

  async pedirArrepentimiento(
    slug: string,
    datos: {
      nombre: string;
      mail: string;
      telefono?: string;
      pedido?: string;
      detalle?: string;
    },
  ) {
    const { organizationId } = await this.publico.catalogo(slug);
    const email = datos.mail.trim().toLowerCase();
    this.contar("arrepentimiento", organizationId, email);
    const { code } = await this.prisma.catalogContact.create({
      data: {
        organizationId,
        kind: "ARREPENTIMIENTO",
        code: codigoDeTramite(),
        email,
        name: limpio(datos.nombre),
        phone: limpio(datos.telefono),
        orderReference: limpio(datos.pedido),
        detail: limpio(datos.detalle),
      },
      select: { code: true },
    });
    return { codigo: code! };
  }

  private contar(tipo: string, organizationId: string, email: string) {
    this.limite.contar(
      [
        { clave: `${tipo}:${organizationId}:${email}`, tope: POR_MAIL },
        { clave: `contactos:${organizationId}`, tope: POR_EMPRESA },
      ],
      Date.now(),
      (minutos) =>
        `Ya recibimos varios pedidos. Esperá ${minutos} min y volvé a intentarlo.`,
    );
  }

  /**
   * Cuántos hay de cada uno, para mostrar la pestaña. `enUso`: el catálogo los
   * pide hoy o ya hay alguno guardado.
   */
  async resumen(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const [novedades, arrepentimientos, pendientes, diseno] = await Promise.all(
      [
        this.prisma.catalogContact.count({
          where: { organizationId, kind: "NOVEDADES" },
        }),
        this.prisma.catalogContact.count({
          where: { organizationId, kind: "ARREPENTIMIENTO" },
        }),
        this.prisma.catalogContact.count({
          where: { organizationId, kind: "ARREPENTIMIENTO", attendedAt: null },
        }),
        this.prisma.catalogDesign.findUnique({
          where: { organizationId },
          select: { active: true, published: true },
        }),
      ],
    );
    const pie = diseno?.active
      ? leerDiseno(diseno.published, () => "").pie
      : undefined;
    return {
      enUso:
        novedades + arrepentimientos > 0 ||
        Boolean(pie?.visible && (pie.arrepentimiento || pie.novedades.visible)),
      novedades,
      arrepentimientos,
      pendientes,
    };
  }

  async listar(
    actorId: string,
    organizationId: string,
    tipo: TipoDeContacto,
    pagina: number,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const where = { organizationId, kind: tipo };
    const [total, filas] = await Promise.all([
      this.prisma.catalogContact.count({ where }),
      this.prisma.catalogContact.findMany({
        where,
        // Primero lo que falta atender; después, lo último que llegó.
        orderBy: [
          { attendedAt: { sort: "desc", nulls: "first" } },
          { createdAt: "desc" },
          { id: "asc" },
        ],
        skip: (pagina - 1) * CONTACTOS_POR_PAGINA,
        take: CONTACTOS_POR_PAGINA,
      }),
    ]);
    return {
      total,
      pagina,
      porPagina: CONTACTOS_POR_PAGINA,
      items: filas.map((fila) => this.paraMostrar(fila)),
    };
  }

  /** Todos los mails de novedades, para copiarlos o llevarlos a otro lado. */
  async mails(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const filas = await this.prisma.catalogContact.findMany({
      where: { organizationId, kind: "NOVEDADES" },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { email: true, createdAt: true },
    });
    return filas.map((f) => ({
      mail: f.email,
      fecha: f.createdAt.toISOString(),
    }));
  }

  async marcarAtendido(
    actorId: string,
    organizationId: string,
    id: string,
    atendido: boolean,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.catalogContact.updateMany({
        where: {
          id,
          organizationId,
          kind: "ARREPENTIMIENTO",
          attendedAt: atendido ? null : { not: null },
        },
        data: atendido
          ? { attendedAt: new Date(), attendedById: actorId }
          : { attendedAt: null, attendedById: null },
      });
      const fila = await tx.catalogContact.findFirst({
        where: { id, organizationId, kind: "ARREPENTIMIENTO" },
      });
      if (!fila) throw new NotFoundException("No se encontró el pedido.");
      if (count)
        await tx.auditLog.create({
          data: {
            organizationId,
            actorId,
            entityType: "CatalogContact",
            entityId: id,
            action: atendido
              ? "CATALOG_CONTACT_ATTENDED"
              : "CATALOG_CONTACT_REOPENED",
          },
        });
      return this.paraMostrar(fila);
    });
  }

  private paraMostrar(fila: {
    id: string;
    code: string | null;
    name: string | null;
    email: string;
    phone: string | null;
    orderReference: string | null;
    detail: string | null;
    attendedAt: Date | null;
    createdAt: Date;
  }): ContactoDelCatalogo {
    return {
      id: fila.id,
      codigo: fila.code,
      nombre: fila.name,
      mail: fila.email,
      telefono: fila.phone,
      pedido: fila.orderReference,
      detalle: fila.detail,
      atendidoEn: fila.attendedAt?.toISOString() ?? null,
      fecha: fila.createdAt.toISOString(),
    };
  }
}
