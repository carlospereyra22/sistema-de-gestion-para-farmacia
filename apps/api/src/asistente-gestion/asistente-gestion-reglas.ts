/**
 * Reglas puras del asistente de la gestión (DRO-46): buscar por palabras,
 * pasar importes a centavos, armar períodos y textos. Sin base ni IA, para
 * probarlas sueltas.
 */

import { variantesDeBusqueda } from "../catalogo-online/catalogo-chat-asistente";

/** "$ 12.345,60" desde centavos en texto. */
export { pesos } from "../catalogo-online/catalogo-chat-asistente";

export const normalizado = (texto: string) =>
  texto
    .toLowerCase()
    // La pantalla muestra «×» donde el catálogo guarda «x» (a.x 100 x 10 ml).
    .replace(/×/g, "x")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Palabras que no ayudan a encontrar un cliente o un proveedor. */
const PALABRAS_DE_MAS = new Set([
  "cliente",
  "clienta",
  "señor",
  "señora",
  "sr",
  "sra",
  "farmacia",
  "farmacias",
  "la",
  "el",
  "de",
  "del",
  "los",
  "las",
  "y",
  "sa",
  "srl",
  "proveedor",
  "drogueria",
  "laboratorio",
  "oferta",
  "promo",
]);

/**
 * Una palabra en singular: «actrones» → «actron», «ibuprofenos» →
 * «ibuprofeno», «amoxicilinas» → «amoxicilina». Las cortas y los números no
 * se tocan.
 */
export function enSingular(palabra: string) {
  if (palabra.length < 5 || /\d/.test(palabra)) return palabra;
  if (/ones$/.test(palabra)) return palabra.slice(0, -2);
  if (/[^aeiou]es$/.test(palabra)) return palabra.slice(0, -2);
  if (/[aeiou]s$/.test(palabra)) return palabra.slice(0, -1);
  return palabra;
}

/**
 * Búsquedas para probar en orden, de la más parecida a la más amplia, hasta
 * que una encuentre algo (pedido del usuario: «actrones» es Actron). Las del
 * chat del catálogo (sin unidad, sin forma), en singular y, por último, sólo
 * la primera palabra (la marca o la droga).
 */
/**
 * Palabras de relleno del lenguaje natural que no están en el nombre del
 * producto: «10 cajas de agiolax de 100» busca «agiolax 100».
 */
const DE_RELLENO = new Set([
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "un",
  "una",
  "unos",
  "unas",
  "con",
  "para",
  "por",
  "caja",
  "cajas",
  "unidad",
  "unidades",
  "u",
  "uds",
  "presentacion",
  "marca",
  "laboratorio",
]);

export const sinRelleno = (texto: string) =>
  normalizado(texto)
    .split(" ")
    .filter((p) => p && !DE_RELLENO.has(p))
    .join(" ");

export function busquedasPosibles(texto: string): string[] {
  const variantes = variantesDeBusqueda(sinRelleno(texto));
  const singulares = variantes.map((v) =>
    v.split(" ").map(enSingular).join(" "),
  );
  const primera = singulares[0]?.split(" ").find((p) => /[a-zñ]{3,}/.test(p));
  return [
    ...new Set([...variantes, ...singulares, ...(primera ? [primera] : [])]),
  ];
}

/**
 * El texto sin la presentación repetida al final: «agiolax env x 100 g env x
 * 100 g» → «agiolax env x 100 g» (el catálogo muestra nombre y presentación,
 * y el nombre a veces ya la trae). Normalizado, para comparar.
 */
export function sinRepetir(texto: string) {
  const palabras = normalizado(texto).split(" ").filter(Boolean);
  let cambio = true;
  while (cambio) {
    cambio = false;
    for (let largo = Math.floor(palabras.length / 2); largo >= 1; largo--) {
      const fin = palabras.slice(-largo).join(" ");
      const antes = palabras.slice(-2 * largo, -largo).join(" ");
      if (fin === antes) {
        palabras.splice(-largo, largo);
        cambio = true;
        break;
      }
    }
  }
  return palabras.join(" ");
}

/**
 * El producto que se llama exactamente así (con o sin su presentación), o
 * null: un nombre pegado del catálogo no tiene que preguntar cuál es.
 */
export function productoExacto<
  T extends { name: string; presentation: string | null },
>(productos: readonly T[], busqueda: string): T | null {
  const buscado = sinRepetir(busqueda);
  const exactos = productos.filter(
    (p) =>
      sinRepetir(p.name) === buscado ||
      sinRepetir(`${p.name} ${p.presentation ?? ""}`) === buscado,
  );
  return exactos.length === 1 ? exactos[0]! : null;
}

