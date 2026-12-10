import type { TurnoAsistenteGestion } from "@gestion/contracts";

import type { CampoDeAlta, DatosDeAlta } from "./asistente-gestion-ia";

/**
 * Alta de un cliente o un proveedor leída sin IA (DRO-46), para cuando los
 * servicios no contestan: «quiero crear un cliente» o la respuesta a «Para
 * crear el cliente necesito…» («Farmacia Vladimir, CUIT 20-42888641-2,
 * responsable inscripto, tel 3794 123456»).
 */

const CUIT = /\b(\d{2})[-\s.]?(\d{8})[-\s.]?(\d)\b/;
const DNI = /\bdni:?\s*(\d{1,2}\.?\d{3}\.?\d{3})\b/i;
const EMAIL = /[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/;
const TELEFONO =
  /\b(?:tel(?:[eé]fono)?|cel(?:ular)?|whatsapp)\.?:?\s*([+\d][\d\s-]{5,20}\d)/i;
const CONDICIONES: [RegExp, string][] = [
  [/responsable\s+inscript[oa]|\bri\b/i, "Responsable inscripto"],
  [/monotribut\w*/i, "Monotributo"],
  [/\bexent[oa]\b/i, "Exento"],
  [/consumidor\s+final/i, "Consumidor final"],
];

/** Un CUIT válido: 11 dígitos y el dígito verificador de AFIP/ARCA. */
export function cuitValido(texto: string) {
  const digitos = texto.replace(/\D/g, "");
  if (digitos.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((s, p, i) => s + p * Number(digitos[i]), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
  return verificador === Number(digitos[10]);
}

/** El número que escribió después de «CUIT» (aunque esté mal), o null. */
export function cuitEscrito(mensaje: string) {
  // Puede haber palabras en el medio: «el cuit de la farmacia X por 20…».
  const escrito = /cuit\b[^\d]{0,80}?(\d[\d\s.-]{5,16}\d)/i.exec(mensaje)?.[1];
  return escrito ? escrito.replace(/[\s.]/g, "") : null;
}

/** «Nombre», «CUIT / DNI»… del resumen que mostró el asistente. */
const CAMPOS_DEL_RESUMEN: Record<string, CampoDeAlta> = {
  nombre: "nombre",
  "cuit / dni": "documento",
  cuit: "documento",
  "razón social": "razonSocial",
  "condición de iva": "condicionIva",
  dirección: "direccion",
  ciudad: "ciudad",
  provincia: "provincia",
  teléfono: "telefono",
  email: "email",
  contacto: "contacto",
};

/**
 * Lo que ya se venía armando: los datos del último resumen del asistente
 * («Cliente nuevo: • Nombre: … • CUIT / DNI: …»), para sumarle lo nuevo.
 */
export function altaAnterior(
  charla: readonly TurnoAsistenteGestion[],
  que: "cliente" | "proveedor",
): DatosDeAlta {
  const ultimo = [...charla].reverse().find((t) => t.quien === "asistente");
  const titulo = que === "cliente" ? "Cliente nuevo:" : "Proveedor nuevo:";
  if (!ultimo?.texto.startsWith(titulo)) return {};
  const datos: DatosDeAlta = {};
  for (const renglon of ultimo.texto.split("\n")) {
    const m = /^• ([^:]+): (.+)$/.exec(renglon.trim());
    const campo = m ? CAMPOS_DEL_RESUMEN[m[1]!.toLowerCase()] : undefined;
    if (m && campo) datos[campo] = m[2]!.trim();
  }
  return datos;
}

/**
 * Lo que entendió la IA, completado con lo que el sistema leyó del mensaje:
 * los datos con forma fija (CUIT o DNI, email, teléfono, condición de IVA) se
 * toman del mensaje si la IA no los puso. El nombre y la dirección, de la IA.
 */
export function completarAlta(
  deLaIa: DatosDeAlta,
  delMensaje: DatosDeAlta,
): DatosDeAlta {
  const fijos = ["documento", "email", "telefono", "condicionIva"] as const;
  const completo: DatosDeAlta = { ...deLaIa };
  for (const campo of fijos)
    if (!completo[campo] && delMensaje[campo])
      completo[campo] = delMensaje[campo];
  if (!completo.nombre && delMensaje.nombre)
    completo.nombre = delMensaje.nombre;
  if (!completo.direccion && delMensaje.direccion)
    completo.direccion = delMensaje.direccion;
  return completo;
}

/** «20426413095» o «20-42641309-5» → «20-42641309-5»; un DNI queda igual. */
const conGuiones = (documento: string) => {
  const d = documento.replace(/\D/g, "");
  return d.length === 11
    ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`
    : documento;
};

/**
 * Los datos del alta listos para el resumen (pedido del usuario):
 * - lo que leyó la IA, completado con lo que tiene forma fija en el mensaje;
 * - sumado a lo que ya se venía armando («y poné el CUIT…» no cambia el
 *   nombre, salvo que diga otro);
 * - el CUIT con o sin guiones es el mismo; si está mal (no tiene 11 dígitos o
 *   el verificador no da), no se carga y queda en `cuitMal` para avisarlo.
 */
export function prepararAlta(
  que: "cliente" | "proveedor",
  deLaIa: DatosDeAlta,
  mensaje: string,
  charla: readonly TurnoAsistenteGestion[] = [],
): DatosDeAlta {
  // «Así está bien» no trae datos (no es un nombre).
  const confirma = esConfirmacion(mensaje);
  const leido = confirma ? {} : (altaPorReglas(mensaje, charla)?.datos ?? {});
  const nuevos = confirma ? {} : completarAlta(deLaIa, leido);
  const anterior = altaAnterior(charla, que);
  // El nombre que pone la IA sólo vale si está escrito en este mensaje.
  const nombreNuevo =
    nuevos.nombre && mensaje.toLowerCase().includes(nuevos.nombre.toLowerCase())
      ? nuevos.nombre
      : undefined;
  const datos: DatosDeAlta = {
    ...anterior,
    ...Object.fromEntries(
      Object.entries(nuevos).filter(([, v]) => v !== undefined && v !== ""),
    ),
  };
  if (anterior.nombre) datos.nombre = nombreNuevo ?? anterior.nombre;
  // Seguimiento (pedido del usuario): si ya preguntó por lo que falta, no
  // vuelve a preguntar; «así está bien» lo deja crear con lo que hay.
  const ultimo = [...charla].reverse().find((t) => t.quien === "asistente");
  if (ultimo?.texto.includes("¿Los agregás?")) datos.preguntado = true;
  if (esConfirmacion(mensaje)) datos.listo = true;
  return validarDocumento(datos, mensaje);
}

/**
 * Un cambio de datos de un cliente o un proveedor que ya existe (pedido del
 * usuario: «necesito cambiar el CUIT de la farmacia Vladimir por …»). Lo
 * que tiene forma fija se lee del mensaje; el nombre nuevo sólo si dice que
 * lo cambia («que se llame…», «el nombre por…»). El CUIT se valida igual que
 * en el alta.
 */
export function prepararCambios(
  deLaIa: DatosDeAlta,
  mensaje: string,
): DatosDeAlta {
  const fijos = fijosDelMensaje(mensaje);
  const datos: DatosDeAlta = completarAlta(
    Object.fromEntries(
      Object.entries(deLaIa).filter(([, v]) => v !== undefined && v !== ""),
    ),
    fijos,
  );
  const renombra = /(^|[^\p{L}])(nombre|llam(e|ar)|renombr\w*)(?!\p{L})/iu.test(
    mensaje,
  );
  if (!renombra) delete datos.nombre;
  delete datos.direccion;
  if (deLaIa.direccion) datos.direccion = deLaIa.direccion;
  return validarDocumento(datos, mensaje);
}

/** Lo que tiene forma fija en el mensaje: CUIT o DNI, email, teléfono, IVA. */
function fijosDelMensaje(mensaje: string): DatosDeAlta {
  const datos: DatosDeAlta = {};
  const cuit = CUIT.exec(mensaje);
  const dni = DNI.exec(mensaje);
  if (cuit) datos.documento = `${cuit[1]}-${cuit[2]}-${cuit[3]}`;
  else if (dni) datos.documento = dni[1]!.replace(/\./g, "");
  const email = EMAIL.exec(mensaje)?.[0];
  if (email) datos.email = email;
  const telefono = TELEFONO.exec(mensaje)?.[1]?.trim();
  if (telefono) datos.telefono = telefono;
  const condicion = CONDICIONES.find(([patron]) => patron.test(mensaje))?.[1];
  if (condicion) datos.condicionIva = condicion;
  return datos;
}

/**
 * El CUIT con o sin guiones es el mismo; si está mal (no tiene 11 dígitos o
 * el verificador no da), no se carga y queda en `cuitMal` para avisarlo.
 */
function validarDocumento(datos: DatosDeAlta, mensaje: string): DatosDeAlta {
  const escrito = cuitEscrito(mensaje);
  const documento = datos.documento?.replace(/\D/g, "") ?? "";
  if (escrito && !cuitValido(escrito)) {
    datos.cuitMal = escrito;
    if (!datos.documento || documento === escrito.replace(/\D/g, ""))
      delete datos.documento;
  } else if (documento.length === 11 && !cuitValido(documento)) {
    datos.cuitMal = datos.documento;
    delete datos.documento;
  } else if (documento.length > 8 && documento.length !== 11) {
    datos.cuitMal = datos.documento;
    delete datos.documento;
  }
  if (datos.documento) datos.documento = conGuiones(datos.documento);
  return datos;
}

/**
 * «Cambiá el CUIT de la farmacia Vladimir por …» sin IA: de quién (lo que
 * sigue a farmacia / cliente / proveedor, hasta «por», «a» o «con») y qué.
 */
export function modificacionPorReglas(mensaje: string): {
  intencion: "modificar_cliente" | "modificar_proveedor";
  quien: string;
  datos: DatosDeAlta;
} | null {
  if (
    !/(^|[^\p{L}])(cambi\p{L}*|modific\p{L}*|actualiz\p{L}*|correg\p{L}*|pon[eé]le|edit\p{L}*)(?!\p{L})/iu.test(
      mensaje,
    )
  )
    return null;
  const de =
    /(?:de(?:l| la)?|a(?:l| la)?)\s+(farmacia|cliente|proveedor|laboratorio)\s+(.+?)(?=\s+(?:por|a|con|que)\s|[,.;:]|$)/iu.exec(
      mensaje,
    );
  if (!de) return null;
  const proveedor = /proveedor|laboratorio/i.test(de[1]!);
  const quien = de[2]!.trim();
  if (quien.length < 2) return null;
  return {
    intencion: proveedor ? "modificar_proveedor" : "modificar_cliente",
    quien,
    datos: prepararCambios({}, mensaje),
  };
}

/** ¿Venía armando un alta? Lo último que dijo el asistente. */
/** «… llamado Farmacia Los Pibes, cuit …»: el nombre dicho. */
const NOMBRADO =
  /(?:llamad[oa]|que se llam[ae]|de nombre|a nombre de|con el nombre(?: de)?|nombre:)\s+(.+?)(?=\s*(?:[,;\n]|\s+con\s|\s+(?:cuit|dni|tel(?:[eé]fono)?|email|mail|cel)\b|$))/iu;

/** Palabras que se dicen antes del nombre y no son parte de él. */
const RELLENO_INICIAL = new Set([
  "bueno",
  "mira",
  "mirá",
  "che",
  "hola",
  "oye",
  "este",
  "eh",
  "dale",
  "porfa",
  "por",
  "favor",
  "quiero",
  "quisiera",
  "necesito",
  "necesitaria",
  "necesitaría",
  "podes",
  "podés",
  "podrias",
  "podrías",
  "me",
  "crear",
  "crea",
  "creá",
  "creame",
  "créame",
  "agregar",
  "agrega",
  "agregá",
  "agregame",
  "agrégame",
  "cargar",
  "cargá",
  "cargame",
  "registrar",
  "registrá",
  "registrame",
  "dar",
  "de",
  "alta",
  "un",
  "una",
  "nuevo",
  "nueva",
  "el",
  "la",
  "al",
  "cliente",
  "proveedor",
  "laboratorio",
]);

/** Saca las palabras de relleno del principio del tramo (no las del medio). */
function sinRellenoAlPrincipio(tramo: string) {
  const palabras = tramo.replace(/\s+/g, " ").trim().split(" ");
  while (
    palabras.length &&
    RELLENO_INICIAL.has(palabras[0]!.toLowerCase().replace(/[:.]+$/, ""))
  )
    palabras.shift();
  return palabras
    .join(" ")
    .replace(/^[\s:.\-–]+/, "")
    .trim();
}

/** «Así está bien», «dale», «no», «crealo»: que lo cree con lo que hay. */
export function esConfirmacion(mensaje: string) {
  return /^\s*(no+|nop|nada( m[aá]s)?|as[ií]( est[aá] bien| nom[aá]s)?|est[aá] bien|ok|listo|dale|cre[aá]lo|crealo|sin (m[aá]s )?datos|as[ií] nom[aá]s|no gracias)[\s.!,]*$/iu.test(
    mensaje,
  );
}

export function altaEnCurso(charla: readonly TurnoAsistenteGestion[]) {
  const ultimo = [...charla].reverse().find((t) => t.quien === "asistente");
  if (!ultimo) return null;
  if (/^(Para crear el cliente|Cliente nuevo:)/.test(ultimo.texto))
    return "cliente";
  if (/^(Para crear el proveedor|Proveedor nuevo:)/.test(ultimo.texto))
    return "proveedor";
  return null;
}

export function altaPorReglas(
  mensaje: string,
  charla: readonly TurnoAsistenteGestion[] = [],
): {
  intencion: "crear_cliente" | "crear_proveedor";
  datos: DatosDeAlta;
} | null {
  // Sin \b: no corta palabra después de una letra con tilde («creá»).
  const pide =
    /(^|[^\p{L}])(cre[aá]|crear|creame|agreg[aá]|agregame|alta|nuev[oa])(?!\p{L})/iu.test(
      mensaje,
    ) &&
    /(^|[^\p{L}])(cliente|farmacia|proveedor|laboratorio)(?!\p{L})/iu.test(
      mensaje,
    );
  const tipo = pide
    ? /\b(proveedor|laboratorio)\b/i.test(mensaje)
      ? "proveedor"
      : "cliente"
    : altaEnCurso(charla);
  if (!tipo) return null;
  const intencion = tipo === "cliente" ? "crear_cliente" : "crear_proveedor";

  const datos: DatosDeAlta = {};
  const cuit = CUIT.exec(mensaje);
  const dni = DNI.exec(mensaje);
  if (cuit) datos.documento = `${cuit[1]}-${cuit[2]}-${cuit[3]}`;
  else if (dni) datos.documento = dni[1]!.replace(/\./g, "");
  const email = EMAIL.exec(mensaje)?.[0];
  if (email) datos.email = email;
  const telefono = TELEFONO.exec(mensaje)?.[1]?.trim();
  if (telefono) datos.telefono = telefono;
  const condicion = CONDICIONES.find(([patron]) => patron.test(mensaje))?.[1];
  if (condicion) datos.condicionIva = condicion;

  // El nombre: lo que sigue a «llamado» / «que se llama» / «de nombre»; si
  // no, el primer tramo que no es un dato, sin las palabras de relleno del
  // principio («bueno mira necesito crear un cliente…»). Las del medio
  // quedan: «Farmacia La Plaza».
  const tramos = mensaje
    .split(/[,;\n]/)
    .map((t) => sinRellenoAlPrincipio(t))
    .filter(Boolean);
  const nombrado = NOMBRADO.exec(mensaje)?.[1]?.trim();
  const nombre =
    nombrado ||
    tramos.find(
      (t) =>
        /[a-záéíóúñ]{3,}/i.test(t) &&
        !CUIT.test(t) &&
        !DNI.test(t) &&
        !EMAIL.test(t) &&
        !TELEFONO.test(t) &&
        !/\bcuit\b/i.test(t) &&
        !CONDICIONES.some(([patron]) => patron.test(t)),
    );
  if (nombre) datos.nombre = nombre.replace(/[.:]+$/, "").slice(0, 160);

  // Un tramo con calle y número es la dirección («San Martín 123»).
  const direccion = tramos.find(
    (t) =>
      t !== nombre &&
      /^[a-záéíóúñ .]{3,}\s\d{1,5}$/i.test(t) &&
      !TELEFONO.test(t),
  );
  if (direccion) datos.direccion = direccion;
  return { intencion, datos };
}
