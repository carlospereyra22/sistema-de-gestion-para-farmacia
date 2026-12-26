import {
  BASES_DE_PRISMA,
  ESTADOS_DE_TRABAJO,
  TIPOS_DE_TRABAJO,
  USOS_DE_RECETA,
  type AvisoDeOptica,
  type BaseDePrisma,
  type EstadoDeTrabajo,
  type GraduacionDeOjo,
  type GraduacionDeReceta,
  type TipoDeTrabajo,
  type UsoDeReceta,
} from "@gestion/contracts";

import { fechaCorta } from "./finanzas";

/** Textos y cuentas de una óptica (SISTEMA-206). */
export const nombreDeUso = (uso: UsoDeReceta) =>
  USOS_DE_RECETA.find(({ codigo }) => codigo === uso)?.nombre ?? "Receta";
export const nombreDeEstado = (estado: EstadoDeTrabajo) =>
  ESTADOS_DE_TRABAJO.find(({ codigo }) => codigo === estado)?.nombre ?? estado;
export const nombreDeTipoDeTrabajo = (tipo: TipoDeTrabajo) =>
  TIPOS_DE_TRABAJO.find(({ codigo }) => codigo === tipo)?.nombre ?? "Trabajo";
export const nombreDeBase = (base: BaseDePrisma) =>
  BASES_DE_PRISMA.find(({ codigo }) => codigo === base)?.nombre ?? "";

export type CampoDeOjo = Exclude<keyof GraduacionDeOjo, "base">;

/** Cada medida se guarda en un entero: `divisor` dice en qué unidad chica. */
export const MEDIDAS: Record<
  CampoDeOjo,
  {
    titulo: string;
    nombre: string;
    divisor: 1 | 10 | 100;
    /** Lleva siempre el + o el − a la vista. */
    signo?: true;
    ejemplo: string;
    ayuda?: string;
  }
> = {
  esfera: {
    titulo: "Esfera",
    nombre: "Esfera",
    divisor: 100,
    signo: true,
    ejemplo: "-2,25",
  },
  cilindro: {
    titulo: "Cilindro",
    nombre: "Cilindro",
    divisor: 100,
    signo: true,
    ejemplo: "-0,75",
  },
  eje: { titulo: "Eje", nombre: "Eje", divisor: 1, ejemplo: "180" },
  adicion: {
    titulo: "Adición",
    nombre: "Adición",
    divisor: 100,
    signo: true,
    ejemplo: "+2,00",
  },
  distancia: {
    titulo: "Dist. pupilar",
    nombre: "Distancia pupilar",
    divisor: 10,
    ejemplo: "31,5",
  },
  altura: {
    titulo: "Altura",
    nombre: "Altura",
    divisor: 10,
    ejemplo: "18",
  },
  prisma: {
    titulo: "Prisma",
    nombre: "Prisma",
    divisor: 100,
    ejemplo: "1,00",
  },
  curvaBase: {
    titulo: "Curva base",
    nombre: "Curva base",
    divisor: 100,
    ejemplo: "8,60",
  },
  diametro: {
    titulo: "Diámetro",
    nombre: "Diámetro",
    divisor: 10,
    ejemplo: "14,2",
  },
};

export const DE_ANTEOJOS = [
  "esfera",
  "cilindro",
  "eje",
  "adicion",
  "distancia",
] as const satisfies readonly CampoDeOjo[];
/** Las que casi nunca vienen: se muestran si se piden o si están cargadas. */
export const MENOS_USADAS = [
  "altura",
  "prisma",
] as const satisfies readonly CampoDeOjo[];
export const DE_CONTACTO = [
  "esfera",
  "cilindro",
  "eje",
  "adicion",
  "curvaBase",
  "diametro",
] as const satisfies readonly CampoDeOjo[];

export const camposDelUso = (uso: UsoDeReceta): readonly CampoDeOjo[] =>
  uso === "CONTACTO" ? DE_CONTACTO : [...DE_ANTEOJOS, ...MENOS_USADAS];

const decimalesDe = (divisor: number) =>
  divisor === 100 ? 2 : divisor === 10 ? 1 : 0;

/**
 * «-2,25», «+1.5» o «neutro» en la unidad chica. `null` si está vacío y
 * `undefined` si no se entiende: nada se adivina en una graduación.
 */
