import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import type {
  ComoSeReconocio,
  EleccionAlRecibir,
  ProductoDeDestino,
  ProductoPorRecibir,
  PvpAlEntrar,
} from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import {
  condicionesDeTexto,
  normalizarBusqueda,
  palabrasDeBusqueda,
} from "../catalog/busqueda-productos";
import type { CatalogService } from "../catalog/catalog.service";
import {
  gtinSpellings,
  MAX_EQUIVALENT_BARCODES,
} from "../catalog/equivalent-barcode";
import { expectedSalePrice } from "../catalog/fractional-price";
import { FUENTE_SIN_ACTUALIZACION } from "../catalog/fuente-sin-actualizacion";
import { gtinOf } from "../catalog/medicine-reference-snapshot";
import { precioAutomatico } from "../catalog/precios-para-revisar";
import { esLoteInterno } from "../inventory/lote-interno";
import {
  analizarNombre,
  compararNombres,
} from "../purchases/reconocer-nombres";
import { claveDeCodigo } from "../purchases/reconocer-productos";
import { exigirPermiso } from "../roles/permisos-del-usuario";

// A qué producto entra lo que llega de otra empresa (SISTEMA-203). Cada empresa
// tiene su catálogo: el mismo producto es otra ficha, con otro precio. Se lo
// reconoce por lo que ya entró antes, por el código de barras o por seguir el
// mismo PVP; por el nombre sólo se sugiere. Nada de esto mira el rubro: vale
// para cualquier empresa, también las que se creen después.

type Lector = Pick<
  Prisma.TransactionClient,
  "product" | "productBarcode" | "category" | "$queryRaw"
>;

const PRECIO_GENERAL = {
  where: { priceList: { name: "Precio general" } },
  select: { amountMinor: true },
} as const satisfies Prisma.Product$pricesArgs;

/** Los códigos internos (SG…) son de cada empresa: no viajan ni identifican. */
const CODIGOS_DEL_ENVASE = {
  where: { kind: { not: "INTERNAL" } },
  orderBy: [{ primary: "desc" }, { createdAt: "asc" }],
  select: { code: true, kind: true },
} as const satisfies Prisma.Product$barcodesArgs;

const CAMPOS_DE_ORIGEN = {
  id: true,
  name: true,
  brand: true,
  description: true,
  isMedication: true,
  isGeneric: true,
  sinLote: true,
  sinVencimiento: true,
  activeIngredient: true,
  pharmaceuticalForm: true,
  concentration: true,
  presentation: true,
  externalReferenceSource: true,
  externalReferenceName: true,
  externalReferencePresentation: true,
  externalReferenceBarcode: true,
  externalReferencePriceMinor: true,
  priceDivisor: true,
  priceMarkupBps: true,
  aumentoPrecioMinor: true,
  aumentoPvpMinor: true,
  saleUnit: true,
  vatRate: true,
  prescriptionRequired: true,
  category: { select: { name: true, parent: { select: { name: true } } } },
  laboratory: { select: { name: true } },
  barcodes: CODIGOS_DEL_ENVASE,
  prices: PRECIO_GENERAL,
} as const satisfies Prisma.ProductSelect;

export type ProductoDeOrigen = Prisma.ProductGetPayload<{
  select: typeof CAMPOS_DE_ORIGEN;
}>;

const camposDeDestino = (branchId: string) =>
  ({
    id: true,
    name: true,
    brand: true,
    active: true,
    sinLote: true,
    sinVencimiento: true,
    modeloId: true,
    externalReferenceSource: true,
    externalReferenceName: true,
    externalReferencePresentation: true,
    priceManual: true,
    priceDivisor: true,
    aumentoPvpMinor: true,
    saleUnit: true,
    laboratory: { select: { name: true } },
    barcodes: CODIGOS_DEL_ENVASE,
    prices: PRECIO_GENERAL,
    branchStates: { where: { branchId }, select: { status: true } },
  }) as const satisfies Prisma.ProductSelect;

type FichaDeDestino = Prisma.ProductGetPayload<{
  select: ReturnType<typeof camposDeDestino>;
}>;

const estaVinculado = (p: {
  externalReferenceSource: string | null;
  externalReferenceName: string | null;
}) =>
  Boolean(p.externalReferenceSource && p.externalReferenceName) &&
  p.externalReferenceSource !== FUENTE_SIN_ACTUALIZACION;

