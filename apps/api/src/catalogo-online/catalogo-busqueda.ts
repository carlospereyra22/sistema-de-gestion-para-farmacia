import { Prisma } from "@prisma/client";

/** Letras que se comparan sin tilde, y la coma de "0,5" como punto. */
const DESDE = "áéíóúüñàèìòùâêîôûäëïö,";
const HASTA = "aeiouunaeiouaeiouaeio.";
const MAX_PALABRAS = 8;
/** Con menos números es una dosis ("600"), no un código de barras. */
const MIN_CODIGO = 6;

export type BusquedaCatalogo = {
  /** Todas tienen que estar, en cualquier orden. */
  palabras: string[];
  /** Código de barras (entero o una parte), si se escribió uno. */
  codigo: string | null;
};

/** Lo que se escribió en el buscador del catálogo (SISTEMA-133). */
export function leerBusqueda(texto: string): BusquedaCatalogo {
  const palabras = texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/\s+/)
    // "ácido, fólico": la coma suelta no es parte de la palabra.
    .map((palabra) => palabra.replace(/^[,.;]+|[,.;]+$/g, ""))
    .filter(Boolean)
    .map((palabra) => palabra.replaceAll(",", "."))
    .slice(0, MAX_PALABRAS);
  const numeros = texto.replace(/[\s-]/g, "");
  return {
    palabras,
    codigo:
      numeros.length >= MIN_CODIGO && /^\d+$/.test(numeros) ? numeros : null,
  };
}

/** %, _ y \ se buscan tal cual, no como comodines de LIKE. */
const patron = (texto: string) =>
  `%${texto.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * El mismo patrón con un comodín en cada letra que puede llevar tilde. Se compara
 * contra el texto sin convertir y descarta casi todo: quitar las tildes es lo
 * más caro de la búsqueda (4 de cada 5 partes con 60.000 productos).
 */
const aproximado = (texto: string) => patron(texto).replace(/[aeioun.]/g, "_");

/**
 * Productos que tienen todas las palabras entre nombre, marca, droga,
 * laboratorio, presentación, concentración, forma y categoría, o cuyo código
 * de barras coincide. Null: no se escribió nada para buscar.
 */
export function consultaDeBusqueda(
  organizationId: string,
  texto: string,
): Prisma.Sql | null {
  const { palabras, codigo } = leerBusqueda(texto);
  if (!palabras.length) return null;
  // "600mg" también encuentra "600 mg", y "x30", "x 30".
  const pegada = (palabra: string) =>
    /\d/.test(palabra) && /[a-z]/.test(palabra);
  const condiciones = palabras.map((palabra) =>
    pegada(palabra)
      ? Prisma.sql`replace(t.texto, ' ', '') LIKE ${patron(palabra)}`
      : Prisma.sql`t.texto LIKE ${patron(palabra)}`,
  );
  const posibles = palabras.map((palabra) =>
    pegada(palabra)
      ? Prisma.sql`replace(a.crudo, ' ', '') LIKE ${aproximado(palabra)}`
      : Prisma.sql`a.crudo LIKE ${aproximado(palabra)}`,
  );
  const porCodigo = codigo
    ? Prisma.sql`OR EXISTS (
        SELECT 1 FROM "ProductBarcode" b
        WHERE b."organizationId" = p."organizationId"
          AND b."productId" = p.id
          AND b.code LIKE ${patron(codigo)}
      )`
    : Prisma.empty;
  return Prisma.sql`
    SELECT p.id FROM "Product" p
    LEFT JOIN "Laboratory" l ON l.id = p."laboratoryId"
    LEFT JOIN "Category" c ON c.id = p."categoryId"
    CROSS JOIN LATERAL (
      SELECT lower(concat_ws(' ', p.name, p.brand,
        p."activeIngredient", l.name, p.presentation, p.concentration,
        p."pharmaceuticalForm", c.name)) AS crudo
    ) a
    CROSS JOIN LATERAL (
      SELECT translate(a.crudo, ${DESDE}, ${HASTA}) AS texto
    ) t
    WHERE p."organizationId" = ${organizationId}::uuid
      AND p.active
      AND (CASE WHEN ${Prisma.join(posibles, " AND ")}
          THEN ${Prisma.join(condiciones, " AND ")} ELSE false END
        ${porCodigo})`;
}