export function leerMedida(
  texto: string,
  divisor: 1 | 10 | 100,
): number | null | undefined {
  const limpio = texto.trim().replace("−", "-").replace(/\s/g, "");
  if (!limpio) return null;
  if (/^(n|neutro|pl|plano)$/i.test(limpio)) return 0;
  const partes = /^([+-]?)(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(limpio);
  if (!partes) return undefined;
  const decimales = decimalesDe(divisor);
  const detras = partes[3] ?? "";
  if (Number(detras.slice(decimales) || 0)) return undefined;
  const valor =
    Number(partes[2]) * divisor +
    Number(detras.slice(0, decimales).padEnd(decimales, "0") || 0);
  return partes[1] === "-" && valor ? -valor : valor;
}

/** Una medida guardada, para el campo: -225 → «-2,25»; 200 → «+2,00». */
export function escribirMedida(
  valor: number | null,
  { divisor, signo }: { divisor: 1 | 10 | 100; signo?: true },
): string {
  if (valor === null) return "";
  const texto = (Math.abs(valor) / divisor)
    .toFixed(divisor === 100 ? 2 : divisor === 10 && valor % 10 ? 1 : 0)
    .replace(".", ",");
  return `${valor < 0 ? "-" : signo && valor ? "+" : ""}${texto}`;
}

/** Igual, para leer o imprimir: con el signo menos de verdad. */
export const medida = (campo: CampoDeOjo, valor: number | null) =>
  valor === null
    ? "—"
    : `${escribirMedida(valor, MEDIDAS[campo]).replace("-", "−")}${campo === "eje" ? "°" : ""}`;

export type OjoEscrito = Record<CampoDeOjo, string> & {
  base: BaseDePrisma | "";
};
export type GraduacionEscrita = {
  od: OjoEscrito;
  oi: OjoEscrito;
  distanciaTotal: string;
  colorDeContacto: string;
};

const CAMPOS = Object.keys(MEDIDAS) as CampoDeOjo[];

const ojoEscrito = (ojo?: GraduacionDeOjo) =>
  ({
    ...Object.fromEntries(
      CAMPOS.map((campo) => [
        campo,
        ojo ? escribirMedida(ojo[campo], MEDIDAS[campo]) : "",
      ]),
    ),
    base: ojo?.base ?? "",
  }) as OjoEscrito;

export const graduacionParaEscribir = (
  g?: GraduacionDeReceta,
): GraduacionEscrita => ({
  od: ojoEscrito(g?.od),
  oi: ojoEscrito(g?.oi),
  distanciaTotal: escribirMedida(g?.distanciaTotal ?? null, { divisor: 10 }),
  colorDeContacto: g?.colorDeContacto ?? "",
});

/**
 * Lo escrito, listo para guardar, o qué no se entiende. Sólo va lo que se ve
 * para ese uso; los rangos los revisa la API, que dice cuál está mal.
 */
export function graduacionEscrita(
  g: GraduacionEscrita,
  uso: UsoDeReceta,
): { graduacion: GraduacionDeReceta } | { error: string } {
  const suyos = camposDelUso(uso);
  const ojos: Partial<Record<"od" | "oi", GraduacionDeOjo>> = {};
  for (const [ojo, deQue] of [
    ["od", "del ojo derecho"],
    ["oi", "del ojo izquierdo"],
  ] as const) {
    const leido = { base: null } as GraduacionDeOjo;
    for (const campo of CAMPOS) {
      const { divisor, nombre, ejemplo } = MEDIDAS[campo];
      const valor = suyos.includes(campo)
        ? leerMedida(g[ojo][campo], divisor)
        : null;
      if (valor === undefined)
        return {
          error: `Revisá ${nombre.toLocaleLowerCase("es")} ${deQue}: va, por ejemplo, ${ejemplo}.`,
        };
      // «0» en adición o prisma es que no lleva.
      leido[campo] =
        !valor && (campo === "adicion" || campo === "prisma") ? null : valor;
    }
    if (uso !== "CONTACTO") leido.base = g[ojo].base || null;
    ojos[ojo] = leido;
  }
  const distanciaTotal =
    uso === "CONTACTO" ? null : leerMedida(g.distanciaTotal, 10);
  if (distanciaTotal === undefined)
    return { error: "Revisá la distancia entre pupilas: por ejemplo, 63." };
  if (
    ![ojos.od!, ojos.oi!].some((ojo) =>
      CAMPOS.some((campo) => ojo[campo] !== null),
    )
  )
    return { error: "Cargá la graduación de al menos un ojo." };
  return {
    graduacion: {
      od: ojos.od!,
      oi: ojos.oi!,
      distanciaTotal,
      colorDeContacto: (uso === "CONTACTO" && g.colorDeContacto.trim()) || null,
    },
  };
}

/** La misma graduación con el cilindro del otro signo. */
export function transponer(ojo: GraduacionDeOjo): GraduacionDeOjo | null {
  if (!ojo.cilindro || ojo.eje === null) return null;
  return {
    ...ojo,
    esfera: (ojo.esfera ?? 0) + ojo.cilindro,
    cilindro: -ojo.cilindro,
    eje: ojo.eje > 90 ? ojo.eje - 90 : ojo.eje + 90,
  };
}

/** La esfera para ver de cerca: la de lejos más la adición. */
export const esferaDeCerca = (ojo: GraduacionDeOjo) =>
  ojo.adicion ? (ojo.esfera ?? 0) + ojo.adicion : null;

/** «−2,25 −0,75 × 180° Ad +2,00». */
export const ojoEnTexto = (ojo: GraduacionDeOjo) =>
  [
    ojo.esfera === null ? null : medida("esfera", ojo.esfera),
    ojo.cilindro
      ? `${medida("cilindro", ojo.cilindro)} × ${medida("eje", ojo.eje)}`
      : null,
    ojo.adicion ? `Ad ${medida("adicion", ojo.adicion)}` : null,
  ]
    .filter(Boolean)
    .join(" ") || "—";

export const graduacionEnTexto = (g: GraduacionDeReceta) =>
  `OD ${ojoEnTexto(g.od)} · OI ${ojoEnTexto(g.oi)}`;

export type TonoDeTrabajo = "rojo" | "ambar" | "verde" | "marca" | "gris";
export const TONO_DE_ESTADO: Record<EstadoDeTrabajo, TonoDeTrabajo> = {
  A_PEDIR: "ambar",
  EN_LABORATORIO: "marca",
  LISTO: "verde",
  ENTREGADO: "gris",
  ANULADO: "rojo",
};

/** Cómo viene con la fecha prometida; null si no hay nada que decir. */
export function cuandoSeEntrega(
  estado: EstadoDeTrabajo,
  dias: number | null,
): { texto: string; tono: TonoDeTrabajo } | null {
  // Listo, lo que falta es que lo pasen a buscar: la fecha ya no dice nada.
  if (dias === null || (estado !== "A_PEDIR" && estado !== "EN_LABORATORIO"))
    return null;
  const cantidad = Math.abs(dias) === 1 ? "1 día" : `${Math.abs(dias)} días`;
  if (dias < 0) return { texto: `Atrasado ${cantidad}`, tono: "rojo" };
  if (dias === 0) return { texto: "Para hoy", tono: "ambar" };
  return {
    texto: dias === 1 ? "Para mañana" : `En ${cantidad}`,
    tono: dias <= 2 ? "ambar" : "gris",
  };
}

/** A qué se puede pasar desde cada estado; el primero es lo más común. */
export const PASOS: Record<
  EstadoDeTrabajo,
  readonly { estado: Exclude<EstadoDeTrabajo, "ANULADO">; texto: string }[]
> = {
  A_PEDIR: [
    { estado: "EN_LABORATORIO", texto: "Ya lo mandé" },
    { estado: "LISTO", texto: "Ya está listo" },
  ],
  EN_LABORATORIO: [{ estado: "LISTO", texto: "Llegó: está listo" }],
  LISTO: [{ estado: "ENTREGADO", texto: "Entregar" }],
  ENTREGADO: [],
  ANULADO: [],
};
/** Por si se tocó de más. */
export const PASO_ATRAS: Partial<
  Record<EstadoDeTrabajo, Exclude<EstadoDeTrabajo, "ANULADO">>
> = {
  EN_LABORATORIO: "A_PEDIR",
  LISTO: "EN_LABORATORIO",
  ENTREGADO: "LISTO",
};

/** Lo que paga el cliente: el total menos lo de la obra social. */
export const aCargoDelCliente = (t: {
  totalMinor: string;
  coberturaMinor: string;
}) => BigInt(t.totalMinor) - BigInt(t.coberturaMinor);

/** Cuánto hace o cuánto falta, dicho según el aviso. */
export function cuandoDelAviso(
  aviso: AvisoDeOptica,
  { dias, fecha }: { dias: number; fecha: string },
): { texto: string; tono: TonoDeTrabajo } {
  const n = Math.abs(dias);
  const cantidad = n === 1 ? "1 día" : `${n} días`;
  if (aviso === "RETIRAR")
    return {
      texto: dias >= 0 ? "Listo desde hoy" : `Listo hace ${cantidad}`,
      tono: n > 15 ? "rojo" : n > 7 ? "ambar" : "verde",
    };
  if (aviso === "ATRASADOS")
    return dias < 0
      ? { texto: `Atrasado ${cantidad}`, tono: "rojo" }
      : { texto: "Para hoy", tono: "ambar" };
  if (dias < 0)
    return {
      texto:
        n <= 60
          ? `Le tocaba hace ${cantidad}`
          : `Le tocaba el ${fechaCorta(fecha)}`,
      tono: "rojo",
    };
  return {
    texto: dias === 0 ? "Le toca hoy" : `Le toca en ${cantidad}`,
    tono: "ambar",
  };
}
