import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Bot,
  ClipboardCheck,
  Eye,
  FileText,
  Minus,
  Paperclip,
  Plus,
  SendHorizontal,
  SquarePen,
  X,
} from "lucide-react";
import type {
  CobroParaVentas,
  BorradorAsistenteGestion,
  ColaDeInventarioAsistente,
  EleccionAsistenteGestion,
  ElegidosAsistenteGestion,
  EstadoAsistenteGestion,
} from "@gestion/contracts";

import { Boton } from "./boton";
import {
  useBotonMovible,
  useLugarParaElBoton,
} from "./boton-asistente-movible";
import { BotonEncabezado } from "./boton-encabezado";
import { botonTexto } from "./lib/botones";
import {
  ConfirmarBorrador,
  type DestinoDelAsistente,
  type ResultadoDelBorrador,
} from "./asistente-gestion-borrador";
import { lugarDeLaVentanita } from "./lib/lugar-del-asistente";
import { StatusToast } from "./status-toast";
import {
  createParty,
  getParties,
  updateCustomerBilling,
  updateSupplierTerms,
  type CustomerBilling,
  type SupplierProfileInput,
} from "./lib/api";
import { PreventaPedidoDetalle } from "./preventa-pedido-detalle";
import {
  borradorVacio,
  guardarBorrador,
  leerBorrador,
} from "./lib/preventa-borrador";
import {
  preventaApi,
  type ClientePreventa,
  type ContextoPreventa,
  type MiembroEquipo,
  type PedidoPreventa,
} from "./lib/preventa-api";
import {
  asistenteGestionApi,
  EVENTO_ASISTENTE_CAMBIO,
  EXTENSIONES_DEL_ASISTENTE,
  PESO_MAXIMO_DEL_ASISTENTE,
  subirArchivoAlAsistente,
} from "./lib/asistente-gestion-api";
import {
  campoQueFalta,
  datoParaLaCola,
  opcionesDeLote,
  preguntaDelCampo,
  respuestaDelCampo,
  textoDelDato,
  type CampoQueSePide,
  type DatoParaLaCola,
  type PasoDeLaCola,
} from "./lib/cola-inventario";
import {
  alGuardarParte,
  avisarParteGuardada,
  avisosDelPedido,
  charlaParaEnviar,
  facturacionDelCliente,
  charlaVencida,
  renglonesDelPedido,
  sumarAlCarrito,
  sumarALaCharla,
  textoDeLoGuardado,
  tituloDelBorrador,
  type CompraDelAsistente,
  type MensajeDelPanel,
} from "./lib/asistente-gestion";

/** Lo que el asistente carga en el carrito de Ventas (SISTEMA-135). */
export type VentaDelAsistente = {
  clienteId: string | null;
  renglones: { productId: string; quantity: number }[];
  avisos: string[];
  /** Trabajos de una óptica que se cobran (SISTEMA-206): van en una venta nueva. */
  trabajo?: CobroParaVentas;
};

export type OfertaDelAsistente = Extract<
  BorradorAsistenteGestion,
  { tipo: "crear_oferta" }
>;

const BIENVENIDA =
  "¡Hola! Escribime lo que necesitás: armar una venta, cobrarle a un cliente, pagarle a un proveedor, cambiar un precio o una oferta, o consultar saldos, stock, vencimientos y la caja. Antes de registrar algo te muestro el resumen para que lo confirmes.";

const nuevoId = () => crypto.randomUUID();

/**
 * Asistente con IA de la gestión (DRO-46): botón redondo flotante abajo a la
 * derecha y ventanita de chat, igual que el chat del catálogo. La charla queda
 * mientras se navega. Las operaciones se confirman en una ventana con los
 * endpoints de siempre.
 */
