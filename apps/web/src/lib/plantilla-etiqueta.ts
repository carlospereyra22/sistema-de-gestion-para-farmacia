import { MEDIDA_DE_FORMA } from "./formas-de-etiqueta";
import {
  BLOQUES_DE_ETIQUETA,
  LIMITES_DE_ETIQUETA as LIMITES,
  type BloqueDeEtiqueta,
  type EstiloDeBloque,
  type MedidaDeEtiqueta,
  type OfertaDeEtiqueta,
  type PlantillaDeEtiqueta,
} from "@gestion/contracts";

// Diseño de la etiqueta de códigos internos (SISTEMA-208): qué lleva, en qué
// orden y cómo se ve. Lo guarda la API por empresa; acá, los diseños listos y
// las cuentas de cuántas entran en la hoja.

export const NOMBRE_DE_BLOQUE: Record<BloqueDeEtiqueta, string> = {
  logo: "Logo",
  empresa: "Tu empresa",
  nombre: "Nombre",
  presentacion: "Presentación",
  marca: "Marca",
  barras: "Código de barras",
  codigo: "Número",
  precio: "Precio",
  texto: "Texto propio",
};

const bloque = (
  tipo: BloqueDeEtiqueta,
  extra: Partial<EstiloDeBloque> = {},
): EstiloDeBloque => ({
  tipo,
  visible: true,
  letra: 100,
  negrita: false,
  alinear: "centro",
  mitad: false,
  destacar: "no",
  ...extra,
});

/** Los que faltan van apagados, al final y en el orden de siempre. */
export const completarBloques = (
  bloques: readonly EstiloDeBloque[],
): EstiloDeBloque[] => [
  ...bloques,
  ...BLOQUES_DE_ETIQUETA.filter(
    (tipo) => !bloques.some((b) => b.tipo === tipo),
  ).map((tipo) => bloque(tipo, { visible: false, negrita: tipo === "precio" })),
];

/** La franja de oferta la pone la persona, en los productos que quiera. */
export const OFERTA_INICIAL: OfertaDeEtiqueta = {
  visible: false,
  lugar: "arriba",
  texto: "OFERTA",
  color: "#facc15",
};

/** La etiqueta de siempre: nombre, barras y número. */
export const PLANTILLA_INICIAL: PlantillaDeEtiqueta = {
  bloques: completarBloques([
    bloque("nombre"),
    bloque("barras"),
    bloque("codigo"),
  ]),
  texto: "",
  renglones: 2,
  centavos: false,
  logoConNombre: "no",
  oferta: OFERTA_INICIAL,
  forma: "rectangulo",
  color: "#000000",
  borde: "corte",
  tipografia: "normal",
  tamano: "chica",
  medida: MEDIDA_DE_FORMA.rectangulo,
};

/** Una guardada antes de que existiera algún dato lo toma del original. */
export const completarPlantilla = (
  guardada: Partial<PlantillaDeEtiqueta>,
): PlantillaDeEtiqueta => ({
  ...PLANTILLA_INICIAL,
  ...guardada,
  bloques: completarBloques(
    (guardada.bloques ?? PLANTILLA_INICIAL.bloques).map((b) =>
      bloque(b.tipo, b),
    ),
  ),
});

type DisenoListo = { nombre: string } & Pick<
  PlantillaDeEtiqueta,
  "bloques" | "renglones" | "forma" | "borde" | "tamano"
> &
  Partial<Pick<PlantillaDeEtiqueta, "medida" | "tipografia" | "logoConNombre">>;
const listo = (
  nombre: string,
  forma: PlantillaDeEtiqueta["forma"],
  tamano: PlantillaDeEtiqueta["tamano"],
  bloques: EstiloDeBloque[],
  extra: Partial<DisenoListo> = {},
): DisenoListo => ({
  nombre,
  forma,
  tamano,
  bloques: completarBloques(bloques),
  renglones: 1,
  borde: forma === "rectangulo" ? "corte" : "linea",
  ...(tamano === "medida" && { medida: MEDIDA_DE_FORMA[forma] }),
  ...extra,
});

/** Con logo hace falta un poco más de alto. */
const CON_LOGO = { ancho: 66, alto: 42, margen: 8, separacion: 2 };

