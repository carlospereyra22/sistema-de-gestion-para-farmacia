import { BadRequestException } from "@nestjs/common";
import {
  ENLACES_DE_SIEMPRE_DISENO,
  ENLACES_FIJOS_DISENO,
  LIMITES_DISENO,
  PAGINAS_DISENO,
  type ColoresDiseno,
  type ColorPropioDiseno,
  type DestinoDiseno,
  type EnlaceDiseno,
  type EnlaceFijoDiseno,
  type OrigenProductosDiseno,
} from "@gestion/contracts";

/**
 * Las piezas con las que se valida el diseño del catálogo (SISTEMA-139): cada
 * una deja limpio un dato o lo rechaza con un mensaje para quien edita.
 */

const L = LIMITES_DISENO;
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Colores de las barras (menú, avisos, arriba de todo, pie). */
export const COLORES_BARRA = [
  "BLANCO",
  "SUAVE",
  "MARCA",
  "DEGRADE",
  "ACENTO",
  "OSCURO",
] as const;

export type Objeto = Record<string, unknown>;

export const esObjeto = (valor: unknown): valor is Objeto =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

export function objeto(valor: unknown, que: string): Objeto {
  if (!esObjeto(valor)) throw new BadRequestException(`Revisá ${que}.`);
  return valor;
}

