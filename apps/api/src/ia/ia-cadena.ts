/**
 * Cadena de servicios de IA compartida (DRO-46): la usan el asistente del
 * chat del catálogo (DRO-39) y el asistente de la gestión. Formato de chat
 * compatible con OpenAI (Groq, Gemini, OpenRouter, Ollama...), sin SDK.
 *
 * Los topes y las caídas se anotan por servicio, clave y modelo, no por
 * asistente: si los dos comparten una cuenta gratuita, los dos respetan el
 * mismo tope.
 */
import { z } from "zod";

/** Lo más que se espera a un modelo en un pedido. */
export const TIEMPO_MAXIMO_MS = 12_000;
/**
 * Lo más que puede tardar la IA en un mensaje, entre entender y redactar
 * (DRO-42): pasado eso va la respuesta del sistema. Antes cada modelo de la
 * cadena tenía 15 segundos y, con varios lentos o caídos, una respuesta
 * podía tardar minutos.
 */
export const PLAZO_DE_LA_IA_MS = 25_000;
/**
 * El plazo de un mensaje del chat del catálogo o del asistente de la gestión
 * (SISTEMA-164): la IA tiene que contestar siempre rápido. Con Groq primero,
 * entender y redactar tardan 1 a 2 s; si la cadena no llega en este tiempo,
 * va la respuesta del sistema en lugar de hacer esperar. Las tareas pesadas
 * (renglones de una factura, documentos adjuntos) siguen con
 * {@link PLAZO_DE_LA_IA_MS}.
 */
export const PLAZO_DEL_CHAT_MS = 10_000;
/** Con menos que esto por delante no vale la pena pedirle a otro modelo. */
export const MINIMO_PARA_PEDIR_MS = 2_000;
/**
 * Un servicio que no contesta (caído, 5xx, sin red, tardó demasiado) se
 * saltea este tiempo: con TryFlama caído se le pedía dos veces por mensaje.
 */
const CAIDO_MS = 60_000;
/**
 * Una clave rechazada (401/403) no se arregla sola: el modelo se saltea más
 * tiempo, así cada mensaje no pierde segundos en él (SISTEMA-137).
 */
const CLAVE_RECHAZADA_MS = 15 * 60_000;
/**
 * Un 503 es "saturado ahora" (Gemini: "high demand"): se libera en segundos,
 * y apartarlo un minuto dejaba sólo a los modelos lentos (SISTEMA-157).
 */
const SATURADO_MS = 10_000;

/** Un servicio de IA (Groq, Gemini, Cerebras, OpenRouter, Ollama...). */
export type ServicioIa = {
  url: string;
  /** El que redacta. */
  modelo: string;
  /** El que entiende (puede ser uno más liviano). */
  modeloEntender: string;
  clave: string | null;
  razonamiento: "no" | "low" | "medium" | "high" | null;
};

export type ConfiguracionIa = ServicioIa & {
  /** Si la IA redacta la respuesta (si no, sólo entiende). */
  redactar: boolean;
  /**
   * Hasta cuándo (Date.now()) se le puede pedir a la IA para este mensaje
   * (DRO-42, {@link PLAZO_DE_LA_IA_MS}). Sin él, sin plazo total.
   */
  hasta?: number;
  /**
   * Servicios de respaldo, en orden (`CHAT_IA_2_*` a `CHAT_IA_10_*`): si el
   * principal llegó a su tope o falla, sigue el próximo. Así se suman los
   * cupos gratuitos de varios servicios.
   */
  otros?: ServicioIa[];
};

/**
 * Hasta cuántos servicios de respaldo se leen (CHAT_IA_2_* ... CHAT_IA_10_*).
 * Eran 5 hasta DRO-44: no alcanzaban para Z.ai, Cloudflare, dos cuentas de
 * Groq, Gemini y OpenRouter. Más servicios no alargan la espera:
 * el plazo del mensaje ({@link PLAZO_DE_LA_IA_MS}) es el mismo.
 */