/** Para empezar de algo hecho. El color es el de la empresa; el texto queda. */
export const DISENOS_LISTOS: readonly DisenoListo[] = [
  listo("Clásica", "rectangulo", "chica", PLANTILLA_INICIAL.bloques, {
    renglones: 2,
  }),
  listo("Con precio", "rectangulo", "chica", [
    bloque("precio", { negrita: true }),
    bloque("nombre"),
    bloque("barras", { letra: 85 }),
    bloque("codigo", { letra: 90 }),
  ]),
  listo("Encabezado", "redondeada", "mediana", [
    bloque("nombre", { negrita: true, destacar: "franja" }),
    bloque("precio", { negrita: true, letra: 140 }),
    bloque("barras", { letra: 60 }),
    bloque("codigo", { letra: 80 }),
  ]),
  listo(
    "Góndola",
    "redondeada",
    "grande",
    [
      bloque("nombre", { negrita: true, letra: 110, alinear: "izquierda" }),
      bloque("presentacion", { alinear: "izquierda" }),
      bloque("precio", { negrita: true, letra: 200, destacar: "franja" }),
      bloque("barras", { letra: 45 }),
      bloque("codigo", { letra: 75 }),
    ],
    { renglones: 1 },
  ),
  listo("Hoja", "hoja", "medida", [
    bloque("nombre", { negrita: true }),
    bloque("barras", { letra: 75 }),
    bloque("codigo", { letra: 80 }),
    bloque("precio", { negrita: true, letra: 130, destacar: "franja" }),
  ]),
  listo("Cápsula", "capsula", "medida", [
    bloque("nombre", { negrita: true }),
    bloque("barras", { letra: 60 }),
    bloque("codigo", { letra: 80, mitad: true }),
    bloque("precio", {
      negrita: true,
      mitad: true,
      destacar: "pastilla",
    }),
  ]),
  listo("Cupón", "cupon", "medida", [
    bloque("empresa", { negrita: true, letra: 90, destacar: "franja" }),
    bloque("nombre"),
    bloque("precio", { negrita: true, letra: 150, destacar: "color" }),
    bloque("barras", { letra: 55 }),
    bloque("codigo", { letra: 75 }),
  ]),
  listo(
    "Colgante",
    "colgante",
    "medida",
    [
      bloque("nombre", { negrita: true }),
      bloque("precio", { negrita: true, letra: 140, destacar: "pastilla" }),
      bloque("barras", { letra: 60 }),
      bloque("codigo", { letra: 80 }),
    ],
    { renglones: 2 },
  ),
  listo(
    "Óvalo",
    "redonda",
    "medida",
    [
      bloque("nombre", { negrita: true }),
      bloque("precio", { negrita: true, letra: 160, destacar: "color" }),
      bloque("barras", { letra: 60 }),
      bloque("codigo", { letra: 80 }),
    ],
    { medida: { ancho: 70, alto: 42, margen: 8, separacion: 2 } },
  ),
  listo(
    "Redonda",
    "redonda",
    "medida",
    [
      bloque("empresa", { negrita: true, letra: 110, destacar: "franja" }),
      bloque("nombre", { negrita: true, letra: 110 }),
      bloque("precio", { negrita: true, letra: 170, destacar: "color" }),
      bloque("barras", { letra: 75 }),
      bloque("codigo", { letra: 90 }),
    ],
    { renglones: 2 },
  ),
  listo(
    "Sello",
    "sello",
    "medida",
    [
      bloque("nombre", { negrita: true, letra: 120 }),
      bloque("precio", { negrita: true, letra: 210, destacar: "franja" }),
      bloque("barras", { letra: 75 }),
      bloque("codigo", { letra: 90 }),
    ],
    { renglones: 2 },
  ),
  listo(
    "Completa",
    "rectangulo",
    "grande",
    [
      bloque("empresa", { negrita: true, letra: 90, destacar: "franja" }),
      bloque("nombre", { negrita: true }),
      bloque("presentacion", { mitad: true }),
      bloque("marca", { mitad: true }),
      bloque("barras", { letra: 70 }),
      bloque("codigo", { mitad: true, letra: 85 }),
      bloque("precio", { mitad: true, negrita: true }),
    ],
    { renglones: 2 },
  ),
];

