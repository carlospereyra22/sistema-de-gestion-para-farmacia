import { sesionDeCopias, verificarSesionDeCopias } from "./sesion-de-copias";
// Prioridad de la pantalla sobre las copias de fondo (SISTEMA-180). La
// primera vez en una PC las copias bajan el catálogo y el stock por partes;
// si una tanda coincidía con lo que pedía la pantalla, el servidor atendía
// las dos cosas a la vez y la pantalla esperaba (Inventario hasta 2,7 s con
// 60.000 productos). Ahora cada tanda espera a que la pantalla no esté
// pidiendo nada.

/** Pedidos de las copias de fondo: partes y versiones de cada copia. */
const DE_FONDO = /\/(partes|versiones)(\?|$)/;

let enCurso = 0;
let ultimoFin = 0;

/** Anota un pedido; devuelve cómo avisar que terminó. */
export function empiezaPedido(url: string): () => void {
  if (DE_FONDO.test(url.split("#")[0]!)) return () => {};
  enCurso += 1;
  let terminado = false;
  return () => {
    if (terminado) return;
    terminado = true;
    enCurso -= 1;
    ultimoFin = Date.now();
  };
}

export const pedidosDePantallaEnCurso = () => enCurso;

const espera = (ms: number) =>
  new Promise<void>((listo) => setTimeout(listo, ms));

/**
 * Espera a que la pantalla no tenga pedidos en curso y lleve `calma` ms sin
 * terminar ninguno (suele pedir de a varios seguidos, y quien recorre el
 * sistema abre una pantalla tras otra). Con `maximo` la copia avanza igual
 * aunque una pantalla pida sin parar: sólo hace falta para trabajar sin
 * conexión, así que puede esperar.
 */
export async function pantallaLibre({
  calma = 1000,
  maximo = 30_000,
}: { calma?: number; maximo?: number } = {}): Promise<void> {
  const desde = Date.now();
  while (Date.now() - desde < maximo) {
    if (enCurso === 0 && Date.now() - ultimoFin >= calma) return;
    await espera(50);
  }
}

let ultimaActividad = -Infinity;
export function anotarActividad() {
  ultimaActividad = Date.now();
}
const enUso = () => Date.now() - ultimaActividad < 550;

/** El usuario pudo empezar a navegar mientras viajaba la respuesta.
 * Esperar antes de procesarla, con un límite para que la copia avance
 * aunque el teclado esté siempre en uso. Nunca esperar dentro de IndexedDB. */
export async function cederAntesDeGuardar() {
  const inicio = Date.now();
  while (
    (enCurso || enUso() || Date.now() - ultimoFin < 100) &&
    Date.now() - inicio < 1500
  )
    await espera(50);
}

/** Empieza con cuatro partes. Para las copias que lo admiten, más de
 * ocho sólo cuando las partes tienen pocos elementos y llegan rápido. */
export function ritmoDeCopia(maximo: 8 | 32 = 8) {
  let cantidad = 4;
  let rapidas = 0;
  return {
    cantidad: () => (enUso() || enCurso ? 2 : cantidad),
    medir(ms: number, elementos: number, partes = cantidad) {
      const liviana = elementos <= 32 * partes && ms <= 200;
      if (cantidad > 8 && !liviana) {
        cantidad = 8;
        rapidas = 0;
      }
      if (enUso() || enCurso || ms > 400 || elementos > 3200) {
        cantidad = Math.max(2, cantidad / 2);
        rapidas = 0;
      } else if (ms <= 290 && elementos <= 1600) {
        if (++rapidas === 2) {
          cantidad = Math.min(liviana ? maximo : 8, cantidad * 2);
          rapidas = 0;
        }
      } else rapidas = 0;
    },
  };
}

type Prioridad = "inicial" | "alta" | "stock" | "baja";
type EnFila = {
  pantalla?: string;
  tarea: () => Promise<unknown>;
  listo: (valor: unknown) => void;
  falla: (error: unknown) => void;
};
const filas: Record<Prioridad, EnFila[]> = {
  inicial: [],
  alta: [],
  stock: [],
  baja: [],
};
const orden = Object.values(filas);
let intencion = "";

/** Sólo adelanta pedidos ya autorizados y en cola. No genera tráfico extra. */
export function anticiparPantalla(nombre: string) {
  const timer = setTimeout(() => {
    intencion = nombre;
  }, 120);
  return () => {
    clearTimeout(timer);
    if (intencion === nombre) intencion = "";
  };
}
let ultimoFueStock = false;
function siguientePedido() {
  if (intencion)
    for (const fila of orden) {
      const indice = fila.findIndex((p) => p.pantalla === intencion);
      if (indice >= 0) return fila.splice(indice, 1)[0];
    }
  const urgente = filas.inicial.shift() ?? filas.alta.shift();
  if (urgente) return urgente;
  // La primera tanda de stock pasa antes. Alternar evita que una copia
  // de stock grande deje el disco ocioso esperando para iniciar la ficha.
  if (filas.stock.length && (!ultimoFueStock || !filas.baja.length)) {
    ultimoFueStock = true;
    return filas.stock.shift();
  }
  ultimoFueStock = false;
  return filas.baja.shift();
}
let atendiendo = false;

/**
 * Todo lo de fondo (las precargas de Ventas, Caja, Cuentas, Compras, listas
 * y Reportes, y cada tanda de las copias de catálogo, stock y ficha) va en
 * una sola fila: de a uno y cuando la pantalla no espera nada. Las precargas
 * (`alta`, por defecto) pasan antes que las tandas de las copias (`baja`):
 * son pocas y dejan lista cada pantalla para trabajar sin conexión. Una
 * tarea de la fila no puede pedir otra de la fila (se esperarían entre sí).
 */
export function enFondo<T>(
  tarea: () => Promise<T>,
  prioridad: Prioridad = "alta",
  pantalla?: string,
): Promise<T> {
  return new Promise<T>((listo, falla) => {
    const sesion = sesionDeCopias();
    filas[prioridad].push({
      pantalla,
      tarea: () => {
        verificarSesionDeCopias(sesion);
        return tarea();
      },
      listo: listo as (valor: unknown) => void,
      falla,
    });
    void atender();
  });
}

async function atender() {
  if (atendiendo) return;
  atendiendo = true;
  try {
    while (orden.some((fila) => fila.length)) {
      // El pedido anterior puede ser otra precarga. No sumar un segundo
      // por cada una cuando nadie está navegando.
      const inicio = Date.now();
      while (Date.now() - inicio < 30000) {
        const adelantable =
          intencion &&
          orden.some((fila) => fila.some((p) => p.pantalla === intencion));
        const calma = adelantable
          ? 50
          : filas.inicial.length || filas.alta.length
            ? 150
            : 400;
        if (
          !enCurso &&
          Date.now() - ultimoFin >= calma &&
          (!enUso() || adelantable)
        )
          break;
        await espera(50);
      }
      // Se elige después de esperar: pudo llegar algo más urgente.
      const siguiente = siguientePedido();
      if (!siguiente) continue;
      try {
        siguiente.listo(await siguiente.tarea());
      } catch (error) {
        siguiente.falla(error);
      }
    }
  } finally {
    atendiendo = false;
  }
}

/** Sólo para los tests. */
export function reiniciarPedidosDePantalla() {
  enCurso = 0;
  ultimoFin = 0;
  for (const fila of orden) fila.length = 0;
  ultimaActividad = -Infinity;
  ultimoFueStock = false;
  intencion = "";
  atendiendo = false;
}