const SERVICIOS_DE_RESPALDO = 9;

function servicioDel(
  entorno: NodeJS.ProcessEnv,
  prefijo: string,
): ServicioIa | null {
  const url = entorno[`${prefijo}URL`]?.trim().replace(/\/+$/, "");
  const modelo = entorno[`${prefijo}MODELO`]?.trim();
  if (!url || !modelo) return null;
  const razonamiento = entorno[`${prefijo}RAZONAMIENTO`]?.trim().toLowerCase();
  return {
    url,
    modelo,
    modeloEntender: entorno[`${prefijo}MODELO_ENTENDER`]?.trim() || modelo,
    clave: entorno[`${prefijo}CLAVE`]?.trim() || null,
    razonamiento:
      razonamiento === "no" ||
      razonamiento === "low" ||
      razonamiento === "medium" ||
      razonamiento === "high"
        ? razonamiento
        : null,
  };
}

/**
 * Los servicios de un asistente: `<prefijo>URL`, `<prefijo>MODELO`... y los
 * respaldos `<prefijo>2_*` a `<prefijo>10_*`. El catálogo usa `CHAT_IA_`.
 */
export function configuracionIa(
  entorno: NodeJS.ProcessEnv = process.env,
  prefijo = "CHAT_IA_",
): ConfiguracionIa | null {
  const principal = servicioDel(entorno, prefijo);
  if (!principal) return null;
  const otros = Array.from({ length: SERVICIOS_DE_RESPALDO }, (_, i) =>
    servicioDel(entorno, `${prefijo}${i + 2}_`),
  ).filter((s): s is ServicioIa => s !== null);
  return {
    ...principal,
    redactar: entorno[`${prefijo}REDACTAR`]?.trim().toLowerCase() !== "off",
    ...(otros.length ? { otros } : {}),
  };
}

/**
 * Los servicios del asistente de la gestión (DRO-46): `GESTION_IA_*` si
 * están; si no, los mismos del chat del catálogo (`CHAT_IA_*`).
 */
export function configuracionIaDeGestion(
  entorno: NodeJS.ProcessEnv = process.env,
): ConfiguracionIa | null {
  return (
    configuracionIa(entorno, "GESTION_IA_") ??
    configuracionIa(entorno, "CHAT_IA_")
  );
}

const Completado = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullish() }) }))
    .min(1),
});

export type MensajeIa = {
  role: "system" | "user" | "assistant";
  content: string;
};

/** Mensaje con una imagen, para los modelos que ven (fotos de facturas, SISTEMA-137). */
export type MensajeConImagen = {
  role: "user";
  content: (
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  )[];
};

/** Lo que se espera, como mucho, cuando el servicio dice "probá más tarde". */
const ESPERA_MAXIMA_MS = 30_000;

/**
 * El servicio de IA llegó a su tope por minuto (429). Conviene esperar
 * `esperaMs` y volver a probar antes que contestar peor.
 */
export class IaLimitada extends Error {
  constructor(
    readonly esperaMs: number,
    /** Hasta cuándo no conviene volver a pedirle (un tope diario es largo). */
    readonly libreEnMs: number = esperaMs,
  ) {
    super("La IA llegó a su tope por minuto.");
  }
}

/** Lo más que se deja de lado un modelo topeado (después se vuelve a probar). */
const TOPE_MAXIMO_MS = 60 * 60_000;

/**
 * Cuánto falta de verdad para que el servicio se libere (sin el tope de
 * {@link esperaDelServicio}): un tope por día puede ser de horas.
 */