/** Los que llevan el logo de la empresa (pedido del usuario). */
export const DISENOS_CON_LOGO: readonly DisenoListo[] = [
  listo(
    "Marca",
    "redondeada",
    "medida",
    [
      bloque("logo"),
      bloque("empresa", { negrita: true, letra: 120, destacar: "franja" }),
      bloque("nombre", { negrita: true }),
      bloque("precio", { negrita: true, letra: 140, destacar: "color" }),
      bloque("barras", { letra: 50 }),
      bloque("codigo", { letra: 75 }),
    ],
    { logoConNombre: "lado", medida: CON_LOGO },
  ),
  listo(
    "Vidriera",
    "redondeada",
    "medida",
    [
      bloque("logo", { mitad: true, letra: 110 }),
      bloque("precio", {
        mitad: true,
        negrita: true,
        letra: 140,
        destacar: "color",
      }),
      bloque("nombre", { negrita: true, destacar: "franja" }),
      bloque("barras", { letra: 70 }),
      bloque("codigo", { letra: 75 }),
    ],
    { medida: CON_LOGO },
  ),
  listo(
    "Vale",
    "cupon",
    "medida",
    [
      bloque("logo", { letra: 90 }),
      bloque("empresa", { negrita: true, letra: 110, destacar: "color" }),
      bloque("nombre"),
      bloque("barras", { letra: 50 }),
      bloque("codigo", { letra: 75 }),
      bloque("precio", { negrita: true, letra: 140, destacar: "franja" }),
    ],
    { logoConNombre: "lado", medida: CON_LOGO },
  ),
  listo(
    "Boutique",
    "colgante",
    "medida",
    [
      bloque("logo", { mitad: true, letra: 130 }),
      bloque("precio", { mitad: true, negrita: true, destacar: "pastilla" }),
      bloque("nombre", { negrita: true }),
      bloque("barras", { letra: 55 }),
      bloque("codigo", { letra: 75 }),
    ],
    { renglones: 2, medida: CON_LOGO },
  ),
  listo(
    "Medalla",
    "redonda",
    "medida",
    [
      bloque("logo", { letra: 120 }),
      bloque("empresa", { negrita: true, letra: 90, destacar: "franja" }),
      bloque("nombre", { negrita: true }),
      bloque("barras", { letra: 65 }),
      bloque("codigo", { letra: 80 }),
      bloque("precio", { negrita: true, letra: 150, destacar: "franja" }),
    ],
    { logoConNombre: "arriba", renglones: 2 },
  ),
  listo(
    "Insignia",
    "sello",
    "medida",
    [
      bloque("logo", { letra: 130 }),
      bloque("nombre", { negrita: true }),
      bloque("precio", { negrita: true, letra: 170, destacar: "franja" }),
      bloque("barras", { letra: 60 }),
      bloque("codigo", { letra: 80 }),
    ],
    { renglones: 2 },
  ),
];

/** Logo y nombre de la empresa en un mismo lugar: el del nombre. */
export const logoJunto = ({
  logoConNombre = "no",
  bloques,
}: PlantillaDeEtiqueta) =>
  logoConNombre !== "no" &&
  (["logo", "empresa"] as const).every((tipo) =>
    bloques.some((b) => b.tipo === tipo && b.visible),
  )
    ? logoConNombre
    : undefined;

/** Los que ocupan un lugar propio: junto al nombre, el logo no cuenta. */
export const bloquesConLugar = (plantilla: PlantillaDeEtiqueta) =>
  logoJunto(plantilla)
    ? plantilla.bloques.map((b) =>
        b.tipo === "logo" ? { ...b, visible: false } : b,
      )
    : plantilla.bloques;

/** Cambia el orden o el lugar de los datos sin apagar el logo que va junto. */
export function reordenar(
  plantilla: PlantillaDeEtiqueta,
  cambiar: (bloques: EstiloDeBloque[]) => EstiloDeBloque[] | undefined,
) {
  const logo = plantilla.bloques.find((b) => b.tipo === "logo");
  return cambiar(bloquesConLugar(plantilla))?.map((b) =>
    b.tipo === "logo" && logo ? { ...b, visible: logo.visible } : b,
  );
}

/** El diseño que hay con uno de los listos puesto. */
export function aplicarDiseno(
  actual: PlantillaDeEtiqueta,
  listo: DisenoListo,
  color = actual.color,
): PlantillaDeEtiqueta {
  const { bloques, renglones, forma, borde, tamano } = listo;
  return {
    ...actual,
    bloques,
    renglones,
    forma,
    borde,
    tamano,
    color,
    medida: listo.medida ?? actual.medida,
    tipografia: listo.tipografia ?? "normal",
    logoConNombre: listo.logoConNombre ?? "no",
  };
}

const veces = (hoja: number, lado: number, medida: MedidaDeEtiqueta) =>
  Math.max(
    0,
    Math.floor(
      (hoja - 2 * medida.margen + medida.separacion) /
        (lado + medida.separacion) +
        1e-6,
    ),
  );

/** Cuántas columnas y filas de esa medida entran en una A4. */
export const enLaHoja = (medida: MedidaDeEtiqueta) => ({
  columnas: veces(LIMITES.hoja.ancho, medida.ancho, medida),
  filas: veces(LIMITES.hoja.alto, medida.alto, medida),
});

/** Por qué no se puede guardar o imprimir; vacío si está bien. */
export function problemaDelDiseno(plantilla: PlantillaDeEtiqueta) {
  if (!plantilla.bloques.some((b) => b.visible))
    return "Prendé al menos un dato para la etiqueta.";
  const { columnas, filas } = enLaHoja(plantilla.medida);
  return columnas && filas
    ? ""
    : "La etiqueta a medida no entra en la hoja A4: achicá la medida o el margen.";
}

