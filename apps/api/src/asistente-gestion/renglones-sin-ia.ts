/**
 * Productos y cantidades de un pedido escrito, leídos sin IA (DRO-46): para
 * cuando los servicios de IA no contestan. Recorre las palabras:
 *
 * - Un número con unidad o después de «x» / «×» es la presentación
 *   («100 g», «50 mg», «comp.x 30», «× 5 ml»).
 * - Un número suelto es la cantidad: adelante («10 actrones») o atrás
 *   («AGIOLAX env.x 100 g 5»). Con la cantidad puesta, lo que sigue es otro
 *   producto.
 * - Con cantidad adelante y atrás («10 actrones AGIOLAX env.x 100 g 5»)
 *   son dos productos: el primero termina donde empieza una palabra en
 *   mayúsculas (otra marca) o, si no hay, en la primera palabra.
 * - Un renglón que sólo repite la presentación («50 mg comp.x 30 10») le
 *   pasa su cantidad al producto anterior.
 */

export type RenglonLeido = { busqueda: string; cantidad: number };

const UNIDADES =
  /^(mg|mcg|g|gr|grs|ml|l|ui|u|cm|kg|comp|comp\.|caps|caps\.|%|mg\/ml)$/i;
const DE_PRESENTACION =
  /^(env\.?x|comp\.?x|caps\.?x|a\.?x|amp\.?x|fco\.?x|sob\.?x|x|×|comp\.?|caps\.?|env\.?|vial|amp\.?|jbe\.?|susp\.?|gts\.?|crema|gel)$/i;
const ES_NUMERO = /^\d{1,5}$/;
/**
 * Un número sólo al final, de acá para arriba, se toma como dosis («actron
 * 600»); uno menor, como cantidad («Actron 5»). El carrito se revisa igual.
 */
const DOSIS_DESDE = 100;

/** Una palabra que puede ser una marca o droga (no presentación ni número). */
const esNombre = (palabra: string) =>
  /^[a-záéíóúñü]{3,}/i.test(palabra) &&
  !DE_PRESENTACION.test(palabra) &&
  !UNIDADES.test(palabra);

const esMayuscula = (palabra: string) =>
  /^[A-ZÁÉÍÓÚÑ]{3,}/.test(palabra) && palabra === palabra.toUpperCase();

type EnArmado = {
  palabras: string[];
  adelante: number | null;
  atras: number | null;
};

function partirEnDos(r: EnArmado): RenglonLeido[] {
  // «10 actrones AGIOLAX env.x 100 g 5»: dos productos.
  const corte = r.palabras.findIndex(
    (p, i) => i > 0 && esMayuscula(p) && !esMayuscula(r.palabras[0]!),
  );
  const hasta = corte > 0 ? corte : 1;
  // «10 ibuprofeno 400»: el 400 es la dosis, un solo producto.
  if (!r.palabras.slice(hasta).some(esNombre))
    return [
      {
        busqueda: [...r.palabras, String(r.atras)].join(" "),
        cantidad: r.adelante!,
      },
    ];
  return [
    { busqueda: r.palabras.slice(0, hasta).join(" "), cantidad: r.adelante! },
    { busqueda: r.palabras.slice(hasta).join(" "), cantidad: r.atras! },
  ];
}

/**
 * Un renglón que empieza con presentación («env.x 100 g 5», «100 mg comp.x
 * 30», «500mg blist.x10») sigue al de arriba: el nombre pegado del catálogo
 * se cortó en dos renglones.
 */
function unirRenglonesCortados(texto: string) {
  const renglones = texto
    .split("\n")
    .map((r) => r.trim())
    .filter(Boolean);
  const unidos: string[] = [];
  for (const renglon of renglones) {
    const [primera = "", segunda = ""] = renglon.split(/\s+/);
    const sigue =
      DE_PRESENTACION.test(primera) ||
      /^\d+(mg|ml|g|gr|mcg|ui)\b/i.test(primera) ||
      (ES_NUMERO.test(primera) && UNIDADES.test(segunda));
    if (sigue && unidos.length) unidos[unidos.length - 1] += ` ${renglon}`;
    else unidos.push(renglon);
  }
  return unidos.join("\n");
}

export function renglonesSinIa(texto: string): RenglonLeido[] {
  const salida: RenglonLeido[] = [];
  const trozos = unirRenglonesCortados(texto)
    .split(/\n|,|;|\s+y\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);
  for (const trozo of trozos) {
    const palabras = trozo.split(/\s+/);
    let actual: EnArmado = { palabras: [], adelante: null, atras: null };
    const cerrar = () => {
      if (!actual.palabras.length) {
        // Sólo una cantidad suelta: es del producto anterior.
        const cantidad = actual.atras ?? actual.adelante;
        if (cantidad && salida.length)
          salida[salida.length - 1]!.cantidad = cantidad;
      } else if (!actual.palabras.some(esNombre)) {
        // Sólo presentación («50 mg comp.x 30 10»): la cantidad es del
        // producto anterior.
        const cantidad = actual.atras ?? actual.adelante;
        if (cantidad && salida.length)
          salida[salida.length - 1]!.cantidad = cantidad;
      } else if (actual.adelante !== null && actual.atras !== null)
        salida.push(...partirEnDos(actual));
      else if (
        actual.adelante === null &&
        actual.atras !== null &&
        actual.atras >= DOSIS_DESDE
      )
        // «actron 600»: un número grande sólo atrás es la dosis, no 600 cajas.
        salida.push({
          busqueda: [...actual.palabras, String(actual.atras)].join(" "),
          cantidad: 1,
        });
      else
        salida.push({
          busqueda: actual.palabras.join(" "),
          cantidad: actual.adelante ?? actual.atras ?? 1,
        });
      actual = { palabras: [], adelante: null, atras: null };
    };
    palabras.forEach((palabra, i) => {
      const anterior = palabras[i - 1] ?? "";
      const siguiente = palabras[i + 1] ?? "";
      const pegadoAUnidad = /^\d+(mg|ml|g|gr|mcg|ui)$/i.test(palabra);
      // Un número en medio del nombre es la dosis («ASPIRINA 500 VENT-3»):
      // la cantidad va al principio, al final, antes de otro número o, si es
      // chica, antes de otra marca en mayúsculas («Actron 5 AGUA…»).
      const fueraDelNombre =
        !actual.palabras.length ||
        siguiente === "" ||
        ES_NUMERO.test(siguiente) ||
        (Number(palabra) < DOSIS_DESDE && esMayuscula(siguiente));
      const esCantidad =
        ES_NUMERO.test(palabra) &&
        fueraDelNombre &&
        !UNIDADES.test(siguiente) &&
        !/^(x|×)$/i.test(anterior) &&
        !/x$/i.test(anterior);
      if (!esCantidad || pegadoAUnidad) {
        // Una palabra nueva después de la cantidad de atrás: otro producto.
        if (actual.atras !== null) cerrar();
        actual.palabras.push(palabra);
        return;
      }
      const numero = Number(palabra);
      if (!actual.palabras.length) {
        if (actual.adelante !== null) cerrar();
        actual.adelante = numero;
      } else if (actual.atras === null) actual.atras = numero;
      else {
        cerrar();
        actual.adelante = numero;
      }
    });
    cerrar();
  }
  return salida;
}
