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
 * Si la variante con la que se encontraron productos es una sola palabra de
 * una búsqueda más larga («ibuprofeno» de «ibuprofeno 600»): lo encontrado
 * puede no ser lo pedido y conviene mirar también el padrón (SISTEMA-164).
 */
export function busquedaAflojada(texto: string, usada: string) {
  const completa = busquedasPosibles(texto)[0] ?? "";
  return !usada.includes(" ") && completa.includes(" ");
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
  if (encontrados.length) return exactos.length === 1 ? exactos : encontrados;
  // Con texto de más («deuda de juan perez», como a veces lo pasa la
  // IA): el que tiene el nombre entero dentro de la búsqueda, el más largo
  // (SISTEMA-137, de DRO-48).
  const dentro = candidatos
    .map((c) => ({ c, nombre: limpio(c.nombre) }))
    .filter(
      ({ nombre }) =>
        nombre.length >= 4 && ` ${buscado} `.includes(` ${nombre} `),
    )
    .sort((a, b) => b.nombre.length - a.nombre.length);
  const largo = dentro[0]?.nombre.length;
  return dentro.filter((d) => d.nombre.length === largo).map((d) => d.c);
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

/**
 * Lo que todavía no se entregó (SISTEMA-137: «¿qué pedidos están
 * pendientes?»): de preventa, pendientes y en reparto; del catálogo, por
 * confirmar y confirmados.
 */
export const SIN_ENTREGAR = [
  "PENDING",
  "IN_DELIVERY",
  "RECEIVED",
  "CONFIRMED",
] as const;

/**
 * Los estados de pedido que nombra el mensaje, o null si no nombra ninguno.
 * «Pendientes» o «sin entregar» son todos los que faltan entregar.
 */
export function estadosDelMensaje(mensaje: string): string[] | null {
  const texto = normalizado(mensaje);
  const reglas: [RegExp, string[]][] = [
    [/\b(en reparto|en camino|repartiendo|saliendo)\b/, ["IN_DELIVERY"]],
    [/\b(por confirmar|sin confirmar|nuevos?|recibidos?)\b/, ["RECEIVED"]],
    [/\b(confirmados?)\b/, ["CONFIRMED"]],
    [/\b(rechazados?)\b/, ["REJECTED"]],
    [/\b(cancelados?|anulados?)\b/, ["CANCELLED", "REJECTED"]],
    [
      /\b(pendientes?|sin entregar|por entregar|falta(n)? entregar|abiertos?|sin terminar)\b/,
      [...SIN_ENTREGAR],
    ],
    [/\b(entregados?|entregamos|entregaron)\b/, ["DELIVERED"]],
  ];
  return reglas.find(([regla]) => regla.test(texto))?.[1] ?? null;
}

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
  "• Compras: «cargá una compra a Droguería del Sur: 10 ibuprofeno 400 a 1.500, lote A12 vence 05/2027» (abro Nueva compra cargada)",
  "• Stock: «llegaron 20 ibuprofeno 400», «sacá 3 actron 600 que se rompieron» (abro Inventario)",
  "• Pagos: «pagale 120.000 por transferencia a Droguería del Sur»",
  "• Precios: «poné el shampoo Plusbelle a 2.500» (los medicamentos con PVP los actualiza el padrón)",
  "• Ofertas: «pausá la oferta de Bagó», «qué ofertas hay activas»",
  "• Archivos (📎): una factura de proveedor (va a Compras), mercadería para el stock (va a Inventario) o la lista de precios de un proveedor (te digo qué subió o bajó)",
  "• Clientes y proveedores: «quiero crear un cliente», «agregá el proveedor Droguería del Sur, CUIT 30-70000000-1»",
  "• Consultas: saldo de un cliente, stock y precio de un producto, lotes por vencer, la caja, cuánto le debemos a un proveedor, cuánto se vendió hoy.",
  "• Reportes: «¿cómo venimos este mes?», «¿qué producto vendo más?», «¿cuál me deja más ganancia?», «¿qué tengo con poco stock?», «¿qué vence en los próximos meses?», «¿qué cliente me debe más?», «¿a qué droguería le compramos más?», «¿qué compré más caro a un proveedor que a otro?», «¿qué vendí debajo del costo?», «¿cuánto vendí con factura?»",
  "Antes de registrar algo te muestro el resumen para que lo confirmes.",
].join("\n");

/**
 * Un saludo se contesta corto (SISTEMA-137, de DRO-48): la lista entera de
 * lo que hace va sólo si la pide («ayuda», «¿qué podés hacer?»).
 */