/**
 * El precio que le da el PVP a lo que llega, o null si no lo sigue. Como en la
 * farmacia: por caja o fraccionado. Por unidad o blíster sin decir cómo se
 * divide, el precio lo pone cada uno.
 */
export function precioDelPvp(
  p: Pick<
    ProductoDeOrigen,
    | "externalReferenceSource"
    | "externalReferenceName"
    | "externalReferencePriceMinor"
    | "saleUnit"
    | "priceDivisor"
    | "priceMarkupBps"
    | "aumentoPrecioMinor"
    | "aumentoPvpMinor"
  >,
): bigint | null {
  return estaVinculado(p) && p.externalReferencePriceMinor !== null
    ? expectedSalePrice(p.externalReferencePriceMinor, p)
    : null;
}

const precioDe = (p: { prices: { amountMinor: bigint }[] }) =>
  p.prices[0]?.amountMinor ?? null;
const marcaDe = (p: {
  brand: string | null;
  laboratory: { name: string } | null;
}) => p.brand || p.laboratory?.name || null;
const codigoDe = (p: { barcodes: { code: string }[] }) =>
  p.barcodes[0]?.code ?? null;

/** Qué pasaría con el precio de un producto que ya existe (ver `PvpAlEntrar`). */
export function pvpAlEntrar(
  origen: Parameters<typeof precioDelPvp>[0] &
    Pick<
      ProductoDeOrigen,
      "externalReferencePresentation" | "externalReferenceBarcode"
    >,
  destino: Pick<
    FichaDeDestino,
    | "externalReferenceSource"
    | "externalReferenceName"
    | "externalReferencePresentation"
    | "priceManual"
    | "priceDivisor"
    | "aumentoPvpMinor"
    | "saleUnit"
    | "modeloId"
    | "barcodes"
  >,
): PvpAlEntrar {
  const nada = (
    estado: PvpAlEntrar["estado"],
    motivo: string | null = null,
  ) => ({
    estado,
    precioMinor: null,
    motivo,
  });
  const precio = precioDelPvp(origen);
  if (precio === null) return nada("SIN_PVP");
  if (precioAutomatico(destino)) return nada("YA_LO_SIGUE");
  if (destino.priceManual) return nada("A_MANO");
  if (destino.modeloId)
    return nada("NO_PUEDE", "Es un talle y color: su precio va con el modelo.");
  if (
    estaVinculado(destino) &&
    (destino.externalReferenceName !== origen.externalReferenceName ||
      destino.externalReferencePresentation !==
        origen.externalReferencePresentation)
  )
    return nada("NO_PUEDE", "Está vinculado al PVP de otra presentación.");
  // Lo mismo que controla la ficha al vincular: otro código es otro envase.
  const suyo = gtinOf(codigoDe(destino) ?? "");
  const delPvp = gtinOf(origen.externalReferenceBarcode ?? "");
  if (suyo && delPvp && suyo !== delPvp)
    return nada(
      "NO_PUEDE",
      "Su código de barras no es el del medicamento que llega.",
    );
  return { estado: "SE_PUEDE", precioMinor: precio.toString(), motivo: null };
}

/** Por qué un producto no puede recibir stock en esta sucursal; null si puede. */
function motivoParaNoEntrar(p: FichaDeDestino): string | null {
  if (!p.active) return "Está desactivado en el catálogo.";
  const estado = p.branchStates[0]?.status ?? "ACTIVE";
  if (estado === "ACTIVE") return null;
  return estado === "ARCHIVED"
    ? "Está archivado en esta sucursal: activalo en Productos."
    : "Se eliminó de esta sucursal.";
}

const comoDestino = (
  origen: ProductoDeOrigen,
  p: FichaDeDestino,
): ProductoDeDestino => ({
  id: p.id,
  name: p.name,
  marca: marcaDe(p),
  codigo: codigoDe(p),
  precioMinor: precioDe(p)?.toString() ?? null,
  pvp: pvpAlEntrar(origen, p),
  llevaLote: !p.sinLote,
  llevaVencimiento: !p.sinVencimiento,
  motivo: motivoParaNoEntrar(p),
});

