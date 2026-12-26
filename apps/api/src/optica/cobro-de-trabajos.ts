import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import type { CobroParaVentas, OpticaEnLaVenta } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";

import {
  juntarRenglones,
  renglonesDeCobro,
  renglonesDelTrabajo,
  totalDeRenglones,
  type RenglonDeVenta,
} from "./reglas";

type Cliente = Pick<Prisma.TransactionClient, "opticaTrabajo">;

type Lugar = { organizationId: string; branchId: string };

/**
 * Lo que hay que cobrar por esos trabajos (SISTEMA-206). Sirve para armar el
 * carrito y para revisar la venta: los dos hacen la misma cuenta.
 */
export async function armarCobro(
  db: Cliente,
  { organizationId, branchId }: Lugar,
  { parte, trabajoIds }: OpticaEnLaVenta,
): Promise<CobroParaVentas> {
  const deLaObraSocial = parte === "OBRA_SOCIAL";
  if (!deLaObraSocial && trabajoIds.length !== 1)
    throw new BadRequestException("Cobrale al cliente un trabajo por vez.");
  const trabajos = await db.opticaTrabajo.findMany({
    where: { id: { in: trabajoIds }, organizationId, branchId },
    include: {
      customer: { select: { id: true, name: true } },
      obraSocial: { select: { id: true, name: true } },
      renglones: { orderBy: { orden: "asc" } },
    },
    orderBy: { numero: "asc" },
  });
  if (trabajos.length !== trabajoIds.length)
    throw new NotFoundException("Ese trabajo no está en esta sucursal.");
  for (const t of trabajos) {
    if (t.estado === "ANULADO")
      throw new ConflictException(`El trabajo N° ${t.numero} está anulado.`);
    if (deLaObraSocial ? t.coberturaSaleId : t.saleId)
      throw new ConflictException(`El trabajo N° ${t.numero} ya se cobró.`);
    if (deLaObraSocial && (!t.obraSocial || !t.coberturaMinor))
      throw new BadRequestException(
        `El trabajo N° ${t.numero} no tiene nada a cargo de una obra social.`,
      );
  }
  const aQuien = deLaObraSocial
    ? trabajos[0]!.obraSocial!
    : trabajos[0]!.customer;
  if (deLaObraSocial && trabajos.some((t) => t.obraSocialId !== aQuien.id))
    throw new BadRequestException(
      "Elegí trabajos de una sola obra social por vez.",
    );
  const renglones = juntarRenglones(
    trabajos.flatMap((t) =>
      renglonesDeCobro({ ...t, cliente: t.customer.name }, parte),
    ),
  );
  if (!renglones)
    throw new BadRequestException(
      "Hay un mismo producto con precios distintos: cobrá esos trabajos por separado.",
    );
  if (!renglones.length)
    throw new BadRequestException(
      trabajos[0]!.coberturaMinor
        ? "La obra social cubre todo: al cliente no hay nada que cobrarle."
        : "Este trabajo no tiene precio: no hay nada que cobrar.",
    );
  return {
    parte,
    clienteId: aQuien.id,
    clienteNombre: aQuien.name,
    trabajos: trabajos.map(({ id, numero }) => ({ id, numero })),
    renglones,
    totalMinor: totalDeRenglones(renglones).toString(),
  };
}

/** De una venta que cobra trabajos: qué renglones son y cuánto suman. */
export async function cobroDeLaVenta(
  db: Cliente,
  lugar: Lugar,
  optica: OpticaEnLaVenta,
  venta: { customerId?: string; items: readonly RenglonDeVenta[] },
) {
  const cobro = await armarCobro(db, lugar, optica);
  if (venta.customerId !== cobro.clienteId)
    throw new BadRequestException(
      `Este trabajo se le cobra a ${cobro.clienteNombre}. Elegilo como cliente de la venta.`,
    );
  const suyos = renglonesDelTrabajo(venta.items, cobro.renglones);
  if (!suyos)
    throw new ConflictException(
      "La venta no coincide con lo que se cargó en el trabajo. Vaciala y volvé a cobrarlo desde Trabajos.",
    );
  return { ...cobro, suyos, pactadoMinor: BigInt(cobro.totalMinor) };
}

/**
 * Dentro de la venta: bloquea los trabajos, revisa que sean ésos y los deja
 * enlazados. Dos cajas a la vez no cobran el mismo.
 */
export async function bloquearTrabajos(
  tx: Prisma.TransactionClient,
  { organizationId }: Lugar,
  { trabajoIds }: OpticaEnLaVenta,
) {
  for (const id of [...trabajoIds].sort())
    await tx.$queryRaw`SELECT id FROM "OpticaTrabajo" WHERE id=${id}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
}

export const enlazarTrabajos = (
  tx: Prisma.TransactionClient,
  { organizationId }: Lugar,
  { parte, trabajoIds }: OpticaEnLaVenta,
  saleId: string,
) =>
  tx.opticaTrabajo.updateMany({
    where: { id: { in: trabajoIds }, organizationId },
    data: parte === "CLIENTE" ? { saleId } : { coberturaSaleId: saleId },
  });

/** Se anuló la venta: el trabajo vuelve a quedar sin cobrar. */
export async function soltarTrabajos(
  tx: Prisma.TransactionClient,
  organizationId: string,
  saleId: string,
) {
  await tx.opticaTrabajo.updateMany({
    where: { organizationId, saleId },
    data: { saleId: null },
  });
  await tx.opticaTrabajo.updateMany({
    where: { organizationId, coberturaSaleId: saleId },
    data: { coberturaSaleId: null },
  });
}
