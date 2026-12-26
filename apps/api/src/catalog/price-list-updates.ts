import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from "class-validator";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import { puedeLlevarAumento, SIN_AUMENTO } from "./aumento-sobre-pvp";
import { precioQueQuedaAMano } from "./precio-general-a-mano";

export class PriceChangeDto {
  @IsUUID() productId!: string;
  @IsOptional() @Matches(/^\d{1,12}$/) expectedMinor!: string | null;
  @IsOptional() @Matches(/^\d{1,12}$/) amountMinor!: string | null;
}
export class PriceChangesDto {
  @IsUUID() requestId!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => PriceChangeDto)
  changes!: PriceChangeDto[];
}
export class PricePreviewDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @IsUUID(undefined, { each: true })
  productIds!: string[];
  @IsIn(["PERCENT", "FIXED"]) mode!: "PERCENT" | "FIXED";
  // Percent uses basis points (8% = 800); fixed uses cents.
  @IsInt() @Min(-999999999999) @Max(999999999999) value!: number;
}
export function increasedPrice(
  amount: bigint,
  mode: "PERCENT" | "FIXED",
  value: number,
) {
  if (!Number.isSafeInteger(value) || Math.abs(value) > 999999999999)
    throw new BadRequestException("Ajuste inválido.");
  if (mode === "PERCENT" && value < -10000)
    throw new BadRequestException("La reducción no puede superar el 100%.");
  const result =
    mode === "PERCENT"
      ? (amount * (10000n + BigInt(value)) + 5000n) / 10000n
      : amount + BigInt(value);
  if (result > 999999999999n)
    throw new BadRequestException("El precio supera el máximo permitido.");
  if (result < 0n)
    throw new BadRequestException(
      "El ajuste dejaría un precio negativo. Reducí el monto de la baja.",
    );
  return result;
}

