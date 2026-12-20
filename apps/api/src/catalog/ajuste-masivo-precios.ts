import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";

// Ajuste masivo de precios hecho por la base (SISTEMA-175). La pantalla manda
// "+5 % a estos productos" (los de la lista, los filtrados o unos elegidos) y
// PostgreSQL cambia todos los precios con una sola instrucción, siempre dentro
// de la farmacia (organizationId). Antes el navegador mandaba un renglón por
// producto: con 60.000 productos tardaba minutos; la meta es 500.000 o más.

/** Tope de productos elegidos a mano o sacados de un filtro. */
export const TOPE_ELEGIDOS = 5000;
/** Precio máximo permitido (igual que el resto de la gestión). */
export const PRECIO_MAXIMO = 999999999999n;
/** Ejemplos que devuelve la vista previa. */
export const EJEMPLOS_DE_VISTA_PREVIA = 50;

export class AlcanceAjusteDto {
  /** Busca en el nombre y los códigos de barras, como la pantalla. */
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() laboratoryId?: string;
  @IsOptional() @IsIn(["CON_PVP", "SIN_PVP"]) tipoPrecio?:
    "CON_PVP" | "SIN_PVP";
  /** Sólo estos productos (dentro del filtro). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TOPE_ELEGIDOS)
  @IsUUID(undefined, { each: true })
  soloIds?: string[];
  /** Todos los del filtro menos estos. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TOPE_ELEGIDOS)
  @IsUUID(undefined, { each: true })
  excluirIds?: string[];
}

export class AjusteMasivoDto extends AlcanceAjusteDto {
  @IsIn(["PERCENT", "FIXED"]) mode!: "PERCENT" | "FIXED";
  // Porcentaje en centésimos (8 % = 800); monto fijo en centavos.
  @IsInt() @Min(-999999999999) @Max(999999999999) value!: number;
}

export class AplicarAjusteDto extends AjusteMasivoDto {
  @IsUUID() requestId!: string;
  /** Cuántos precios mostró la vista previa: si cambió, se vuelve a revisar. */
  @IsInt() @Min(1) esperados!: number;
  /** Última modificación de la lista que vio la vista previa. */
  @IsDateString() listaActualizada!: string;
}

/** Valida el ajuste antes de llegar a la base. */
export function problemaDelAjuste(
  mode: "PERCENT" | "FIXED",
  value: number,
): string | null {
  if (!Number.isSafeInteger(value) || Math.abs(value) > 999999999999)
    return "Ajuste inválido.";
  if (mode === "PERCENT" && value < -10000)
    return "La reducción no puede superar el 100%.";
  if (value === 0) return "Ingresá un ajuste distinto de cero.";
  return null;
}

/**
 * El precio nuevo en SQL, con el mismo redondeo que `increasedPrice`
 * (`price-list-updates.ts`): en numeric para no desbordar con valores grandes
 * y `div`, que corta hacia cero como la división de BigInt.
 */
function precioNuevoSql(mode: "PERCENT" | "FIXED", value: number) {
  return mode === "PERCENT"
    ? Prisma.sql`div(pp."amountMinor"::numeric * (10000 + ${value}::numeric) + 5000, 10000)`
    : Prisma.sql`(pp."amountMinor"::numeric + ${value}::numeric)`;
}

