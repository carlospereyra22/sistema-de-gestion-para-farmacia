/**
 * Marco que trae una imagen adentro (SISTEMA-143): un borde liso de un solo
 * color en los cuatro lados, a veces con esquinas redondeadas, como las
 * imágenes generadas que ya vienen "en tarjeta". En el catálogo ese borde se
 * ve como un marco gris (el velo del título lo oscurece) en cualquier forma de
 * tarjeta, así que al subirla se recorta.
 *
 * Sólo se recorta lo que parece un marco: el mismo color en las esquinas y en
 * el medio de cada lado, parejo de los cuatro lados y fino. Una foto sin
 * marco o un logo sobre blanco con márgenes distintos quedan como están.
 */

export type Pixeles = {
  /** RGBA, como `ImageData.data`. */
  data: ArrayLike<number>;
  width: number;
  height: number;
};

export type Recorte = { x: number; y: number; ancho: number; alto: number };

/** Diferencia de color tolerada (JPEG, sombras suaves del borde). */
const TOLERANCIA = 26;
/** Un marco es fino: como máximo esta parte de cada lado. */
const MARGEN_MAXIMO = 0.08;
/** Parejo: el lado más ancho no más de tantas veces el más fino. */
const DESPAREJO_MAXIMO = 2.5;

export function marcoDeLaImagen({
  data,
  width,
  height,
}: Pixeles): Recorte | null {
  if (width < 32 || height < 32) return null;
  const color = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!] as const;
  };
  const fondo = color(0, 0);
  // Con transparencia no hay marco que recortar (los logos en PNG).
  if (fondo[3] < 250) return null;
  const igual = (x: number, y: number) => {
    const c = color(x, y);
    return (
      c[3] >= 250 &&
      Math.max(
        Math.abs(c[0] - fondo[0]),
        Math.abs(c[1] - fondo[1]),
        Math.abs(c[2] - fondo[2]),
      ) <= TOLERANCIA
    );
  };
  const ultX = width - 1;
  const ultY = height - 1;
  const medioX = Math.floor(width / 2);
  const medioY = Math.floor(height / 2);
  // Las cuatro esquinas y el medio de cada lado, del mismo color.
  const puntos: [number, number][] = [
    [ultX, 0],
    [0, ultY],
    [ultX, ultY],
    [medioX, 0],
    [medioX, ultY],
    [0, medioY],
    [ultX, medioY],
  ];
  if (!puntos.every(([x, y]) => igual(x, y))) return null;

  // El margen de cada lado: lo más fino medido en tres líneas (un objeto
  // claro pegado al borde no lo agranda).
  const tope = (largo: number) => Math.floor(largo * MARGEN_MAXIMO) + 1;
  const lineas = (largo: number) =>
    [0.3, 0.5, 0.7].map((f) => Math.floor(largo * f));
  const medir = (
    paso: (n: number, linea: number) => [number, number],
    largo: number,
    lineasDe: number[],
  ) =>
    Math.min(
      ...lineasDe.map((linea) => {
        let n = 0;
        while (n <= tope(largo) && igual(...paso(n, linea))) n++;
        return n;
      }),
    );
  const izquierda = medir((n, y) => [n, y], width, lineas(height));
  const derecha = medir((n, y) => [ultX - n, y], width, lineas(height));
  const arriba = medir((n, x) => [x, n], height, lineas(width));
  const abajo = medir((n, x) => [x, ultY - n], height, lineas(width));
  const margenes = [izquierda, derecha, arriba, abajo];
  // Sin marco (el color sigue hasta adentro) o demasiado grueso: no se toca.
  if (margenes.some((m) => m < 2)) return null;
  if (izquierda > tope(width) || derecha > tope(width)) return null;
  if (arriba > tope(height) || abajo > tope(height)) return null;
  if (Math.max(...margenes) > Math.min(...margenes) * DESPAREJO_MAXIMO)
    return null;

  // Esquinas redondeadas: lo que el borde se mete en diagonal, más allá del
  // margen, es lo que hay que recortar además para que no queden puntas.
  const enDiagonal = (x0: number, y0: number, dx: number, dy: number) => {
    let n = 0;
    while (n < Math.min(width, height) / 3 && igual(x0 + dx * n, y0 + dy * n))
      n++;
    return n;
  };
  const esquina = Math.max(
    enDiagonal(0, 0, 1, 1) - Math.min(izquierda, arriba),
    enDiagonal(ultX, 0, -1, 1) - Math.min(derecha, arriba),
    enDiagonal(0, ultY, 1, -1) - Math.min(izquierda, abajo),
    enDiagonal(ultX, ultY, -1, -1) - Math.min(derecha, abajo),
    0,
  );
  // Un poco más, por el borde suavizado del JPEG.
  const extra =
    Math.min(esquina, Math.floor(Math.min(width, height) * MARGEN_MAXIMO)) + 2;
  const x = izquierda + extra;
  const y = arriba + extra;
  const ancho = width - x - derecha - extra;
  const alto = height - y - abajo - extra;
  if (ancho < width / 2 || alto < height / 2) return null;
  return { x, y, ancho, alto };
}