@Injectable()
export class PriceListUpdates {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}
  async effective(
    actorId: string,
    organizationId: string,
    customerId?: string,
    priceListId?: string,
    /** Sólo estos productos (SISTEMA-177): una página de Productos o de Ventas. */
    productIds?: readonly string[],
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_READ",
    );
    const customer = customerId
      ? await this.prisma.customer.findFirst({
          where: { id: customerId, organizationId, active: true },
        })
      : null;
    if (customerId && !customer)
      throw new NotFoundException("Cliente no disponible.");
    const general = await this.prisma.priceList.findFirst({
      where: { organizationId, name: "Precio general", active: true },
    });
    const requestedList = priceListId || customer?.priceListId;
    const custom = requestedList
      ? await this.prisma.priceList.findFirst({
          where: { id: requestedList, organizationId, active: true },
        })
      : null;
    if (priceListId && !custom)
      throw new NotFoundException("Lista no disponible.");
    const fallback = custom?.fallbackPriceListId
      ? await this.prisma.priceList.findFirst({
          where: {
            id: custom.fallbackPriceListId,
            organizationId,
            active: true,
          },
        })
      : null;
    const lists = [custom?.id, fallback?.id, general?.id].filter(
      (id): id is string => Boolean(id),
    );
    // Catálogo grande (SISTEMA-74): productos y precios en consultas separadas,
    // sin una lista de ids por producto que PostgreSQL rechaza con miles.
    const [products, prices] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          organizationId,
          active: true,
          ...(productIds ? { id: { in: [...productIds] } } : {}),
        },
        select: { id: true },
      }),
      this.prisma.productPrice.findMany({
        where: {
          priceListId: { in: lists },
          ...(productIds ? { productId: { in: [...productIds] } } : {}),
        },
        select: { productId: true, priceListId: true, amountMinor: true },
      }),
    ]);
    const porLista = (id?: string) =>
      new Map(
        prices
          .filter((p) => id && p.priceListId === id)
          .map((p) => [p.productId, p]),
      );
    const deLista = porLista(custom?.id),
      deRespaldo = porLista(fallback?.id),
      generales = porLista(general?.id);
    return {
      listName: custom?.name ?? "Precio general",
      prices: products.map((product) => {
        const selected =
          deLista.get(product.id) ??
          deRespaldo.get(product.id) ??
          generales.get(product.id);
        return {
          productId: product.id,
          amountMinor: selected?.amountMinor.toString() ?? null,
          source:
            custom && selected?.priceListId === custom.id
              ? custom.name
              : fallback && selected?.priceListId === fallback.id
                ? fallback.name
                : "Precio general",
        };
      }),
    };
  }
  async single(
    actorId: string,
    organizationId: string,
    id: string,
    productId: string,
    amount: number,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    await this.editable(organizationId, id);
    const current = await this.prisma.productPrice.findUnique({
      where: { productId_priceListId: { productId, priceListId: id } },
    });
    return this.save(actorId, organizationId, id, {
      requestId: randomUUID(),
      changes: [
        {
          productId,
          expectedMinor: current?.amountMinor.toString() ?? null,
          amountMinor: String(amount),
        },
      ],
    });
  }
  private async editable(
    organizationId: string,
    id: string,
    permitirGeneral = false,
  ) {
    const list = await this.prisma.priceList.findFirst({
      where: { id, organizationId, active: true },
    });
    if (!list) throw new NotFoundException("Lista no disponible.");
    if (list.name === "Precio general" && !permitirGeneral)
      throw new BadRequestException(
        "Precio general es de solo lectura. Creá una lista personalizada.",
      );
    return list;
  }
  async preview(
    actorId: string,
    organizationId: string,
    id: string,
    input: PricePreviewDto,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    // El ajuste masivo también vale en el Precio general (SISTEMA-161).
    await this.editable(organizationId, id, true);
    const prices = await this.prisma.productPrice.findMany({
      where: {
        priceListId: id,
        productId: { in: input.productIds },
        product: { organizationId, active: true },
      },
      include: { product: { select: { name: true } } },
    });
    if (prices.length !== new Set(input.productIds).size)
      throw new BadRequestException(
        "La selección incluye productos que no están activos en esta lista. Actualizá la selección.",
      );
    return prices.map((price) => ({
      productId: price.productId,
      name: price.product.name,
      expectedMinor: price.amountMinor.toString(),
      amountMinor: increasedPrice(
        price.amountMinor,
        input.mode,
        input.value,
      ).toString(),
    }));
  }
  async save(
    actorId: string,
    organizationId: string,
    id: string,
    input: PriceChangesDto,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    if (
      new Set(input.changes.map((c) => c.productId)).size !==
      input.changes.length
    )
      throw new BadRequestException("Hay productos repetidos.");
    for (const change of input.changes) {
      if (
        ![change.expectedMinor, change.amountMinor].every(
          (value) =>
            value === null ||
            (typeof value === "string" && /^\d{1,12}$/.test(value)),
        )
      )
        throw new BadRequestException("Precio inválido.");
    }
    const digest = createHash("sha256")
      .update(JSON.stringify(input.changes))
      .digest("hex");
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId + ":price-list:" + id}, 0))`;
        const list = await tx.priceList.findFirst({
          where: { id, organizationId, active: true },
        });
        if (!list) throw new NotFoundException("Lista no disponible.");
        const general = list.name === "Precio general";
        // En el Precio general no se quitan productos: todos lo usan.
        if (general && input.changes.some((c) => c.amountMinor === null))
          throw new BadRequestException(
            "Del Precio general no se quitan productos: cambiá el precio.",
          );
        const prior = await tx.auditLog.findFirst({
          where: {
            organizationId,
            entityId: id,
            action: "PRICE_LIST_UPDATED",
            after: { path: ["requestId"], equals: input.requestId },
          },
        });
        if (prior) {
          const data = prior.after as { digest?: string; actorId?: string };
          if (data.digest !== digest || data.actorId !== actorId)
            throw new ConflictException(
              "El identificador de guardado ya fue utilizado.",
            );
          return { ok: true, repeated: true };
        }
        const ids = input.changes.map((c) => c.productId);
        const products = await tx.product.count({
          where: { id: { in: ids }, organizationId, active: true },
        });
        if (products !== ids.length)
          throw new BadRequestException(
            "Hay productos inactivos o ajenos a la organización.",
          );
        const current = await tx.productPrice.findMany({
          where: { priceListId: id, productId: { in: ids } },
        });
        for (const change of input.changes) {
          const before =
            current
              .find((p) => p.productId === change.productId)
              ?.amountMinor.toString() ?? null;
          if (before !== change.expectedMinor)
            throw new ConflictException(
              "Los precios cambiaron desde que abriste la lista. Recargá antes de guardar.",
            );
          if (change.amountMinor === null) {
            await tx.productPrice.deleteMany({
              where: { priceListId: id, productId: change.productId },
            });
          } else {
            await tx.productPrice.upsert({
              where: {
                productId_priceListId: {
                  productId: change.productId,
                  priceListId: id,
                },
              },
              create: {
                productId: change.productId,
                priceListId: id,
                amountMinor: BigInt(change.amountMinor),
              },
              update: { amountMinor: BigInt(change.amountMinor) },
            });
            if (general && before !== change.amountMinor)
              await precioGeneralCambiado(tx, {
                actorId,
                organizationId,
                productId: change.productId,
                antes: before,
                despues: change.amountMinor,
              });
          }
        }
        await tx.priceList.update({
          where: { id },
          data: { updatedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "PRICE_LIST",
            entityId: id,
            action: "PRICE_LIST_UPDATED",
            after: {
              requestId: input.requestId,
              actorId,
              digest,
              changes: input.changes.map((c) => ({ ...c })),
            },
          },
        });
        return { ok: true, repeated: false };
      },
      { timeout: 60000 },
    );
  }
}

/**
 * Un precio cambiado en el Precio general desde Listas de precios
 * (SISTEMA-161), como en el editor del producto: si el precio se calculaba
 * solo (PVP o fraccionado), queda a mano y deja de actualizarse. Se audita
 * como edición del producto, así una edición sin conexión posterior no lo pisa.
 */
async function precioGeneralCambiado(
  tx: Prisma.TransactionClient,
  datos: {
    actorId: string;
    organizationId: string;
    productId: string;
    antes: string | null;
    despues: string;
  },
) {
  const producto = await tx.product.findUniqueOrThrow({
    where: { id: datos.productId },
    select: {
      externalReferenceSource: true,
      externalReferenceName: true,
      priceManual: true,
      priceDivisor: true,
      saleUnit: true,
      externalReferencePriceMinor: true,
      aumentoPrecioMinor: true,
      aumentoPvpMinor: true,
    },
  });
  const pvp = producto.externalReferencePriceMinor;
  const precio = BigInt(datos.despues);
  // Con PVP lo sigue en la misma proporción (SISTEMA-205); lo fraccionado o sin
  // actualización queda a mano.
  const sigue = puedeLlevarAumento(producto, precio);
  const aumento = sigue
    ? producto.saleUnit === "BOX" && precio === pvp
      ? SIN_AUMENTO
      : { aumentoPrecioMinor: precio, aumentoPvpMinor: pvp }
    : null;
  const aMano = !sigue && precioQueQuedaAMano(producto);
  if (aMano)
    await tx.product.update({
      where: { id: datos.productId },
      data: { priceManual: true, ...SIN_AUMENTO },
    });
  else if (aumento)
    await tx.product.update({
      where: { id: datos.productId },
      data: aumento,
    });
  await tx.auditLog.create({
    data: {
      actorId: datos.actorId,
      organizationId: datos.organizationId,
      entityType: "PRODUCT",
      entityId: datos.productId,
      action: "PRODUCT_UPDATED",
      before: {
        priceMinor: datos.antes,
        ...(aMano ? { priceManual: false } : {}),
        ...(aumento
          ? {
              aumentoPrecioMinor:
                producto.aumentoPrecioMinor?.toString() ?? null,
              aumentoPvpMinor: producto.aumentoPvpMinor?.toString() ?? null,
            }
          : {}),
      },
      after: {
        priceMinor: datos.despues,
        ...(aMano ? { priceManual: true } : {}),
        ...(aumento
          ? {
              aumentoPrecioMinor:
                aumento.aumentoPrecioMinor?.toString() ?? null,
              aumentoPvpMinor: aumento.aumentoPvpMinor?.toString() ?? null,
            }
          : {}),
        origen: "LISTA_PRECIO_GENERAL",
      },
    },
  });
}
