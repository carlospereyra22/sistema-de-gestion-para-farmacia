import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  FolderOpen,
  LayoutTemplate,
  Monitor,
  Palette,
  PanelBottom,
  PanelTop,
  Pencil,
  Plus,
  RotateCcw,
  Rocket,
  Save,
  Smartphone,
  Store,
  Trash2,
  TriangleAlert,
  Type,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import type {
  BaseDisenoCatalogo,
  DisenoCatalogo,
  EnlaceFijoDiseno,
  EstiloDiseno,
  SeccionDiseno,
  TipoSeccionDiseno,
} from "@gestion/contracts";
import { LIMITES_DISENO } from "@gestion/contracts";

import { Boton } from "./boton";
import { ElegirBaseDiseno } from "./catalogo-diseno-bases";
import { ColoresDelCatalogo } from "./catalogo-diseno-colores";
import {
  BotonChico,
  CampoTexto,
  EditorDestino,
  ElegirColorMenu,
  ElegirIcono,
  Grupo,
  ListaDeElementos,
  Llave,
  LlaveBannersDeEjemplo,
  Rotulo,
  Segmentos,
} from "./catalogo-diseno-piezas";
import { CatalogoSinPublicar } from "./catalogo-sin-publicar";
import {
  GrupoBarraSuperior,
  GrupoRedes,
  OpcionesDeCinta,
  GrupoTarjeta,
  ListaDeEnlaces,
  OpcionesDeTienda,
  PanelPie,
  type PartePie,
} from "./catalogo-diseno-marco";
import { EditorSeccion } from "./catalogo-diseno-secciones";
import { MisDisenos } from "./catalogo-diseno-guardados";
import { AvisosCatalogo, BannersCatalogo } from "./catalogo-vitrina";
import {
  opcionesDeDestino,
  OPCIONES_SIN_LEER,
  useProductosDeDestino,
  type Opciones,
} from "./lib/opciones-destino";
import {
  avisosDelDiseno,
  franjaEnLaBarra,
  conEjemplos,
  type AvisoDelDiseno,
  disenoDeBase,
  enlacesOcultosDe,
  ENLACES_FIJOS,
  duplicarSeccion,
  mostrarEnlaceFijo,
  mover,
  NOMBRE_DE_BASE,
  NOMBRE_DE_SECCION,
  nuevaSeccion,
  paraGuardar,
  TIPOGRAFIAS,
  TIPOS_DE_SECCION,
} from "./lib/catalogo-diseno";
import {
  desactivarDisenoCatalogo,
  DisenoCambiadoError,
  elegirBasePredeterminada,
  getDisenoCatalogo,
  getGruposDeClientes,
  guardarDisenoCatalogo,
  imagenDelDiseno,
  publicarDisenoCatalogo,
  subirImagenDiseno,
  vistaPreviaDiseno,
  type EstadoDisenoCatalogo,
  type GrupoDeClientes,
} from "./lib/catalogo-online-api";
import { direccionDelCatalogo } from "./lib/catalogo-online";
import { prepareDisenoImage } from "./lib/prepare-diseno-image";
import {
  EditorContexto,
  type ContextoEditor,
} from "./lib/editor-diseno-contexto";
import { ProductFilterSelect } from "./product-filter-select";
import { useEmpresas, useTextosDelRubro } from "./lib/empresas";
import { Espera } from "./espera";

type Pestana = "secciones" | "catalogo" | "estilo" | "encabezado" | "pie";
/** La parte de la pestaña Encabezado que se toca (se remarca en la vista). */
type ParteEncabezado = "encabezado" | "menu" | "avisos" | "barra";
type Guardado = "listo" | "pendiente" | "guardando" | "error";

/** "¡Publicado!" a la vista y lo que tarda el editor en irse. */
const CELEBRACION_MS = 1300;
const SALIDA_MS = 380;

/** Espera desde el último cambio hasta guardar solo. */
const ESPERA_GUARDADO_MS = 900;

const nuevoId = () => crypto.randomUUID();

/**
 * Editor del diseño propio del catálogo (SISTEMA-139, "Opciones avanzadas"):
 * a pantalla completa, con las secciones, el estilo y el encabezado a la
 * izquierda y el catálogo de verdad a la derecha, mostrando el borrador. Se
 * guarda solo; los clientes lo ven recién al publicar.
 */