export async function productosDeOrigen(
  db: Pick<Prisma.TransactionClient, "product">,
  organizationId: string,
  ids: readonly string[],
): Promise<Map<string, ProductoDeOrigen>> {
  const filas = await db.product.findMany({
    where: { organizationId, id: { in: [...new Set(ids)] } },
    select: CAMPOS_DE_ORIGEN,
  });
  return new Map(filas.map((p) => [p.id, p]));
}

type Lugar = {
  /** La empresa que envía. */
  origenId: string;
  /** La que recibe y su sucursal. */
  organizationId: string;
  branchId: string;
};

/** A qué producto entró la última vez, viniendo o yendo entre estas empresas. */
async function yaEntraron(db: Lector, lugar: Lugar, ids: readonly string[]) {
  const filas = await db.$queryRaw<{ origen: string; destino: string }[]>`
    SELECT DISTINCT ON (origen) origen::text, destino::text FROM (
      SELECT i."productId" AS origen, i."destinationProductId" AS destino, t."receivedAt" AS cuando
      FROM "TransferItem" i JOIN "Transfer" t ON t.id = i."transferId"
      WHERE i."productId" = ANY(${[...ids]}::uuid[])
        AND i."destinationProductId" IS NOT NULL
        AND t."organizationId" = ${lugar.origenId}::uuid
        AND t."destinationOrganizationId" = ${lugar.organizationId}::uuid
      UNION ALL
      SELECT i."destinationProductId", i."productId", t."receivedAt"
      FROM "TransferItem" i JOIN "Transfer" t ON t.id = i."transferId"
      WHERE i."destinationProductId" = ANY(${[...ids]}::uuid[])
        AND t."organizationId" = ${lugar.organizationId}::uuid
        AND t."destinationOrganizationId" = ${lugar.origenId}::uuid
    ) pares ORDER BY origen, cuando DESC NULLS LAST`;
  return new Map(filas.map(({ origen, destino }) => [origen, destino]));
}

/** Los de esta empresa que tienen alguno de los códigos de lo que llega. */
async function porCodigo(
  db: Lector,
  organizationId: string,
  origenes: readonly ProductoDeOrigen[],
) {
  // Un mismo código puede estar escrito con o sin ceros adelante.
  const formas = origenes.flatMap((p) =>
    p.barcodes.flatMap(({ code }) =>
      gtinOf(code) ? gtinSpellings(code) : [code],
    ),
  );
  const filas = formas.length
    ? await db.productBarcode.findMany({
        where: { organizationId, code: { in: [...new Set(formas)] } },
        select: { code: true, productId: true },
      })
    : [];
  const deCada = new Map(
    filas.map(({ code, productId }) => [claveDeCodigo(code), productId]),
  );
  return new Map(
    origenes.flatMap((p) => {
      const id = p.barcodes
        .map(({ code }) => deCada.get(claveDeCodigo(code)))
        .find(Boolean);
      return id ? [[p.id, id] as const] : [];
    }),
  );
}

/** Los que ya siguen el mismo PVP, vendidos de la misma forma o de otra. */
async function porPvp(
  db: Lector,
  organizationId: string,
  origenes: readonly ProductoDeOrigen[],
) {
  const vinculados = origenes.filter(estaVinculado);
  const filas = vinculados.length
    ? await db.product.findMany({
        where: {
          organizationId,
          active: true,
          OR: vinculados.map((p) => ({
            externalReferenceName: p.externalReferenceName,
            externalReferencePresentation: p.externalReferencePresentation,
          })),
        },
        select: {
          id: true,
          externalReferenceName: true,
          externalReferencePresentation: true,
          saleUnit: true,
          priceDivisor: true,
        },
        orderBy: { createdAt: "asc" },
        take: 200,
      })
    : [];
  return new Map(
    vinculados.map((p) => {
      const mismos = filas.filter(
        (f) =>
          f.externalReferenceName === p.externalReferenceName &&
          f.externalReferencePresentation === p.externalReferencePresentation,
      );
      const igualDeVenta = mismos.filter(
        (f) => f.saleUnit === p.saleUnit && f.priceDivisor === p.priceDivisor,
      );
      return [
        p.id,
        {
          // Con dos iguales no se sabe cuál es: los elige la persona.
          seguro: igualDeVenta.length === 1 ? igualDeVenta[0]!.id : null,
          posibles: mismos.map(({ id }) => id),
        },
      ] as const;
    }),
  );
}

const PARECIDOS = 5;