export function libreDelServicio(encabezados: Headers) {
  const segundos = Number(encabezados.get("retry-after"));
  if (Number.isFinite(segundos) && segundos > 0)
    return Math.min(segundos * 1000, TOPE_MAXIMO_MS);
  const tiempos = ["x-ratelimit-reset-requests", "x-ratelimit-reset-tokens"]
    .map((nombre) => (encabezados.get(nombre) ?? "").trim())
    .map((texto) => /^(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?$/.exec(texto))
    .filter((p): p is RegExpExecArray => Boolean(p && (p[1] || p[2] || p[3])))
    .map(
      (p) =>
        (Number(p[1] ?? 0) * 3600 +
          Number(p[2] ?? 0) * 60 +
          Number(p[3] ?? 0)) *
        1000,
    );
  return tiempos.length
    ? Math.min(Math.max(...tiempos, 1000), TOPE_MAXIMO_MS)
    : 15_000;
}

/**
 * Los modelos topeados y hasta cuándo (en memoria de este proceso): mientras
 * tanto ni se les pide, y va el próximo de la cadena.
 */
const topeados = new Map<string, number>();
// Cada cuenta tiene su cupo: dos claves del mismo servicio y modelo son dos
// eslabones distintos (la clave queda sólo en esta memoria, no en el log).
const claveDelModelo = (servicio: ServicioIa, modelo: string) =>
  `${servicio.url}|${servicio.clave ?? ""}|${modelo}`;

/** Los modelos que no contestaron y hasta cuándo se saltean (DRO-42). */
const caidos = new Map<string, number>();

/**
 * El servicio no contestó (caído, 5xx, sin red o tardó demasiado): no se
 * reintenta con el mismo modelo y queda salteado {@link CAIDO_MS}.
 */
export class ServicioCaido extends Error {
  constructor(
    /** Cuánto se saltea el modelo. */
    readonly salteadoMs = CAIDO_MS,
  ) {
    super("El servicio de IA no contestó.");
  }
}

/** Para las pruebas: olvida qué modelos estaban topeados o caídos. */
export function olvidarTopes() {
  topeados.clear();
  caidos.clear();
}

/** Lo que pide esperar el servicio (retry-after, o "43.9s" / "1m30s"). */
export function esperaDelServicio(encabezados: Headers) {
  const segundos = Number(encabezados.get("retry-after"));
  if (Number.isFinite(segundos) && segundos > 0)
    return Math.min(segundos * 1000, ESPERA_MAXIMA_MS);
  const reinicio = (encabezados.get("x-ratelimit-reset-tokens") ?? "").trim();
  const partes = /^(?:(\d+)m)?(?:([\d.]+)s)?$/.exec(reinicio);
  if (reinicio && partes && (partes[1] || partes[2])) {
    const ms = (Number(partes[1] ?? 0) * 60 + Number(partes[2] ?? 0)) * 1000;
    return Math.min(Math.max(ms, 1000), ESPERA_MAXIMA_MS);
  }
  return 15_000;
}

/**
 * Los modelos a los que se les pide, en orden: los del servicio principal y
 * después los de cada respaldo. Para entender, primero el liviano de cada
 * servicio; para redactar, primero el grande.
 */
export function cadenaDeModelos(
  configuracion: ConfiguracionIa,
  paso: "entender" | "redactar",
): { servicio: ServicioIa; modelo: string }[] {
  const vistos = new Set<string>();
  return [configuracion, ...(configuracion.otros ?? [])].flatMap((servicio) =>
    (paso === "entender"
      ? [servicio.modeloEntender, servicio.modelo]
      : [servicio.modelo, servicio.modeloEntender]
    )
      .filter((modelo) => {
        const clave = claveDelModelo(servicio, modelo);
        if (vistos.has(clave)) return false;
        vistos.add(clave);
        return true;
      })
      .map((modelo) => ({ servicio, modelo })),
  );
}

/**
 * Si el modelo no contestó en este tiempo, se le pide también al próximo de
 * la cadena y vale la primera respuesta (SISTEMA-137: Z.ai gratis contesta en
 * menos de 1 s, pero a veces se cuelga y esperar sus 12 s hacía tardar la
 * respuesta 10 a 17 s). Bajó a 1,5 s en SISTEMA-164: Groq contesta en 0,3 a
 * 1 s, así que si tarda más algo anda mal y conviene pedirle ya al siguiente.
 */
export const RELEVO_MS = 1_500;

/**
 * Le pide a cada modelo de la cadena, en orden, hasta que uno conteste:
 * - Topeado (cada modelo tiene su propio cupo): queda anotado hasta que se
 *   libere y sigue el próximo, sin volver a pedirle mientras tanto.
 * - Falla (red, error, JSON roto): sigue el próximo.
 * - Tarda más de {@link RELEVO_MS}: se le pide también al próximo, sin
 *   cortar al primero, y vale la primera respuesta que llegue.
 * Tira {@link IaLimitada} con la espera más corta sólo si todos están
 * topeados; null si todos fallaron.
 */
export async function enCadena<T>(
  configuracion: ConfiguracionIa,
  paso: "entender" | "redactar",
  pedir: (
    servicio: ServicioIa,
    modelo: string,
    /** Lo que se le puede esperar a este modelo. */
    tiempoMs: number,
  ) => Promise<T | null>,
  relevoMs = RELEVO_MS,
): Promise<T | null> {
  const modelos = cadenaDeModelos(configuracion, paso);
  return new Promise<T | null>((resolver, rechazar) => {
    let espera: number | null = null;
    let fallo = false;
    let sinPlazo = false;
    let proximo = 0;
    let enCurso = 0;
    let terminado = false;
    let relevo: ReturnType<typeof setTimeout> | undefined;
    const terminar = (cerrar: () => void) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(relevo);
      cerrar();
    };
    // Sin nada pendiente ni por pedir: todos topeados conviene esperar; si
    // alguno falló de otra forma o se terminó el plazo, va el texto del sistema.
    const siNoQuedaNada = () => {
      if (enCurso > 0 || proximo < modelos.length) return;
      if (!sinPlazo && !fallo && espera !== null) {
        const ms = Math.min(espera, ESPERA_MAXIMA_MS);
        terminar(() => rechazar(new IaLimitada(ms)));
      } else terminar(() => resolver(null));
    };
    const pedirAlProximo = () => {
      clearTimeout(relevo);
      if (terminado) return;
      while (proximo < modelos.length) {
        const { servicio, modelo } = modelos[proximo++]!;
        const clave = claveDelModelo(servicio, modelo);
        if ((caidos.get(clave) ?? 0) > Date.now()) {
          fallo = true;
          continue;
        }
        caidos.delete(clave);
        const libreEn = (topeados.get(clave) ?? 0) - Date.now();
        if (libreEn > 0) {
          espera = Math.min(espera ?? libreEn, libreEn);
          continue;
        }
        topeados.delete(clave);
        // Se terminó el plazo del mensaje: no se le pide a nadie más.
        const queda =
          configuracion.hasta === undefined
            ? TIEMPO_MAXIMO_MS
            : configuracion.hasta - Date.now();
        if (queda < MINIMO_PARA_PEDIR_MS) {
          sinPlazo = true;
          proximo = modelos.length;
          break;
        }
        enCurso++;
        void Promise.resolve()
          .then(() =>
            pedir(servicio, modelo, Math.min(queda, TIEMPO_MAXIMO_MS)),
          )
          .then(
            (resultado) => {
              enCurso--;
              if (resultado !== null) {
                terminar(() => resolver(resultado));
                return;
              }
              fallo = true;
              pedirAlProximo();
              if (!terminado) siNoQuedaNada();
            },
            (error: unknown) => {
              enCurso--;
              if (error instanceof ServicioCaido) {
                caidos.set(clave, Date.now() + error.salteadoMs);
                fallo = true;
              } else if (error instanceof IaLimitada) {
                topeados.set(clave, Date.now() + error.libreEnMs);
                espera = Math.min(espera ?? error.esperaMs, error.esperaMs);
              } else {
                terminar(() => rechazar(error));
                return;
              }
              pedirAlProximo();
              if (!terminado) siNoQuedaNada();
            },
          );
        // Si tarda, se le pide también al próximo.
        relevo = setTimeout(pedirAlProximo, relevoMs);
        return;
      }
      siNoQuedaNada();
    };
    pedirAlProximo();
  });
}

