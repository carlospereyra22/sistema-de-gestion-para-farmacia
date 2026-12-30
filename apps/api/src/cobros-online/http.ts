const ESPERA_MS = 10_000;
const RESPUESTA_MAXIMA = 1_000_000;

/**
 * Falla de Payway o de MODO (SISTEMA-225). `incierto` es la diferencia que
 * importa: no sabemos si la operación se hizo, así que se consulta y nunca se
 * abre otra.
 */
export class FallaDeCobros extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
    readonly incierto: boolean,
  ) {
    super(mensaje);
  }
}

const texto = (valor: unknown) =>
  typeof valor === "string" && valor.trim() ? valor.trim() : undefined;

/** Los mensajes de los proveedores vienen sueltos o en una lista. */
const mensajeDe = (datos: Record<string, unknown>) =>
  Array.isArray(datos.message)
    ? datos.message.filter((m) => typeof m === "string").join(" | ")
    : texto(datos.message);

/** Llamada JSON a un proveedor: con tope de espera y sin seguir redirecciones. */
export async function pedirJson<T>(pedido: {
  proveedor: string;
  metodo: "GET" | "POST";
  url: string;
  encabezados?: Record<string, string>;
  cuerpo?: unknown;
}): Promise<T> {
  let respuesta: Response;
  let cuerpo: string;
  try {
    respuesta = await fetch(pedido.url, {
      method: pedido.metodo,
      redirect: "error",
      signal: AbortSignal.timeout(ESPERA_MS),
      headers: {
        Accept: "application/json",
        ...(pedido.cuerpo === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        ...pedido.encabezados,
      },
      ...(pedido.cuerpo === undefined
        ? {}
        : { body: JSON.stringify(pedido.cuerpo) }),
    });
    cuerpo = await respuesta.text();
  } catch {
    throw new FallaDeCobros(
      0,
      "sin_respuesta",
      `${pedido.proveedor} no respondió.`,
      true,
    );
  }
  let datos: Record<string, unknown> | undefined;
  try {
    if (cuerpo.length <= RESPUESTA_MAXIMA) {
      const leido: unknown = JSON.parse(cuerpo);
      if (leido && typeof leido === "object")
        datos = leido as Record<string, unknown>;
    }
  } catch {
    // Se resuelve abajo, según si la respuesta era buena o un error.
  }
  if (respuesta.ok) {
    if (datos) return datos as T;
    throw new FallaDeCobros(
      respuesta.status,
      "respuesta_invalida",
      `${pedido.proveedor} respondió algo que no se pudo leer.`,
      true,
    );
  }
  throw new FallaDeCobros(
    respuesta.status,
    texto(datos?.operation_error) ?? texto(datos?.error) ?? "error",
    (
      (datos && mensajeDe(datos)) ??
      `${pedido.proveedor} no aceptó el pedido.`
    ).slice(0, 300),
    respuesta.status >= 500 ||
      respuesta.status === 408 ||
      respuesta.status === 429,
  );
}