const NUMERO = /^\d+$/;
/** No dicen qué producto es: «para» y «con» los tiene cualquiera. */
const SIN_PESO = new Set(["con", "del", "las", "los", "para", "por", "sin"]);

const enPalabras = (texto: string) =>
  normalizarBusqueda(texto).split(/[^a-z0-9]+/);

const palabrasDelNombre = (nombre: string) =>
  [
    ...new Set(
      enPalabras(nombre).filter((p) => p.length >= 3 && !SIN_PESO.has(p)),
    ),
  ].slice(0, 8);

/** La palabra y su singular o su plural. */
const formasDe = (p: string) =>
  NUMERO.test(p)
    ? [p]
    : [p, `${p}s`, `${p}es`, p.replace(/s$/, ""), p.replace(/es$/, "")];

/**
 * Qué parte de las palabras del nombre (0 a 1) está en lo que se sabe del otro
 * producto. Cuentan enteras: «algodón» no es «algodoncito», ni «150» el final de
 * un código de barras.
 */
export function parteEnComun(nombre: string, otro: string): number {
  const suyas = new Set(enPalabras(otro));
  const palabras = palabrasDelNombre(nombre);
  const comunes = palabras.filter((p) => formasDe(p).some((f) => suyas.has(f)));
  return palabras.length ? comunes.length / palabras.length : 0;
}

/**
 * Los que se llaman parecido (comparten más de la mitad de las palabras), los
 * más parecidos primero. La base los busca por pedazos, que es lo que resuelve
 * el índice, y de ésos quedan los que tienen las palabras enteras.
 */
async function porNombre(db: Lector, lugar: Lugar, nombre: string) {
  // Sin el plural: «pañales» también encuentra «pañal».
  const palabras = palabrasDelNombre(nombre).map((p) =>
    p.length > 4 && !NUMERO.test(p) ? p.replace(/e?s$/, "") : p,
  );
  if (!palabras.length) return [];
  const columna = Prisma.sql`p."textoBusqueda"`;
  const puntos = Prisma.join(
    palabras.map((p) => Prisma.sql`(${columna} LIKE ${`%${p}%`})::int`),
    " + ",
  );
  // Las tres que menos se repiten: las más largas y, al final, los números.
  const claves = [...palabras]
    .sort(
      (a, b) =>
        Number(NUMERO.test(a)) - Number(NUMERO.test(b)) || b.length - a.length,
    )
    .slice(0, 3);
  const filas = await db.$queryRaw<
    { id: string; name: string; texto: string }[]
  >`
    SELECT id::text, name, texto FROM (
      SELECT p.id, p.name, ${columna} AS texto, ${puntos} AS puntos
      FROM "Product" p
      WHERE p."organizationId" = ${lugar.organizationId}::uuid AND p.active
        AND (${Prisma.join(condicionesDeTexto(claves), " OR ")})
        AND NOT EXISTS (SELECT 1 FROM "ProductBranchState" e
          WHERE e."productId" = p.id AND e."branchId" = ${lugar.branchId}::uuid
            AND e.status = 'DELETED')
    ) x
    WHERE puntos * 2 > ${palabras.length}
    ORDER BY puntos DESC, length(name), name LIMIT 100`;
  // Entre los que comparten palabras, primero los que son la misma presentación.
  const buscado = analizarNombre(nombre);
  const orden = { igual: 0, parecido: 1, no: 2 };
  return filas
    .map((fila, i) => ({
      id: fila.id,
      i,
      parte: parteEnComun(nombre, fila.texto),
      grado: orden[compararNombres(buscado, analizarNombre(fila.name)) ?? "no"],
    }))
    .filter(({ parte }) => parte > 0.5)
    .sort((a, b) => a.grado - b.grado || b.parte - a.parte || a.i - b.i)
    .map(({ id }) => id);
}

async function fichas(db: Lector, lugar: Lugar, ids: readonly string[]) {
  const filas = ids.length
    ? await db.product.findMany({
        where: {
          organizationId: lugar.organizationId,
          id: { in: [...new Set(ids)] },
        },
        select: camposDeDestino(lugar.branchId),
      })
    : [];
  return new Map(filas.map((p) => [p.id, p]));
}

const yaTieneElCodigo = (nombre: string) =>
  `«${nombre}» ya tiene ese código de barras.`;