/** Los renglones de la etiqueta: dos medios seguidos comparten uno. */
export function renglonesDe(bloques: readonly EstiloDeBloque[]) {
  const visibles = bloques.filter((b) => b.visible);
  const renglones: EstiloDeBloque[][] = [];
  for (let i = 0; i < visibles.length; i++) {
    const uno = visibles[i]!;
    const otro = visibles[i + 1];
    if (uno.mitad && otro?.mitad) {
      renglones.push([uno, otro]);
      i++;
    } else renglones.push([uno]);
  }
  return renglones;
}

const sueltos = (renglon: readonly EstiloDeBloque[]) =>
  renglon.map((b) => ({ ...b, mitad: false }));

/**
 * El mismo diseño con un dato un renglón más arriba o más abajo; los apagados
 * no cuentan. Si comparte renglón, primero cambia de lado y después pasa a uno
 * propio. Sin adónde ir devuelve undefined.
 */
export function moverBloque(
  bloques: readonly EstiloDeBloque[],
  tipo: BloqueDeEtiqueta,
  paso: -1 | 1,
): EstiloDeBloque[] | undefined {
  const renglones = renglonesDe(bloques);
  const r = renglones.findIndex((fila) => fila.some((b) => b.tipo === tipo));
  const fila = renglones[r];
  if (!fila) return undefined;
  const lugar = fila.findIndex((b) => b.tipo === tipo);
  if (fila.length > 1)
    renglones[r] = fila[lugar + paso] ? [...fila].reverse() : sueltos(fila);
  else {
    const otra = renglones[r + paso];
    if (!otra) return undefined;
    renglones[r] = otra;
    renglones[r + paso] = fila;
  }
  return [...renglones.flat(), ...bloques.filter((b) => !b.visible)];
}

/** Los lugares del precio que se eligen con un clic (SISTEMA-208). */
export const LUGARES_DEL_PRECIO = [
  { value: "arriba", label: "Arriba" },
  { value: "nombre", label: "Bajo el nombre" },
  { value: "numero", label: "Con el número" },
  { value: "abajo", label: "Abajo" },
] as const;
export type LugarDelPrecio = (typeof LUGARES_DEL_PRECIO)[number]["value"];

/** Dónde está ahora; vacío si quedó en otro lado con las flechas. */
export function lugarDelPrecio(
  bloques: readonly EstiloDeBloque[],
): LugarDelPrecio | "" {
  const renglones = renglonesDe(bloques);
  const r = renglones.findIndex((f) => f.some((b) => b.tipo === "precio"));
  const fila = renglones[r];
  if (!fila) return "";
  if (fila.length > 1)
    return fila.some((b) => b.tipo === "codigo") ? "numero" : "";
  if (r === 0) return "arriba";
  if (r === renglones.length - 1) return "abajo";
  return renglones[r - 1]!.some((b) => b.tipo === "nombre") ? "nombre" : "";
}

/** Lleva el precio a ese lugar; lo que tenía al lado recupera su renglón. */
export function ubicarPrecio(
  bloques: readonly EstiloDeBloque[],
  lugar: LugarDelPrecio,
): EstiloDeBloque[] {
  const precio = bloques.find((b) => b.tipo === "precio");
  if (!precio) return [...bloques];
  const junto = lugar === "numero";
  const renglones = renglonesDe(bloques).flatMap((fila) => {
    if (!fila.some((b) => b.tipo === "precio")) return [fila];
    const resto = sueltos(fila.filter((b) => b.tipo !== "precio"));
    return resto.length ? [resto] : [];
  });
  const suyo = { ...precio, visible: true, mitad: junto };
  const detras = renglones.findIndex((fila) =>
    fila.some((b) => b.tipo === (junto ? "codigo" : "nombre")),
  );
  if (junto && detras >= 0) {
    const fila = renglones[detras]!;
    renglones.splice(
      detras,
      1,
      ...fila.filter((b) => b.tipo !== "codigo").map((b) => sueltos([b])),
      [{ ...fila.find((b) => b.tipo === "codigo")!, mitad: true }, suyo],
    );
  } else if (lugar === "arriba") renglones.unshift([suyo]);
  else if (lugar === "nombre" && detras >= 0)
    renglones.splice(detras + 1, 0, [suyo]);
  else renglones.push([{ ...suyo, mitad: false }]);
  return [
    ...renglones.flat(),
    ...bloques.filter((b) => !b.visible && b.tipo !== "precio"),
  ];
}

/** Precio como se imprime: los centavos sólo si se piden o si los tiene. */
export function precioDeEtiqueta(
  importe: string | null | undefined,
  centavos: boolean,
) {
  if (!importe || !/^\d+$/.test(importe) || BigInt(importe) === 0n) return "";
  const texto = new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format(Number(importe) / 100);
  return centavos ? texto : texto.replace(/,00$/, "");
}