/** OpenRouter tiene su propia forma de apagar el razonamiento. */
function esOpenRouter(url: string) {
  try {
    return new URL(url).hostname.endsWith("openrouter.ai");
  } catch {
    return false;
  }
}

/**
 * Pide JSON a la IA; null si contesta algo que no es JSON o rechaza el
 * pedido. Si el servicio llegó a su tope por minuto, tira
 * {@link IaLimitada}; si no contesta (sin red, tardó, 5xx), tira
 * {@link ServicioCaido}.
 */
export async function pedirJson(
  configuracion: ServicioIa,
  modelo: string,
  mensajes: readonly (MensajeIa | MensajeConImagen)[],
  maxTokens: number,
  temperatura: number,
  llamar: typeof fetch,
  /** Por qué no hubo respuesta (para el log). */
  alFallar: (motivo: string) => void = () => undefined,
  /**
   * Pedir el modo JSON del servicio. Sin él, el JSON se saca del texto: sirve
   * de reintento cuando el servicio rechaza lo que generó el modelo.
   */
  modoJson = true,
  tiempoMs = TIEMPO_MAXIMO_MS,
): Promise<unknown> {
  let respuesta: Response;
  try {
    respuesta = await llamar(`${configuracion.url}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(configuracion.clave
          ? { Authorization: `Bearer ${configuracion.clave}` }
          : {}),
      },
      body: JSON.stringify({
        model: modelo,
        temperature: temperatura,
        ...(configuracion.razonamiento === "no"
          ? // OpenRouter lo apaga con su propio campo (SISTEMA-164: Nemotron
            // de NVIDIA bajó de 7 s a 1-3 s); Z.ai y los demás, con thinking.
            esOpenRouter(configuracion.url)
            ? { reasoning: { enabled: false } }
            : { thinking: { type: "disabled" } }
          : configuracion.razonamiento
            ? { reasoning_effort: configuracion.razonamiento }
            : {}),
        // Holgado: los modelos que razonan gastan tokens antes del JSON.
        max_tokens: maxTokens,
        ...(modoJson ? { response_format: { type: "json_object" } } : {}),
        messages: mensajes,
      }),
      signal: AbortSignal.timeout(tiempoMs),
    });
  } catch (error) {
    // Sin red o tiempo agotado: sigue el próximo de la cadena.
    alFallar(
      error instanceof Error && error.name === "TimeoutError"
        ? "tardó demasiado"
        : "sin conexión con el servicio",
    );
    throw new ServicioCaido();
  }
  if (respuesta.status === 429)
    throw new IaLimitada(
      esperaDelServicio(respuesta.headers),
      libreDelServicio(respuesta.headers),
    );
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => "");
    alFallar(
      `el servicio respondió ${respuesta.status} ${detalle.slice(0, 160)}`,
    );
    // Saturado (503): enseguida no, pero en unos segundos sí.
    if (respuesta.status === 503) throw new ServicioCaido(SATURADO_MS);
    // Caído (otro 5xx): reintentar con el mismo modelo no sirve.
    if (respuesta.status >= 500) throw new ServicioCaido();
    // Clave rechazada: tampoco, y por más tiempo.
    if (respuesta.status === 401 || respuesta.status === 403)
      throw new ServicioCaido(CLAVE_RECHAZADA_MS);
    return null;
  }
  try {
    const completado = Completado.safeParse(await respuesta.json());
    if (!completado.success) {
      alFallar("respuesta sin mensaje");
      return null;
    }
    const contenido = completado.data.choices[0]!.message.content ?? "";
    // Algunos modelos envuelven el JSON en texto o en ```json.
    const json = contenido.slice(
      contenido.indexOf("{"),
      contenido.lastIndexOf("}") + 1,
    );
    if (!json) {
      // Sin el modo JSON, algunos modelos contestan el texto directo.
      if (!modoJson && contenido.trim()) return { texto: contenido.trim() };
      alFallar("no devolvió JSON");
      return null;
    }
    return JSON.parse(json) as unknown;
  } catch {
    // Respuesta rota o JSON roto: se sigue sin IA.
    alFallar("JSON roto");
    return null;
  }
}

/**
 * Los números que escribió la IA (precios, fechas, horas, números de pedido)
 * tienen que estar en lo que le dio el sistema o en lo que escribió la
 * farmacia. Los enteros chicos (cantidades como "2 comprobantes") pasan.
 */
export function numerosRespaldados(
  respuesta: string,
  fuentes: readonly string[],
) {
  return numeroSinRespaldo(respuesta, fuentes) === null;
}

/** Un importe en pesos: «$ 4.600,00». */
const IMPORTE = /\$\s?\d[\d.]*(?:,\d{1,2})?/;

/**
 * La IA borró los precios (SISTEMA-164): los datos del sistema traen importes
 * y la respuesta ninguno. Pasaba con «precio del ibuprofeno 600»: el sistema
 * daba el PVP del padrón y la IA contestaba «no hay precio disponible».
 */
export function perdioLosImportes(respuesta: string, datos: string) {
  return IMPORTE.test(datos) && !IMPORTE.test(respuesta);
}

/** El primer número de la respuesta que no está en las fuentes, o null. */
export function numeroSinRespaldo(
  respuesta: string,
  fuentes: readonly string[],
) {
  const base = fuentes.join("\n").replace(/\u00a0/g, " ");
  const numeros = respuesta.replace(/\u00a0/g, " ").match(/\d+(?:[.,/:]\d+)*/g);
  const estaEnLaBase = (numero: string) => {
    const escapado = numero.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    // Entero en la fuente (no el pedazo de otro número); puede seguir con
    // decimales: "$ 49.473" sale de "$ 49.473,02".
    return new RegExp(`(?<![\\d.,/:])${escapado}(?![\\d]|[.:/]\\d)`).test(base);
  };
  const respaldado = (numero: string) => {
    if (/^\d+$/.test(numero) && Number(numero) <= 10) return true;
    if (estaEnLaBase(numero)) return true;
    // La misma fecha escrita de otra forma (SISTEMA-137): "01/01" o "1/1/2027"
    // salen de "1/1". El año sólo si está en los datos o es éste o el que viene.
    const fecha = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(numero);
    if (fecha) {
      const diaYMes = `${Number(fecha[1])}/${Number(fecha[2])}`;
      const anio = fecha[3];
      const esteAnio = new Date().getFullYear();
      const anioPosible =
        !anio ||
        base.includes(anio) ||
        [esteAnio, esteAnio + 1].some((a) => String(a).endsWith(anio));
      if (
        anioPosible &&
        (estaEnLaBase(diaYMes) || estaEnLaBase(`${diaYMes}/${anio}`))
      )
        return true;
    }
    // La misma dosis escrita de otra forma: "0,50 mg" sale de "0.5 mg".
    // Sólo con 1 o 2 decimales, para no confundir "1.500" con "1,5".
    const decimal = /^(\d+)[.,](\d{1,2})$/.exec(numero);
    if (!decimal) return false;
    const entero = decimal[1] ?? "";
    const decimales = decimal[2] ?? "";
    const recortado = decimales.replace(/0+$/, "");
    const variantes = recortado
      ? [`${entero},${recortado}`, `${entero}.${recortado}`]
      : [entero];
    if (recortado.length === 1)
      variantes.push(`${entero},${recortado}0`, `${entero}.${recortado}0`);
    return variantes.some(estaEnLaBase);
  };
  return (numeros ?? []).find((numero) => !respaldado(numero)) ?? null;
}