type Reconocimiento = Pick<
  ProductoPorRecibir,
  "reconocido" | "parecidos" | "nuevo"
>;

/** Para cada producto que llega, a cuál entraría y con qué se crearía. */
export async function reconocerEnDestino(
  db: Lector,
  lugar: Lugar,
  origenes: readonly ProductoDeOrigen[],
): Promise<Map<string, Reconocimiento>> {
  const antes = await yaEntraron(
    db,
    lugar,
    origenes.map((p) => p.id),
  );
  const codigos = await porCodigo(db, lugar.organizationId, origenes);
  const pvps = await porPvp(db, lugar.organizationId, origenes);
  const conocidas = await fichas(db, lugar, [
    ...antes.values(),
    ...codigos.values(),
    ...[...pvps.values()].flatMap(({ posibles }) => posibles),
  ]);
  const elegidos = new Map(
    origenes.map((p) => {
      const candidatos: [ComoSeReconocio, string | null | undefined][] = [
        ["ANTES", antes.get(p.id)],
        ["CODIGO", codigos.get(p.id)],
        ["PVP", pvps.get(p.id)?.seguro],
      ];
      // Lo que entró antes y ya no está activo no sirve: se sigue buscando. El
      // que tiene el código se muestra igual, con lo que hay que resolver.
      const elegido = candidatos.find(([como, id]) => {
        const f = id ? conocidas.get(id) : undefined;
        return f && (como === "CODIGO" || !motivoParaNoEntrar(f));
      });
      return [
        p.id,
        elegido && { como: elegido[0], ficha: conocidas.get(elegido[1]!)! },
      ] as const;
    }),
  );
  // Por el nombre, sólo los que no se reconocieron.
  const nombres = new Map<string, string[]>();
  for (const p of origenes)
    if (!elegidos.get(p.id))
      nombres.set(p.id, await porNombre(db, lugar, p.name));
  const ficha = new Map([
    ...conocidas,
    ...(await fichas(db, lugar, [...nombres.values()].flat())),
  ]);
  const categorias = await db.category.findMany({
    where: { organizationId: lugar.organizationId, active: true },
    select: { id: true, name: true, parent: { select: { name: true } } },
  });
  return new Map(
    origenes.map((p) => {
      const elegido = elegidos.get(p.id);
      const parecidos = [
        ...new Set([
          ...(pvps.get(p.id)?.posibles ?? []),
          ...(nombres.get(p.id) ?? []),
        ]),
      ]
        .filter((id) => id !== elegido?.ficha.id)
        .flatMap((id) => ficha.get(id) ?? [])
        .filter((f) => !motivoParaNoEntrar(f))
        .slice(0, PARECIDOS);
      const conSuCodigo = ficha.get(codigos.get(p.id) ?? "");
      const pvp = precioDelPvp(p);
      return [
        p.id,
        {
          reconocido: elegido
            ? { como: elegido.como, producto: comoDestino(p, elegido.ficha) }
            : null,
          parecidos: parecidos.map((f) => comoDestino(p, f)),
          nuevo: {
            precioMinor: (pvp ?? precioDe(p) ?? 0n).toString(),
            siguePvp: pvp !== null,
            categoryId: categoriaIgual(p.category, categorias),
            llevaLote: !p.sinLote,
            llevaVencimiento: !p.sinVencimiento,
            motivo: conSuCodigo ? yaTieneElCodigo(conSuCodigo.name) : null,
          },
        },
      ] as const;
    }),
  );
}

/** La categoría de esta empresa que se llama igual; si hay dos, la de igual rama. */
export function categoriaIgual(
  origen: { name: string; parent: { name: string } | null } | null,
  categorias: readonly {
    id: string;
    name: string;
    parent: { name: string } | null;
  }[],
): string | null {
  if (!origen) return null;
  const clave = (nombre: string) => normalizarBusqueda(nombre.trim());
  const iguales = categorias.filter(
    (c) => clave(c.name) === clave(origen.name),
  );
  const rama = iguales.find(
    (c) => clave(c.parent?.name ?? "") === clave(origen.parent?.name ?? ""),
  );
  return (rama ?? iguales[0])?.id ?? null;
}