/**
 * El único producto que tiene todo lo que escribió el usuario, con los
 * números como palabras enteras («10 ml» no es «100 x 3 ml») y las palabras
 * como comienzo de una palabra del producto. Null si hay cero o varios.
 * «agua destilada gemepe 10 ml» → la de 10 ml.
 */
export function productoPorPalabras<
  T extends { name: string; presentation: string | null },
>(productos: readonly T[], busqueda: string): T | null {
  const buscadas = sinRelleno(busqueda)
    .split(" ")
    .filter(Boolean)
    .map(enSingular);
  if (!buscadas.length) return null;
  const coinciden = productos.filter((p) => {
    const palabras = normalizado(`${p.name} ${p.presentation ?? ""}`).split(
      " ",
    );
    return buscadas.every((b) =>
      /^\d+$/.test(b)
        ? palabras.includes(b)
        : palabras.some((p) => p.startsWith(b) || enSingular(p) === b),
    );
  });
  return coinciden.length === 1 ? coinciden[0]! : null;
}

/**
 * La IA a veces resume el producto y se come la presentación («agua
 * destilada gemepe de 10 ml» → «agua destilada gemepe»). Si lo que leyó el
 * sistema del mensaje tiene todas sus palabras y más, va eso: lo que escribió
 * el usuario manda.
 */
export function completarConElMensaje<
  R extends { busqueda: string; cantidad: number },
>(
  deLaIa: readonly R[],
  delMensaje: readonly { busqueda: string; cantidad: number }[],
): R[] {
  return deLaIa.map((r) => {
    const palabras = sinRelleno(r.busqueda).split(" ").filter(Boolean);
    // El mismo renglón: con la misma cantidad («10 ibuprofeno 400, 2
    // ibuprofeno»: el de 2 no es el de 400).
    const masCompleto = delMensaje
      .filter((m) => m.cantidad === r.cantidad)
      .map((m) => m.busqueda)
      .filter((texto) => {
        const del = sinRelleno(texto).split(" ");
        return (
          del.length > palabras.length &&
          palabras.every((p) =>
            del.some((d) => d === p || enSingular(d) === enSingular(p)),
          )
        );
      })
      .sort((a, b) => a.length - b.length)[0];
    return masCompleto ? { ...r, busqueda: masCompleto } : r;
  });
}

export type Candidato = { id: string; nombre: string; detalle?: string | null };

/**
 * Los candidatos cuyo nombre tiene todas las palabras de la búsqueda (sin
 * tildes ni mayúsculas, sin "farmacia" ni "la"). Si alguno se llama
 * exactamente así, va solo: "San Martín" no pregunta por "San Martín 2".
 */
export function coincidencias<T extends Candidato>(
  candidatos: readonly T[],
  busqueda: string,
): T[] {
  const palabras = normalizado(busqueda)
    .split(" ")
    .filter((p) => p && !PALABRAS_DE_MAS.has(p));
  if (!palabras.length) return [];
  const limpio = (nombre: string) =>
    normalizado(nombre)
      .split(" ")
      .filter((p) => p && !PALABRAS_DE_MAS.has(p))
      .join(" ");
  const buscado = palabras.join(" ");
  const encontrados = candidatos.filter((c) => {
    const nombre = ` ${limpio(c.nombre)} `;
    return palabras.every((p) => nombre.includes(` ${p}`));
  });
  const exactos = encontrados.filter((c) => limpio(c.nombre) === buscado);
  return exactos.length === 1 ? exactos : encontrados;
}

/**
 * Pesos que dijo el usuario a centavos: 50000, "50.000", "50000,50",
 * "$ 1.234,56", "50 mil". Null si no es un importe positivo.
 */
export function aCentavos(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || valor <= 0) return null;
    return String(Math.round(valor * 100));
  }
  if (typeof valor !== "string") return null;
  let texto = valor.trim().toLowerCase().replace(/\$|\s/g, "");
  let multiplicador = 1n;
  const mil = /^(.*?)(mil|k)$/.exec(texto);
  if (mil) {
    texto = mil[1] ?? "";
    multiplicador = 1000n;
  }
  // "1.234,56" (miles con punto) o "1234.56" (decimal con punto).
  const conComa = /^(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/.exec(texto);
  const conPunto = /^(\d+)\.(\d{1,2})$/.exec(texto);
  const partes = conPunto
    ? { enteros: conPunto[1] ?? "", decimales: conPunto[2] ?? "" }
    : conComa
      ? {
          enteros: (conComa[1] ?? "").replace(/\./g, ""),
          decimales: conComa[2] ?? "",
        }
      : null;
  if (!partes || !partes.enteros) return null;
  const centavos =
    (BigInt(partes.enteros) * 100n + BigInt(partes.decimales.padEnd(2, "0"))) *
    multiplicador;
  return centavos > 0n ? centavos.toString() : null;
}

