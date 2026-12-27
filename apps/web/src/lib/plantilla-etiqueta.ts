import {
  BLOQUES_DE_ETIQUETA,
  LIMITES_DE_ETIQUETA as LIMITES,
  type BloqueDeEtiqueta,
  type EstiloDeBloque,
  type MedidaDeEtiqueta,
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
  borde: "corte",
  tipografia: "normal",
  tamano: "chica",
  medida: { ancho: 50, alto: 30, margen: 8, separacion: 0 },
};

/** Para empezar de algo hecho: cambian qué lleva, no la medida ni el texto. */
export const DISENOS_LISTOS: {
  nombre: string;
  bloques: EstiloDeBloque[];
  renglones: number;
}[] = [
  { nombre: "Clásica", bloques: PLANTILLA_INICIAL.bloques, renglones: 2 },
  {
    nombre: "Con precio",
    renglones: 1,
    bloques: completarBloques([
      bloque("precio", { negrita: true }),
      bloque("nombre"),
      bloque("barras", { letra: 85 }),
      bloque("codigo", { letra: 90 }),
    ]),
  },
  {
    nombre: "Precio grande",
    renglones: 1,
    bloques: completarBloques([
      bloque("nombre"),
      bloque("precio", { negrita: true, letra: 150 }),
      bloque("barras", { letra: 65 }),
    ]),
  },
  {
    nombre: "Completa",
    renglones: 1,
    bloques: completarBloques([
      bloque("empresa", { negrita: true, letra: 80 }),
      bloque("nombre"),
      bloque("presentacion", { mitad: true, letra: 85 }),
      bloque("marca", { mitad: true, letra: 85 }),
      bloque("barras", { letra: 60 }),
      bloque("codigo", { mitad: true, letra: 85 }),
      bloque("precio", { mitad: true, negrita: true, letra: 85 }),
    ]),
  },
];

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