/** Buscar a mano, en la empresa que recibe, el producto al que entra. */
export async function buscarEnDestino(
  db: Lector,
  lugar: Lugar,
  origen: ProductoDeOrigen,
  texto: string,
): Promise<ProductoDeDestino[]> {
  const palabras = palabrasDeBusqueda(texto);
  if (!palabras.length) return [];
  const filas = await db.$queryRaw<{ id: string }[]>`
    SELECT p.id::text FROM "Product" p
    WHERE p."organizationId" = ${lugar.organizationId}::uuid AND p.active
      AND ${Prisma.join(condicionesDeTexto(palabras), " AND ")}
      AND NOT EXISTS (SELECT 1 FROM "ProductBranchState" e
        WHERE e."productId" = p.id AND e."branchId" = ${lugar.branchId}::uuid
          AND e.status <> 'ACTIVE')
    ORDER BY p.name, p.id LIMIT 20`;
  const ficha = await fichas(
    db,
    lugar,
    filas.map(({ id }) => id),
  );
  return filas.flatMap(({ id }) => {
    const f = ficha.get(id);
    return f ? [comoDestino(origen, f)] : [];
  });
}

type Fuente = "official" | "preciosderemedios" | "alfabeta" | "listas";

/** El vínculo con el PVP y la forma de venta, que es de lo que sale el precio. */
const vinculoConElPvp = (p: ProductoDeOrigen) => ({
  externalReferenceSource: p.externalReferenceSource as Fuente,
  externalReferenceName: p.externalReferenceName!,
  externalReferencePresentation: p.externalReferencePresentation ?? undefined,
  externalReferenceBarcode: p.externalReferenceBarcode ?? undefined,
  externalReferencePriceMinor:
    p.externalReferencePriceMinor === null
      ? undefined
      : Number(p.externalReferencePriceMinor),
  saleUnit: p.saleUnit,
});

/** El % sobre el PVP que tiene quien envía viaja como el recargo de una fracción. */
const conSuAumento = (p: ProductoDeOrigen) =>
  p.aumentoPvpMinor === null
    ? {}
    : { aumentoPvpMinor: Number(p.externalReferencePriceMinor) };

const opcional = (texto: string | null) => texto ?? undefined;

/**
 * Crea en la empresa que recibe el producto que llega. No viaja lo que es de la
 * otra empresa: proveedor, costo a mano, ofertas, listas, código interno, en qué
 * se abre ni su modelo de talles.
 */
async function crearDesdeOrigen(
  tx: Prisma.TransactionClient,
  catalogo: CatalogService,
  actorId: string,
  organizationId: string,
  origen: ProductoDeOrigen,
  nuevo: NonNullable<EleccionAlRecibir["nuevo"]>,
): Promise<string> {
  const name = nuevo.name.trim().replace(/\s+/g, " ");
  if (name.length < 2)
    throw new BadRequestException("Escribí el nombre del producto nuevo.");
  if (
    nuevo.categoryId &&
    !(await tx.category.findFirst({
      where: { id: nuevo.categoryId, organizationId, active: true },
      select: { id: true },
    }))
  )
    throw new NotFoundException("La categoría no está disponible.");
  const conSuCodigo = (await porCodigo(tx, organizationId, [origen])).get(
    origen.id,
  );
  if (conSuCodigo) {
    const { name: suNombre } = await tx.product.findUniqueOrThrow({
      where: { id: conSuCodigo },
      select: { name: true },
    });
    throw new ConflictException(
      `${yaTieneElCodigo(suNombre)} Actualizá y elegilo en lugar de crear otro.`,
    );
  }
  const pvp = precioDelPvp(origen);
  const foto = await tx.productImage.findUnique({
    where: { productId: origen.id },
    select: { content: true },
  });
  const [codigo, ...otros] = origen.barcodes.map(({ code }) => code);
  // Como equivalentes van sólo los de envase, una vez cada uno.
  const equivalentes = new Map(
    otros.flatMap((code) => {
      const gtin = gtinOf(code);
      return gtin && gtin !== gtinOf(codigo ?? "") ? [[gtin, code]] : [];
    }),
  );
  const { id } = await catalogo.crearEnTx(
    tx,
    actorId,
    organizationId,
    {
      name,
      categoryId: nuevo.categoryId,
      brand: opcional(origen.brand),
      laboratoryName: origen.laboratory?.name,
      description: opcional(origen.description),
      isGeneric: origen.isGeneric,
      sinLote: origen.sinLote,
      sinVencimiento: origen.sinVencimiento,
      activeIngredient: opcional(origen.activeIngredient),
      pharmaceuticalForm: opcional(origen.pharmaceuticalForm),
      concentration: opcional(origen.concentration),
      presentation: opcional(origen.presentation),
      prescriptionRequired: origen.prescriptionRequired,
      vatRate: origen.vatRate,
      barcode: codigo,
      equivalentBarcodes: [...equivalentes.values()].slice(
        0,
        MAX_EQUIVALENT_BARCODES,
      ),
      ...(origen.externalReferenceSource && origen.externalReferenceName
        ? vinculoConElPvp(origen)
        : { saleUnit: origen.saleUnit }),
      // Con PVP, el precio sale de él. Sin PVP, el elegido o el de quien envía.
      ...(pvp !== null
        ? {
            priceMinor: Number(pvp),
            priceDivisor: origen.priceDivisor ?? undefined,
            priceMarkupBps: origen.priceMarkupBps,
            ...conSuAumento(origen),
          }
        : { priceMinor: nuevo.priceMinor ?? Number(precioDe(origen) ?? 0n) }),
    },
    {
      isMedication: origen.isMedication,
      imageContent: foto ? Buffer.from(foto.content) : undefined,
    },
  );
  await tx.auditLog.create({
    data: {
      actorId,
      organizationId,
      entityType: "PRODUCT",
      entityId: id,
      action: "PRODUCT_CREATED_BY_TRANSFER",
      after: { name, conPvp: pvp !== null },
    },
  });
  return id;
}

