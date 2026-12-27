import type { VinculoArca } from "@gestion/contracts";
import { fechaDelInstante } from "./finanzas";
import type { Tarea } from "./use-tarea";
import { AVISAR_ANTES_DIAS, diasHasta } from "./vencimiento-de-certificado";

// Alta de la facturación paso a paso (SISTEMA-207). Todo sale de lo que
// contesta el servidor: recorrer los pasos no marca nada como hecho.

/** Lo que comparten las pantallas de Organización → Facturación. */
export type ContextoFiscal = {
  token: string;
  organizationId: string;
  vinculo: VinculoArca;
  /** Cada cambio contesta cómo quedó: se muestra eso, sin volver a preguntar. */
  poner: (vinculo: VinculoArca) => void;
  tarea: Tarea;
};

/** Con qué se conecta: autorizó al sistema en ARCA o usa su certificado. */
export type CaminoDeConexion = "AUTORIZACION" | "CERTIFICADO";

export type PasoDelAlta =
  | "datos"
  | "iva"
  | "conexion"
  | "autorizacion"
  | "aprobacion"
  | "verificacion"
  | "certificado"
  | "puntos"
  | "activacion";

/**
 * - espera: no depende de la empresa.
 * - despues: se abre al terminar los anteriores.
 */
export type EstadoDelPaso =
  "listo" | "pendiente" | "espera" | "problema" | "despues";

export type PasoDeLaLista = {
  id: PasoDelAlta;
  titulo: string;
  estado: EstadoDelPaso;
  /** Cómo está, en pocas palabras. */
  detalle: string;
};

/** Después de los datos y, en la inscripta, del IVA de sus productos. */
const RECORRIDO: Record<CaminoDeConexion, PasoDelAlta[]> = {
  AUTORIZACION: [
    "conexion",
    "autorizacion",
    "aprobacion",
    "verificacion",
    "puntos",
    "activacion",
  ],
  CERTIFICADO: ["conexion", "certificado", "puntos", "activacion"],
};

/** Qué camino sigue la empresa; null si todavía no eligió. */
export function caminoDe(
  { modalidad, autorizacion, ...vinculo }: VinculoArca,
  elegido?: CaminoDeConexion,
): CaminoDeConexion | null {
  if (elegido) return elegido;
  if (
    modalidad === "DELEGATED" ||
    autorizacion?.avisada ||
    autorizacion?.aprobada
  )
    return "AUTORIZACION";
  return vinculo.certificadoPropio || vinculo.certificadoPedido
    ? "CERTIFICADO"
    : null;
}

type Situacion = [estado: Exclude<EstadoDelPaso, "despues">, detalle: string];

const SITUACION: Record<
  PasoDelAlta,
  (vinculo: VinculoArca, camino: CaminoDeConexion | null) => Situacion
