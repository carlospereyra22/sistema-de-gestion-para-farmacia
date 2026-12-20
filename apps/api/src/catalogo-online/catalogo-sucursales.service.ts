import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { CatalogoOnlineService } from "./catalogo-online.service";
import { zonaDeLasSucursales } from "./catalogo-publico.service";
import {
  direccionesCercanas,
  puntoValido,
  type ModoSucursales,
} from "./catalogo-sucursales";
import { BuscadorDeDirecciones } from "./direcciones";

/** Lo que guarda Configuración → Sucursales del catálogo (SISTEMA-173). */
export type SucursalesNuevas = {
  modo: ModoSucursales;
  sucursales: {
    branchId: string;
    enabled: boolean;
    pickupEnabled: boolean;
    deliveryEnabled: boolean;
    /** Radio de envío en km; null = sin límite. */
    deliveryRadiusKm: number | null;
    latitud: number | null;
    longitud: number | null;
    /**
     * Datos de la sucursal, editables desde la configuración (pedido del
     * usuario); sin el dato, no cambian.
     */
    datos?: {
      nombre: string;
      direccion: string;
      ciudad: string;
      provincia: string;
      telefono: string;
    };
  }[];
};

/** Los datos de la sucursal que cambian, con los nombres de la tabla. */
export function datosQueCambian(
  actual: {
    name: string;
    address: string;
    city: string;
    province: string;
    phone: string;
  },
  datos: NonNullable<SucursalesNuevas["sucursales"][number]["datos"]>,
) {
  const nuevos = {
    name: datos.nombre.trim().slice(0, 120),
    address: datos.direccion.trim().slice(0, 160),
    city: datos.ciudad.trim().slice(0, 100),
    province: datos.provincia.trim().slice(0, 100),
    phone: datos.telefono.trim().slice(0, 40),
  };
  return Object.fromEntries(
    Object.entries(nuevos).filter(
      ([clave, valor]) => actual[clave as keyof typeof actual] !== valor,
    ),
  ) as Partial<typeof nuevos>;
}

/** Radio máximo que se acepta: más que eso es "sin límite". */
export const RADIO_MAXIMO_KM = 999.9;

/**
 * Revisa lo que se quiere guardar (SISTEMA-173). Devuelve el mensaje para la
 * farmacia o null si está bien.
 */
export function problemaDeSucursales(
  datos: SucursalesNuevas,
  nombres: ReadonlyMap<string, string>,
): string | null {
  const vistos = new Set<string>();
  for (const s of datos.sucursales) {
    if (!nombres.has(s.branchId))
      return "Alguna sucursal ya no existe. Actualizá y volvé a intentarlo.";
    if (vistos.has(s.branchId)) return "Hay una sucursal repetida.";
    vistos.add(s.branchId);
    if (s.datos && !s.datos.nombre.trim())
      return "Cada sucursal tiene que tener nombre.";
    const nombre = nombres.get(s.branchId)!;
    const conAlgunaCoordenada = s.latitud !== null || s.longitud !== null;
    if (conAlgunaCoordenada && !puntoValido(s.latitud, s.longitud))
      return `La ubicación de ${nombre} no es válida: marcala de nuevo en el mapa.`;
    if (
      s.deliveryRadiusKm !== null &&
      !(s.deliveryRadiusKm > 0 && s.deliveryRadiusKm <= RADIO_MAXIMO_KM)
    )
      return `El radio de envío de ${nombre} tiene que ser mayor a 0 km (o vacío, sin límite).`;
  }
  if (datos.modo !== "VARIAS") return null;
  const prendidas = datos.sucursales.filter((s) => s.enabled);
  if (!prendidas.length) return "Elegí al menos una sucursal para el catálogo.";
  const sinUbicar = prendidas.find((s) => !puntoValido(s.latitud, s.longitud));
  if (sinUbicar)
    return `Marcá en el mapa dónde está ${nombres.get(sinUbicar.branchId)}: sin eso no se puede saber cuál queda más cerca del cliente.`;
  const sinNada = prendidas.find((s) => !s.pickupEnabled && !s.deliveryEnabled);
  if (sinNada)
    return `${nombres.get(sinNada.branchId)} tiene que hacer retiro, envíos o las dos cosas.`;
  return null;
}

/**
 * Configuración → Sucursales del catálogo (SISTEMA-173): una sucursal para
 * todo (como siempre) o varias, cada una con su ubicación, retiro, envío y
 * radio. La ubicación se guarda en la sucursal (sirve para otras cosas).
 */