/**
 * Deja listo, en la empresa que recibe, el producto al que entra cada uno: lo
 * crea, lo vincula al PVP o lo usa como está. Devuelve producto de origen →
 * producto de destino.
 */
export async function resolverDestinos(
  tx: Prisma.TransactionClient,
  catalogo: CatalogService,
  lugar: Lugar & { actorId: string; permisos: ReadonlySet<string> },
  origenes: ReadonlyMap<string, ProductoDeOrigen>,
  elecciones: readonly EleccionAlRecibir[],
): Promise<Map<string, string>> {
  const { actorId, organizationId, permisos } = lugar;
  const destinos = new Map<string, string>();
  // Siempre en el mismo orden: dos recepciones a la vez no se traban.
  for (const eleccion of [...elecciones].sort((a, b) =>
    a.productId.localeCompare(b.productId),
  )) {
    const origen = origenes.get(eleccion.productId)!;
    if (Boolean(eleccion.entraEn) === Boolean(eleccion.nuevo))
      throw new BadRequestException(
        `Elegí a qué producto entra «${origen.name}».`,
      );
    if (eleccion.nuevo) {
      exigirPermiso(permisos, "CATALOG_MANAGE", "crear productos");
      destinos.set(
        origen.id,
        await crearDesdeOrigen(
          tx,
          catalogo,
          actorId,
          organizationId,
          origen,
          eleccion.nuevo,
        ),
      );
      continue;
    }
    const id = eleccion.entraEn!;
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${id}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
    const destino = (await fichas(tx, lugar, [id])).get(id);
    if (!destino)
      throw new NotFoundException(
        `El producto elegido para «${origen.name}» no es de esta empresa.`,
      );
    const motivo = motivoParaNoEntrar(destino);
    if (motivo) throw new BadRequestException(`${destino.name}: ${motivo}`);
    // Si mientras tanto dejó de poder seguirlo, entra igual sin tocar el precio.
    if (
      eleccion.seguirPvp &&
      pvpAlEntrar(origen, destino).estado === "SE_PUEDE"
    ) {
      exigirPermiso(permisos, "CATALOG_PRICE", "cambiar precios");
      await catalogo.editarEnTx(
        tx,
        actorId,
        organizationId,
        id,
        {
          ...vinculoConElPvp(origen),
          isMedication: true,
          priceDivisor: origen.priceDivisor,
          priceMarkupBps: origen.priceMarkupBps,
          priceManual: false,
          priceMinor: Number(precioDelPvp(origen)!),
          ...conSuAumento(origen),
        },
        undefined,
        { origen: "TRANSFERENCIA" },
      );
    }
    destinos.set(origen.id, id);
  }
  return destinos;
}

/** El número de lote que ve la persona: null si quien envía no le lleva lote. */
export const numeroDeLote = (numero: string) =>
  esLoteInterno(numero) ? null : numero;