/** Texto sin espacios de más; vacío vale salvo que sea obligatorio. */
export function texto(
  valor: unknown,
  max: number,
  que: string,
  obligatorio = false,
  /** Los saltos de línea se respetan (textos largos). */
  conRenglones = false,
): string {
  if (valor !== undefined && valor !== null && typeof valor !== "string")
    throw new BadRequestException(`Revisá ${que}.`);
  const limpio = conRenglones
    ? (valor ?? "")
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((r) => r.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : (valor ?? "").replace(/\s+/g, " ").trim();
  if (obligatorio && !limpio) throw new BadRequestException(`Completá ${que}.`);
  if (limpio.length > max)
    throw new BadRequestException(
      `${que[0]!.toUpperCase()}${que.slice(1)} va hasta ${max} letras.`,
    );
  return limpio;
}

/** Uno de los valores de la lista; sin el dato, el primero (o el que se diga). */
export function uno<T extends string>(
  valor: unknown,
  lista: readonly T[],
  porDefecto: T,
  que: string,
): T {
  if (valor === undefined || valor === null || valor === "") return porDefecto;
  if (typeof valor !== "string" || !lista.includes(valor as T))
    throw new BadRequestException(`Elegí ${que} de la lista.`);
  return valor as T;
}

/** Un color propio (SISTEMA-140): hex de 6 dígitos, en minúsculas. */
export const HEX = /^#[0-9a-f]{6}$/i;

/** Uno de la lista o un color propio ("#1d4ed8"). */
export function unoOColor<T extends string>(
  valor: unknown,
  lista: readonly T[],
  porDefecto: T,
  que: string,
): T | ColorPropioDiseno {
  if (typeof valor === "string" && HEX.test(valor))
    return valor.toLowerCase() as ColorPropioDiseno;
  return uno(valor, lista, porDefecto, que);
}

/** Los colores propios del catálogo: los cinco válidos, o null. */
export function colores(valor: unknown): ColoresDiseno | null {
  if (valor === undefined || valor === null) return null;
  const c = objeto(valor, "los colores del catálogo");
  const color = (clave: keyof ColoresDiseno) => {
    const v = c[clave];
    if (typeof v !== "string" || !HEX.test(v))
      throw new BadRequestException("Revisá los colores del catálogo.");
    return v.toLowerCase() as ColorPropioDiseno;
  };
  return {
    principal: color("principal"),
    degrade1: color("degrade1"),
    degrade2: color("degrade2"),
    degrade3: color("degrade3"),
    acento: color("acento"),
  };
}

export const siNo = (valor: unknown, porDefecto: boolean) =>
  typeof valor === "boolean" ? valor : porDefecto;

export function entero(
  valor: unknown,
  min: number,
  max: number,
  porDefecto: number,
  que: string,
) {
  if (valor === undefined || valor === null) return porDefecto;
  if (
    typeof valor !== "number" ||
    !Number.isInteger(valor) ||
    valor < min ||
    valor > max
  )
    throw new BadRequestException(`${que} va de ${min} a ${max}.`);
  return valor;
}

export function lista(valor: unknown, max: number, que: string): unknown[] {
  if (valor === undefined || valor === null) return [];
  if (!Array.isArray(valor)) throw new BadRequestException(`Revisá ${que}.`);
  if (valor.length > max)
    throw new BadRequestException(`Podés poner hasta ${max} ${que}.`);
  return valor;
}

/** Ids sin repetir, en minúscula. */
export function ids(valor: unknown, max: number, que: string): string[] {
  const elegidos = [
    ...new Set(
      lista(valor, max, que).map((id) => {
        if (typeof id !== "string" || !UUID.test(id))
          throw new BadRequestException(`Elegí ${que} de la lista.`);
        return id.toLowerCase();
      }),
    ),
  ];
  return elegidos;
}

/**
 * Qué enlaces fijos del catálogo no van en la barra (SISTEMA-143). Sin la
 * lista (diseños de antes), sale de la llave "Enlaces de siempre". La llave
 * se sigue mandando: apagada si están ocultos los cinco de siempre.
 */
export function enlacesFijos(e: Objeto): {
  enlacesDeSiempre: boolean;
  enlacesOcultos: EnlaceFijoDiseno[];
} {
  const ocultos: EnlaceFijoDiseno[] =
    e.enlacesOcultos === undefined || e.enlacesOcultos === null
      ? siNo(e.enlacesDeSiempre, true)
        ? []
        : [...ENLACES_DE_SIEMPRE_DISENO]
      : enlacesElegidos(e.enlacesOcultos, "los enlaces que se ven");
  return {
    enlacesDeSiempre: !ENLACES_DE_SIEMPRE_DISENO.every((x) =>
      ocultos.includes(x),
    ),
    enlacesOcultos: ocultos,
  };
}

/** Una lista de enlaces fijos: sin repetir y en el orden de la barra. */
export function enlacesElegidos(
  valor: unknown,
  que: string,
): EnlaceFijoDiseno[] {
  const elegidos = lista(valor, ENLACES_FIJOS_DISENO.length, que).map((v) =>
    uno(v, ENLACES_FIJOS_DISENO, "INICIO", que),
  );
  return ENLACES_FIJOS_DISENO.filter((x) => elegidos.includes(x));
}

/** Id de una imagen subida (se revisa que exista al guardar). */
export function imagen(valor: unknown, obligatoria: boolean, que: string) {
  if (valor === undefined || valor === null || valor === "") {
    if (obligatoria) throw new BadRequestException(`Subí la imagen de ${que}.`);
    return null;
  }
  if (typeof valor !== "string" || !UUID.test(valor))
    throw new BadRequestException(`Volvé a subir la imagen de ${que}.`);
  return valor.toLowerCase();
}

export const TIPOS_DE_IDS = [
  "OFFER",
  "LABORATORY",
  "CATEGORY",
  "PRODUCT",
] as const;
export type TipoDeIds = (typeof TIPOS_DE_IDS)[number];
export const esTipoDeIds = (tipo: unknown): tipo is TipoDeIds =>
  (TIPOS_DE_IDS as readonly unknown[]).includes(tipo);

export const QUE_ELEGIR: Record<TipoDeIds, string> = {
  OFFER: "las ofertas",
  LABORATORY: "los laboratorios",
  CATEGORY: "las categorías",
  PRODUCT: "los productos",
};

/** A dónde lleva un elemento. Null: a ningún lado. */
export function destinoDiseno(valor: unknown, que: string): DestinoDiseno {
  if (valor === undefined || valor === null) return null;
  const d = objeto(valor, `a dónde lleva ${que}`);
  if (esTipoDeIds(d.tipo)) {
    const valores = ids(d.valores, L.destinos, QUE_ELEGIR[d.tipo]);
    if (!valores.length)
      throw new BadRequestException(
        `Elegí ${QUE_ELEGIR[d.tipo]} a los que lleva ${que}.`,
      );
    return { tipo: d.tipo, valores };
  }
  switch (d.tipo) {
    case "ALL_OFFERS":
      return { tipo: "ALL_OFFERS" };
    case "SEARCH":
      return {
        tipo: "SEARCH",
        texto: texto(d.texto, 80, `la búsqueda de ${que}`, true),
      };
    case "PAGINA":
      return {
        tipo: "PAGINA",
        pagina: uno(d.pagina, PAGINAS_DISENO, "INICIO", "la página"),
      };
    case "TEXTO":
      return {
        tipo: "TEXTO",
        titulo: texto(
          d.titulo,
          L.titulo,
          `el título del texto de ${que}`,
          true,
        ),
        texto: texto(d.texto, L.texto, `el texto de ${que}`, true, true),
      };
    case "ENLACE": {
      const url = texto(d.url, L.url, `la dirección de ${que}`, true);
      let valida = false;
      try {
        valida = new URL(url).protocol === "https:";
      } catch {
        valida = false;
      }
      if (!valida)
        throw new BadRequestException(
          `La dirección de ${que} tiene que empezar con https://`,
        );
      return { tipo: "ENLACE", url };
    }
    default:
      throw new BadRequestException(`Elegí a dónde lleva ${que}.`);
  }
}

/**
 * De dónde salen los productos de una sección. Sin elegir todavía (se está
 * armando) se guarda, pero el cliente no ve la sección (`origenCompleto`).
 */
export function origenProductos(valor: unknown): OrigenProductosDiseno {
  const d = objeto(valor, "de dónde salen los productos");
  if (esTipoDeIds(d.tipo))
    return {
      tipo: d.tipo,
      valores: ids(d.valores, L.destinos, QUE_ELEGIR[d.tipo]),
    };
  if (d.tipo === "ALL_OFFERS") return { tipo: "ALL_OFFERS" };
  if (d.tipo === "SEARCH")
    return {
      tipo: "SEARCH",
      texto: texto(d.texto, 80, "la búsqueda de la sección"),
    };
  throw new BadRequestException(
    "Elegí de dónde salen los productos de la sección.",
  );
}

/** Un botón con su destino; null sin botón. */
export function boton(valor: unknown, que: string) {
  return esObjeto(valor)
    ? {
        texto: texto(valor.texto, L.textoCorto, que, true),
        destino: destinoDiseno(valor.destino, que),
      }
    : null;
}

/** Enlaces de un submenú o de una columna del pie (SISTEMA-189). */
export function enlaces(
  valor: unknown,
  max: number,
  donde: string,
): EnlaceDiseno[] {
  return lista(valor, max, `enlaces en ${donde}`).map((item, n) => {
    const que = `el enlace ${n + 1} de ${donde}`;
    const e = objeto(item, que);
    return {
      texto: texto(e.texto, L.textoCorto, `el texto de ${que}`, true),
      destino: destinoDiseno(e.destino, que),
    };
  });
}