export type Periodo = "hoy" | "ayer" | "semana" | "mes" | "mes_pasado";

/** "AAAA-MM-DD" en Argentina (UTC-3, sin horario de verano). */
export function diaArgentino(fecha: Date) {
  return new Date(fecha.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

/** Desde y hasta (fechas de Argentina, inclusive) de un período. */
export function rangoDelPeriodo(periodo: Periodo, ahora: Date) {
  const hoy = diaArgentino(ahora);
  const [anio, mes, dia] = hoy.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const fecha = (a: number, m: number, d: number) =>
    new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10);
  switch (periodo) {
    case "hoy":
      return { desde: hoy, hasta: hoy };
    case "ayer":
      return {
        desde: fecha(anio, mes, dia - 1),
        hasta: fecha(anio, mes, dia - 1),
      };
    case "semana": {
      // Desde el lunes.
      const semana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
      return { desde: fecha(anio, mes, dia - ((semana + 6) % 7)), hasta: hoy };
    }
    case "mes":
      return { desde: fecha(anio, mes, 1), hasta: hoy };
    case "mes_pasado":
      return { desde: fecha(anio, mes - 1, 1), hasta: fecha(anio, mes, 0) };
  }
}

export const NOMBRE_DEL_PERIODO: Record<Periodo, string> = {
  hoy: "hoy",
  ayer: "ayer",
  semana: "esta semana",
  mes: "este mes",
  mes_pasado: "el mes pasado",
};

/**
 * Estados de los pedidos como se ven en la gestión de farmacia: preventa
 * (lib/preventa.ts) y catálogo online (lib/catalogo-online.ts).
 */
export const ESTADOS_DEL_PEDIDO: Record<string, string> = {
  PENDING: "Pendiente",
  IN_DELIVERY: "En reparto",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
  RECEIVED: "Por confirmar",
  CONFIRMED: "Confirmado",
  REJECTED: "Rechazado",
};

export const ESTADOS_DE_LA_OFERTA: Record<string, string> = {
  DRAFT: "borrador",
  PUBLISHED: "publicada",
  PAUSED: "pausada",
  FINISHED: "finalizada",
  ARCHIVED: "archivada",
};

/** "7/12" desde "2026-12-07". */
export const fechaCorta = (iso: string) =>
  `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/**
 * Qué acciones tienen sentido según el estado de la oferta (las mismas reglas
 * que OffersService.cambiarEstado, que es la autoridad).
 */
export function accionPosible(
  estado: string,
  accion: "publicar" | "pausar" | "reanudar" | "finalizar",
) {
  switch (accion) {
    case "publicar":
      return estado === "DRAFT";
    case "pausar":
      return estado === "PUBLISHED";
    case "reanudar":
      return estado === "PAUSED";
    case "finalizar":
      return estado === "PUBLISHED" || estado === "PAUSED";
  }
}

export const TEXTO_DE_AYUDA = [
  "Te puedo ayudar con:",
  "• Ventas: «armame una venta con 2 ibuprofeno 400 y un actron» (abro Ventas con el carrito cargado)",
  "• Cobros: «cobrale 50.000 en efectivo a Juan Pérez» (cuenta corriente)",
  "• Pagos: «pagale 120.000 por transferencia a Droguería del Sur»",
  "• Precios: «poné el shampoo Plusbelle a 2.500» (los medicamentos con PVP los actualiza el padrón)",
  "• Ofertas: «pausá la oferta de Bagó», «qué ofertas hay activas»",
  "• Archivos (📎): una factura de proveedor (va a Compras), mercadería para el stock (va a Inventario) o la lista de precios de un proveedor (te digo qué subió o bajó)",
  "• Clientes y proveedores: «quiero crear un cliente», «agregá el proveedor Droguería del Sur, CUIT 30-70000000-1»",
  "• Consultas: saldo de un cliente, stock y precio de un producto, lotes por vencer, la caja, cuánto le debemos a un proveedor, cuánto se vendió hoy.",
  "Antes de registrar algo te muestro el resumen para que lo confirmes.",
].join("\n");
