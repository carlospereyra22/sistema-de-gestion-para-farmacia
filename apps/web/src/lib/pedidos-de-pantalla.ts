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

type EnFila = {
  tarea: () => Promise<unknown>;
  listo: (valor: unknown) => void;
  falla: (error: unknown) => void;
};
const filas: Record<"alta" | "baja", EnFila[]> = { alta: [], baja: [] };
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
  prioridad: "alta" | "baja" = "alta",
): Promise<T> {
  return new Promise<T>((listo, falla) => {
    filas[prioridad].push({
      tarea,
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
    while (filas.alta.length || filas.baja.length) {
      await pantallaLibre();
      // Se elige después de esperar: pudo llegar algo más urgente.
      const siguiente = filas.alta.shift() ?? filas.baja.shift();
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
  filas.alta = [];
  filas.baja = [];
  atendiendo = false;
}
