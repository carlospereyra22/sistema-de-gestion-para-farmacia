// Muchos logos vienen en un cuadrado blanco. Sobre un color ese cuadrado se ve,
// y además le quita tamaño: se saca lo blanco de afuera (SISTEMA-208).

const CLARO = 232;

/**
 * Deja transparente lo blanco que toca los bordes; lo blanco de adentro queda.
 * Cambia los píxeles recibidos (RGBA) y devuelve dónde quedó el dibujo.
 */
export function quitarFondo(
  pixeles: Uint8ClampedArray,
  ancho: number,
  alto: number,
) {
  const minimo = (i: number) =>
    Math.min(pixeles[i * 4]!, pixeles[i * 4 + 1]!, pixeles[i * 4 + 2]!);
  const afuera = new Uint8Array(ancho * alto);
  const pendientes: number[] = [];
  const mirar = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= ancho || y >= alto) return;
    const i = y * ancho + x;
    if (afuera[i] || (pixeles[i * 4 + 3]! > 16 && minimo(i) < CLARO)) return;
    afuera[i] = 1;
    pendientes.push(i);
  };
  for (let x = 0; x < ancho; x++) {
    mirar(x, 0);
    mirar(x, alto - 1);
  }
  for (let y = 0; y < alto; y++) {
    mirar(0, y);
    mirar(ancho - 1, y);
  }
  while (pendientes.length) {
    const i = pendientes.pop()!;
    const x = i % ancho;
    const y = (i - x) / ancho;
    mirar(x - 1, y);
    mirar(x + 1, y);
    mirar(x, y - 1);
    mirar(x, y + 1);
  }
  let [izquierda, arriba, derecha, abajo, llenos] = [ancho, alto, -1, -1, 0];
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      if (afuera[i]) {
        pixeles[i * 4 + 3] = 0;
        continue;
      }
      // El borde suavizado contra el blanco se va aclarando, sin aureola.
      const bordea =
        (x > 0 && afuera[i - 1]) ||
        (x < ancho - 1 && afuera[i + 1]) ||
        (y > 0 && afuera[i - ancho]) ||
        (y < alto - 1 && afuera[i + ancho]);
      if (bordea && minimo(i) > 160)
        pixeles[i * 4 + 3] = Math.min(
          pixeles[i * 4 + 3]!,
          ((255 - minimo(i)) / 95) * 255,
        );
      llenos++;
      izquierda = Math.min(izquierda, x);
      derecha = Math.max(derecha, x);
      arriba = Math.min(arriba, y);
      abajo = Math.max(abajo, y);
    }
  const caja = {
    x: izquierda,
    y: arriba,
    ancho: derecha - izquierda + 1,
    alto: abajo - arriba + 1,
  };
  if (!llenos) return undefined;
  return {
    caja,
    /** Una figura llena (un escudo) se ve sobre un color; letras sueltas no. */
    macizo: llenos / (caja.ancho * caja.alto) >= 0.6,
  };
}

/** El logo recortado para la etiqueta; si algo falla, el mismo que llegó. */
export async function logoSinFondo(logo: string | null) {
  const igual = { logo, logoMacizo: false };
  if (!logo) return igual;
  try {
    const imagen = new Image();
    imagen.src = logo;
    await imagen.decode();
    const escala = Math.min(1, 700 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(imagen.width * escala));
    lienzo.height = Math.max(1, Math.round(imagen.height * escala));
    const dibujo = lienzo.getContext("2d")!;
    dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const datos = dibujo.getImageData(0, 0, lienzo.width, lienzo.height);
    const quedo = quitarFondo(datos.data, lienzo.width, lienzo.height);
    if (!quedo) return igual;
    const { x, y, ancho, alto } = quedo.caja;
    lienzo.width = ancho;
    lienzo.height = alto;
    dibujo.putImageData(datos, -x, -y);
    return { logo: lienzo.toDataURL("image/png"), logoMacizo: quedo.macizo };
  } catch {
    return igual;
  }
}