@Injectable()
export class CatalogoSucursalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gestion: CatalogoOnlineService,
    private readonly direcciones: BuscadorDeDirecciones,
  ) {}

  async leer(actorId: string, organizationId: string) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    const [ajustes, sucursales, filas] = await Promise.all([
      this.prisma.catalogSettings.findUnique({
        where: { organizationId },
        select: { branchMode: true, branchId: true },
      }),
      this.prisma.branch.findMany({
        where: { organizationId, active: true, deletedAt: null },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          province: true,
          phone: true,
          latitude: true,
          longitude: true,
        },
      }),
      this.prisma.catalogBranch.findMany({ where: { organizationId } }),
    ]);
    const porSucursal = new Map(filas.map((f) => [f.branchId, f]));
    return {
      modo: ajustes?.branchMode === "VARIAS" ? "VARIAS" : "UNICA",
      principalId: ajustes?.branchId ?? null,
      sucursales: sucursales.map((b) => {
        const fila = porSucursal.get(b.id);
        return {
          branchId: b.id,
          nombre: b.name,
          direccion: b.address,
          ciudad: b.city,
          provincia: b.province,
          telefono: b.phone,
          latitud: b.latitude === null ? null : Number(b.latitude),
          longitud: b.longitude === null ? null : Number(b.longitude),
          // Sin fila todavía: sólo la principal está en el catálogo.
          enabled: fila?.enabled ?? b.id === ajustes?.branchId,
          pickupEnabled: fila?.pickupEnabled ?? true,
          deliveryEnabled: fila?.deliveryEnabled ?? false,
          deliveryRadiusKm:
            fila?.deliveryRadiusKm == null
              ? null
              : Number(fila.deliveryRadiusKm),
        };
      }),
    };
  }

  async guardar(
    actorId: string,
    organizationId: string,
    datos: SucursalesNuevas,
  ) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    await this.prisma.$transaction(async (tx) => {
      // Un cambio a la vez: la fila de la configuración queda bloqueada.
      const ajustes = await tx.$queryRaw<{ branchMode: string }[]>`
        SELECT "branchMode" FROM "CatalogSettings"
        WHERE "organizationId" = ${organizationId}::uuid FOR UPDATE`;
      if (!ajustes.length)
        throw new BadRequestException(
          "Guardá primero la configuración del catálogo.",
        );
      const sucursales = await tx.branch.findMany({
        where: { organizationId, active: true, deletedAt: null },
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          province: true,
          phone: true,
          latitude: true,
          longitude: true,
        },
      });
      const problema = problemaDeSucursales(
        datos,
        new Map(sucursales.map((s) => [s.id, s.name])),
      );
      if (problema) throw new BadRequestException(problema);
      const antes = await tx.catalogBranch.findMany({
        where: { organizationId },
        orderBy: { branchId: "asc" },
      });
      for (const s of datos.sucursales) {
        const fila = {
          enabled: s.enabled,
          pickupEnabled: s.pickupEnabled,
          deliveryEnabled: s.deliveryEnabled,
          deliveryRadiusKm:
            s.deliveryRadiusKm === null
              ? null
              : new Prisma.Decimal(s.deliveryRadiusKm.toFixed(1)),
        };
        await tx.catalogBranch.upsert({
          where: {
            branchId_organizationId: { branchId: s.branchId, organizationId },
          },
          create: { branchId: s.branchId, organizationId, ...fila },
          update: fila,
        });
        const actual = sucursales.find((b) => b.id === s.branchId)!;
        const latitud =
          s.latitud === null ? null : Number(s.latitud.toFixed(6));
        const longitud =
          s.longitud === null ? null : Number(s.longitud.toFixed(6));
        // Los datos de la sucursal (nombre, dirección, teléfono) también se
        // editan acá: son los que se ven en el catálogo, Organización y el
        // ticket. Sólo lo que cambió.
        const cambios = s.datos ? datosQueCambian(actual, s.datos) : {};
        if (
          Object.keys(cambios).length ||
          (actual.latitude === null ? null : Number(actual.latitude)) !==
            latitud ||
          (actual.longitude === null ? null : Number(actual.longitude)) !==
            longitud
        )
          await tx.branch.update({
            where: { id: s.branchId },
            data: { latitude: latitud, longitude: longitud, ...cambios },
          });
      }
      await tx.catalogSettings.update({
        where: { organizationId },
        data: { branchMode: datos.modo },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogSettings",
          entityId: organizationId,
          action: "CATALOG_BRANCHES_UPDATED",
          before: {
            modo: ajustes[0]!.branchMode,
            sucursales: antes.map((f) => ({
              branchId: f.branchId,
              enabled: f.enabled,
              pickupEnabled: f.pickupEnabled,
              deliveryEnabled: f.deliveryEnabled,
              deliveryRadiusKm: f.deliveryRadiusKm?.toString() ?? null,
            })),
          },
          after: {
            modo: datos.modo,
            sucursales: datos.sucursales,
          } as unknown as Prisma.InputJsonValue,
        },
      });
    });
    return this.leer(actorId, organizationId);
  }

  /** La dirección del punto que se tocó en el mapa (se completa sola). */
  async direccionDelPunto(
    actorId: string,
    organizationId: string,
    punto: { latitud: number; longitud: number },
  ) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    return { direccion: await this.direcciones.inversa(punto) };
  }

  /** Buscar la dirección de una sucursal para ubicarla en el mapa. */
  async buscarDireccion(
    actorId: string,
    organizationId: string,
    texto: string,
  ) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    const sucursales = await this.prisma.branch.findMany({
      where: { organizationId, active: true, deletedAt: null },
      select: { city: true, province: true, latitude: true, longitude: true },
    });
    const encontradas = await this.direcciones.buscar(
      texto,
      zonaDeLasSucursales(
        sucursales.map((s) => ({ ciudad: s.city, provincia: s.province })),
      ),
    );
    return {
      direcciones: direccionesCercanas(
        encontradas,
        sucursales.map((s) => ({
          latitud: s.latitude === null ? null : Number(s.latitude),
          longitud: s.longitude === null ? null : Number(s.longitude),
        })),
      ),
    };
  }
}