/** Condiciones del alcance (siempre con la farmacia y la lista). */
export function condicionesDelAlcance(
  organizationId: string,
  priceListId: string,
  alcance: AlcanceAjusteDto,
) {
  const partes: Prisma.Sql[] = [
    Prisma.sql`pp."priceListId" = ${priceListId}::uuid`,
    Prisma.sql`p."organizationId" = ${organizationId}::uuid`,
    Prisma.sql`p.active`,
  ];
  const texto = alcance.q?.trim().toLocaleLowerCase("es-AR");
  if (texto)
    // Como la pantalla: el nombre o un código contienen el texto tal cual
    // (strpos, sin comodines de LIKE). Los códigos en una sola pasada por la
    // farmacia, no uno por producto: con 60.000 tardaba 2 segundos.
    partes.push(Prisma.sql`(strpos(lower(p.name), ${texto}) > 0 OR p.id IN (
      SELECT b."productId" FROM "ProductBarcode" b
      WHERE b."organizationId" = ${organizationId}::uuid
        AND strpos(lower(b.code), ${texto}) > 0))`);
  if (alcance.categoryId)
    partes.push(Prisma.sql`p."categoryId" = ${alcance.categoryId}::uuid`);
  if (alcance.laboratoryId)
    partes.push(Prisma.sql`p."laboratoryId" = ${alcance.laboratoryId}::uuid`);
  const conPvp = Prisma.sql`(coalesce(p."externalReferenceSource", '') <> '' AND coalesce(p."externalReferenceName", '') <> '')`;
  if (alcance.tipoPrecio === "CON_PVP") partes.push(conPvp);
  if (alcance.tipoPrecio === "SIN_PVP") partes.push(Prisma.sql`NOT ${conPvp}`);
  if (alcance.soloIds?.length)
    partes.push(Prisma.sql`p.id = ANY(${alcance.soloIds}::uuid[])`);
  if (alcance.excluirIds?.length)
    partes.push(Prisma.sql`NOT (p.id = ANY(${alcance.excluirIds}::uuid[]))`);
  return Prisma.join(partes, " AND ");
}