> = {
  datos: ({ perfil }) => {
    const { faltan } = perfil;
    if (faltan.length)
      return [
        "pendiente",
        faltan.length > 2
          ? `Faltan ${faltan.length} datos`
          : `Falta: ${faltan.join(", ")}`,
      ];
    return ["listo", perfil.razonSocial];
  },
  iva: ({ iva }) =>
    iva?.confirmado
      ? ["listo", `Confirmado el ${fechaDelInstante(iva.confirmado)}`]
      : ["pendiente", "Revisalo y confirmalo"],
  conexion: (_, camino) =>
    camino
      ? [
          "listo",
          camino === "AUTORIZACION" ? "Con autorización" : "Con tu certificado",
        ]
      : ["pendiente", "Elegí cómo conectarte"],
  autorizacion: ({ autorizacion, ambiente, mismoCuitYaAutorizado }) => {
    if (autorizacion?.avisada)
      return [
        "listo",
        `${ambiente === "HOMOLOGATION" ? "Pedida" : "Avisaste"} el ${fechaDelInstante(autorizacion.avisada)}`,
      ];
    if (autorizacion?.aprobada) return ["listo", "Hecha"];
    if (autorizacion?.nota) return ["problema", "Hay algo para corregir"];
    if (autorizacion?.cambioDeCuit)
      return ["problema", "Cambió el CUIT: se hace de nuevo"];
    if (mismoCuitYaAutorizado) return ["pendiente", "Ya está hecha en ARCA"];
    return [
      "pendiente",
      ambiente === "HOMOLOGATION"
        ? "En ARCA no tenés que hacer nada"
        : "Se hace una sola vez, en ARCA",
    ];
  },
  aprobacion: ({ autorizacion }) =>
    autorizacion?.aprobada
      ? ["listo", `Aprobada el ${fechaDelInstante(autorizacion.aprobada)}`]
      : ["espera", "La estamos revisando"],
  verificacion: ({ autorizacion, modalidad }) => {
    if (autorizacion?.conexion === "CONNECTED")
      return modalidad === "DELEGATED"
        ? [
            "listo",
            autorizacion.conectadaDesde
              ? `Conectada desde el ${fechaDelInstante(autorizacion.conectadaDesde)}`
              : "Conectada",
          ]
        : ["pendiente", "Falta empezar a usarla"];
    switch (autorizacion?.control?.resultado) {
      case "ESPERAR":
        return ["espera", "ARCA todavía no la muestra"];
      case "PROVEEDOR":
        return ["espera", "Lo estamos resolviendo nosotros"];
      case "SIN_RESPUESTA":
        return ["pendiente", "ARCA no respondió"];
      case "ERROR":
        return ["problema", "ARCA contestó con un error"];
      case "NEGADA":
        return ["problema", "ARCA no la reconoce"];
      default:
        return autorizacion?.conexion === "DENIED"
          ? ["problema", "ARCA no la reconoce"]
          : ["pendiente", "Falta comprobarla con ARCA"];
    }
  },
  certificado: ({ certificadoPropio: propio, certificadoPedido }) => {
    if (!propio)
      return [
        "pendiente",
        certificadoPedido
          ? "Falta cargar el que te da ARCA"
          : "Pedilo en ARCA y cargalo acá",
      ];
    if (!propio.vigente)
      return ["problema", `Venció el ${fechaDelInstante(propio.vence)}`];
    return propio.comprobado
      ? ["listo", `Vence el ${fechaDelInstante(propio.vence)}`]
      : ["pendiente", "Falta probar la conexión"];
  },
  puntos: ({ sucursales }) => {
    if (!sucursales.length) return ["problema", "No hay sucursales activas"];
    const con = sucursales.filter(({ punto }) => punto !== null).length;
    if (!con) return ["pendiente", "Uno por sucursal"];
    // Alcanza con una para seguir: un punto nuevo tarda días en poder usarse.
    return [
      "listo",
      con === sucursales.length
        ? sucursales.length === 1
          ? "Elegido"
          : "Todas las sucursales"
        : `${con} de ${sucursales.length} sucursales`,
    ];
  },
  activacion: (vinculo) => {
    if (altaTerminada(vinculo))
      return ["listo", vinculo.prueba ? "ARCA la autorizó" : "Facturando"];
    if (vinculo.prueba)
      return vinculo.prueba.ultima
        ? ["problema", "La última no salió bien"]
        : ["pendiente", "De $100, sin validez"];
    return vinculo.activacionDisponible
      ? ["pendiente", "Lista para activar"]
      : ["espera", "Todavía no está habilitada"];
  },
};

/**
 * ¿Tiene con qué preguntarle a ARCA? Sin la aprobación, o sin un certificado
 * vigente, el servidor ni lo intenta.
 */
export const puedePreguntarleAArca = ({
  modalidad,
  autorizacion,
  certificadoPropio,
}: VinculoArca) =>
  modalidad === "DELEGATED"
    ? Boolean(autorizacion?.aprobada && !autorizacion.pausada)
    : Boolean(certificadoPropio?.vigente);

/** La empresa ya factura, o ya hizo su factura en la ARCA de prueba. */
export const altaTerminada = ({ prueba, sucursales }: VinculoArca) =>
  prueba ? prueba.autorizada : sucursales.some(({ activa }) => activa);

const TITULO: Record<PasoDelAlta, string> = {
  datos: "Datos de la empresa",
  iva: "IVA de tus productos",
  conexion: "Cómo te conectás",
  autorizacion: "Autorización en ARCA",
  aprobacion: "Nuestra aprobación",
  verificacion: "Verificación",
  certificado: "Tu certificado",
  puntos: "Punto de venta",
  activacion: "Activación",
};

/** En orden: después del primero sin terminar no se puede avanzar. */
function enOrden(
  ids: readonly PasoDelAlta[],
  vinculo: VinculoArca,
  camino: CaminoDeConexion | null,
): PasoDeLaLista[] {
  let falta = false;
  return ids.map((id) => {
    const [estado, detalle] = SITUACION[id](vinculo, camino);
    const paso: PasoDeLaLista = {
      id,
      titulo:
        id === "activacion" && vinculo.prueba
          ? "Factura de prueba"
          : TITULO[id],
      estado: falta ? "despues" : estado,
      detalle: falta ? "" : detalle,
    };
    falta ||= estado !== "listo";
    return paso;
  });
}

export const pasosDelAlta = (
  vinculo: VinculoArca,
  camino: CaminoDeConexion | null,
) =>
  enOrden(
    [
      "datos",
      ...(vinculo.iva ? (["iva"] as const) : []),
      ...RECORRIDO[camino ?? "AUTORIZACION"],
    ],
    vinculo,
    camino,
  );

/** Sólo el trámite de la autorización, para quien ya terminó el alta. */
export const pasosDeLaAutorizacion = (vinculo: VinculoArca) =>
  enOrden(
    ["autorizacion", "aprobacion", "verificacion"],
    vinculo,
    "AUTORIZACION",
  );

