import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Barcode,
  Filter,
  Loader2,
  Package,
  PackageMinus,
  PackageX,
  Printer,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { FilaConLlave } from "./fila-con-llave";
import { IconoLaboratorio } from "./icono-laboratorio";
import { botonTexto } from "./lib/botones";
import { getDocumentTemplate } from "./lib/document-template-api";
import { useEmpresas, useModulo, useTextosDelRubro } from "./lib/empresas";
import type { SearchOption } from "./lib/search-options";
import { SearchableSaleSelect } from "./searchable-sale-select";
import {
  pedidoDeCotizacionHtml,
  type RenglonDeCotizacion,
} from "./lib/pedido-cotizacion";
import {
  MAXIMO_A_IMPRIMIR,
  SIN_FILTRO,
  unirRenglones,
  type CargaParaImprimir,
  type FiltroDeImpresion,
  type FuenteDeImpresion,
} from "./lib/productos-para-imprimir";
import type { Plantilla } from "@gestion/documentos";
import { EVENTO_MINIMOS_GUARDADOS } from "./use-minimos-de-stock";

/**
 * Imprimir productos (SISTEMA-178, pedido del usuario): arma un pedido de
 * cotización para mandarle a las droguerías. Sin stock, Quedando sin stock y
 * Lo que estoy viendo se prenden y se apagan con un clic y se suman; también se
 * agregan productos a mano. Se marcan los que van y, si se quiere, cuántas
 * unidades; la hoja sale con el diseño único de documentos. «Quedando sin
 * stock» sigue el mínimo para volver a pedir de cada producto, que se puede
 * cambiar desde acá.
 */