export function EditorDisenoCatalogo({
  token,
  organizationId,
  slug,
  sitio,
  enLinea,
  publicadoSinGuardar,
  onGuardarConfiguracion,
  enUso,
  onCerrar,
}: {
  token: string;
  organizationId: string;
  slug: string;
  /** Sitio del catálogo; null si el ambiente no lo tiene publicado. */
  sitio: string | null;
  /**
   * La farmacia tiene su catálogo publicado (SISTEMA-194). Antes de eso el
   * sitio no lo muestra a nadie, tampoco en la vista previa.
   */
  enLinea: boolean;
  /** «Catálogo publicado» está prendido, pero sin guardar (SISTEMA-198). */
  publicadoSinGuardar: boolean;
  /** Guarda la configuración; devuelve el error, o null si quedó guardada. */
  onGuardarConfiguracion: () => Promise<string | null>;
  /** Si el diseño ya está en uso, según la configuración: mientras se lee. */
  enUso?: boolean;
  /** `publicado`: se cerró solo después de publicar. */
  onCerrar: (publicado?: boolean) => void;
}) {
  const [estado, setEstado] = useState<EstadoDisenoCatalogo>();
  const { rubro } = useEmpresas();
  const [diseno, setDiseno] = useState<DisenoCatalogo>();
  const [falla, setFalla] = useState("");
  const [guardado, setGuardado] = useState<Guardado>("listo");
  const [errorGuardado, setErrorGuardado] = useState("");
  const [conflicto, setConflicto] = useState(false);
  const [pestana, setPestana] = useState<Pestana>("secciones");
  // Sección abierta en el panel: se remarca en la vista previa.
  const [abierta, setAbierta] = useState<string | null>(null);
  const [parteEncabezado, setParteEncabezado] =
    useState<ParteEncabezado>("encabezado");
  const [partePie, setPartePie] = useState<PartePie>("pie");
  const [celular, setCelular] = useState(false);
  const [viendo, setViendo] = useState(false);
  const [codigo, setCodigo] = useState<string>();
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_SIN_LEER);
  // Los productos de destino se buscan en el servidor (SISTEMA-180).
  const productosDeDestino = useProductosDeDestino(token, organizationId);
  const [grupos, setGrupos] = useState<GrupoDeClientes[]>([]);
  const [publicando, setPublicando] = useState(false);
  const [eligiendoBase, setEligiendoBase] = useState(false);
  const [volviendo, setVolviendo] = useState(false);
  const [misDisenos, setMisDisenos] = useState(false);
  const [aviso, setAviso] = useState("");
  // Al publicar (pedido del usuario): un momento de "¡Publicado!" y el
  // editor se va hacia abajo, de vuelta a la configuración.
  const [celebrando, setCelebrando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const version = useRef<string | null>(null);
  // El último guardado falló (para no copiar un diseño a medias).
  const guardadoConError = useRef(false);
  const ultimoGuardado = useRef("");
  const cola = useRef<Promise<void>>(Promise.resolve());
  const vista = useRef<HTMLIFrameElement>(null);

  const cargar = useCallback(async () => {
    try {
      const leido = await getDisenoCatalogo(token, organizationId);
      version.current = leido.version;
      ultimoGuardado.current = JSON.stringify(paraGuardar(leido.borrador));
      setEstado(leido);
      setDiseno(leido.borrador);
      setConflicto(false);
      setGuardado("listo");
      setErrorGuardado("");
    } catch (cause) {
      setFalla(cause instanceof Error ? cause.message : String(cause));
    }
  }, [token, organizationId]);

  useEffect(() => {
    void opcionesDeDestino(token, organizationId)
      .then(setOpciones)
      .catch(() => undefined);
    void getGruposDeClientes(token, organizationId)
      .then(setGrupos)
      .catch(() => setGrupos([]));
    // Primero el código de la vista previa (puede crear el diseño) y después
    // el diseño: así la versión que se lee ya es la última.
    void vistaPreviaDiseno(token, organizationId)
      .then(({ codigo: nuevo }) => setCodigo(nuevo))
      .catch((cause: unknown) =>
        setAviso(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => void cargar());
  }, [cargar, token, organizationId]);

  // Si la vista previa venció (dos horas, o el editor se abrió en otra
  // pestaña y creó otro código), el catálogo avisa y se pide un código nuevo
  // (SISTEMA-140). Como mucho una vez cada 15 segundos, para no quedar en
  // una vuelta si la API no responde.
  const ultimaRenovacion = useRef(0);
  useEffect(() => {
    if (!sitio) return;
    const origen = new URL(sitio).origin;
    const aviso = (event: MessageEvent) => {
      if (event.origin !== origen) return;
      const datos: unknown = event.data;
      if (
        typeof datos !== "object" ||
        datos === null ||
        (datos as { tipo?: unknown }).tipo !== "catalogo-vista-previa-vencida"
      )
        return;
      if (Date.now() - ultimaRenovacion.current < 15_000) return;
      ultimaRenovacion.current = Date.now();
      void vistaPreviaDiseno(token, organizationId)
        .then(({ codigo: nuevo }) => setCodigo(nuevo))
        .catch(() => undefined);
    };
    window.addEventListener("message", aviso);
    return () => window.removeEventListener("message", aviso);
  }, [sitio, token, organizationId]);

  // El catálogo de la derecha vuelve a pedir el borrador.
  const avisarALaVista = useCallback(() => {
    if (!sitio) return;
    vista.current?.contentWindow?.postMessage(
      { tipo: "catalogo-diseno-guardado" },
      new URL(sitio).origin,
    );
  }, [sitio]);

  // Los avisos y los banners se guardan al momento: el catálogo de la
  // derecha vuelve a pedir la portada.
  const avisarPortada = useCallback(() => {
    if (!sitio) return;
    vista.current?.contentWindow?.postMessage(
      { tipo: "catalogo-portada-cambiada" },
      new URL(sitio).origin,
    );
  }, [sitio]);

  // Lo que se está editando, remarcado en la vista previa (pedido del
  // usuario): la sección abierta o, en Encabezado, la parte que se toca
  // (la barra de arriba o el menú de la farmacia).
  const marcar =
    pestana === "secciones"
      ? abierta
      : pestana === "encabezado"
        ? parteEncabezado
        : pestana === "pie"
          ? partePie
          : null;
  const avisarMarcada = useCallback(() => {
    if (!sitio) return;
    vista.current?.contentWindow?.postMessage(
      { tipo: "catalogo-diseno-marcar", id: marcar },
      new URL(sitio).origin,
    );
  }, [sitio, marcar]);
  useEffect(() => {
    avisarMarcada();
  }, [avisarMarcada]);

  /** Guarda lo que hay (en orden, uno detrás del otro). */
  const guardar = useCallback(
    (actual: DisenoCatalogo) => {
      const limpio = paraGuardar(actual);
      const texto = JSON.stringify(limpio);
      cola.current = cola.current.then(async () => {
        if (texto === ultimoGuardado.current) {
          setGuardado("listo");
          return;
        }
        setGuardado("guardando");
        try {
          const resultado = await guardarDisenoCatalogo(
            token,
            organizationId,
            limpio,
            version.current,
          );
          version.current = resultado.version;
          ultimoGuardado.current = texto;
          guardadoConError.current = false;
          setGuardado("listo");
          setErrorGuardado("");
          setEstado((e) => (e ? { ...e, cambiosSinPublicar: true } : e));
          avisarALaVista();
        } catch (cause) {
          if (cause instanceof DisenoCambiadoError) setConflicto(true);
          guardadoConError.current = true;
          setGuardado("error");
          setErrorGuardado(
            cause instanceof Error ? cause.message : String(cause),
          );
        }
      });
      return cola.current;
    },
    [token, organizationId, avisarALaVista],
  );

  // Se guarda solo, un momento después del último cambio.
  useEffect(() => {
    if (!diseno || conflicto) return;
    if (JSON.stringify(paraGuardar(diseno)) === ultimoGuardado.current) return;
    setGuardado("pendiente");
    const espera = window.setTimeout(
      () => void guardar(diseno),
      ESPERA_GUARDADO_MS,
    );
    return () => window.clearTimeout(espera);
  }, [diseno, conflicto, guardar]);

  const conBannersDeEjemplo = diseno?.ejemplos?.banners ?? false;
  const contexto = useMemo<ContextoEditor>(
    () => ({
      opciones: { ...opciones, PRODUCT: productosDeDestino.opciones },
      productos: productosDeDestino,
      grupos,
      urlImagen: (id) => imagenDelDiseno(slug, id),
      subirImagen: async (archivo) => {
        const dataUrl = await prepareDisenoImage(archivo);
        const { id } = await subirImagenDiseno(token, organizationId, dataUrl);
        return id;
      },
      bannersDeEjemplo: {
        valor: conBannersDeEjemplo,
        cambiar: (banners) =>
          setDiseno((actual) =>
            actual ? conEjemplos(actual, { banners }) : actual,
          ),
      },
    }),
    [
      opciones,
      productosDeDestino,
      grupos,
      slug,
      token,
      organizationId,
      conBannersDeEjemplo,
    ],
  );

  const cerrar = async () => {
    if (diseno && !conflicto) await guardar(diseno);
    onCerrar();
  };

  const publicar = async () => {
    if (!diseno) return;
    setPublicando(true);
    try {
      await guardar(diseno);
      if (!version.current) throw new Error("Guardá algún cambio primero.");
      const resultado = await publicarDisenoCatalogo(
        token,
        organizationId,
        version.current,
      );
      version.current = resultado.version;
      setEstado((e) =>
        e
          ? {
              ...e,
              activo: true,
              publicado: true,
              publicadoEn: resultado.publicadoEn,
              cambiosSinPublicar: false,
            }
          : e,
      );
      const quieto = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      setCelebrando(true);
      window.setTimeout(
        () => {
          setSaliendo(true);
          window.setTimeout(() => onCerrar(true), quieto ? 0 : SALIDA_MS);
        },
        quieto ? 700 : CELEBRACION_MS,
      );
    } catch (cause) {
      if (cause instanceof DisenoCambiadoError) setConflicto(true);
      setAviso(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPublicando(false);
    }
  };

  /**
   * "Empezar con un diseño" (SISTEMA-140): pone el diseño de partida en el
   * borrador. Los clientes lo ven recién al publicar.
   */
  const cargarBase = (base: BaseDisenoCatalogo) => {
    if (!diseno) return;
    setDiseno(disenoDeBase(base, diseno, nuevoId, rubro));
    setAbierta(null);
    setEligiendoBase(false);
    setAviso(
      `Cargaste el diseño ${NOMBRE_DE_BASE[base]}. Tus clientes lo ven cuando lo publiques.`,
    );
  };

  /**
   * "Volver al de siempre" (SISTEMA-140), sin preguntar: vuelve al diseño
   * predeterminado. Básico apaga el diseño propio (el catálogo de siempre, el
   * borrador queda guardado); los demás reemplazan el borrador y
   * se publican al momento.
   */
  const volverAlPredeterminado = async () => {
    if (!estado || !diseno) return;
    const base = estado.basePredeterminada;
    setVolviendo(true);
    try {
      if (base === "SIEMPRE") {
        const resultado = await desactivarDisenoCatalogo(token, organizationId);
        if (resultado.version) version.current = resultado.version;
        setEstado((e) => (e ? { ...e, activo: false } : e));
        setAviso("Tus clientes ven otra vez el catálogo de siempre.");
        return;
      }
      const nuevo = disenoDeBase(base, diseno, nuevoId, rubro);
      setDiseno(nuevo);
      setAbierta(null);
      await guardar(nuevo);
      if (guardadoConError.current || !version.current)
        throw new Error(
          "No se pudo guardar el diseño. Revisá la conexión y probá otra vez.",
        );
      const resultado = await publicarDisenoCatalogo(
        token,
        organizationId,
        version.current,
      );
      version.current = resultado.version;
      setEstado((e) =>
        e
          ? {
              ...e,
              activo: true,
              publicado: true,
              publicadoEn: resultado.publicadoEn,
              cambiosSinPublicar: false,
            }
          : e,
      );
      setAviso(
        enLinea
          ? `Tus clientes ya ven el diseño ${NOMBRE_DE_BASE[base]}.`
          : `Diseño ${NOMBRE_DE_BASE[base]} listo: se va a ver cuando publiques el catálogo.`,
      );
    } catch (cause) {
      if (cause instanceof DisenoCambiadoError) setConflicto(true);
      setAviso(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setVolviendo(false);
    }
  };

  /** Marca el predeterminado al momento y lo deshace si falla. */
  const marcarPredeterminada = (base: BaseDisenoCatalogo) => {
    const anterior = estado?.basePredeterminada ?? "SIEMPRE";
    setEstado((e) => (e ? { ...e, basePredeterminada: base } : e));
    void elegirBasePredeterminada(token, organizationId, base).catch(
      (cause: unknown) => {
        setEstado((e) => (e ? { ...e, basePredeterminada: anterior } : e));
        setAviso(cause instanceof Error ? cause.message : String(cause));
      },
    );
  };

  const avisos = useMemo(
    () => (diseno ? avisosDelDiseno(diseno) : []),
    [diseno],
  );
  // En la pestaña Catálogo se ve esa página (si el inicio no la tiene adentro).
  const verCatalogo =
    pestana === "catalogo" &&
    Boolean(diseno) &&
    !diseno?.secciones.some((s) => s.tipo === "CATALOGO" && s.visible);
  const direccion =
    sitio && codigo && enLinea
      ? `${direccionDelCatalogo(sitio, slug)}${verCatalogo ? "/buscar" : ""}?vista-previa=${encodeURIComponent(codigo)}`
      : "";

  return createPortal(
    <EditorContexto.Provider value={contexto}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Diseño del catálogo"
        className={`editor-diseno fixed inset-0 z-50 flex flex-col bg-niebla-996 ${
          saliendo ? "editor-diseno-sale" : ""
        }`}
      >
        {celebrando ? <Publicado enLinea={enLinea} /> : null}
        <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-3 py-2 md:flex-nowrap md:px-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
            <LayoutTemplate size={19} aria-hidden />
          </span>
          <div className="min-w-0 flex-1 xl:flex-initial">
            <p className="truncate text-sm font-semibold text-slate-800">
              Diseño del catálogo
            </p>
            <EstadoDelDiseno
              estado={estado}
              enLinea={enLinea}
              guardado={guardado}
              error={errorGuardado}
            />
          </div>

          {/* Sin lugar para las dos cosas (celular, tableta) se ve una por
              vez: lo que se edita o cómo queda (SISTEMA-194). */}
          <div
            role="radiogroup"
            aria-label="Qué se ve"
            className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 p-1 lg:hidden"
          >
            {(
              [
                [false, "Editar", <Pencil key="e" size={15} aria-hidden />],
                [true, "Ver", <Eye key="v" size={16} aria-hidden />],
              ] as const
            ).map(([valor, texto, icono]) => (
              <button
                key={texto}
                type="button"
                role="radio"
                aria-checked={viendo === valor}
                onClick={() => setViendo(valor)}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 ${
                  viendo === valor
                    ? "bg-white text-marca-535 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {icono}
                <span className="text-xs font-semibold">{texto}</span>
              </button>
            ))}
          </div>
          <div
            role="radiogroup"
            aria-label="Ver como"
            className="mx-auto hidden items-center gap-1 rounded-xl bg-slate-100 p-1 lg:flex"
          >
            {(
              [
                [
                  false,
                  "Computadora",
                  <Monitor key="m" size={16} aria-hidden />,
                ],
                [true, "Celular", <Smartphone key="s" size={16} aria-hidden />],
              ] as const
            ).map(([valor, texto, icono]) => (
              <button
                key={texto}
                type="button"
                role="radio"
                aria-checked={celular === valor}
                onClick={() => setCelular(valor)}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-3 ${
                  celular === valor
                    ? "bg-white text-marca-535 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {icono}
                <span className="text-xs font-semibold">{texto}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 max-md:w-full max-md:justify-end">
            <Boton
              variante="peligro"
              soloIcono={SOLO_ICONO}
              icono={<Undo2 size={15} />}
              title={
                estado
                  ? `Vuelve a tu diseño predeterminado: ${NOMBRE_DE_BASE[estado.basePredeterminada]}`
                  : undefined
              }
              disabled={
                !estado ||
                !diseno ||
                conflicto ||
                volviendo ||
                (estado.basePredeterminada === "SIEMPRE" && !estado.activo)
              }
              onClick={() => void volverAlPredeterminado()}
            >
              {volviendo ? "Volviendo…" : "Volver al de siempre"}
            </Boton>
            <Boton
              soloIcono={SOLO_ICONO}
              title="Mis diseños"
              icono={<FolderOpen size={15} />}
              disabled={!diseno || conflicto}
              onClick={() => setMisDisenos(true)}
            >
              Mis diseños
            </Boton>
            <Boton
              soloIcono={SOLO_ICONO}
              title="Cerrar"
              icono={<X size={15} />}
              onClick={() => void cerrar()}
            >
              Cerrar
            </Boton>
            <Boton
              variante="primario"
              icono={<Rocket size={15} />}
              disabled={!diseno || publicando || conflicto}
              onClick={() => void publicar()}
            >
              {publicando
                ? "Publicando…"
                : (estado?.activo ?? enUso)
                  ? "Publicar cambios"
                  : "Publicar diseño"}
            </Boton>
          </div>
        </header>

        {conflicto ? (
          <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            <TriangleAlert size={16} aria-hidden />
            Alguien más cambió el diseño mientras lo editabas. Tus últimos
            cambios no se guardaron.
            <Boton
              variante="suave"
              icono={<RotateCcw size={15} />}
              onClick={() => void cargar()}
              className="ml-auto"
            >
              Traer lo guardado
            </Boton>
          </div>
        ) : null}
        {aviso ? (
          <div className="flex items-center gap-3 border-b border-teal-100 bg-marca-970 px-4 py-2 text-sm text-slate-700">
            <Check size={16} aria-hidden className="text-marca-535" />
            {aviso}
            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={() => setAviso("")}
              className="ml-auto grid size-7 place-items-center rounded-lg text-slate-500 hover:bg-white"
            >
              <X size={15} aria-hidden />
            </button>
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1">
          <aside
            className={`flex w-full shrink-0 flex-col border-r border-slate-200 bg-white lg:w-[25rem] xl:w-[28rem] ${viendo ? "max-lg:hidden" : ""}`}
          >
            <nav
              aria-label="Partes del diseño"
              className="grid shrink-0 grid-cols-5 gap-1 border-b border-slate-200 p-2"
            >
              {(
                [
                  [
                    "secciones",
                    "Inicio",
                    <PanelTop key="s" size={16} aria-hidden />,
                  ],
                  [
                    "catalogo",
                    "Catálogo",
                    <Store key="c" size={16} aria-hidden />,
                  ],
                  [
                    "estilo",
                    "Estilo",
                    <Palette key="e" size={16} aria-hidden />,
                  ],
                  [
                    "encabezado",
                    "Encabezado",
                    <Type key="h" size={16} aria-hidden />,
                  ],
                  [
                    "pie",
                    "Pie y más",
                    <PanelBottom key="p" size={16} aria-hidden />,
                  ],
                ] as const
              ).map(([valor, texto, icono]) => (
                <button
                  key={valor}
                  type="button"
                  aria-current={pestana === valor ? "page" : undefined}
                  onClick={() => setPestana(valor)}
                  className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl ${
                    pestana === valor
                      ? "bg-marca-970 text-marca-535"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {icono}
                  <span className="text-xs font-semibold">{texto}</span>
                </button>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {falla ? (
                <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                  {falla}
                </p>
              ) : !diseno ? (
                <p className="aparece-si-tarda text-sm text-slate-500">
                  Cargando el diseño…
                </p>
              ) : pestana === "secciones" ? (
                <PanelSecciones
                  abierta={abierta}
                  onAbrir={setAbierta}
                  diseno={diseno}
                  onCambiar={setDiseno}
                  onEjemplo={() => setEligiendoBase(true)}
                  onGuardar={conflicto ? undefined : () => setMisDisenos(true)}
                />
              ) : pestana === "catalogo" ? null : pestana === "estilo" ? (
                <PanelEstilo
                  estilo={diseno.estilo}
                  onCambiar={(estilo) => setDiseno({ ...diseno, estilo })}
                />
              ) : pestana === "pie" ? (
                <PanelPie
                  diseno={diseno}
                  onCambiar={setDiseno}
                  onParte={setPartePie}
                />
              ) : (
                <PanelEncabezado
                  diseno={diseno}
                  onCambiar={setDiseno}
                  onParte={setParteEncabezado}
                  token={token}
                  organizationId={organizationId}
                  onError={setAviso}
                  onGuardadoAlMomento={avisarPortada}
                />
              )}
              {diseno && pestana === "catalogo" ? (
                <PanelCatalogo
                  diseno={diseno}
                  onCambiar={setDiseno}
                  token={token}
                  organizationId={organizationId}
                  onError={setAviso}
                  onGuardadoAlMomento={avisarPortada}
                />
              ) : null}
            </div>
            {avisos.length ? (
              <FaltaCompletar
                avisos={avisos}
                onIr={(aviso) => {
                  setPestana(aviso.seccionId ? "secciones" : "encabezado");
                  if (aviso.seccionId) setAbierta(aviso.seccionId);
                }}
              />
            ) : null}
          </aside>

          <section
            aria-label="Vista previa"
            className={`flex min-w-0 flex-1 items-stretch justify-center overflow-hidden bg-slate-200/70 p-2 sm:p-4 ${viendo ? "" : "max-lg:hidden"}`}
          >
            {direccion ? (
              <iframe
                ref={vista}
                title="Vista previa del catálogo"
                // Recién cargado (o recargado) no sabe qué se edita.
                onLoad={() => window.setTimeout(avisarMarcada, 600)}
                src={direccion}
                className={`h-full rounded-xl bg-white shadow-xl ring-1 ring-slate-300 transition-[width] duration-300 ${
                  celular ? "w-[390px] max-w-full" : "w-full"
                }`}
              />
            ) : sitio && !enLinea ? (
              <CatalogoSinPublicar
                faltaGuardar={publicadoSinGuardar}
                onGuardar={onGuardarConfiguracion}
              />
            ) : (
              <p className="self-center text-sm text-slate-600">
                {sitio ? (
                  <Espera>Preparando la vista previa…</Espera>
                ) : (
                  "El sitio del catálogo todavía no está publicado en este ambiente: no se puede ver la vista previa."
                )}
              </p>
            )}
          </section>
        </div>
      </div>

      {eligiendoBase && estado ? (
        <ElegirBaseDiseno
          predeterminada={estado.basePredeterminada}
          onPredeterminada={marcarPredeterminada}
          onUsar={cargarBase}
          onCerrar={() => setEligiendoBase(false)}
        />
      ) : null}
      {misDisenos && diseno ? (
        <MisDisenos
          token={token}
          organizationId={organizationId}
          version={() => version.current}
          onAntesDeCopiar={async () => {
            await guardar(diseno);
            if (guardadoConError.current)
              throw new Error(
                "No se pudo guardar lo último que cambiaste. Revisalo y probá otra vez.",
              );
          }}
          onUsado={(borrador, nueva) => {
            version.current = nueva;
            ultimoGuardado.current = JSON.stringify(paraGuardar(borrador));
            setDiseno(borrador);
            setAbierta(null);
            setGuardado("listo");
            setEstado((e) => (e ? { ...e, cambiosSinPublicar: true } : e));
            avisarALaVista();
          }}
          onCerrar={() => setMisDisenos(false)}
        />
      ) : null}
    </EditorContexto.Provider>,
    document.body,
  );
}

/**
 * Lo que falta completar para que el cliente lo vea (SISTEMA-194): una tarjeta
 * al pie del panel; cada renglón lleva a donde se completa.
 */
function FaltaCompletar({
  avisos,
  onIr,
}: {
  avisos: AvisoDelDiseno[];
  onIr: (aviso: AvisoDelDiseno) => void;
}) {
  return (
    <div className="shrink-0 border-t border-slate-100 p-3">
      <section
        aria-label="Falta completar"
        className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm"
      >
        <header className="flex items-center gap-2.5 px-3 pb-1.5 pt-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700">
            <TriangleAlert size={15} aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold leading-tight text-slate-800">
              Falta completar
            </h3>
            <p className="text-xs text-slate-500">
              Tus clientes no lo ven hasta que lo termines.
            </p>
          </div>
        </header>
        <ul className="max-h-36 overflow-y-auto p-1.5">
          {avisos.map((aviso) => (
            <li key={`${aviso.seccionId}-${aviso.titulo}-${aviso.detalle}`}>
              <button
                type="button"
                onClick={() => onIr(aviso)}
                className="group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="min-w-0 flex-1 text-xs">
                  <span className="block truncate font-semibold text-slate-700">
                    {aviso.titulo}
                  </span>
                  <span className="block text-slate-500">{aviso.detalle}</span>
                </span>
                <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-marca-535">
                  Completar
                  <ChevronRight
                    size={14}
                    aria-hidden
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Aviso grande al publicar: un tilde que aparece y una onda. */
function Publicado({ enLinea }: { enLinea: boolean }) {
  return (
    <div
      role="status"
      className="publicado-velo absolute inset-0 z-[70] grid place-items-center bg-white/75 backdrop-blur-sm"
    >
      <div className="publicado-tarjeta flex flex-col items-center gap-3 rounded-2xl bg-white px-10 py-8 text-center shadow-[0_24px_60px_-20px_rgba(15,60,80,.35)] ring-1 ring-slate-200">
        <span className="relative grid size-16 place-items-center">
          <span
            aria-hidden
            className="publicado-onda absolute inset-0 rounded-full bg-emerald-400"
          />
          <span className="publicado-tilde relative grid size-16 place-items-center rounded-full bg-emerald-600 text-white shadow-lg">
            <Check size={34} strokeWidth={3} aria-hidden />
          </span>
        </span>
        <p className="text-lg font-semibold text-slate-800">
          {enLinea ? "¡Publicado!" : "¡Diseño listo!"}
        </p>
        <p className="text-sm text-slate-500">
          {enLinea
            ? "Tus clientes ya ven el diseño nuevo."
            : "Se va a ver cuando publiques el catálogo."}
        </p>
      </div>
    </div>
  );
}

/** Botones de arriba con poco lugar: queda el ícono en su recuadro. */
const SOLO_ICONO = {
  boton: "max-xl:w-10 max-xl:justify-center max-xl:px-0!",
  texto: "max-xl:sr-only",
};

function EstadoDelDiseno({
  estado,
  enLinea,
  guardado,
  error,
}: {
  estado?: EstadoDisenoCatalogo;
  enLinea: boolean;
  guardado: Guardado;
  error: string;
}) {
  if (guardado === "error")
    return (
      <p className="max-w-[22rem] truncate text-xs text-rose-700" title={error}>
        No se guardó: {error}
      </p>
    );
  const cambios =
    guardado === "guardando"
      ? "Guardando…"
      : guardado === "pendiente"
        ? "Cambios sin guardar"
        : "Borrador guardado";
  const publicado = !estado
    ? ""
    : estado.activo
      ? estado.cambiosSinPublicar
        ? enLinea
          ? " · Publicado, con cambios sin publicar"
          : " · Con cambios sin publicar"
        : enLinea
          ? " · Publicado"
          : " · Listo para cuando publiques el catálogo"
      : enLinea
        ? " · Sin publicar: tus clientes ven el de siempre"
        : " · Sin publicar";
  return (
    <p
      className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500"
      title={`${cambios}${publicado}`}
    >
      {guardado === "guardando" ? (
        <CloudUpload size={13} aria-hidden className="shrink-0" />
      ) : (
        <Check size={13} aria-hidden className="shrink-0 text-emerald-600" />
      )}
      <span className="truncate">
        {cambios}
        {publicado}
      </span>
    </p>
  );
}

// --- Secciones ------------------------------------------------------------------

function PanelSecciones({
  abierta,
  onAbrir: setAbierta,
  diseno,
  onCambiar,
  onEjemplo,
  onGuardar,
}: {
  abierta: string | null;
  onAbrir: (id: string | null) => void;
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  onEjemplo: () => void;
  /** Abre "Mis diseños" (también está arriba); sin él, no se puede ahora. */
  onGuardar?: () => void;
}) {
  const t = useTextosDelRubro();
  const [agregando, setAgregando] = useState(false);
  const { secciones } = diseno;
  const poner = (nuevas: SeccionDiseno[]) =>
    onCambiar({ ...diseno, secciones: nuevas });
  const cambiarSeccion = (seccion: SeccionDiseno) =>
    poner(secciones.map((s) => (s.id === seccion.id ? seccion : s)));
  const conCatalogo = secciones.some((s) => s.tipo === "CATALOGO");
  const lleno = secciones.length >= LIMITES_DISENO.secciones;

  const agregar = (tipo: TipoSeccionDiseno) => {
    const nueva = nuevaSeccion(tipo, nuevoId());
    // Arriba del catálogo completo, que suele ir al final.
    const catalogo = secciones.findIndex((s) => s.tipo === "CATALOGO");
    const lugar = catalogo >= 0 ? catalogo : secciones.length;
    poner([...secciones.slice(0, lugar), nueva, ...secciones.slice(lugar)]);
    setAbierta(nueva.id);
    setAgregando(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-slate-500">
        La página de inicio se arma con estas secciones, de arriba hacia abajo.
        Tocá una para cambiarla.
      </p>
      <ol className="flex flex-col gap-2">
        {secciones.map((seccion, i) => {
          const abierto = abierta === seccion.id;
          // Sin título propio, el nombre ya dice qué es: no se repite.
          const detalle = [
            seccion.titulo && NOMBRE_DE_SECCION[seccion.tipo],
            seccion.grupos.length && "Sólo algunos clientes",
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li
              key={seccion.id}
              className={`rounded-xl ring-1 ${
                abierto ? "ring-2 ring-teal-600" : "ring-slate-200"
              } ${seccion.visible ? "" : "opacity-60"}`}
            >
              <div className="flex items-center gap-1 py-1.5 pl-3 pr-1.5">
                <button
                  type="button"
                  aria-expanded={abierto}
                  onClick={() => setAbierta(abierto ? null : seccion.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left"
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11px] font-semibold tabular-nums text-slate-600">
                    {i + 1}
                  </span>
                  <span className="flex min-h-9 min-w-0 flex-col justify-center">
                    <span
                      className={`text-sm font-semibold text-slate-800 ${detalle ? "truncate" : "line-clamp-2 leading-tight"}`}
                    >
                      {seccion.titulo || NOMBRE_DE_SECCION[seccion.tipo]}
                    </span>
                    {detalle ? (
                      <span className="truncate text-xs text-slate-500">
                        {detalle}
                      </span>
                    ) : null}
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden
                    className={`ml-auto shrink-0 text-slate-400 transition-transform ${abierto ? "rotate-180" : ""}`}
                  />
                </button>
                <BotonChico
                  etiqueta="Subir"
                  disabled={i === 0}
                  onClick={() => poner(mover(secciones, i, -1))}
                >
                  <ArrowUp size={15} aria-hidden />
                </BotonChico>
                <BotonChico
                  etiqueta="Bajar"
                  disabled={i === secciones.length - 1}
                  onClick={() => poner(mover(secciones, i, 1))}
                >
                  <ArrowDown size={15} aria-hidden />
                </BotonChico>
                <BotonChico
                  etiqueta={seccion.visible ? "Ocultar" : "Mostrar"}
                  onClick={() =>
                    cambiarSeccion({ ...seccion, visible: !seccion.visible })
                  }
                >
                  {seccion.visible ? (
                    <Eye size={15} aria-hidden />
                  ) : (
                    <EyeOff size={15} aria-hidden />
                  )}
                </BotonChico>
                <BotonChico
                  etiqueta="Duplicar"
                  disabled={lleno || seccion.tipo === "CATALOGO"}
                  onClick={() => {
                    const copia = duplicarSeccion(seccion, nuevoId());
                    poner([
                      ...secciones.slice(0, i + 1),
                      copia,
                      ...secciones.slice(i + 1),
                    ]);
                  }}
                >
                  <Copy size={15} aria-hidden />
                </BotonChico>
                <BotonChico
                  etiqueta="Borrar"
                  peligro
                  onClick={() =>
                    poner(secciones.filter((s) => s.id !== seccion.id))
                  }
                >
                  <Trash2 size={15} aria-hidden />
                </BotonChico>
              </div>
              {abierto ? (
                <div className="border-t border-slate-100 p-3">
                  <EditorSeccion seccion={seccion} onCambiar={cambiarSeccion} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      {agregando ? (
        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">
              Elegí qué agregar
            </p>
            <BotonChico etiqueta="Cancelar" onClick={() => setAgregando(false)}>
              <X size={15} aria-hidden />
            </BotonChico>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {TIPOS_DE_SECCION.map((tipo) => {
              const ocupado = tipo.tipo === "CATALOGO" && conCatalogo;
              return (
                <button
                  key={tipo.tipo}
                  type="button"
                  disabled={ocupado}
                  onClick={() => agregar(tipo.tipo)}
                  className="flex flex-col items-start gap-0.5 rounded-xl bg-white p-2.5 text-left ring-1 ring-slate-200 hover:ring-teal-500 disabled:opacity-40"
                >
                  <span className="text-sm font-semibold text-slate-800">
                    {tipo.nombre}
                  </span>
                  <span className="text-xs leading-snug text-slate-500">
                    {ocupado ? "Ya está en la página." : t(tipo.descripcion)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <Boton
          variante="suave"
          icono={<Plus size={15} />}
          disabled={lleno}
          onClick={() => setAgregando(true)}
          className="justify-center"
        >
          {lleno
            ? `Hasta ${LIMITES_DISENO.secciones} secciones`
            : "Agregar sección"}
        </Boton>
      )}

      <button
        type="button"
        onClick={onEjemplo}
        className="mt-2 flex items-center gap-3 rounded-xl bg-gradient-to-r from-marca-970 to-white p-3 text-left ring-1 ring-slate-200 hover:ring-teal-500"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-sm">
          <LayoutTemplate size={18} aria-hidden />
        </span>
        <span>
          <span className="block text-sm font-semibold text-slate-800">
            Empezar con un diseño
          </span>
          <span className="block text-xs text-slate-500">
            Básico, Comercial, Moderno o Tienda, para tomar de base.
          </span>
        </span>
      </button>

      {/* Lo mismo que "Mis diseños" de arriba, a mano al terminar de armar. */}
      <button
        type="button"
        onClick={onGuardar}
        disabled={!onGuardar}
        className="flex items-center gap-3 rounded-xl bg-white p-3 text-left ring-1 ring-slate-200 hover:ring-teal-500 disabled:opacity-50 disabled:hover:ring-slate-200"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-teal-100">
          <Save size={18} aria-hidden />
        </span>
        <span>
          <span className="block text-sm font-semibold text-slate-800">
            Guardar este diseño
          </span>
          <span className="block text-xs text-slate-500">
            En Mis diseños, con un nombre, para volver a él cuando quieras.
          </span>
        </span>
      </button>
    </div>
  );
}

// --- Estilo ---------------------------------------------------------------------

function PanelEstilo({
  estilo,
  onCambiar,
}: {
  estilo: EstiloDiseno;
  onCambiar: (estilo: EstiloDiseno) => void;
}) {
  const cambiar = (cambio: Partial<EstiloDiseno>) =>
    onCambiar({ ...estilo, ...cambio });
  const letras = TIPOGRAFIAS.map((t) => ({
    value: t.value,
    label: `${t.label} · ${t.descripcion}`,
  }));
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-slate-500">
        Los colores, letras, formas y fondos de todo el catálogo.
      </p>
      <Grupo
        titulo="Colores"
        explica="Los colores de todo el catálogo. Por defecto, los de tu empresa; podés elegir otros sólo para el catálogo."
      >
        <ColoresDelCatalogo
          colores={estilo.colores}
          onCambiar={(colores) => cambiar({ colores })}
        />
      </Grupo>
      <Grupo
        titulo="Letras"
        explica="Las tipografías del catálogo. Vienen incluidas: se ven igual en todos los celulares y computadoras."
      >
        <div className="text-sm font-medium text-slate-700">
          <Rotulo
            etiqueta="Textos"
            explica="La letra de todo el catálogo: nombres de productos, precios, botones y párrafos. Conviene una fácil de leer."
          />
          <div className="mt-1">
            <ProductFilterSelect
              compact
              flotante
              label="Letra de los textos"
              value={estilo.tipografia}
              icon={<Type size={16} aria-hidden />}
              options={letras}
              onChange={(v) =>
                cambiar({ tipografia: v as EstiloDiseno["tipografia"] })
              }
            />
          </div>
        </div>
        <div className="text-sm font-medium text-slate-700">
          <Rotulo
            etiqueta="Títulos"
            explica="La letra de los títulos de las secciones y del nombre de la empresa. Puede ser distinta de la de los textos para darle personalidad."
          />
          <div className="mt-1">
            <ProductFilterSelect
              compact
              flotante
              label="Letra de los títulos"
              value={estilo.tipografiaTitulos}
              icon={<Type size={16} aria-hidden />}
              options={letras}
              onChange={(v) =>
                cambiar({
                  tipografiaTitulos: v as EstiloDiseno["tipografiaTitulos"],
                })
              }
            />
          </div>
        </div>
      </Grupo>
      <Grupo
        titulo="Títulos de las secciones"
        explica="Cómo se dibujan los títulos de todas las secciones: simples, con líneas a los costados, subrayados o con una barrita de color."
      >
        <Segmentos
          etiqueta="Forma"
          explica="La forma de las tarjetas o de los títulos, según dónde estés. Probá y mirá el cambio en la vista previa."
          valor={estilo.titulos}
          opciones={[
            { value: "SIMPLE", label: "Simple" },
            { value: "GUIONES", label: "— Con líneas —" },
            { value: "SUBRAYADO", label: "Subrayado" },
            { value: "BARRA", label: "| Con barra" },
          ]}
          onCambiar={(titulos) => cambiar({ titulos })}
        />
        <Segmentos
          etiqueta="Alineación"
          explica="Si el texto va pegado a la izquierda o centrado."
          valor={estilo.alineacionTitulos}
          opciones={[
            { value: "IZQUIERDA", label: "A la izquierda" },
            { value: "CENTRO", label: "Centrados" },
          ]}
          onCambiar={(alineacionTitulos) => cambiar({ alineacionTitulos })}
        />
      </Grupo>
      <Grupo
        titulo="Formas"
        explica="Esquinas y tarjetas: cambian el aspecto de todo el catálogo, no sólo del inicio."
      >
        <Segmentos
          etiqueta="Esquinas"
          explica="Qué tan redondeadas son las esquinas de tarjetas, botones, banners y campos de todo el catálogo."
          valor={estilo.esquinas}
          opciones={[
            { value: "RECTAS", label: "Rectas" },
            { value: "SUAVES", label: "Suaves" },
            { value: "REDONDEADAS", label: "Redondeadas" },
          ]}
          onCambiar={(esquinas) => cambiar({ esquinas })}
        />
        <Segmentos
          etiqueta="Tarjetas de productos"
          explica="Cómo se ven las tarjetas de productos en todo el catálogo: con un borde fino, con sombra (sin borde) o planas."
          valor={estilo.tarjetas}
          opciones={[
            { value: "BORDE", label: "Con borde" },
            { value: "SOMBRA", label: "Con sombra" },
            { value: "PLANA", label: "Planas" },
          ]}
          onCambiar={(tarjetas) => cambiar({ tarjetas })}
        />
      </Grupo>
      <GrupoTarjeta
        tarjeta={estilo.tarjeta}
        onCambiar={(tarjeta) => cambiar({ tarjeta })}
      />
      <Grupo
        titulo="Página"
        explica="El fondo y el ancho de todas las páginas del catálogo."
      >
        <Segmentos
          etiqueta="Fondo"
          explica="El color de fondo de toda la franja de la sección, de lado a lado. Con colores oscuros, el texto se pone blanco solo."
          valor={estilo.fondo}
          opciones={[
            { value: "GRIS", label: "Gris claro" },
            { value: "BLANCO", label: "Blanco" },
            { value: "MARCA", label: "Color suave" },
          ]}
          onCambiar={(fondo) => cambiar({ fondo })}
        />
        <Segmentos
          etiqueta="Ancho del contenido"
          explica="Qué tan ancha es la parte con contenido en pantallas grandes. Angosto se lee más cómodo; ancho muestra más productos por fila; de lado a lado usa toda la pantalla."
          valor={estilo.anchoContenido}
          opciones={[
            { value: "ANGOSTO", label: "Angosto" },
            { value: "MEDIO", label: "Medio" },
            { value: "ANCHO", label: "Ancho" },
            { value: "COMPLETO", label: "De lado a lado" },
          ]}
          onCambiar={(anchoContenido) => cambiar({ anchoContenido })}
        />
        <Segmentos
          etiqueta="Márgenes a los costados"
          explica="El espacio libre entre el contenido y los bordes de la pantalla (en la compu). Con márgenes chicos el contenido llega casi al borde."
          valor={estilo.margenes}
          opciones={[
            { value: "CHICOS", label: "Chicos" },
            { value: "NORMALES", label: "Normales" },
            { value: "GRANDES", label: "Grandes" },
          ]}
          onCambiar={(margenes) => cambiar({ margenes })}
        />
      </Grupo>
    </div>
  );
}

// --- Encabezado -----------------------------------------------------------------

function PanelEncabezado({
  diseno,
  onCambiar,
  onParte,
  token,
  organizationId,
  onError,
  onGuardadoAlMomento,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  /** Qué parte se está tocando, para remarcarla en la vista previa. */
  onParte: (parte: ParteEncabezado) => void;
  token: string;
  organizationId: string;
  onError: (mensaje: string) => void;
  /** Se guardó un aviso: la vista previa lo vuelve a pedir. */
  onGuardadoAlMomento: () => void;
}) {
  const { encabezado } = diseno;
  const cambiar = (cambio: Partial<DisenoCatalogo["encabezado"]>) =>
    onCambiar({ ...diseno, encabezado: { ...encabezado, ...cambio } });
  const disposiciones = [
    {
      value: "CLASICA" as const,
      titulo: "Clásico",
      texto: "Logo y nombre a la izquierda, enlaces a la derecha.",
    },
    {
      value: "BUSCADOR" as const,
      titulo: "Con buscador",
      texto:
        "Logo, un buscador grande al centro y el carrito; los enlaces abajo.",
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <GrupoBarraSuperior
        diseno={diseno}
        onCambiar={onCambiar}
        onActivar={() => onParte("barra")}
      />
      <GrupoRedes
        diseno={diseno}
        onCambiar={onCambiar}
        onActivar={() => onParte("barra")}
      />
      <Grupo
        titulo="Disposición"
        onActivar={() => onParte("encabezado")}
        explica="Cómo se ordena la barra de arriba del catálogo, la que se ve en todas las páginas."
      >
        <div role="radiogroup" aria-label="Disposición" className="grid gap-2">
          {disposiciones.map((d) => {
            const activa = encabezado.disposicion === d.value;
            return (
              <button
                key={d.value}
                type="button"
                role="radio"
                aria-checked={activa}
                onClick={() => cambiar({ disposicion: d.value })}
                className={`flex flex-col gap-2 rounded-xl p-3 text-left ring-1 ${
                  activa
                    ? "bg-marca-970 ring-2 ring-teal-600"
                    : "ring-slate-200 hover:ring-slate-300"
                }`}
              >
                <MiniEncabezado disposicion={d.value} />
                <span className="text-sm font-semibold text-slate-800">
                  {d.titulo}
                </span>
                <span className="text-xs text-slate-500">{d.texto}</span>
              </button>
            );
          })}
        </div>
        <Llave
          etiqueta="Mostrar el nombre de la empresa"
          explica="Muestra el nombre al lado del logo. Apagalo si tu logo ya tiene el nombre escrito."
          ayuda="Apagado, sólo el logo (si el logo ya tiene el nombre)."
          valor={encabezado.mostrarNombre}
          onCambiar={(mostrarNombre) => cambiar({ mostrarNombre })}
        />
        <OpcionesDeTienda encabezado={encabezado} onCambiar={cambiar} />
      </Grupo>
      <Grupo
        titulo="Menú de la empresa"
        onActivar={() => onParte("menu")}
        explica="Una barra debajo del encabezado con tus propios enlaces. Se ve en todas las páginas del catálogo."
      >
        <p className="text-xs text-slate-500">
          Una barra debajo del encabezado con tus propios enlaces: categorías,
          ofertas, una página con información…
        </p>
        {encabezado.disposicion === "CLASICA" ? (
          <Segmentos
            etiqueta="Dónde va el menú"
            explica="Arriba: tus enlaces van en el encabezado, al lado de los de siempre, en una sola barra. En una barra abajo: van en su propia barra, debajo del encabezado. En el celular siempre van en la barra, que se desliza."
            valor={encabezado.lugarMenu}
            opciones={[
              { value: "ARRIBA", label: "Arriba, en el encabezado" },
              { value: "BARRA", label: "En una barra abajo" },
            ]}
            onCambiar={(lugarMenu) => cambiar({ lugarMenu })}
          />
        ) : null}
        <ElegirEnlacesFijos
          ocultos={enlacesOcultosDe(encabezado)}
          onCambiar={(enlace, visible) =>
            cambiar(mostrarEnlaceFijo(encabezado, enlace, visible))
          }
        />
        <ElegirEnMenuCuenta
          ocultos={enlacesOcultosDe(encabezado)}
          elegidos={encabezado.enMenuCuenta ?? []}
          onCambiar={(enMenuCuenta) => cambiar({ enMenuCuenta })}
        />
        <ElegirColorMenu
          valor={encabezado.fondoMenu}
          onCambiar={(fondoMenu) => cambiar({ fondoMenu })}
        />
        <Segmentos
          etiqueta="Dónde van los enlaces"
          explica="Si los enlaces de la barra del menú van a la izquierda, al centro o a la derecha."
          valor={encabezado.alineacionMenu}
          opciones={[
            { value: "IZQUIERDA", label: "Izquierda" },
            { value: "CENTRO", label: "Centro" },
            { value: "DERECHA", label: "Derecha" },
          ]}
          onCambiar={(alineacionMenu) => cambiar({ alineacionMenu })}
        />
        <ListaDeElementos
          elementos={encabezado.menu}
          max={LIMITES_DISENO.menu}
          nombre="enlace"
          nuevo={() => ({
            texto: "",
            destino: null,
            destacado: false,
            icono: null,
            imagenIcono: null,
          })}
          onCambiar={(menu) => cambiar({ menu })}
        >
          {(item, cambiarItem) => (
            <>
              <CampoTexto
                etiqueta="Texto"
                explica="El texto que se lee. Dejá un renglón en blanco entre párrafos para separarlos."
                valor={item.texto}
                max={LIMITES_DISENO.textoCorto}
                placeholder="Dermocosmética"
                onCambiar={(texto) => cambiarItem({ texto })}
              />
              <ElegirIcono
                permitirNinguno
                explica="Un dibujito antes del texto del enlace, para que se reconozca de un vistazo. Podés dejarlo sin ícono."
                valor={item.icono}
                // Elegir uno de la lista saca el propio.
                onCambiar={(icono) => cambiarItem({ icono, imagenIcono: null })}
                imagen={item.imagenIcono}
                onImagen={(imagenIcono) => cambiarItem({ imagenIcono })}
              />
              <Llave
                etiqueta="Resaltado"
                explica="Pinta el enlace con el color de las ofertas para que llame la atención (por ejemplo, “Ofertas” o “Black Friday”)."
                ayuda="Con el color de las ofertas."
                valor={item.destacado}
                onCambiar={(destacado) => cambiarItem({ destacado })}
              />
              {item.hijos?.length ? null : (
                <EditorDestino
                  destino={item.destino}
                  onCambiar={(destino) => cambiarItem({ destino })}
                />
              )}
              <Llave
                etiqueta="Abre una lista"
                explica="Al tocarlo se despliega una lista con más enlaces (“Nosotros”: Quiénes somos, Envíos, Preguntas). Así entra más sin llenar la barra."
                ayuda="Se despliega con más enlaces."
                valor={Boolean(item.hijos?.length)}
                onCambiar={(con) =>
                  cambiarItem({
                    hijos: con ? [{ texto: "", destino: null }] : [],
                  })
                }
              />
              {item.hijos?.length ? (
                <ListaDeEnlaces
                  enlaces={item.hijos}
                  max={LIMITES_DISENO.hijosMenu}
                  nombre="enlace de la lista"
                  onCambiar={(hijos) => cambiarItem({ hijos })}
                />
              ) : null}
            </>
          )}
        </ListaDeElementos>
      </Grupo>
      <GrupoFranjaAvisos
        diseno={diseno}
        onCambiar={onCambiar}
        onActivar={() => onParte("avisos")}
        token={token}
        organizationId={organizationId}
        onError={onError}
        onGuardadoAlMomento={onGuardadoAlMomento}
      />
    </div>
  );
}

/**
 * La franja de avisos (SISTEMA-140: pasó de la pestaña Catálogo a
 * Encabezado, porque se ve en todas las páginas). Si se ve, su color,
 * velocidad y letra van con el borrador; los textos son los de la Vitrina y
 * se guardan al momento.
 */
function GrupoFranjaAvisos({
  diseno,
  onCambiar,
  onActivar,
  token,
  organizationId,
  onError,
  onGuardadoAlMomento,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  onActivar: () => void;
  token: string;
  organizationId: string;
  onError: (mensaje: string) => void;
  onGuardadoAlMomento: () => void;
}) {
  const cambiarAvisos = (cambio: Partial<DisenoCatalogo["avisos"]>) =>
    onCambiar({ ...diseno, avisos: { ...diseno.avisos, ...cambio } });
  const juntas = franjaEnLaBarra(diseno);
  // Con la barra de arriba a la vista, los avisos van en ella: llamarlos
  // «franja» parecía otra cinta más (SISTEMA-201).
  const conBarra =
    Boolean(diseno.barraSuperior?.visible) &&
    (juntas || !diseno.avisos.visible);
  return (
    <Grupo
      titulo={conBarra ? "Avisos en la barra de arriba" : "Franja de avisos"}
      onActivar={onActivar}
      explica="La cinta que pasa arriba de todas las páginas del catálogo, con tus avisos: “Envío gratis los lunes”, “Abierto las 24 horas”."
    >
      <Llave
        etiqueta={
          conBarra ? "Pasar mis avisos en la barra" : "Mostrar la franja"
        }
        explica="Apagada, tus clientes no ven la franja aunque tenga avisos escritos (quedan guardados para cuando la prendas)."
        valor={diseno.avisos.visible}
        onCambiar={(visible) =>
          cambiarAvisos(
            conBarra && visible ? { visible, posicion: "ARRIBA" } : { visible },
          )
        }
      />
      {diseno.avisos.visible ? (
        <>
          <Segmentos
            etiqueta="Dónde va"
            explica="Debajo del menú, como siempre, o arriba de todo. Arriba, si también mostrás la barra de arriba, las dos van juntas en una sola cinta."
            valor={diseno.avisos.posicion ?? "MENU"}
            opciones={[
              { value: "MENU", label: "Debajo del menú" },
              { value: "ARRIBA", label: "Arriba de todo" },
            ]}
            onCambiar={(donde) =>
              cambiarAvisos({
                posicion: donde === "ARRIBA" ? "ARRIBA" : undefined,
              })
            }
          />
          {juntas ? (
            <p className="rounded-lg bg-marca-970 px-3 py-2 text-xs text-marca-535">
              Va junto con la barra de arriba, en una sola cinta: el color, la
              velocidad, la separación y la letra se eligen ahí.
            </p>
          ) : (
            <>
              <ElegirColorMenu
                etiqueta="Color de la franja"
                explica="El color de la franja. Son los colores de tu empresa; con los oscuros, el texto va en blanco."
                valor={diseno.avisos.color}
                onCambiar={(color) => cambiarAvisos({ color })}
              />
              <OpcionesDeCinta
                velocidad={diseno.avisos.velocidad}
                onVelocidad={(velocidad) => cambiarAvisos({ velocidad })}
                tamano={diseno.avisos.tamano}
                onTamano={(tamano) => cambiarAvisos({ tamano })}
              />
            </>
          )}
          <Llave
            etiqueta="Avisos de ejemplo"
            ayuda="Se ven sólo hasta que escribas el primero tuyo."
            explica="Avisos listos, según tus ofertas y tus formas de entrega, para que la franja no quede vacía. Apagados y sin avisos propios, la franja no se ve."
            valor={diseno.ejemplos?.avisos ?? false}
            onCambiar={(avisos) => onCambiar(conEjemplos(diseno, { avisos }))}
          />
          <AlMomento />
          <AvisosCatalogo
            compacto
            sinSeparacion={juntas}
            token={token}
            organizationId={organizationId}
            onError={onError}
            onGuardado={onGuardadoAlMomento}
          />
        </>
      ) : null}
    </Grupo>
  );
}

// --- Página Catálogo --------------------------------------------------------------

/**
 * La página "Catálogo" (pedido del usuario: poder cambiar todo lo que se ve,
 * no sólo el inicio). El estilo (letras, esquinas, tarjetas, fondo) ya se
 * aplica; acá van los banners, las partes de la página, sus textos y el
 * tamaño de las tarjetas. Los banners son los de la Vitrina: se guardan al
 * momento, no con el borrador. La franja de avisos, que se ve en todas las
 * páginas, está en Encabezado (SISTEMA-140).
 */
function PanelCatalogo({
  diseno,
  onCambiar,
  token,
  organizationId,
  onError,
  onGuardadoAlMomento,
}: {
  diseno: DisenoCatalogo;
  onCambiar: (diseno: DisenoCatalogo) => void;
  token: string;
  organizationId: string;
  onError: (mensaje: string) => void;
  /** Se guardó un aviso o un banner: la vista previa lo vuelve a pedir. */
  onGuardadoAlMomento: () => void;
}) {
  const t = useTextosDelRubro();
  const pagina = diseno.paginaCatalogo;
  const cambiar = (cambio: Partial<DisenoCatalogo["paginaCatalogo"]>) =>
    onCambiar({ ...diseno, paginaCatalogo: { ...pagina, ...cambio } });
  const enInicio = diseno.secciones.some(
    (s) => s.tipo === "CATALOGO" && s.visible,
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-slate-500">
        La página con todos los productos, el buscador y los filtros (“Catálogo”
        en el menú). Las letras, esquinas, tarjetas y el fondo que elegiste en
        Estilo también se aplican acá.
      </p>
      {enInicio ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          Tu inicio tiene la sección “Catálogo completo”, así que “Catálogo”
          lleva ahí y se configura en esa sección (pestaña Inicio). Estas
          opciones se usan si la sacás.
        </p>
      ) : null}

      <Grupo
        titulo="Carrusel de banners"
        explica="Los banners que pasan solos arriba de los productos. Son los mismos de la pestaña Vitrina."
      >
        <Llave
          etiqueta="Mostrar el carrusel"
          explica="Apagado, la página empieza directo con el buscador."
          valor={pagina.carrusel}
          onCambiar={(carrusel) => cambiar({ carrusel })}
        />
        {pagina.carrusel ? (
          <>
            <Segmentos
              etiqueta="Alto"
              explica="Qué tan alto se ve el carrusel. Bajo deja ver más productos sin bajar; alto luce más las imágenes."
              valor={pagina.altoCarrusel}
              opciones={[
                { value: "BAJO", label: "Bajo" },
                { value: "MEDIO", label: "Medio" },
                { value: "ALTO", label: "Alto" },
              ]}
              onCambiar={(altoCarrusel) => cambiar({ altoCarrusel })}
            />
            <LlaveBannersDeEjemplo
              valor={diseno.ejemplos?.banners ?? false}
              onCambiar={(banners) =>
                onCambiar(conEjemplos(diseno, { banners }))
              }
            />
            <AlMomento />
            <BannersCatalogo
              compacto
              token={token}
              organizationId={organizationId}
              onError={onError}
              onGuardado={onGuardadoAlMomento}
            />
          </>
        ) : null}
      </Grupo>

      <Grupo
        titulo="Textos de la página"
        explica="Un título arriba de los productos y lo que se lee en el buscador. Vacíos, la página se ve como siempre."
      >
        <CampoTexto
          etiqueta="Título"
          explica="Va arriba de los productos, con la letra de los títulos. Vacío, sin título."
          valor={pagina.titulo}
          max={LIMITES_DISENO.titulo}
          placeholder="Todos nuestros productos"
          onCambiar={(titulo) => cambiar({ titulo })}
        />
        {pagina.titulo ? (
          <CampoTexto
            etiqueta="Subtítulo"
            explica="Una línea debajo del título."
            valor={pagina.subtitulo}
            max={LIMITES_DISENO.subtitulo}
            placeholder="Envíos a todo el barrio"
            onCambiar={(subtitulo) => cambiar({ subtitulo })}
          />
        ) : null}
        <CampoTexto
          etiqueta="Texto del buscador"
          explica="Lo que se lee en el buscador antes de escribir. Vacío, el de siempre."
          valor={pagina.textoBuscador}
          max={LIMITES_DISENO.textoCorto}
          placeholder={t("Producto, droga, laboratorio o código")}
          onCambiar={(textoBuscador) => cambiar({ textoBuscador })}
        />
      </Grupo>

      <Grupo
        titulo="Productos"
        explica="Cómo se ordena la grilla de productos y lo que la acompaña a los costados."
      >
        <Segmentos
          etiqueta="Tamaño de las tarjetas"
          explica="Más chicas entran más productos por fila; más grandes se ven mejor las fotos."
          valor={pagina.tarjetas}
          opciones={[
            { value: "CHICAS", label: "Chicas" },
            { value: "NORMALES", label: "Normales" },
            { value: "GRANDES", label: "Grandes" },
          ]}
          onCambiar={(tarjetas) => cambiar({ tarjetas })}
        />
        <Llave
          etiqueta="Columna de filtros"
          explica={t(
            "La columna de la izquierda con ofertas, categorías y laboratorios para filtrar (en la compu). En el celular siempre está el botón de filtros.",
          )}
          valor={pagina.filtros}
          onCambiar={(filtros) => cambiar({ filtros })}
        />
        <Llave
          etiqueta="Ofertas destacadas"
          explica="La columna de la derecha con ofertas para agregar rápido (en pantallas grandes). Sin ella, los productos usan más ancho."
          valor={pagina.destacadas}
          onCambiar={(destacadas) => cambiar({ destacadas })}
        />
      </Grupo>
    </div>
  );
}

/**
 * Aviso de que lo que sigue no espera a "Publicar": los textos de la franja
 * y los banners son los de la Vitrina y los clientes los ven al guardarlos.
 */
function AlMomento() {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
      <Zap size={14} aria-hidden className="mt-px shrink-0 text-amber-600" />
      Esto se guarda al momento y tus clientes lo ven enseguida, sin esperar a
      publicar el diseño. Es lo mismo que en la pestaña Vitrina.
    </p>
  );
}

/** Dibujito de cada disposición del encabezado. */
function MiniEncabezado({
  disposicion,
}: {
  disposicion: "CLASICA" | "BUSCADOR";
}) {
  const barra = "h-1.5 rounded-full bg-slate-300";
  return (
    <span
      aria-hidden
      className="flex h-9 w-full items-center gap-2 rounded-lg bg-white px-2 ring-1 ring-slate-200"
    >
      <span className="size-5 shrink-0 rounded-md bg-teal-600" />
      {disposicion === "CLASICA" ? (
        <>
          <span className={`${barra} w-14`} />
          <span className="ml-auto flex gap-1.5">
            <span className={`${barra} w-6`} />
            <span className={`${barra} w-6`} />
            <span className={`${barra} w-6`} />
          </span>
        </>
      ) : (
        <>
          <span className="mx-auto flex h-5 w-1/2 items-center rounded-full bg-slate-100 px-2 ring-1 ring-slate-200">
            <span className={`${barra} w-10`} />
          </span>
          <span className="size-4 shrink-0 rounded bg-slate-300" />
        </>
      )}
    </span>
  );
}

/**
 * Qué enlaces del catálogo van en la barra, uno por uno (SISTEMA-143). Así
 * la barra puede quedar sólo con Inicio y las categorías de la farmacia.
 */
function ElegirEnlacesFijos({
  ocultos,
  onCambiar,
}: {
  ocultos: EnlaceFijoDiseno[];
  onCambiar: (enlace: EnlaceFijoDiseno, visible: boolean) => void;
}) {
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo
        etiqueta="Enlaces del catálogo en la barra"
        explica="Los que trae el catálogo, además de los tuyos. Tocá uno para sacarlo o volver a ponerlo. Mis pedidos y Mi cuenta, aunque los saques, siguen en el menú del círculo con la inicial del cliente. El carrito se ve siempre."
      />
      <div
        role="group"
        aria-label="Enlaces del catálogo en la barra"
        className="mt-1 flex flex-wrap gap-1.5"
      >
        {ENLACES_FIJOS.map((enlace) => {
          const visible = !ocultos.includes(enlace.value);
          return (
            <button
              key={enlace.value}
              type="button"
              aria-pressed={visible}
              title={enlace.nota ? `Se ve ${enlace.nota}.` : undefined}
              onClick={() => onCambiar(enlace.value, !visible)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${
                visible
                  ? "bg-marca-970 text-marca-535 ring-teal-300"
                  : "bg-white text-slate-400 line-through ring-slate-200 hover:text-slate-600"
              }`}
            >
              {visible ? (
                <Check size={13} aria-hidden />
              ) : (
                <X size={13} aria-hidden />
              )}
              {enlace.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs font-normal text-slate-500">
        Tachados no se muestran. Algunos aparecen sólo cuando corresponde (por
        ejemplo, Ofertas si hay ofertas vigentes).
      </p>
    </div>
  );
}

/**
 * De los enlaces sacados de la barra, cuáles van al menú de la cuenta (el
 * círculo con la inicial), con la sesión iniciada (SISTEMA-143). Mis
 * pedidos y Mi cuenta ya están siempre ahí: no se ofrecen.
 */
function ElegirEnMenuCuenta({
  ocultos,
  elegidos,
  onCambiar,
}: {
  ocultos: EnlaceFijoDiseno[];
  elegidos: EnlaceFijoDiseno[];
  onCambiar: (elegidos: EnlaceFijoDiseno[]) => void;
}) {
  const opciones = ENLACES_FIJOS.filter(
    (e) =>
      ocultos.includes(e.value) &&
      e.value !== "PEDIDOS" &&
      e.value !== "CUENTA",
  );
  if (!opciones.length) return null;
  return (
    <div className="text-sm font-medium text-slate-700">
      <Rotulo
        etiqueta="Tachados que van al menú de la cuenta"
        explica="Cuando el cliente inicia sesión, los que elijas aparecen en el menú del círculo con su inicial, arriba de Mi cuenta y Mis pedidos (que están siempre). Los demás tachados no se ven en ningún lado."
      />
      <div
        role="group"
        aria-label="Tachados que van al menú de la cuenta"
        className="mt-1 flex flex-wrap gap-1.5"
      >
        {opciones.map((enlace) => {
          const elegido = elegidos.includes(enlace.value);
          return (
            <button
              key={enlace.value}
              type="button"
              aria-pressed={elegido}
              onClick={() =>
                onCambiar(
                  ENLACES_FIJOS.map((e) => e.value).filter((v) =>
                    v === enlace.value ? !elegido : elegidos.includes(v),
                  ),
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${
                elegido
                  ? "bg-marca-970 text-marca-535 ring-teal-300"
                  : "bg-white text-slate-500 ring-slate-200 hover:text-slate-700"
              }`}
            >
              {elegido ? (
                <Check size={13} aria-hidden />
              ) : (
                <Plus size={13} aria-hidden />
              )}
              {enlace.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs font-normal text-slate-500">
        Mis pedidos y Mi cuenta ya están siempre en ese menú.
      </p>
    </div>
  );
}