/** Por dónde seguir: el primero sin terminar. */
export const pasoActual = (pasos: readonly PasoDeLaLista[]): PasoDelAlta =>
  (pasos.find(({ estado }) => estado !== "listo") ?? pasos.at(-1)!).id;

export type SeccionFiscal =
  "puntos" | "datos" | "conexion" | "prueba" | "historial";

export type AvisoFiscal = {
  tono: "rose" | "amber";
  titulo: string;
  detalle: string;
  /** Dónde se resuelve; null si no depende de la empresa. */
  ir: SeccionFiscal | null;
};

/** El motivo lo escribe una persona: puede venir sin el punto final. */
const conPunto = (texto: string) =>
  /[.!?]$/.test(texto) ? texto : `${texto}.`;

/** La plataforma frenó a esta empresa: lo ve en cualquier paso. */
export const avisoDePausa = ({
  modalidad,
  autorizacion,
}: VinculoArca): AvisoFiscal | null =>
  modalidad === "DELEGATED" && autorizacion?.pausada
    ? {
        tono: "rose",
        titulo: "La facturación de la empresa está pausada",
        detalle: [
          autorizacion.pausada.motivo &&
            `Motivo: ${conPunto(autorizacion.pausada.motivo)}`,
          "Escribinos para reanudarla.",
        ]
          .filter(Boolean)
          .join(" "),
        ir: null,
      }
    : null;

/** Lo que impide facturar o va a impedirlo, para quien ya terminó el alta. */
export function avisosDeFacturacion(
  vinculo: VinculoArca,
  ahora = Date.now(),
): AvisoFiscal[] {
  const { autorizacion, certificadoPropio: propio, perfil } = vinculo;
  const pausa = avisoDePausa(vinculo);
  const avisos: AvisoFiscal[] = pausa ? [pausa] : [];
  if (vinculo.modalidad === "DELEGATED") {
    if (autorizacion?.cambioDeCuit)
      avisos.push({
        tono: "rose",
        titulo: "Cambió el CUIT de la empresa",
        detalle:
          "La autorización era del CUIT anterior. Para facturar con el actual hay que hacerla de nuevo.",
        ir: "conexion",
      });
    else if (!autorizacion?.aprobada)
      avisos.push({
        tono: "rose",
        titulo: "La empresa no está conectada con ARCA",
        detalle: autorizacion?.avisada
          ? "Estamos revisando la autorización. Mientras tanto no salen facturas."
          : "Falta terminar la autorización para volver a facturar.",
        ir: "conexion",
      });
    else if (autorizacion.conexion === "DENIED")
      avisos.push({
        tono: "rose",
        titulo: "ARCA ya no reconoce la autorización",
        detalle:
          "Puede que se haya revocado en ARCA. Hasta resolverlo no salen facturas.",
        ir: "conexion",
      });
    else if (autorizacion.conexion !== "CONNECTED")
      avisos.push({
        tono: "amber",
        titulo: "Falta verificar la autorización",
        detalle: "Comprobala con ARCA para poder facturar.",
        ir: "conexion",
      });
  } else if (!propio)
    avisos.push({
      tono: "rose",
      titulo: "Falta tu certificado",
      detalle: "Sin un certificado de ARCA no salen facturas.",
      ir: "conexion",
    });
  else {
    const dias = diasHasta(propio.vence, ahora);
    if (dias <= 0)
      avisos.push({
        tono: "rose",
        titulo: "Tu certificado venció",
        detalle: `Venció el ${fechaDelInstante(propio.vence)}. Hasta renovarlo no salen facturas.`,
        ir: "conexion",
      });
    else if (!propio.comprobado)
      avisos.push({
        tono: "rose",
        titulo: "Falta probar tu certificado",
        detalle:
          "Hasta comprobar que ARCA lo reconoce por el CUIT de la empresa no salen facturas.",
        ir: "conexion",
      });
    else if (dias <= AVISAR_ANTES_DIAS)
      avisos.push({
        tono: "amber",
        titulo: "Tu certificado está por vencer",
        detalle: `Vence el ${fechaDelInstante(propio.vence)}. Renovalo antes para no dejar de facturar.`,
        ir: "conexion",
      });
  }
  if (vinculo.iva && !vinculo.iva.confirmado)
    avisos.push({
      // En la ARCA de prueba se puede facturar igual.
      tono: vinculo.prueba ? "amber" : "rose",
      titulo: "Falta confirmar el IVA de tus productos",
      detalle:
        "La empresa es responsable inscripta: sus facturas informan el IVA de cada producto.",
      ir: "datos",
    });
  if (perfil.faltan.length)
    avisos.push({
      tono: "amber",
      titulo: "Faltan datos de la empresa",
      detalle: `${perfil.faltan.join(", ")}. Completalos para que las facturas salgan bien.`,
      ir: "datos",
    });
  return avisos;
}