export function ImprimirProductosDialog({
  token,
  organizationId,
  branchId,
  branchName,
  conteos,
  cargar,
  contar,
  buscar,
  categorias = [],
  filtroInicial = SIN_FILTRO,
  inicial = [],
  onCambiarMinimos,
  onVolver,
  onClose,
}: {
  /** Vuelve a elegir qué se imprime (SISTEMA-184). */
  onVolver?: () => void;
  /** Abre los mínimos para volver a pedir (con permiso de inventario). */
  onCambiarMinimos?: () => void;
  token: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  /** Lo que muestran los indicadores y la tabla; undefined mientras llegan. */
  conteos: { out?: number; low?: number; vista?: number };
  cargar: (
    fuente: FuenteDeImpresion,
    filtro: FiltroDeImpresion,
  ) => Promise<CargaParaImprimir>;
  /** Cuántos hay de una opción con el filtro de la ventana (SISTEMA-184). */
  contar?: (
    fuente: FuenteDeImpresion,
    filtro: FiltroDeImpresion,
  ) => Promise<number>;
  /** Categorías para filtrar, con «Todas» primero. */
  categorias?: SearchOption[];
  /** Los filtros que ya tiene la pantalla. */
  filtroInicial?: FiltroDeImpresion;
  buscar: (texto: string) => Promise<RenglonDeCotizacion[]>;
  /** Opciones prendidas al abrir (para las pruebas; la pantalla abre sin ninguna). */
  inicial?: readonly FuenteDeImpresion[];
  onClose: () => void;
}) {
  const t = useTextosDelRubro();
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const [filtro, setFiltro] = useState(filtroInicial);
  // Lo que llega de un filtro anterior se descarta.
  const filtroVigente = useRef(filtro);
  const filtrado = Boolean(filtro.categoryId || filtro.tipo);
  const [cuentas, setCuentas] = useState<
    Partial<Record<FuenteDeImpresion, number>>
  >({});
  const { empresas, actualId } = useEmpresas();
  const empresa =
    empresas.find((e) => e.id === actualId)?.nombre ??
    empresas[0]?.nombre ??
    branchName;
  const dialog = useRef<HTMLDialogElement>(null);
  const [activas, setActivas] = useState<ReadonlySet<FuenteDeImpresion>>(
    () => new Set(inicial),
  );
  // Lo traído de cada opción: apagarla y prenderla de nuevo no vuelve a pedir.
  const [cargas, setCargas] = useState<
    Partial<Record<FuenteDeImpresion, CargaParaImprimir>>
  >({});
  const [cargando, setCargando] = useState<ReadonlySet<FuenteDeImpresion>>(
    new Set(),
  );
  const [manuales, setManuales] = useState<RenglonDeCotizacion[]>([]);
  const [desmarcados, setDesmarcados] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [cantidades, setCantidades] = useState<ReadonlyMap<string, number>>(
    new Map(),
  );
  const [error, setError] = useState("");
  const [destinatario, setDestinatario] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [conCodigo, setConCodigo] = useState(false);
  const [conStock, setConStock] = useState(false);
  const [agrupar, setAgrupar] = useState(false);
  const [plantilla, setPlantilla] = useState<Plantilla>({});
  const [vistaPrevia, setVistaPrevia] = useState<string>();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  // Color, logo y pie del Comprobante A4 de la farmacia; sin respuesta, los de siempre.
  useEffect(() => {
    let vigente = true;
    void getDocumentTemplate(token, organizationId, branchId)
      .then((p) => {
        if (vigente)
          setPlantilla({
            accentColor: p.accentColor,
            logo: p.logo,
            footerText: p.footerText,
          });
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId]);

  /** Al prender una opción, sus productos vuelven a quedar marcados. */
  const remarcar = (carga: CargaParaImprimir) =>
    setDesmarcados((antes) => {
      const despues = new Set(antes);
      for (const r of carga.renglones) despues.delete(r.id);
      return despues;
    });
  const traer = (fuente: FuenteDeImpresion) => {
    const pedido = filtroVigente.current;
    const vigente = () => filtroVigente.current === pedido;
    setCargando((antes) => new Set(antes).add(fuente));
    setError("");
    void cargar(fuente, pedido)
      .then((carga) => {
        if (!vigente()) return;
        setCargas((antes) => ({ ...antes, [fuente]: carga }));
        remarcar(carga);
      })
      .catch((causa: unknown) => {
        if (!vigente()) return;
        setActivas((antes) => {
          const despues = new Set(antes);
          despues.delete(fuente);
          return despues;
        });
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudieron traer los productos.",
        );
      })
      .finally(() => {
        if (!vigente()) return;
        setCargando((antes) => {
          const despues = new Set(antes);
          despues.delete(fuente);
          return despues;
        });
      });
  };
  const filtrar = (cambio: Partial<FiltroDeImpresion>) => {
    const nuevo = { ...filtro, ...cambio };
    filtroVigente.current = nuevo;
    setFiltro(nuevo);
    setCargas({});
    setCargando(new Set());
    for (const fuente of activas) traer(fuente);
  };
  // Con un filtro puesto, los números de la izquierda son los filtrados.
  const contarActual = useRef(contar);
  contarActual.current = contar;
  // Las que vienen prendidas al abrir.
  useEffect(() => {
    for (const fuente of inicial) traer(fuente);
    // Una sola vez, al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const alternar = (fuente: FuenteDeImpresion) => {
    const prender = !activas.has(fuente);
    setActivas((antes) => {
      const despues = new Set(antes);
      if (prender) despues.add(fuente);
      else despues.delete(fuente);
      return despues;
    });
    if (!prender) return;
    const guardada = cargas[fuente];
    if (guardada) remarcar(guardada);
    else if (!cargando.has(fuente)) traer(fuente);
  };

  // Con mínimos nuevos, «Quedando sin stock» se vuelve a traer (después del
  // dibujo, con la función de carga que ya usa los mínimos nuevos).
  const [minimosCambiados, setMinimosCambiados] = useState(0);
  useEffect(() => {
    const alGuardar = () => setMinimosCambiados((vez) => vez + 1);
    window.addEventListener(EVENTO_MINIMOS_GUARDADOS, alGuardar);
    return () =>
      window.removeEventListener(EVENTO_MINIMOS_GUARDADOS, alGuardar);
  }, []);
  useEffect(() => {
    if (!minimosCambiados) return;
    setCargas((antes) => {
      const resto = { ...antes };
      delete resto.low;
      return resto;
    });
    if (activas.has("low")) traer("low");
    // Sólo al guardar mínimos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimosCambiados]);

  useEffect(() => {
    setCuentas({});
    if (!filtrado || !contarActual.current) return;
    let vigente = true;
    for (const fuente of ["out", "low", "vista"] as const)
      void contarActual
        .current(fuente, filtro)
        .then((total) => {
          if (vigente) setCuentas((antes) => ({ ...antes, [fuente]: total }));
        })
        .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [filtro, filtrado, minimosCambiados]);

  // Lo agregado a mano primero; después lo de las opciones prendidas, por nombre.
  const renglones = useMemo(() => {
    const deOpciones = unirRenglones(
      [...activas].map((f) => cargas[f]?.renglones ?? []),
    );
    const aMano = new Set(manuales.map((r) => r.id));
    return [...manuales, ...deOpciones.filter((r) => !aMano.has(r.id))].map(
      (r) => ({ ...r, cantidad: cantidades.get(r.id) ?? null }),
    );
  }, [activas, cargas, manuales, cantidades]);
  const elegidos = useMemo(
    () => renglones.filter((r) => !desmarcados.has(r.id)),
    [renglones, desmarcados],
  );
  const recortadas = [...activas].filter((f) => {
    const carga = cargas[f];
    return carga && carga.total > carga.renglones.length;
  });
  const marcar = (id: string, si: boolean) =>
    setDesmarcados((antes) => {
      const despues = new Set(antes);
      if (si) despues.delete(id);
      else despues.add(id);
      return despues;
    });
  const agregar = (renglon: RenglonDeCotizacion) => {
    if (!renglones.some((r) => r.id === renglon.id))
      setManuales((antes) => [renglon, ...antes]);
    marcar(renglon.id, true);
  };
  const cambiarCantidad = (id: string, texto: string) => {
    const valor = Number.parseInt(texto.replace(/\D/g, ""), 10);
    setCantidades((antes) => {
      const despues = new Map(antes);
      if (Number.isFinite(valor) && valor > 0) despues.set(id, valor);
      else despues.delete(id);
      return despues;
    });
  };
  const imprimir = () =>
    setVistaPrevia(
      pedidoDeCotizacionHtml(
        elegidos,
        {
          empresa,
          sucursal: branchName,
          destinatario,
          observaciones,
          conCodigo,
          conStock,
          agrupar,
          palabraMarca: t("Laboratorio"),
          ahora: new Date(),
        },
        plantilla,
      ),
    );

  const fuentes: {
    clave: FuenteDeImpresion;
    titulo: string;
    ayuda: string;
    icono: ReactNode;
    cuenta?: number;
  }[] = [
    {
      clave: "out",
      titulo: "Sin stock",
      ayuda: "Los que no tienen unidades",
      icono: <PackageX size={17} />,
      cuenta: filtrado ? cuentas.out : conteos.out,
    },
    {
      clave: "low",
      titulo: "Quedando sin stock",
      ayuda: "Con su mínimo para volver a pedir o menos",
      icono: <PackageMinus size={17} />,
      cuenta: filtrado ? cuentas.low : conteos.low,
    },
    {
      clave: "vista",
      titulo: "Lo que estoy viendo",
      ayuda: "Con los filtros y la búsqueda de la pantalla",
      icono: <Filter size={17} />,
      cuenta: filtrado ? cuentas.vista : conteos.vista,
    },
  ];

  const contenido = (
    <dialog
      ref={dialog}
      aria-labelledby="imprimir-productos-titulo"
      onCancel={(evento) => {
        evento.preventDefault();
        if (!vistaPrevia) onClose();
      }}
      onKeyDown={(evento) => {
        if (evento.key === "Escape") evento.stopPropagation();
      }}
      className="m-auto h-[min(92dvh,820px)] w-[min(1040px,calc(100vw-32px))] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-velo/40"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-3">
          <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <Printer size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="imprimir-productos-titulo"
              className="text-lg font-semibold text-slate-800"
            >
              Imprimir productos
            </h2>
            <p className="text-xs text-slate-500">
              {t("Un pedido de cotización para mandarle a las droguerías.")}
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
          >
            <X size={19} />
          </button>
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[320px_minmax(0,1fr)] md:overflow-hidden">
          <aside className="space-y-5 border-slate-100 p-5 md:overflow-y-auto md:border-r">
            {(categorias.length > 0 || conMedicamentos) && (
              <section className="space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Filtrar
                </h3>
                {categorias.length > 0 && (
                  <div className="text-sm text-slate-600">
                    <p>Categoría</p>
                    <SearchableSaleSelect
                      label="Categoría"
                      floatingOptions
                      options={categorias}
                      value={filtro.categoryId}
                      onChange={(categoryId) => filtrar({ categoryId })}
                    />
                  </div>
                )}
                {conMedicamentos && (
                  <div
                    role="group"
                    aria-label="Medicamentos"
                    className="flex h-10 rounded-lg bg-slate-100 p-1"
                  >
                    {(
                      [
                        ["", "Todos"],
                        ["medicine", "Medicamentos"],
                        ["other", "No medic."],
                      ] as const
                    ).map(([tipo, texto]) => (
                      <button
                        key={texto}
                        type="button"
                        data-tipo={tipo || "todos"}
                        aria-pressed={filtro.tipo === tipo}
                        aria-label={
                          tipo === "other"
                            ? "Lo que no es medicamento"
                            : undefined
                        }
                        onClick={() => filtrar({ tipo })}
                        className={`flex-1 whitespace-nowrap rounded-md px-1 ${filtro.tipo === tipo ? "bg-white text-marca-535 shadow-sm" : "text-slate-600"}`}
                      >
                        <span className="text-sm font-semibold">{texto}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}
            <section>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Qué productos
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Tocá para sumar o sacar; se pueden prender varias.
              </p>
              <div className="mt-2 space-y-1.5">
                {fuentes.map((f) => {
                  const activa = activas.has(f.clave);
                  return (
                    <button
                      key={f.clave}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => alternar(f.clave)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${activa ? "border-marca-908 bg-marca-970" : "border-slate-200 bg-white hover:border-teal-200 hover:bg-slate-50"}`}
                    >
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-lg ${activa ? "bg-white text-marca-535" : "bg-slate-50 text-teal-700"}`}
                      >
                        {f.icono}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm font-semibold ${activa ? "text-marca-535" : "text-slate-800"}`}
                        >
                          {f.titulo}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {f.ayuda}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-600">
                        {cargando.has(f.clave) ? (
                          <Loader2
                            size={15}
                            aria-label="Trayendo"
                            className="animate-spin text-slate-400"
                          />
                        ) : f.cuenta === undefined ? (
                          "—"
                        ) : (
                          f.cuenta.toLocaleString("es-AR")
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              {onCambiarMinimos && (
                <button
                  type="button"
                  onClick={onCambiarMinimos}
                  className={`${botonTexto} mt-2`}
                >
                  <Settings2 size={14} />
                  <span>Cambiar el mínimo para volver a pedir</span>
                </button>
              )}
            </section>
            <section className="space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                La hoja
              </h3>
              <label className="block text-sm">
                <span className="text-slate-600">
                  {t("Droguería (opcional)")}
                </span>
                <input
                  value={destinatario}
                  maxLength={120}
                  onChange={(e) => setDestinatario(e.target.value)}
                  placeholder={t("Ej.: Droguería del Sud")}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-600">Observaciones (opcional)</span>
                <textarea
                  value={observaciones}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Ej.: entrega en 48 h, pago a 30 días"
                  className="mt-1 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
              <div className="divide-y divide-slate-100">
                <FilaConLlave
                  icono={<Barcode size={20} />}
                  valor={conCodigo}
                  onCambio={setConCodigo}
                  texto="Mostrar código de barras"
                />
                <FilaConLlave
                  icono={<IconoLaboratorio size={20} />}
                  valor={agrupar}
                  onCambio={setAgrupar}
                  texto={t("Agrupar por laboratorio")}
                />
                <FilaConLlave
                  icono={<Package size={20} />}
                  valor={conStock}
                  onCambio={setConStock}
                  texto="Mostrar mi stock actual"
                />
              </div>
            </section>
          </aside>
          <section className="flex min-h-0 flex-col">
            <div className="shrink-0 space-y-3 border-b border-slate-100 px-5 py-3">
              <AgregarProducto buscar={buscar} onAgregar={agregar} />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <p className="flex-1 text-slate-600">
                  <strong className="font-semibold tabular-nums text-slate-800">
                    {elegidos.length.toLocaleString("es-AR")}
                  </strong>{" "}
                  {elegidos.length === 1
                    ? "producto marcado"
                    : "productos marcados"}
                  {renglones.length > elegidos.length &&
                    ` de ${renglones.length.toLocaleString("es-AR")}`}
                </p>
                <button
                  type="button"
                  className={botonTexto}
                  disabled={!renglones.length}
                  onClick={() =>
                    setDesmarcados(
                      elegidos.length === renglones.length
                        ? new Set(renglones.map((r) => r.id))
                        : new Set(),
                    )
                  }
                >
                  {elegidos.length === renglones.length && renglones.length
                    ? "Desmarcar todos"
                    : "Marcar todos"}
                </button>
              </div>
              {recortadas.length > 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  De{" "}
                  {recortadas
                    .map((f) => fuentes.find((x) => x.clave === f)?.titulo)
                    .join(" y ")}{" "}
                  se traen los primeros{" "}
                  {MAXIMO_A_IMPRIMIR.toLocaleString("es-AR")} por nombre. Para
                  achicar la lista elegí una categoría, o filtrá la pantalla
                  (por ejemplo, por {t("laboratorio")}) y usá «Lo que estoy
                  viendo».
                </p>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {error && (
                <p
                  role="alert"
                  className="m-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-800"
                >
                  {error}
                </p>
              )}
              {!renglones.length ? (
                cargando.size ? (
                  <p className="aparece-si-tarda flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
                    <Loader2 size={16} className="animate-spin" /> Trayendo los
                    productos…
                  </p>
                ) : (
                  <p className="p-10 text-center text-sm text-slate-500">
                    {activas.size
                      ? "No hay productos para imprimir."
                      : "Elegí a la izquierda qué productos o buscá arriba los que querés pedir."}
                  </p>
                )
              ) : (
                <ul
                  aria-label="Productos a imprimir"
                  className="divide-y divide-slate-100"
                >
                  {renglones.map((r) => (
                    <li
                      key={r.id}
                      className={`flex items-center gap-3 px-5 py-2 ${desmarcados.has(r.id) ? "opacity-55" : ""}`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Imprimir ${r.nombre}`}
                        checked={!desmarcados.has(r.id)}
                        onChange={(e) => marcar(r.id, e.target.checked)}
                        className="size-4 shrink-0 accent-teal-700"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {r.nombre}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {[r.detalle, r.marca, r.codigo]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs tabular-nums ${r.stock ? "text-slate-500" : "font-semibold text-rose-600"}`}
                      >
                        {r.stock === null
                          ? ""
                          : r.stock
                            ? `${r.stock.toLocaleString("es-AR")} en stock`
                            : "Sin stock"}
                      </span>
                      <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                        A pedir
                        <input
                          inputMode="numeric"
                          aria-label={`Cantidad de ${r.nombre}`}
                          value={r.cantidad ?? ""}
                          onChange={(e) =>
                            cambiarCantidad(r.id, e.target.value)
                          }
                          placeholder="0"
                          className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-right text-sm font-semibold tabular-nums focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                        />
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <p className="mr-auto text-xs text-slate-500">
            Poné en cada producto cuánto necesitás; sin cantidad, sale en
            blanco.
          </p>
          {onVolver && (
            <Boton icono={<ArrowLeft size={15} />} onClick={onVolver}>
              Volver
            </Boton>
          )}
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onClose}>
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Printer size={15} />}
            disabled={!elegidos.length || cargando.size > 0}
            onClick={imprimir}
          >
            Ver e imprimir
          </Boton>
        </footer>
      </div>
      {vistaPrevia && (
        <A4PreviewDialog
          title="Pedido de cotización"
          html={vistaPrevia}
          onClose={() => setVistaPrevia(undefined)}
        />
      )}
    </dialog>
  );
  return typeof document === "undefined"
    ? contenido
    : createPortal(contenido, document.body);
}

/** Buscar un producto y sumarlo a la lista (con conexión, en el servidor). */
function AgregarProducto({
  buscar,
  onAgregar,
}: {
  buscar: (texto: string) => Promise<RenglonDeCotizacion[]>;
  onAgregar: (renglon: RenglonDeCotizacion) => void;
}) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<RenglonDeCotizacion[]>([]);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    const limpio = texto.trim();
    if (limpio.length < 2) {
      setResultados([]);
      return;
    }
    let vigente = true;
    const espera = window.setTimeout(() => {
      setBuscando(true);
      void buscar(limpio)
        .then((items) => {
          if (vigente) setResultados(items);
        })
        .catch(() => {
          if (vigente) setResultados([]);
        })
        .finally(() => {
          if (vigente) setBuscando(false);
        });
    }, 250);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
    // buscar cambia en cada dibujo de la pantalla de atrás.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);
  return (
    <div className="relative">
      <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 focus-within:ring-2 focus-within:ring-teal-500">
        <Search size={16} className="shrink-0 text-teal-600" />
        <input
          aria-label="Agregar un producto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Agregar otro producto: nombre o código de barras"
          className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-sm! shadow-none outline-none"
        />
        {buscando && (
          <Loader2 size={15} className="shrink-0 animate-spin text-slate-400" />
        )}
      </label>
      {resultados.length > 0 && (
        <ul
          aria-label="Resultados"
          className="absolute inset-x-0 top-11 z-10 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]"
        >
          {resultados.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  onAgregar(r);
                  setTexto("");
                  setResultados([]);
                }}
                className="flex w-full flex-col px-3 py-2 text-left hover:bg-marca-970"
              >
                <span className="text-sm font-medium text-slate-800">
                  {r.nombre}
                </span>
                <span className="text-xs text-slate-500">
                  {[r.detalle, r.marca, r.codigo].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