/** Huella del pedido, para reconocer un reintento con el mismo requestId. */
export function huellaDelAjuste(input: AplicarAjusteDto) {
  const { requestId: _r, ...resto } = input;
  void _r;
  const ordenado = Object.fromEntries(
    Object.entries(resto)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  return createHash("sha256").update(JSON.stringify(ordenado)).digest("hex");
}

type Resumen = {
  cantidad: number;
  cambian: number;
  pasanAMano: number;
  fueraDeRango: number;
};

@Injectable()
export class AjusteMasivoPrecios {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  private async lista(organizationId: string, id: string) {
    const lista = await this.prisma.priceList.findFirst({
      where: { id, organizationId, active: true },
      select: { id: true, name: true, updatedAt: true },
    });
    if (!lista) throw new NotFoundException("Lista no disponible.");
    return lista;
  }

  private validar(input: AjusteMasivoDto) {
    const problema = problemaDelAjuste(input.mode, input.value);
    if (problema) throw new BadRequestException(problema);
  }

  private async resumen(
    cliente: Prisma.TransactionClient | PrismaService,
    organizationId: string,
    priceListId: string,
    general: boolean,
    input: AjusteMasivoDto,
  ): Promise<Resumen> {
    const nuevo = precioNuevoSql(input.mode, input.value);
    const donde = condicionesDelAlcance(organizationId, priceListId, input);
    const aMano = general
      ? Prisma.sql`count(*) FILTER (WHERE x.nuevo <> x.antes AND NOT x."priceManual"
          AND ((coalesce(x."externalReferenceSource", '') <> '' AND coalesce(x."externalReferenceName", '') <> '')
            OR x."priceDivisor" IS NOT NULL))`
      : Prisma.sql`0`;
    const [fila] = await cliente.$queryRaw<
      {
        cantidad: bigint;
        cambian: bigint;
        pasan_a_mano: bigint;
        fuera: bigint;
      }[]
    >`
      SELECT count(*) AS cantidad,
        count(*) FILTER (WHERE x.nuevo <> x.antes) AS cambian,
        ${aMano} AS pasan_a_mano,
        count(*) FILTER (WHERE x.nuevo < 0 OR x.nuevo > ${PRECIO_MAXIMO.toString()}::numeric) AS fuera
      FROM (
        SELECT pp."amountMinor"::numeric AS antes, ${nuevo} AS nuevo,
          p."priceManual", p."priceDivisor",
          p."externalReferenceSource", p."externalReferenceName"
        FROM "ProductPrice" pp
        JOIN "Product" p ON p.id = pp."productId"
        WHERE ${donde}
      ) x`;
    return {
      cantidad: Number(fila?.cantidad ?? 0),
      cambian: Number(fila?.cambian ?? 0),
      pasanAMano: Number(fila?.pasan_a_mano ?? 0),
      fueraDeRango: Number(fila?.fuera ?? 0),
    };
  }

  private problemaDeRango(resumen: Resumen, mode: "PERCENT" | "FIXED") {
    if (!resumen.fueraDeRango) return null;
    return mode === "FIXED" && resumen.fueraDeRango
      ? `El ajuste dejaría ${resumen.fueraDeRango.toLocaleString("es-AR")} precios negativos o por encima del máximo. Reducí el monto.`
      : `El ajuste dejaría ${resumen.fueraDeRango.toLocaleString("es-AR")} precios por encima del máximo permitido.`;
  }

  /** Cuántos precios cambian y unos ejemplos, sin tocar nada. */
  async vistaPrevia(
    actorId: string,
    organizationId: string,
    id: string,
    input: AjusteMasivoDto,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    this.validar(input);
    // El ajuste masivo también vale en el Precio general (SISTEMA-161).
    const lista = await this.lista(organizationId, id);
    const general = lista.name === "Precio general";
    const nuevo = precioNuevoSql(input.mode, input.value);
    const donde = condicionesDelAlcance(organizationId, id, input);
    const [resumen, ejemplos] = await Promise.all([
      this.resumen(this.prisma, organizationId, id, general, input),
      this.prisma.$queryRaw<
        { productId: string; name: string; antes: bigint; nuevo: string }[]
      >`
        SELECT p.id AS "productId", p.name, pp."amountMinor" AS antes, (${nuevo})::text AS nuevo
        FROM "ProductPrice" pp
        JOIN "Product" p ON p.id = pp."productId"
        WHERE ${donde}
        ORDER BY p.name, p.id
        LIMIT ${EJEMPLOS_DE_VISTA_PREVIA}`,
    ]);
    return {
      ...resumen,
      problema: this.problemaDeRango(resumen, input.mode),
      listaActualizada: lista.updatedAt.toISOString(),
      ejemplos: ejemplos.map((e) => ({
        productId: e.productId,
        name: e.name,
        expectedMinor: e.antes.toString(),
        amountMinor: e.nuevo,
      })),
    };
  }

  /** Cambia todos los precios del alcance con una sola instrucción. */
  async aplicar(
    actorId: string,
    organizationId: string,
    id: string,
    input: AplicarAjusteDto,
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_PRICE",
    );
    this.validar(input);
    const huella = huellaDelAjuste(input);
    return this.prisma.$transaction(
      async (tx) => {
        // Uno a la vez por lista y farmacia; otras farmacias no esperan.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${organizationId + ":price-list:" + id}, 0))`;
        const lista = await tx.priceList.findFirst({
          where: { id, organizationId, active: true },
          select: { id: true, name: true, updatedAt: true },
        });
        if (!lista) throw new NotFoundException("Lista no disponible.");
        const anterior = await tx.auditLog.findFirst({
          where: {
            organizationId,
            entityType: "PRICE_LIST",
            entityId: id,
            action: "PRICE_LIST_BULK_ADJUSTED",
            after: { path: ["requestId"], equals: input.requestId },
          },
          select: { after: true },
        });
        if (anterior) {
          const datos = anterior.after as {
            huella?: string;
            actorId?: string;
            cambiados?: number;
          };
          if (datos.huella !== huella || datos.actorId !== actorId)
            throw new ConflictException(
              "El identificador de guardado ya fue utilizado.",
            );
          return { ok: true, repetido: true, cambiados: datos.cambiados ?? 0 };
        }
        if (
          lista.updatedAt.getTime() !==
          new Date(input.listaActualizada).getTime()
        )
          throw new ConflictException(
            "La lista cambió desde la vista previa. Revisá el ajuste otra vez.",
          );
        const general = lista.name === "Precio general";
        const resumen = await this.resumen(
          tx,
          organizationId,
          id,
          general,
          input,
        );
        const problema = this.problemaDeRango(resumen, input.mode);
        if (problema) throw new BadRequestException(problema);
        if (resumen.cantidad !== input.esperados)
          throw new ConflictException(
            "Los productos cambiaron desde la vista previa. Revisá el ajuste otra vez.",
          );
        const nuevo = precioNuevoSql(input.mode, input.value);
        const donde = condicionesDelAlcance(organizationId, id, input);
        // Una tabla temporal con lo que cambia: sirve para el precio, para
        // dejar a mano lo vinculado y para la auditoría del Precio general.
        await tx.$executeRaw`DROP TABLE IF EXISTS ajuste_masivo`;
        await tx.$executeRaw`
          CREATE TEMP TABLE ajuste_masivo ON COMMIT DROP AS
          SELECT p.id AS "productId", pp."amountMinor" AS antes, (${nuevo})::bigint AS nuevo,
            (NOT p."priceManual" AND ((coalesce(p."externalReferenceSource", '') <> '' AND coalesce(p."externalReferenceName", '') <> '')
              OR p."priceDivisor" IS NOT NULL)) AS a_mano
          FROM "ProductPrice" pp
          JOIN "Product" p ON p.id = pp."productId"
          WHERE ${donde} AND (${nuevo}) <> pp."amountMinor"::numeric`;
        const cambiados = await tx.$executeRaw`
          UPDATE "ProductPrice" pp
          SET "amountMinor" = a.nuevo, "updatedAt" = now()
          FROM ajuste_masivo a
          WHERE pp."priceListId" = ${id}::uuid AND pp."productId" = a."productId"`;
        let pasaronAMano = 0;
        if (general && cambiados) {
          // Como al cambiarlo en el editor (SISTEMA-161): si el precio salía
          // del PVP o de la caja, queda a mano.
          pasaronAMano = await tx.$executeRaw`
            UPDATE "Product" p SET "priceManual" = true, "updatedAt" = now()
            FROM ajuste_masivo a
            WHERE a.a_mano AND p.id = a."productId" AND p."organizationId" = ${organizationId}::uuid`;
          // Un registro por producto, como el editor: así una edición sin
          // conexión posterior no pisa el precio nuevo (camposPisados).
          await tx.$executeRaw`
            INSERT INTO "AuditLog" (id, "organizationId", "actorId", "entityType", "entityId", action, before, after, "createdAt")
            SELECT gen_random_uuid(), ${organizationId}::uuid, ${actorId}::uuid, 'PRODUCT', a."productId", 'PRODUCT_UPDATED',
              CASE WHEN a.a_mano
                THEN jsonb_build_object('priceMinor', a.antes::text, 'priceManual', false)
                ELSE jsonb_build_object('priceMinor', a.antes::text) END,
              CASE WHEN a.a_mano
                THEN jsonb_build_object('priceMinor', a.nuevo::text, 'priceManual', true, 'origen', 'LISTA_PRECIO_GENERAL')
                ELSE jsonb_build_object('priceMinor', a.nuevo::text, 'origen', 'LISTA_PRECIO_GENERAL') END,
              now()
            FROM ajuste_masivo a`;
        }
        await tx.priceList.update({
          where: { id },
          data: { updatedAt: new Date() },
        });
        const {
          requestId,
          esperados: _e,
          listaActualizada: _l,
          ...alcance
        } = input;
        void _e;
        void _l;
        await tx.auditLog.create({
          data: {
            actorId,
            organizationId,
            entityType: "PRICE_LIST",
            entityId: id,
            action: "PRICE_LIST_BULK_ADJUSTED",
            after: {
              requestId,
              actorId,
              huella,
              ...alcance,
              cantidad: resumen.cantidad,
              cambiados,
              pasaronAMano,
            } as Prisma.InputJsonObject,
          },
        });
        return { ok: true, repetido: false, cambiados, pasaronAMano };
      },
      // Con cientos de miles de precios, una sola instrucción grande.
      { timeout: 120000, maxWait: 10000 },
    );
  }
}
