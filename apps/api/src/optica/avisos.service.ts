import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  AjustesDeOptica,
  AvisoDeOptica,
  CoberturasPendientes,
  EstadoDeTrabajo,
  LibroRecetario,
  PaginaDeAvisosDeOptica,
  RenglonDeAvisoDeOptica,
  TipoDeTrabajo,
  UsoDeReceta,
} from "@gestion/contracts";
import { USOS_DE_RECETA } from "@gestion/contracts";

import {
  comoDia,
  comoFecha,
  diasHasta,
  esDia,
  sumarDias,
} from "../mascotas/reglas";
import { fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import { alcanceDe, exigir, nombreDeLaFarmacia } from "../seguimientos/acceso";
import {
  ajustesDe,
  auditar,
  CLIENTE,
  comoCliente,
  graduacionDe,
  instante,
  POR_PAGINA,
  quienEs,
  texto,
} from "./comun";
import type { AjustesDto, AvisosQuery, LibroQuery } from "./optica.dto";
import {
  mensajeDeAtraso,
  mensajeDeRenovar,
  mensajeDeReponer,
  mensajeDeRetiro,
} from "./reglas";
import { ABIERTOS, resumenDe } from "./trabajos.service";

/** Con cuánta anticipación aparece cada recordatorio. */
const DIAS_ANTES = { RENOVAR: 15, REPONER: 10 } as const;
const MAXIMO_DE_COBERTURAS = 500;
const MAXIMO_DEL_LIBRO = 3000;

/** A quién avisarle, lo que falta cobrar a las obras sociales y el libro recetario. */
@Injectable()
export class AvisosDeOpticaService {
  constructor(private readonly prisma: PrismaService) {}

  /** Los ids de cada aviso, en el orden en que se muestran. */
  private async pendientes(
    organizationId: string,
    branchId: string,
    hoy: string,
  ): Promise<Record<AvisoDeOptica, string[]>> {
    const hasta = (dias: number) => comoFecha(sumarDias(hoy, dias));
    const ids = (filas: { id: string }[]) => filas.map(({ id }) => id);
    const [listos, atrasados, renovar, reponer] = await Promise.all([
      this.prisma.opticaTrabajo.findMany({
        where: { organizationId, branchId, estado: "LISTO" },
        select: { id: true },
        orderBy: [{ listoEn: "asc" }, { numero: "asc" }],
      }),
      this.prisma.opticaTrabajo.findMany({
        where: {
          organizationId,
          branchId,
          estado: { in: ABIERTOS.filter((e) => e !== "LISTO") },
          prometidoPara: { lte: comoFecha(hoy) },
        },
        select: { id: true },
        orderBy: [{ prometidoPara: "asc" }, { numero: "asc" }],
      }),
      // Sólo la última de cada cliente: con una más nueva ya se controló. Las de
      // anteojos y las de lentes de contacto van por separado.
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT r.id FROM "OpticaReceta" r
        JOIN "Customer" c ON c.id = r."customerId" AND c.active
        WHERE r."organizationId" = ${organizationId}::uuid
          AND r."renovarEl" <= ${hasta(DIAS_ANTES.RENOVAR)}::date
          AND r."anuladaEn" IS NULL AND r."renovarDescartadaEn" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "OpticaReceta" n
            WHERE n."customerId" = r."customerId" AND n."anuladaEn" IS NULL
              AND (n.uso = 'CONTACTO') = (r.uso = 'CONTACTO')
              AND (n.fecha, n."createdAt") > (r.fecha, r."createdAt"))
        ORDER BY r."renovarEl", r.id`,
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT t.id FROM "OpticaTrabajo" t
        JOIN "Customer" c ON c.id = t."customerId" AND c.active
        WHERE t."organizationId" = ${organizationId}::uuid
          AND t."branchId" = ${branchId}::uuid
          AND t."reponerEl" <= ${hasta(DIAS_ANTES.REPONER)}::date
          AND t.estado <> 'ANULADO' AND t."reponerDescartadoEn" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "OpticaTrabajo" n
            WHERE n."customerId" = t."customerId" AND n.tipo = 'CONTACTO'
              AND n.estado <> 'ANULADO' AND n."createdAt" > t."createdAt")
        ORDER BY t."reponerEl", t.id`,
    ]);
    return {
      RETIRAR: ids(listos),
      ATRASADOS: ids(atrasados),
      RENOVAR: ids(renovar),
      REPONER: ids(reponer),
    };
  }

  async lista(
    actorId: string,
    organizationId: string,
    { branchId, filtro = "RETIRAR", pagina = 1 }: AvisosQuery,
  ): Promise<PaginaDeAvisosDeOptica> {
    const { puedeCambiar, enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    const hoy = fechaArgentina(new Date());
    const [todos, empresa] = await Promise.all([
      this.pendientes(organizationId, branchId, hoy),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    const ids = todos[filtro].slice(
      (pagina - 1) * POR_PAGINA,
      pagina * POR_PAGINA,
    );
    const leidos =
      filtro === "RENOVAR"
        ? await this.recetas(ids, empresa, hoy)
        : await this.trabajos(ids, filtro, empresa, hoy);
    return {
      items: ids.flatMap((id) => leidos.find((r) => r.id === id) ?? []),
      total: todos[filtro].length,
      pagina,
      porPagina: POR_PAGINA,
      cuenta: {
        RETIRAR: todos.RETIRAR.length,
        ATRASADOS: todos.ATRASADOS.length,
        RENOVAR: todos.RENOVAR.length,
        REPONER: todos.REPONER.length,
      },
      puedeCambiar,
    };
  }

  private async recetas(
    ids: string[],
    empresa: string,
    hoy: string,
  ): Promise<RenglonDeAvisoDeOptica[]> {
    const recetas = await this.prisma.opticaReceta.findMany({
      where: { id: { in: ids } },
      include: { customer: CLIENTE },
    });
    return recetas.map((r) => {
      const fecha = comoDia(r.renovarEl!);
      const uso = USOS_DE_RECETA.find(({ codigo }) => codigo === r.uso)?.nombre;
      return {
        id: r.id,
        trabajoId: null,
        numero: null,
        cliente: comoCliente(r.customer),
        detalle: `Receta del ${comoDia(r.fecha).split("-").reverse().join("/")}${uso ? ` · ${uso}` : ""}`,
        fecha,
        dias: diasHasta(fecha, hoy),
        avisadoEn: instante(r.renovarAvisadaEn),
        mensaje: mensajeDeRenovar({
          cliente: r.customer.name,
          empresa,
          fecha: comoDia(r.fecha),
        }),
      };
    });
  }

  private async trabajos(
    ids: string[],
    filtro: Exclude<AvisoDeOptica, "RENOVAR">,
    empresa: string,
    hoy: string,
  ): Promise<RenglonDeAvisoDeOptica[]> {
    const trabajos = await this.prisma.opticaTrabajo.findMany({
      where: { id: { in: ids } },
      include: { customer: CLIENTE, renglones: { orderBy: { orden: "asc" } } },
    });
    return trabajos.map((t) => {
      const fecha =
        filtro === "RETIRAR"
          ? fechaArgentina(t.listoEn ?? t.updatedAt)
          : comoDia(filtro === "REPONER" ? t.reponerEl! : t.prometidoPara!);
      const datos = {
        cliente: t.customer.name,
        empresa,
        tipo: t.tipo,
        numero: t.numero,
      };
      return {
        id: t.id,
        trabajoId: t.id,
        numero: t.numero,
        cliente: comoCliente(t.customer),
        detalle: resumenDe(t.renglones),
        fecha,
        dias: diasHasta(fecha, hoy),
        avisadoEn: instante(
          filtro === "RETIRAR"
            ? t.avisadoEn
            : filtro === "REPONER"
              ? t.reponerAvisadoEn
              : null,
        ),
        mensaje:
          filtro === "RETIRAR"
            ? mensajeDeRetiro(datos)
            : filtro === "REPONER"
              ? mensajeDeReponer(datos)
              : mensajeDeAtraso(datos),
      };
    });
  }

  /** «Avisado» o «Ya está»: el retiro y el atraso se resuelven con el estado. */
  async marcar(
    actorId: string,
    organizationId: string,
    aviso: AvisoDeOptica,
    id: string,
    que: "AVISADO" | "DESCARTADO",
  ) {
    const { sucursales } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const ahora = new Date();
    const deTrabajo =
      aviso === "RETIRAR" && que === "AVISADO"
        ? { avisadoEn: ahora }
        : aviso === "REPONER"
          ? que === "AVISADO"
            ? { reponerAvisadoEn: ahora }
            : { reponerDescartadoEn: ahora }
          : null;
    if (aviso !== "RENOVAR" && !deTrabajo)
      throw new BadRequestException(
        "Ese aviso no se marca: cambiale el estado.",
      );
    return this.prisma.$transaction(async (tx) => {
      const { count } = deTrabajo
        ? await tx.opticaTrabajo.updateMany({
            where: {
              id,
              organizationId,
              branchId: { in: sucursales },
              estado: aviso === "RETIRAR" ? "LISTO" : { not: "ANULADO" },
            },
            data: deTrabajo,
          })
        : await tx.opticaReceta.updateMany({
            where: { id, organizationId, anuladaEn: null },
            data:
              que === "AVISADO"
                ? { renovarAvisadaEn: ahora }
                : { renovarDescartadaEn: ahora },
          });
      if (!count)
        throw new NotFoundException(
          "Ese aviso ya no está. Actualizá la pantalla.",
        );
      await auditar(
        tx,
        { actorId, organizationId },
        deTrabajo ? "OpticaTrabajo" : "OpticaReceta",
        id,
        { action: `AVISO_${que}`, after: { aviso } },
      );
      return { id };
    });
  }

  /** Lo que cubren las obras sociales y todavía no se les cargó. */
  async coberturas(
    actorId: string,
    organizationId: string,
    branchId: string,
  ): Promise<CoberturasPendientes> {
    const { enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    const trabajos = await this.prisma.opticaTrabajo.findMany({
      where: {
        organizationId,
        branchId,
        estado: { not: "ANULADO" },
        coberturaMinor: { gt: 0 },
        coberturaSaleId: null,
      },
      include: {
        customer: { select: { name: true } },
        obraSocial: { select: { id: true, name: true } },
      },
      orderBy: { numero: "asc" },
      take: MAXIMO_DE_COBERTURAS + 1,
    });
    const porObraSocial = new Map<
      string,
      CoberturasPendientes["obrasSociales"][number]
    >();
    for (const t of trabajos.slice(0, MAXIMO_DE_COBERTURAS)) {
      const { id, name } = t.obraSocial!;
      const suya = porObraSocial.get(id) ?? {
        id,
        name,
        totalMinor: "0",
        trabajos: [],
      };
      suya.totalMinor = (BigInt(suya.totalMinor) + t.coberturaMinor).toString();
      suya.trabajos.push({
        id: t.id,
        numero: t.numero,
        cliente: t.customer.name,
        afiliado: t.afiliado,
        autorizacion: t.autorizacion,
        coberturaMinor: t.coberturaMinor.toString(),
        estado: t.estado as EstadoDeTrabajo,
        fecha: fechaArgentina(t.createdAt),
      });
      porObraSocial.set(id, suya);
    }
    return {
      obrasSociales: [...porObraSocial.values()].sort((a, b) =>
        a.name.localeCompare(b.name, "es-AR"),
      ),
      incompleto: trabajos.length > MAXIMO_DE_COBERTURAS,
    };
  }

  /** Cada trabajo hecho con receta, en orden y con los anulados a la vista. */
  async libro(
    actorId: string,
    organizationId: string,
    { branchId, desde, hasta }: LibroQuery,
  ): Promise<LibroRecetario> {
    const { enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    if (!esDia(desde) || !esDia(hasta) || hasta < desde)
      throw new BadRequestException("Esas fechas no son válidas.");
    if (diasHasta(hasta, desde) > 366)
      throw new BadRequestException("El libro se ve de a un año.");
    const medianoche = (dia: string) => new Date(`${dia}T00:00:00-03:00`);
    const trabajos = await this.prisma.opticaTrabajo.findMany({
      where: {
        organizationId,
        branchId,
        recetaId: { not: null },
        createdAt: {
          gte: medianoche(desde),
          lt: medianoche(sumarDias(hasta, 1)),
        },
      },
      include: {
        customer: {
          select: { name: true, billingAddress: true, billingCity: true },
        },
        receta: true,
      },
      orderBy: { numero: "asc" },
      take: MAXIMO_DEL_LIBRO + 1,
    });
    if (trabajos.length > MAXIMO_DEL_LIBRO)
      throw new BadRequestException(
        "Son demasiados trabajos juntos. Elegí un período más corto.",
      );
    return {
      desde,
      hasta,
      asientos: trabajos.map((t) => ({
        numero: t.numero,
        tipo: t.tipo as TipoDeTrabajo,
        fecha: fechaArgentina(t.createdAt),
        paciente: t.customer.name,
        domicilio:
          [t.customer.billingAddress, t.customer.billingCity]
            .filter(Boolean)
            .join(", ") || null,
        fechaDeReceta: comoDia(t.receta!.fecha),
        medico: t.receta!.medico,
        matricula: t.receta!.matricula,
        uso: t.receta!.uso as UsoDeReceta,
        graduacion: graduacionDe(t.receta!.graduacion),
        entregado: t.entregadoEn ? fechaArgentina(t.entregadoEn) : null,
        anulado: t.estado === "ANULADO",
      })),
      tecnico: await ajustesDe(this.prisma, branchId),
    };
  }

  async guardarAjustes(
    actorId: string,
    organizationId: string,
    { branchId, ...datos }: AjustesDto,
  ): Promise<AjustesDeOptica> {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(
      alcance,
      "ORGANIZATION_MANAGE",
      "No tenés permiso para cambiar el óptico técnico. Pedíselo al dueño de la empresa.",
    );
    const campos = {
      tecnicoNombre: texto(datos.tecnicoNombre),
      tecnicoMatricula: texto(datos.tecnicoMatricula),
      updatedById: actorId,
    };
    return this.prisma.$transaction(async (tx) => {
      if (
        !alcance.sucursales.includes(branchId) ||
        !(await tx.branch.count({ where: { id: branchId, organizationId } }))
      )
        throw new NotFoundException("Esa sucursal no está.");
      await tx.opticaAjustes.upsert({
        where: { branchId },
        create: { ...campos, branchId, organizationId },
        update: campos,
      });
      await auditar(
        tx,
        { actorId, organizationId, branchId },
        "OpticaAjustes",
        branchId,
        { action: "AJUSTES_UPDATED", after: campos },
      );
      return {
        tecnicoNombre: campos.tecnicoNombre,
        tecnicoMatricula: campos.tecnicoMatricula,
      };
    });
  }

  async ajustes(actorId: string, organizationId: string, branchId: string) {
    const { enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    return ajustesDe(this.prisma, branchId);
  }
}