export function AsistenteGestion({
  token,
  organizationId,
  branchId,
  onIr,
  onOfertaNueva,
  onNuevoPedido,
  onNuevaVenta,
  onNuevaCompra,
  onRevisarCliente,
  onRevisarProveedor,
  onAjustarStock,
  pasoDeLaCola = null,
  onDatoDeLaCola,
  enEncabezado = false,
}: {
  token: string;
  /**
   * En Ventas el asistente es un botón más de la barra de arriba, como
   * «Historial», y la ventanita se abre debajo de la barra: el botón redondo
   * flotante quedaba sobre el pie de cobro (SISTEMA-137, pedido del usuario:
   * «para que no interrumpa»). En las demás pantallas, flotante abajo.
   */
  enEncabezado?: boolean;
  organizationId: string;
  branchId: string;
  /**
   * Abre Inventario (la pantalla de siempre) con lo que leyó del archivo:
   * el primero cargado en «Ajustar» o «Recibir» (DRO-47).
   */
  onAjustarStock: (cola: ColaDeInventarioAsistente) => void;
  /** El producto de la lista que se está cargando en Inventario (DRO-47). */
  pasoDeLaCola?: PasoDeLaCola | null;
  /** Pone en la lista (y en el formulario) un dato que dio el usuario. */
  onDatoDeLaCola?: (
    dato: DatoParaLaCola,
  ) => { error?: string; nombre: string } | null;
  onIr: (destino: DestinoDelAsistente) => void;
  onOfertaNueva: (oferta: OfertaDelAsistente) => void;
  /** Abre Preventa → Nuevo pedido con el cliente y lo que falta revisar. */
  onNuevoPedido: (pedido: {
    cliente: ClientePreventa;
    avisos: string[];
  }) => void;
  /**
   * Abre Ventas con el carrito cargado (SISTEMA-135): el cobro, la caja y la
   * factura se hacen ahí, como siempre.
   */
  onNuevaVenta: (venta: VentaDelAsistente) => void;
  /** Abre Compras → Nueva compra con la factura en el importador. */
  onNuevaCompra: (compra: CompraDelAsistente) => void;
  /** Abre el alta de Clientes / Proveedores con los datos, para revisarlos. */
  onRevisarCliente: (alta: {
    nombre: string;
    facturacion: Partial<CustomerBilling>;
    customerId?: string;
  }) => void;
  onRevisarProveedor: (alta: {
    perfil: Partial<SupplierProfileInput>;
    documento?: string;
    supplierId?: string;
  }) => void;
}) {
  const [estado, setEstado] = useState<EstadoAsistenteGestion | null>(null);
  const [abierto, setAbierto] = useState(false);
  // El botón flotante se puede correr (SISTEMA-191): tapaba «Guardar».
  const movible = useBotonMovible();
  const punto = enEncabezado ? undefined : movible.punto;
  const [mensajes, setMensajes] = useState<MensajeDelPanel[]>([]);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [confirmando, setConfirmando] = useState<MensajeDelPanel | null>(null);
  const [aviso, setAviso] = useState<ResultadoDelBorrador | null>(null);
  // Pedido abierto desde la charla, con lo que pide su ventana.
  const [pedidoAbierto, setPedidoAbierto] = useState<{
    pedido: PedidoPreventa;
    contexto: ContextoPreventa;
    equipo: MiembroEquipo[];
  } | null>(null);
  const [abriendoPedido, setAbriendoPedido] = useState<string | null>(null);
  const ultimaActividad = useRef<number | null>(null);
  // Alta de cliente o proveedor en curso (una a la vez).
  const [creando, setCreando] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  // Archivo adjunto para el próximo mensaje (DRO-46).
  const [adjunto, setAdjunto] = useState<File | null>(null);
  const elegirArchivo = useRef<HTMLInputElement>(null);
  // El alta o el cambio que se abrió con «Revisar en …»: cuando se guarda en
  // la pantalla, la charla lo da por hecho (DRO-46).
  const revisando = useRef<MensajeDelPanel | null>(null);
  /** La compra que se abrió con «Ir a Compras» (para seguirla). */
  const compraAbierta = useRef<string | null>(null);
  // La lista abierta en Inventario (DRO-47, pedido del usuario): el chat
  // pregunta el lote y el vencimiento de cada producto y lo que se contesta
  // va al formulario. Lo que el usuario dijo que no tiene no se repregunta.
  const [campoPedido, setCampoPedido] = useState<{
    posicion: number;
    campo: CampoQueSePide;
  } | null>(null);
  const [salteados, setSalteados] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const ultimaPregunta = useRef<string | null>(null);
  useEffect(() => {
    if (!pasoDeLaCola) {
      setCampoPedido(null);
      return;
    }
    const campo = campoQueFalta(pasoDeLaCola, salteados);
    const { id, posicion, renglon } = pasoDeLaCola;
    if (campo) {
      const clave = `${id}:${posicion}:${campo}:${renglon.lote ?? ""}`;
      setCampoPedido({ posicion, campo });
      if (ultimaPregunta.current === clave) return;
      ultimaPregunta.current = clave;
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: preguntaDelCampo(pasoDeLaCola, campo),
          ...(campo === "lote_existente"
            ? { opcionesDeLote: opcionesDeLote(pasoDeLaCola) }
            : {}),
        }),
      );
      return;
    }
    // Se venía preguntando por este producto y ya está todo.
    const clave = `${id}:${posicion}:listo`;
    if (
      ultimaPregunta.current?.startsWith(`${id}:${posicion}:`) &&
      ultimaPregunta.current !== clave
    ) {
      ultimaPregunta.current = clave;
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: `Listo: ${renglon.nombre} ya tiene todo en Inventario. Revisalo y tocá ${pasoDeLaCola.modo === "recepcion" || renglon.nuevo ? "«Confirmar recepción»" : "«Registrar ajuste»"}; después sigo con el próximo.`,
        }),
      );
    }
    setCampoPedido(null);
  }, [pasoDeLaCola, salteados]);

  /**
   * Un mensaje que completa la lista abierta en Inventario: la respuesta a
   * la pregunta del chat («Lote test 1», «05/2027») o un dato suelto
   * («producto 2 lote L-1 vence 05/2027»). Se resuelve acá, sin la IA.
   * Devuelve false si no es eso (va al asistente como siempre).
   */
  const completarLaLista = (mensaje: string) => {
    if (!pasoDeLaCola || !onDatoDeLaCola) return false;
    const respuesta =
      campoPedido && campoPedido.posicion === pasoDeLaCola.posicion
        ? respuestaDelCampo(campoPedido.campo, mensaje)
        : null;
    const suelto = respuesta ? null : datoParaLaCola(mensaje);
    if (!respuesta && !suelto) return false;
    const contestar = (texto: string, error = false) =>
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto,
          ...(error ? { error: true } : {}),
        }),
      );
    setMensajes((m) =>
      sumarALaCharla(m, { id: nuevoId(), quien: "usuario", texto: mensaje }),
    );
    ultimaActividad.current = Date.now();
    if (respuesta && "error" in respuesta) {
      contestar(respuesta.error, true);
      return true;
    }
    if (respuesta && "salteado" in respuesta) {
      contestar("Queda sin vencimiento.");
      setSalteados((s) => new Set([...s, `${pasoDeLaCola.posicion}:vence`]));
      return true;
    }
    aplicarDatoDeLaLista(respuesta?.dato ?? suelto!, contestar);
    return true;
  };
  /** Pone el dato en la lista y contesta en el chat qué se anotó. */
  const aplicarDatoDeLaLista = (
    dato: DatoParaLaCola,
    contestar: (texto: string, error?: boolean) => void,
  ) => {
    if (!pasoDeLaCola || !onDatoDeLaCola) return;
    const hecho = onDatoDeLaCola(dato);
    if (!hecho)
      contestar(
        `La lista tiene ${pasoDeLaCola.total} productos: decime el número del 1 al ${pasoDeLaCola.total}.`,
        true,
      );
    else if (hecho.error) contestar(hecho.error, true);
    else contestar(`Anotado: ${textoDelDato(dato)} para ${hecho.nombre}.`);
  };
  /** Un botón de «¿A qué lote lo sumo?» (un lote que ya existe o uno nuevo). */
  const elegirLoteDeLaLista = (
    mensaje: MensajeDelPanel,
    opcion: { dato: DatoParaLaCola; texto: string },
  ) => {
    setMensajes((m) =>
      sumarALaCharla(
        m.map((x) =>
          x.id === mensaje.id ? { ...x, opcionesDeLote: undefined } : x,
        ),
        { id: nuevoId(), quien: "usuario", texto: opcion.texto },
      ),
    );
    ultimaActividad.current = Date.now();
    aplicarDatoDeLaLista(opcion.dato, (texto, error = false) =>
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto,
          ...(error ? { error: true } : {}),
        }),
      ),
    );
  };
  useEffect(
    () =>
      alGuardarParte(({ que, desde, paso }) => {
        // La compra que abrió el asistente: la charla sigue sus dos pasos.
        if (que === "compras" && desde === "pantalla") {
          const id = compraAbierta.current;
          if (!id || !paso) return;
          if (paso === "recibida") compraAbierta.current = null;
          setMensajes((m) =>
            sumarALaCharla(
              m.map((x) => (x.id === id ? { ...x, compra: paso } : x)),
              {
                id: nuevoId(),
                quien: "asistente",
                texto:
                  paso === "guardada"
                    ? "Listo: compra guardada. Falta el segundo paso: cuando llegue la mercadería, recibila en Compras con lote y vencimiento (si el archivo traía lotes, ya van cargados)."
                    : "Listo: mercadería recibida. Ya está en el stock.",
              },
            ),
          );
          return;
        }
        const mensaje = revisando.current;
        const b = mensaje?.borrador;
        if (desde !== "pantalla" || !mensaje || !b) return;
        const deClientes =
          b.tipo === "crear_cliente" || b.tipo === "modificar_cliente";
        if ((que === "clientes") !== deClientes) return;
        const texto = textoDeLoGuardado(b);
        if (!texto) return;
        revisando.current = null;
        setMensajes((m) =>
          sumarALaCharla(
            m.map((x) =>
              x.id === mensaje.id ? { ...x, cerrado: "confirmado" } : x,
            ),
            { id: nuevoId(), quien: "asistente", texto },
          ),
        );
      }),
    [],
  );

  const cargarEstado = useCallback(() => {
    asistenteGestionApi
      .estado(token, organizationId)
      .then(setEstado)
      .catch(() => setEstado(null));
  }, [token, organizationId]);
  useEffect(() => {
    cargarEstado();
    window.addEventListener(EVENTO_ASISTENTE_CAMBIO, cargarEstado);
    return () =>
      window.removeEventListener(EVENTO_ASISTENTE_CAMBIO, cargarEstado);
  }, [cargarEstado]);
  // Lo último a la vista.
  useLayoutEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
  }, [mensajes, esperando, abierto]);

  const enviar = async (
    mensaje: string,
    elegidos: ElegidosAsistenteGestion = {},
    mostrar = mensaje,
  ) => {
    if (!mensaje.trim() || esperando) return;
    if (!Object.keys(elegidos).length && completarLaLista(mensaje.trim()))
      return;
    const previos = mensajes;
    setMensajes((m) =>
      sumarALaCharla(m, { id: nuevoId(), quien: "usuario", texto: mostrar }),
    );
    ultimaActividad.current = Date.now();
    setEsperando(true);
    try {
      const respuesta = await asistenteGestionApi.conversar(
        token,
        organizationId,
        {
          mensaje,
          charla: charlaParaEnviar(previos),
          branchId,
          ...(Object.keys(elegidos).length ? { elegidos } : {}),
        },
      );
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: respuesta.texto,
          ...(respuesta.elegir ? { elegir: respuesta.elegir } : {}),
          ...(respuesta.borrador ? { borrador: respuesta.borrador } : {}),
          ...(respuesta.pedidos?.length ? { pedidos: respuesta.pedidos } : {}),
          ...(respuesta.irA ? { irA: respuesta.irA } : {}),
          // Compra o stock escritos (SISTEMA-137): los mismos botones
          // que con un archivo, que vuelven a leer los renglones armados.
          ...(respuesta.abrirCompra
            ? { abrirCompra: respuesta.abrirCompra }
            : {}),
          ...(respuesta.preguntarUso ? { preguntarUso: true } : {}),
          ...(respuesta.preguntarIngreso ? { preguntarIngreso: true } : {}),
          ...(respuesta.preguntarDireccion ? { preguntarDireccion: true } : {}),
          ...(respuesta.abrirInventario
            ? { abrirInventario: respuesta.abrirInventario }
            : {}),
          ...(respuesta.archivoDeTexto
            ? {
                archivo: {
                  file: new File(
                    [respuesta.archivoDeTexto.contenido],
                    respuesta.archivoDeTexto.nombre,
                    { type: "text/plain" },
                  ),
                  mensaje,
                },
              }
            : {}),
          pedido: { mensaje, elegidos },
        }),
      );
    } catch (causa) {
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto:
            causa instanceof Error
              ? causa.message
              : "El asistente no pudo contestar. Probá de nuevo.",
          error: true,
        }),
      );
    } finally {
      setEsperando(false);
      campo.current?.focus();
    }
  };

  /**
   * Un archivo (factura, pedido de una farmacia, lista de precios): lo lee
   * el servidor y contesta qué es y qué hacer. El archivo queda en la charla
   * para volver a leerlo con lo que se elija o llevarlo a Compras.
   */
  const leerArchivo = async (
    file: File,
    mensaje: string,
    extra: {
      uso?: "venta" | "pedido";
      cliente?: string;
      ingreso?: "ajuste" | "recepcion";
      direccion?: "sumar" | "sacar";
    } = {},
    mostrar = `📎 ${file.name}${mensaje ? `\n${mensaje}` : ""}`,
  ) => {
    if (esperando) return;
    setMensajes((m) =>
      sumarALaCharla(m, { id: nuevoId(), quien: "usuario", texto: mostrar }),
    );
    ultimaActividad.current = Date.now();
    setEsperando(true);
    try {
      const respuesta = await subirArchivoAlAsistente(
        token,
        organizationId,
        file,
        {
          nombre: file.name,
          ...(mensaje ? { mensaje } : {}),
          branchId,
          ...extra,
        },
      );
      const archivo = {
        file,
        mensaje,
        ...(extra.cliente ? { cliente: extra.cliente } : {}),
      };
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: respuesta.texto,
          ...(respuesta.elegir ? { elegir: respuesta.elegir } : {}),
          ...(respuesta.borrador ? { borrador: respuesta.borrador } : {}),
          ...(respuesta.irA ? { irA: respuesta.irA } : {}),
          ...(respuesta.abrirCompra
            ? { abrirCompra: respuesta.abrirCompra }
            : {}),
          ...(respuesta.preguntarUso ? { preguntarUso: true } : {}),
          ...(respuesta.preguntarIngreso ? { preguntarIngreso: true } : {}),
          ...(respuesta.preguntarDireccion ? { preguntarDireccion: true } : {}),
          ...(respuesta.abrirInventario
            ? { abrirInventario: respuesta.abrirInventario }
            : {}),
          archivo,
        }),
      );
      // Falta un dato (de qué farmacia es, qué documento es): el archivo
      // queda adjunto para el próximo mensaje.
      if (respuesta.reintentarConArchivo) setAdjunto(file);
    } catch (causa) {
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto:
            causa instanceof Error
              ? causa.message
              : "No se pudo leer el archivo.",
          error: true,
        }),
      );
    } finally {
      setEsperando(false);
      campo.current?.focus();
    }
  };

  /** Repregunta: se repite el mismo pedido con lo elegido. */
  const elegir = (
    mensaje: MensajeDelPanel,
    opcion: EleccionAsistenteGestion,
  ) => {
    setMensajes((m) =>
      m.map((x) => (x.id === mensaje.id ? { ...x, elegir: undefined } : x)),
    );
    // Del archivo: se vuelve a leer con la farmacia elegida.
    if (mensaje.archivo) {
      void leerArchivo(
        mensaje.archivo.file,
        mensaje.archivo.mensaje,
        { [opcion.campo]: opcion.id },
        opcion.texto,
      );
      return;
    }
    if (!mensaje.pedido) return;
    void enviar(
      mensaje.pedido.mensaje,
      { ...mensaje.pedido.elegidos, [opcion.campo]: opcion.id },
      opcion.texto,
    );
  };

  const cerrarBorrador = (
    id: string,
    cerrado: NonNullable<MensajeDelPanel["cerrado"]>,
  ) => setMensajes((m) => m.map((x) => (x.id === id ? { ...x, cerrado } : x)));

  /** Abre la ventana del pedido, la misma de Pedidos (comprobantes incluidos). */
  const verPedido = async (id: string) => {
    if (abriendoPedido) return;
    setAbriendoPedido(id);
    try {
      const [pedido, contexto, equipo] = await Promise.all([
        preventaApi.pedido(token, organizationId, id),
        preventaApi.contexto(token, organizationId),
        // Sin permiso de ver el equipo, la ventana anda igual.
        preventaApi.equipo(token, organizationId).catch(() => []),
      ]);
      setPedidoAbierto({ pedido, contexto, equipo });
    } catch (causa) {
      setAviso({
        texto:
          causa instanceof Error
            ? causa.message
            : "No se pudo abrir el pedido.",
      });
    } finally {
      setAbriendoPedido(null);
    }
  };

  /**
   * Pone en el carrito de Nuevo pedido de esa farmacia (el mismo que guarda
   * la pantalla) los productos que encontró sin dudas, y abre la pantalla
   * con el aviso de lo que falta elegir o no encontró.
   */
  const cargarEnNuevoPedido = async (
    borrador: Extract<BorradorAsistenteGestion, { tipo: "crear_pedido" }>,
    /** false: ya se cargó; sólo vuelve a la pantalla (no suma otra vez). */
    sumar = true,
  ) => {
    try {
      const items = sumar ? renglonesDelPedido(borrador.renglones) : [];
      const [contexto, pagina, clientes] = await Promise.all([
        preventaApi.contexto(token, organizationId),
        items.length
          ? preventaApi.productos(token, organizationId, {
              ids: items.map((i) => i.productId).join(","),
              cliente: borrador.customerId,
            })
          : Promise.resolve(null),
        preventaApi.clientes(token, organizationId, {
          q: borrador.customerName,
        }),
      ]);
      const cliente = clientes.find((c) => c.id === borrador.customerId);
      if (!cliente)
        throw new Error(
          `No encontré a ${borrador.customerName} entre tus clientes de Pedidos.`,
        );
      if (items.length) {
        const usuario = contexto.usuario.id;
        guardarBorrador(
          organizationId,
          usuario,
          cliente.id,
          sumarAlCarrito(
            leerBorrador(organizationId, usuario, cliente.id) ??
              borradorVacio(),
            items,
            pagina?.items ?? [],
          ),
        );
      }
      onNuevoPedido({ cliente, avisos: avisosDelPedido(borrador) });
      return true;
    } catch (causa) {
      setAviso({
        texto:
          causa instanceof Error
            ? causa.message
            : "No se pudo abrir Nuevo pedido.",
      });
      return false;
    }
  };

  /**
   * Alta del cliente o el proveedor (pedido del usuario: que el asistente lo
   * cree con los datos de la charla). Usa la misma función que las pantallas
   * de Clientes y Proveedores, con sus permisos y validaciones.
   */
  /**
   * Cambios de un cliente o un proveedor que ya existe: la misma edición de
   * Clientes / Proveedores (sólo lo que cambia).
   */
  const guardarCambios = async (mensaje: MensajeDelPanel) => {
    const b = mensaje.borrador;
    if (b?.tipo !== "modificar_cliente" && b?.tipo !== "modificar_proveedor")
      return;
    if (creando) return;
    setCreando(mensaje.id);
    try {
      if (b.tipo === "modificar_cliente")
        await updateCustomerBilling(
          token,
          organizationId,
          b.customerId,
          b.cambios,
          branchId,
        );
      else {
        const proveedor = (
          await getParties(token, organizationId, "suppliers")
        ).find((p) => p.id === b.supplierId);
        if (!proveedor) throw new Error("No encontré el proveedor.");
        await updateSupplierTerms(
          token,
          organizationId,
          proveedor,
          {
            accountEnabled: proveedor.accountEnabled ?? false,
            accountTermDays: proveedor.accountTermDays ?? null,
            name: proveedor.name,
            phone: proveedor.phone ?? "",
            email: proveedor.email ?? "",
            contactName: proveedor.contactName ?? "",
            address: proveedor.address ?? "",
            notes: proveedor.notes ?? "",
            ...b.cambios,
          },
          branchId,
        );
      }
      cerrarBorrador(mensaje.id, "confirmado");
      avisarParteGuardada({
        que: b.tipo === "modificar_cliente" ? "clientes" : "proveedores",
        desde: "asistente",
      });
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: `Listo: guardé los cambios de «${b.nombre}».`,
        }),
      );
      setAviso({
        texto: `Cambios de «${b.nombre}» guardados.`,
        ir: b.tipo === "modificar_cliente" ? "Clientes" : "Proveedores",
      });
    } catch (causa) {
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: causa instanceof Error ? causa.message : "No se pudo guardar.",
          error: true,
        }),
      );
    } finally {
      setCreando(null);
    }
  };

  const darDeAlta = async (mensaje: MensajeDelPanel) => {
    const b = mensaje.borrador;
    if (b?.tipo !== "crear_cliente" && b?.tipo !== "crear_proveedor") return;
    if (creando) return;
    setCreando(mensaje.id);
    try {
      if (b.tipo === "crear_cliente")
        await createParty(
          token,
          organizationId,
          "customers",
          b.nombre,
          b.documento ?? "",
          undefined,
          facturacionDelCliente(b),
        );
      else
        await createParty(
          token,
          organizationId,
          "suppliers",
          b.nombre,
          b.documento ?? "",
          undefined,
          undefined,
          {
            accountEnabled: false,
            accountTermDays: null,
            ...(b.telefono ? { phone: b.telefono } : {}),
            ...(b.email ? { email: b.email } : {}),
            ...(b.contacto ? { contactName: b.contacto } : {}),
            ...(b.direccion ? { address: b.direccion } : {}),
          },
        );
      const que = b.tipo === "crear_cliente" ? "Cliente" : "Proveedor";
      cerrarBorrador(mensaje.id, "confirmado");
      avisarParteGuardada({
        que: b.tipo === "crear_cliente" ? "clientes" : "proveedores",
        desde: "asistente",
      });
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: `Listo: ${que.toLowerCase()} «${b.nombre}» creado.`,
        }),
      );
      setAviso({
        texto: `${que} «${b.nombre}» creado.`,
        ir: b.tipo === "crear_cliente" ? "Clientes" : "Proveedores",
      });
    } catch (causa) {
      setMensajes((m) =>
        sumarALaCharla(m, {
          id: nuevoId(),
          quien: "asistente",
          texto: causa instanceof Error ? causa.message : "No se pudo crear.",
          error: true,
        }),
      );
    } finally {
      setCreando(null);
    }
  };

  const nuevaCharla = () => {
    setMensajes([{ id: nuevoId(), quien: "asistente", texto: BIENVENIDA }]);
    ultimaActividad.current = null;
  };

  useLugarParaElBoton(Boolean(estado?.activo) && !enEncabezado && !punto);

  if (!estado?.activo) return null;
  const alternar = () => {
    setAbierto((a) => !a);
    // Sin charla, o una que quedó de hace horas: empieza otra.
    if (!mensajes.length || charlaVencida(ultimaActividad.current, Date.now()))
      nuevaCharla();
  };
  // Si el botón se corrió, la ventanita se abre al lado, hacia donde haya lugar.
  const esquinaDelChat =
    punto && movible.ventana
      ? lugarDeLaVentanita(
          punto,
          {
            ancho: Math.min(368, movible.ventana.ancho - 32),
            alto: Math.min(576, movible.ventana.alto - 128),
          },
          movible.ventana,
        )
      : undefined;
  // Como el chat del catálogo (pedido del usuario): botón redondo flotante
  // abajo a la derecha y la ventanita a su izquierda. Va al body para que
  // ninguna barra con overflow o transform lo recorte.
  const ventanita = createPortal(
    <>
      {/* De entrada, abajo a la derecha; si el usuario corrió el botón, donde lo
          dejó y con la ventanita al lado (SISTEMA-191). En Ventas se abre desde el
          botón de la barra de arriba y, mientras está abierta, tapa el pie de
          Cobrar (pedido del usuario, SISTEMA-163): arriba tapaba el carrito. */}
      <div
        style={
          punto && {
            left: punto.x,
            top: punto.y,
            right: "auto",
            bottom: "auto",
          }
        }
        // Lo que termina en esa esquina (Enviar, en Mensajes) le deja lugar.
        data-asistente-flotante={punto ? undefined : ""}
        className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 md:right-6 md:bottom-6 md:flex-row md:items-end"
      >
        {abierto ? (
          <section
            role="dialog"
            aria-label="Asistente"
            style={
              punto &&
              esquinaDelChat && {
                position: "absolute",
                left: esquinaDelChat.x - punto.x,
                top: esquinaDelChat.y - punto.y,
                maxWidth: "calc(100vw - 2rem)",
              }
            }
            className="flex h-[min(36rem,calc(100dvh-8rem))] w-[23rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_-20px_rgb(15_23_42/0.45)] md:max-w-[calc(100vw-7rem)]"
          >
            <header className="asistente-encabezado flex items-center gap-3 bg-teal-700 px-4 py-3 text-white">
              <span className="grid size-9 place-items-center rounded-full bg-blanco/15">
                <Bot size={20} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] leading-tight font-semibold">
                  Asistente
                </p>
                <p className="text-xs text-white/80">
                  Nada se registra sin tu confirmación
                </p>
              </div>
              <button
                type="button"
                aria-label="Nueva charla"
                disabled={esperando}
                onClick={nuevaCharla}
                className="flex size-8 items-center justify-center rounded-lg text-white/90 hover:bg-blanco/15 disabled:opacity-50"
              >
                <SquarePen size={17} aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Cerrar el asistente"
                onClick={() => setAbierto(false)}
                className="flex size-8 items-center justify-center rounded-lg text-white/90 hover:bg-blanco/15"
              >
                <X size={18} aria-hidden />
              </button>
            </header>
            <div
              ref={lista}
              className="flex flex-1 flex-col gap-2 overflow-y-auto bg-slate-50 p-4"
            >
              {!estado.iaConfigurada ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  El servidor todavía no tiene un servicio de IA configurado: el
                  asistente no va a poder entender los mensajes.
                </p>
              ) : null}
              {mensajes.map((mensaje) => (
                <Burbuja
                  key={mensaje.id}
                  mensaje={mensaje}
                  ocupado={esperando}
                  onRevisarAlta={() => {
                    const b = mensaje.borrador;
                    revisando.current = mensaje;
                    if (b?.tipo === "modificar_cliente") {
                      onRevisarCliente({
                        customerId: b.customerId,
                        nombre: b.cambios.name ?? "",
                        facturacion: Object.fromEntries(
                          Object.entries(b.cambios).filter(
                            ([campo]) => campo !== "name",
                          ),
                        ),
                      });
                      return;
                    }
                    if (b?.tipo === "modificar_proveedor") {
                      onRevisarProveedor({
                        supplierId: b.supplierId,
                        perfil: b.cambios,
                      });
                      return;
                    }
                    if (b?.tipo === "crear_cliente")
                      onRevisarCliente({
                        nombre: b.nombre,
                        facturacion: facturacionDelCliente(b),
                      });
                    else if (b?.tipo === "crear_proveedor")
                      onRevisarProveedor({
                        perfil: {
                          name: b.nombre,
                          ...(b.telefono ? { phone: b.telefono } : {}),
                          ...(b.email ? { email: b.email } : {}),
                          ...(b.contacto ? { contactName: b.contacto } : {}),
                          ...(b.direccion ? { address: b.direccion } : {}),
                        },
                        ...(b.documento ? { documento: b.documento } : {}),
                      });
                  }}
                  onIrACompras={() => {
                    if (!mensaje.archivo || !mensaje.abrirCompra) return;
                    compraAbierta.current = mensaje.id;
                    setMensajes((m) =>
                      m.map((x) =>
                        x.id === mensaje.id ? { ...x, compra: "abierta" } : x,
                      ),
                    );
                    // TXT o CSV: los renglones que leyó; Excel o PDF: el
                    // archivo, al importador de Compras.
                    onNuevaCompra(
                      mensaje.abrirCompra.renglones
                        ? {
                            supplierId: mensaje.abrirCompra.supplierId,
                            renglones: mensaje.abrirCompra.renglones,
                          }
                        : {
                            supplierId: mensaje.abrirCompra.supplierId,
                            file: mensaje.archivo.file,
                          },
                    );
                  }}
                  onUso={(uso) => {
                    if (!mensaje.archivo) return;
                    setMensajes((m) =>
                      m.map((x) =>
                        x.id === mensaje.id ? { ...x, preguntarUso: false } : x,
                      ),
                    );
                    void leerArchivo(
                      mensaje.archivo.file,
                      mensaje.archivo.mensaje,
                      {
                        uso,
                        ...(mensaje.archivo.cliente
                          ? { cliente: mensaje.archivo.cliente }
                          : {}),
                      },
                      uso === "venta"
                        ? "Como venta"
                        : "Como pedido de preventa",
                    );
                  }}
                  onIngreso={(ingreso) => {
                    if (!mensaje.archivo) return;
                    setMensajes((m) =>
                      m.map((x) =>
                        x.id === mensaje.id
                          ? { ...x, preguntarIngreso: false }
                          : x,
                      ),
                    );
                    void leerArchivo(
                      mensaje.archivo.file,
                      mensaje.archivo.mensaje,
                      { ingreso },
                      ingreso === "ajuste"
                        ? "Es un ajuste"
                        : "Es una recepción",
                    );
                  }}
                  onDireccion={(direccion) => {
                    if (!mensaje.archivo) return;
                    setMensajes((m) =>
                      m.map((x) =>
                        x.id === mensaje.id
                          ? { ...x, preguntarDireccion: false }
                          : x,
                      ),
                    );
                    void leerArchivo(
                      mensaje.archivo.file,
                      mensaje.archivo.mensaje,
                      { ingreso: "ajuste", direccion },
                      direccion === "sumar" ? "Sumar" : "Restar",
                    );
                  }}
                  onElegirLote={(opcion) =>
                    elegirLoteDeLaLista(mensaje, opcion)
                  }
                  onIrAInventario={() => {
                    if (!mensaje.abrirInventario) return;
                    setMensajes((m) =>
                      m.map((x) =>
                        x.id === mensaje.id
                          ? { ...x, inventarioAbierto: true }
                          : x,
                      ),
                    );
                    onAjustarStock(mensaje.abrirInventario);
                  }}
                  onElegir={(opcion) => elegir(mensaje, opcion)}
                  onRevisar={() => {
                    if (mensaje.borrador?.tipo === "crear_oferta") {
                      onOfertaNueva(mensaje.borrador);
                      cerrarBorrador(mensaje.id, "confirmado");
                    } else if (mensaje.borrador?.tipo === "crear_venta") {
                      // Abre Ventas con lo elegido; lo demás se avisa ahí.
                      onNuevaVenta({
                        clienteId: mensaje.borrador.customerId,
                        renglones: renglonesDelPedido(
                          mensaje.borrador.renglones,
                        ),
                        avisos: avisosDelPedido(mensaje.borrador),
                      });
                      cerrarBorrador(mensaje.id, "confirmado");
                    } else if (mensaje.borrador?.tipo === "crear_pedido") {
                      // Recién al tocar el botón (pedido del usuario): carga
                      // el carrito la primera vez y lleva a Nuevo pedido.
                      void cargarEnNuevoPedido(
                        mensaje.borrador,
                        !mensaje.cargado,
                      ).then((listo) => {
                        if (listo)
                          setMensajes((m) =>
                            m.map((x) =>
                              x.id === mensaje.id ? { ...x, cargado: true } : x,
                            ),
                          );
                      });
                    } else if (
                      mensaje.borrador?.tipo === "crear_cliente" ||
                      mensaje.borrador?.tipo === "crear_proveedor"
                    )
                      void darDeAlta(mensaje);
                    else if (
                      mensaje.borrador?.tipo === "modificar_cliente" ||
                      mensaje.borrador?.tipo === "modificar_proveedor"
                    )
                      void guardarCambios(mensaje);
                    else setConfirmando(mensaje);
                  }}
                  onDescartar={() => cerrarBorrador(mensaje.id, "descartado")}
                  abriendoPedido={abriendoPedido}
                  onVerPedido={(id) => void verPedido(id)}
                  onIr={onIr}
                />
              ))}
              {esperando ? (
                <div
                  role="status"
                  aria-label="El asistente está escribiendo"
                  className="flex items-center gap-1 self-start rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3 shadow-sm"
                >
                  <Bot size={14} aria-hidden className="mr-1 text-teal-700" />
                  {[0, 150, 300].map((demora) => (
                    <span
                      key={demora}
                      aria-hidden
                      className="size-1.5 animate-bounce rounded-full bg-teal-600"
                      style={{ animationDelay: `${demora}ms` }}
                    />
                  ))}
                </div>
              ) : null}
            </div>
            <form
              className="flex flex-col gap-2 border-t border-slate-200 bg-white p-3"
              onSubmit={(event) => {
                event.preventDefault();
                const mensaje = texto.trim();
                if (adjunto) {
                  const file = adjunto;
                  setAdjunto(null);
                  setTexto("");
                  void leerArchivo(file, mensaje);
                  return;
                }
                if (!mensaje) return;
                setTexto("");
                void enviar(mensaje);
              }}
            >
              {adjunto ? (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700">
                  <FileText
                    size={15}
                    className="shrink-0 text-teal-700"
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {adjunto.name}
                  </span>
                  <button
                    type="button"
                    aria-label="Quitar el archivo"
                    onClick={() => setAdjunto(null)}
                    className="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </div>
              ) : null}
              <div className="flex items-end gap-2">
                <input
                  ref={elegirArchivo}
                  type="file"
                  hidden
                  aria-label="Archivo para el asistente"
                  accept={EXTENSIONES_DEL_ASISTENTE}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (file.size > PESO_MAXIMO_DEL_ASISTENTE) {
                      setAviso({ texto: "El archivo pesa más de 10 MB." });
                      return;
                    }
                    setAdjunto(file);
                    campo.current?.focus();
                  }}
                />
                <button
                  type="button"
                  aria-label="Adjuntar un archivo (PDF, Excel, CSV o TXT)"
                  disabled={esperando}
                  onClick={() => elegirArchivo.current?.click()}
                  className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-teal-700 disabled:opacity-50"
                >
                  <Paperclip size={17} aria-hidden />
                </button>
                <textarea
                  ref={campo}
                  rows={2}
                  maxLength={1000}
                  aria-label="Mensaje para el asistente"
                  placeholder="Escribí un mensaje"
                  value={texto}
                  onChange={(event) => setTexto(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  className="min-h-10 flex-1 resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/10"
                />
                <button
                  type="submit"
                  aria-label="Mandar"
                  disabled={esperando || (!texto.trim() && !adjunto)}
                  className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <SendHorizontal size={17} />
                </button>
              </div>
            </form>
          </section>
        ) : null}
        {enEncabezado ? null : (
          <button
            type="button"
            {...movible.eventos}
            onClick={() => {
              if (!movible.fueArrastre()) alternar();
            }}
            aria-expanded={abierto}
            aria-label={abierto ? "Cerrar el asistente" : "Abrir el asistente"}
            title={
              movible.agarrado ? undefined : "Mantenelo apretado para moverlo"
            }
            // En style: la regla global de los botones pisa la clase.
            style={movible.agarrado ? { cursor: "grabbing" } : undefined}
            // Redondo, en degradé y con borde blanco, igual que el del catálogo.
            className={`relative flex size-15 shrink-0 touch-none items-center justify-center rounded-full bg-linear-to-br from-teal-600 via-teal-700 to-teal-800 dark:from-violet-500 dark:via-violet-600 dark:to-indigo-700 text-white shadow-[0_12px_28px_-8px_rgb(15_23_42/0.5)] ring-[3px] ring-white transition select-none ${movible.moviendo ? "scale-105 shadow-[0_20px_40px_-8px_rgb(15_23_42/0.6)]" : "hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-8px_rgb(15_23_42/0.55)] active:scale-95"}`}
          >
            {abierto ? (
              <X size={26} aria-hidden />
            ) : (
              <Bot size={28} aria-hidden />
            )}
          </button>
        )}
      </div>
      {confirmando?.borrador ? (
        <ConfirmarBorrador
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          borrador={confirmando.borrador}
          onCerrar={() => setConfirmando(null)}
          onListo={(resultado) => {
            cerrarBorrador(confirmando.id, "confirmado");
            setConfirmando(null);
            setMensajes((m) =>
              sumarALaCharla(m, {
                id: nuevoId(),
                quien: "asistente",
                texto: `Listo: ${resultado.texto}`,
              }),
            );
            setAviso(resultado);
          }}
        />
      ) : null}
      {pedidoAbierto ? (
        <PreventaPedidoDetalle
          token={token}
          organizationId={organizationId}
          contexto={pedidoAbierto.contexto}
          pedido={pedidoAbierto.pedido}
          equipo={pedidoAbierto.equipo}
          onCambio={(pedido, texto) => {
            setPedidoAbierto((a) => (a ? { ...a, pedido } : a));
            setAviso({ texto });
          }}
          onEditar={() => {
            // Se edita en Preventa, la pantalla de siempre.
            setPedidoAbierto(null);
            onIr("Preventa");
          }}
          onClose={() => setPedidoAbierto(null)}
        />
      ) : null}
      {aviso ? (
        <StatusToast
          message={aviso.texto}
          onClose={() => setAviso(null)}
          {...(aviso.ir
            ? {
                action: {
                  label: `Ir a ${aviso.ir}`,
                  onClick: () => {
                    onIr(aviso.ir!);
                    setAviso(null);
                  },
                },
              }
            : {})}
        />
      ) : null}
    </>,
    document.body,
  );
  if (!enEncabezado) return ventanita;
  return (
    <>
      <BotonEncabezado
        matiz="violeta"
        onClick={alternar}
        aria-expanded={abierto}
        aria-label={abierto ? "Cerrar el asistente" : "Abrir el asistente"}
        icono={
          abierto ? <X size={17} aria-hidden /> : <Bot size={17} aria-hidden />
        }
        sobre="Asistente"
        titulo={abierto ? "Cerrar" : "Con IA"}
        title="Asistente con IA"
        soloIconoSiNoEntra
      />
      {ventanita}
    </>
  );
}