export const SALUDO =
  "¡Hola! ¿En qué te ayudo? Puedo contestarte saldos, stock, precios, la caja y reportes, y armar ventas, cobros, pagos y compras. Escribí «ayuda» para ver todo con ejemplos.";

/**
 * El texto normalizado y sin los errores de tipeo más comunes, para comparar
 * palabras (SISTEMA-146): «comoo» → «como», «conpra» → «compra», «kaja» →
 * «caja». Se aplica igual a los dos lados de la comparación.
 */
export function sinTipeos(texto: string) {
  return normalizado(texto)
    .replace(/([aeiou])\1+/g, "$1")
    .replace(/n([pb])/g, "m$1")
    .replace(/k([ei])/g, "qu$1")
    .replace(/k/g, "c");
}

/**
 * Un saludo suelto («hola», «buen día», «¿cómo andás?»), sin ningún pedido
 * (SISTEMA-146). Sólo a éste se le contesta el saludo: la IA a veces llama
 * «ayuda» a una pregunta de verdad y el usuario recibía un «¡Hola!».
 */
export function esSaludo(mensaje: string) {
  const texto = normalizado(mensaje);
  if (!texto || texto.split(" ").length > 6) return false;
  const sinSaludos = texto
    .replace(
      /\b(hola|holis|holaa+|buenas tardes|buenas noches|buenos dias|buen dia|buenas|buen|que tal|hey|ey|alo|como (estas|andas|va|te va)|todo bien|asistente|che|amigo|genio)\b/g,
      " ",
    )
    .trim();
  return sinSaludos === "";
}

/** «Gracias», «dale, perfecto»: un cierre, no un pedido (SISTEMA-146). */
export function esAgradecimiento(mensaje: string) {
  const texto = normalizado(mensaje);
  if (!texto || texto.split(" ").length > 6) return false;
  return (
    texto
      .replace(
        /\b(muchas|mil|graciass+|gracias|genial|perfecto|buenisimo|joya|dale|okey|oka|ok|listo|barbaro|excelente|bien|de nada|chau|nos vemos)\b/g,
        " ",
      )
      .trim() === ""
  );
}

export const DE_NADA = "¡De nada! Cuando necesites algo más, escribime.";

/** «Ayuda», «¿qué podés hacer?», «¿cómo funcionás?»: pide la lista entera. */
export function pideLaAyuda(mensaje: string) {
  return /\b(ayuda|ayudame|que (podes|puedes|sabes) hacer|que haces|como (funcionas|te uso|se usa)|para que servis|opciones|comandos)\b/.test(
    normalizado(mensaje),
  );
}

/**
 * Cuando no entiende (SISTEMA-137): una pregunta corta para que lo diga de
 * otra forma, no toda la lista de lo que hace.
 */
export const NO_TE_ENTENDI =
  "No te entendí. ¿Me lo decís de otra forma? Si es sobre un cliente, un producto o una venta, nombralo. Para ver todo lo que puedo hacer, escribí «ayuda».";

/**
 * «¿Está vencida?», «¿y cuánto debe?», «¿tiene compras sin pagar?»: una
 * pregunta corta sobre la cuenta corriente, sin nombrar al cliente, que
 * sigue lo que se venía hablando (SISTEMA-137).
 */
export function esSeguimientoDeCuenta(mensaje: string) {
  const texto = normalizado(mensaje);
  if (!texto || texto.split(" ").length > 10) return false;
  return /\b(vencid[oa]s?|vence|vencio|vencimientos?|debe|deuda|saldo|fiado|atrasad[oa]s?|al dia|sin pagar|pago|pagos|pagado)\b/.test(
    texto,
  );
}

/**
 * El cliente del que se venía hablando: el más reciente de la charla cuyo
 * nombre aparece entero en un turno (SISTEMA-137). Entre dos que entran en el
 * mismo turno gana el nombre más largo («Juan Pérez Gómez» antes que «Juan
 * Pérez»).
 */
export function clienteDeLaCharla(
  charla: readonly { texto: string }[],
  nombres: readonly string[],
): string | null {
  const candidatos = nombres
    .map((nombre) => ({ nombre, clave: normalizado(nombre) }))
    .filter((c) => c.clave.length >= 4)
    .sort((a, b) => b.clave.length - a.clave.length);
  for (const turno of [...charla].reverse()) {
    const texto = ` ${normalizado(turno.texto)} `;
    const hallado = candidatos.find((c) => texto.includes(` ${c.clave} `));
    if (hallado) return hallado.nombre;
  }
  return null;
}