/** Un mensaje de la charla, con sus opciones o su borrador. */
export function Burbuja({
  mensaje,
  ocupado,
  onElegir,
  onRevisar,
  onDescartar,
  abriendoPedido = null,
  onVerPedido,
  onIr,
  onIrACompras,
  onUso,
  onIngreso,
  onDireccion,
  onIrAInventario,
  onElegirLote,
  onRevisarAlta,
}: {
  mensaje: MensajeDelPanel;
  ocupado: boolean;
  onElegir: (opcion: EleccionAsistenteGestion) => void;
  onRevisar: () => void;
  onDescartar: () => void;
  /** El pedido que se está abriendo (para no abrirlo dos veces). */
  abriendoPedido?: string | null;
  onVerPedido?: (id: string) => void;
  onIr?: (destino: DestinoDelAsistente) => void;
  /** Factura subida: abrir Compras con el archivo. */
  onIrACompras?: () => void;
  /** Alta de cliente o proveedor: abrir su formulario con los datos. */
  onRevisarAlta?: () => void;
  /** Lista de un cliente en un archivo: cargarla como venta o pedido de preventa. */
  onUso?: (uso: "venta" | "pedido") => void;
  /** Mercadería para el stock: ¿ajuste o recepción? */
  onIngreso?: (ingreso: "ajuste" | "recepcion") => void;
  /** Ajuste de stock: ¿sumar o sacar? (DRO-47). */
  onDireccion?: (direccion: "sumar" | "sacar") => void;
  /** Mover stock: abrir Inventario con lo leído cargado (DRO-47). */
  onIrAInventario?: () => void;
  /** «¿A qué lote lo sumo?»: el lote elegido o «Lote nuevo» (DRO-47). */
  onElegirLote?: (opcion: { dato: DatoParaLaCola; texto: string }) => void;
}) {
  const propio = mensaje.quien === "usuario";
  return (
    <div
      className={`flex flex-col gap-2 ${propio ? "items-end" : "items-start"}`}
    >
      <div
        className={`flex max-w-[85%] flex-col rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-line shadow-sm ${
          propio
            ? "rounded-tr-md bg-teal-700 text-white"
            : mensaje.error
              ? "rounded-tl-md border border-rose-200 bg-rose-50 text-rose-700"
              : "rounded-tl-md border border-slate-200 bg-white text-slate-800"
        }`}
      >
        {propio ? null : (
          <span className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold text-teal-700">
            <Bot size={12} aria-hidden /> Asistente
          </span>
        )}
        {mensaje.texto}
      </div>
      {mensaje.elegir?.length ? (
        <div className="flex max-w-[90%] flex-col gap-1.5">
          {mensaje.elegir.map((opcion) => (
            <button
              key={opcion.id}
              type="button"
              disabled={ocupado}
              onClick={() => onElegir(opcion)}
              className="rounded-2xl border border-teal-600 bg-white px-3.5 py-2 text-left text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:opacity-50"
            >
              {opcion.texto}
            </button>
          ))}
        </div>
      ) : null}
      {mensaje.pedidos?.length && onVerPedido ? (
        <div className="flex max-w-[85%] flex-wrap gap-1.5">
          {mensaje.pedidos.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={abriendoPedido !== null}
              onClick={() => onVerPedido(p.id)}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-teal-600 bg-white px-3 py-1.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:opacity-50"
            >
              <FileText size={14} aria-hidden />
              <span>
                {abriendoPedido === p.id ? "Abriendo…" : `Ver ${p.numero}`}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {mensaje.compra ? (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <ClipboardCheck size={13} aria-hidden className="text-teal-700" />
          {mensaje.compra === "abierta"
            ? "Abierta en Compras: falta guardarla."
            : mensaje.compra === "guardada"
              ? "Compra guardada: falta recibir la mercadería."
              : "Compra recibida."}
        </p>
      ) : mensaje.abrirCompra && onIrACompras ? (
        <Boton
          variante="primario"
          icono={<ArrowRight size={15} />}
          onClick={onIrACompras}
        >
          Ir a Compras
        </Boton>
      ) : null}
      {mensaje.preguntarUso && onUso ? (
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="primario"
            icono={<ArrowRight size={15} />}
            disabled={ocupado}
            onClick={() => onUso("venta")}
          >
            Como venta
          </Boton>
          <Boton
            icono={<ArrowRight size={15} />}
            disabled={ocupado}
            onClick={() => onUso("pedido")}
          >
            Como pedido de preventa
          </Boton>
        </div>
      ) : null}
      {mensaje.preguntarIngreso && onIngreso ? (
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="primario"
            icono={<ArrowRight size={15} />}
            disabled={ocupado}
            onClick={() => onIngreso("ajuste")}
          >
            Ajuste de stock
          </Boton>
          <Boton
            icono={<ArrowRight size={15} />}
            disabled={ocupado}
            onClick={() => onIngreso("recepcion")}
          >
            Recepción (lote nuevo)
          </Boton>
        </div>
      ) : null}
      {mensaje.preguntarDireccion && onDireccion ? (
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            disabled={ocupado}
            onClick={() => onDireccion("sumar")}
          >
            Sumar
          </Boton>
          <Boton
            icono={<Minus size={15} />}
            disabled={ocupado}
            onClick={() => onDireccion("sacar")}
          >
            Restar
          </Boton>
        </div>
      ) : null}
      {mensaje.opcionesDeLote?.length && onElegirLote ? (
        <div className="flex max-w-[90%] flex-col gap-1.5">
          {mensaje.opcionesDeLote.map((opcion) => (
            <button
              key={opcion.texto}
              type="button"
              disabled={ocupado}
              onClick={() => onElegirLote(opcion)}
              className="rounded-2xl border border-teal-600 bg-white px-3.5 py-2 text-left text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:opacity-50"
            >
              {opcion.texto}
            </button>
          ))}
        </div>
      ) : null}
      {mensaje.inventarioAbierto ? (
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <ClipboardCheck size={13} aria-hidden className="text-teal-700" />
          Abierto en Inventario: registralos ahí.
        </p>
      ) : mensaje.abrirInventario && onIrAInventario ? (
        <Boton
          variante="primario"
          icono={<ArrowRight size={15} />}
          onClick={onIrAInventario}
        >
          Ir a Inventario
        </Boton>
      ) : null}
      {mensaje.irA && onIr ? (
        <button
          type="button"
          onClick={() => onIr(mensaje.irA!)}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-teal-600 bg-white px-3 py-1.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50"
        >
          <ArrowRight size={14} aria-hidden />
          <span>Ir a {mensaje.irA}</span>
        </button>
      ) : null}
      {mensaje.borrador ? (
        <div className="w-full rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <ClipboardCheck size={16} className="text-teal-700" aria-hidden />
            {tituloDelBorrador(mensaje.borrador)}
          </p>
          {mensaje.cerrado ? (
            <p className="mt-1 text-xs text-slate-500">
              {mensaje.cerrado === "confirmado" ? "Listo." : "Descartado."}
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Boton
                variante="primario"
                icono={<ArrowRight size={15} />}
                onClick={onRevisar}
              >
                {mensaje.borrador.tipo === "crear_oferta"
                  ? "Abrir en Ofertas"
                  : mensaje.borrador.tipo === "crear_venta"
                    ? "Ir a Ventas"
                    : mensaje.borrador.tipo === "crear_pedido"
                      ? "Ir a Nuevo pedido"
                      : mensaje.borrador.tipo === "crear_cliente"
                        ? "Crear cliente"
                        : mensaje.borrador.tipo === "crear_proveedor"
                          ? "Crear proveedor"
                          : mensaje.borrador.tipo === "modificar_cliente" ||
                              mensaje.borrador.tipo === "modificar_proveedor"
                            ? "Guardar cambios"
                            : "Revisar y confirmar"}
              </Boton>
              {(mensaje.borrador.tipo === "crear_cliente" ||
                mensaje.borrador.tipo === "crear_proveedor" ||
                mensaje.borrador.tipo === "modificar_cliente" ||
                mensaje.borrador.tipo === "modificar_proveedor") &&
              onRevisarAlta ? (
                // Previsualizar en el formulario de siempre (pedido del usuario).
                <Boton icono={<Eye size={15} />} onClick={onRevisarAlta}>
                  {mensaje.borrador.tipo === "crear_cliente" ||
                  mensaje.borrador.tipo === "modificar_cliente"
                    ? "Revisar en Clientes"
                    : "Revisar en Proveedores"}
                </Boton>
              ) : null}
              <button
                type="button"
                className={botonTexto}
                onClick={onDescartar}
              >
                <X size={14} aria-hidden />
                <span>Descartar</span>
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
