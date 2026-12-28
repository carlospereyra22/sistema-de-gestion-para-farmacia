import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Check,
  LocateFixed,
  MapPin,
  Phone,
  Search,
  Store,
  Truck,
  X,
} from "lucide-react";

import {
  buscarDirecciones,
  direccionDelPunto,
  getSucursalesCatalogo,
  type DireccionEncontrada,
} from "./lib/api";
import { Contencion } from "./contencion";
import { pedirUbicacion } from "./lib/ubicacion";
import {
  direccionCorta,
  distanciaLegible,
  type EleccionDeEntrega,
  type ModoDeEntrega,
  type SucursalPublica,
} from "./lib/sucursal";

// Leaflet se baja sólo al abrir el panel.
const Mapa = lazy(() => import("./mapa-entrega"));

type Punto = { latitud: number; longitud: number };

/**
 * "¿Cómo querés recibir tu pedido?" (SISTEMA-173): envío a tu dirección (la
 * sucursal más cercana que llega) o retiro en la sucursal que elijas. En el
 * celular sube desde abajo; en la compu es una ventana al centro.
 */
export function PanelEntrega({
  slug,
  eleccion,
  inicial,
  conEnvio,
  conRetiro,
  onElegir,
  onCerrar,
}: {
  slug: string;
  eleccion: EleccionDeEntrega | null;
  inicial?: ModoDeEntrega;
  /** La farmacia hace envíos / retiros (los interruptores de siempre). */
  conEnvio: boolean;
  conRetiro: boolean;
  onElegir: (eleccion: EleccionDeEntrega | null) => void;
  onCerrar: () => void;
}) {
  const [pestana, setPestana] = useState<ModoDeEntrega>(
    inicial ?? eleccion?.entrega ?? (conRetiro ? "PICKUP" : "DELIVERY"),
  );
  const [punto, setPunto] = useState<Punto | null>(
    eleccion?.latitud != null && eleccion.longitud != null
      ? { latitud: eleccion.latitud, longitud: eleccion.longitud }
      : null,
  );
  const [direccion, setDireccion] = useState(eleccion?.direccion ?? "");
  const [sucursales, setSucursales] = useState<SucursalPublica[]>([]);
  const [encontradas, setEncontradas] = useState<DireccionEncontrada[] | null>(
    null,
  );
  const [buscando, setBuscando] = useState(false);
  const [ubicando, setUbicando] = useState(false);
  const [aviso, setAviso] = useState("");
  const cerrar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cerrar.current?.focus();
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    const desborde = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = desborde;
      document.removeEventListener("keydown", tecla);
    };
  }, [onCerrar]);

  // Las sucursales, de la más cercana a la más lejana al punto del cliente.
  useEffect(() => {
    let vigente = true;
    void getSucursalesCatalogo(slug, punto)
      .then((r) => {
        if (vigente) setSucursales(r.sucursales);
      })
      .catch((causa: unknown) => {
        if (vigente)
          setAviso(causa instanceof Error ? causa.message : String(causa));
      });
    return () => {
      vigente = false;
    };
  }, [slug, punto]);

  const conRetiroAca = sucursales.filter((s) => s.retiro);
  const queEnvia = punto
    ? (sucursales.find((s) => s.llegaEnvio) ?? null)
    : null;
  const masCercanaConRetiro = punto ? (conRetiroAca[0] ?? null) : null;
  const enMapa = useMemo(
    () =>
      sucursales.flatMap((s) =>
        s.latitud !== null && s.longitud !== null
          ? [
              {
                id: s.id,
                nombre: s.nombre,
                latitud: s.latitud,
                longitud: s.longitud,
              },
            ]
          : [],
      ),
    [sucursales],
  );

  // Al marcar el punto (ubicación, tocar o arrastrar en el mapa) se completa
  // la dirección de ese lugar; el cliente la puede corregir (piso, depto).
  const ultimoPunto = useRef("");
  const marcar = (nuevo: Punto) => {
    setPunto(nuevo);
    const clave = `${nuevo.latitud},${nuevo.longitud}`;
    ultimoPunto.current = clave;
    void direccionDelPunto(slug, nuevo).then((encontrada) => {
      if (ultimoPunto.current === clave && encontrada) {
        setDireccion(encontrada);
        setEncontradas(null);
      }
    });
  };

  const usarMiUbicacion = async () => {
    setUbicando(true);
    setAviso("");
    try {
      marcar(await pedirUbicacion());
    } catch (causa) {
      setAviso(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setUbicando(false);
    }
  };

  const buscar = async () => {
    if (direccion.trim().length < 3) return;
    setBuscando(true);
    setAviso("");
    try {
      const lista = await buscarDirecciones(slug, direccion);
      setEncontradas(lista);
      if (lista[0])
        setPunto({ latitud: lista[0].latitud, longitud: lista[0].longitud });
      if (!lista.length)
        setAviso(
          "No encontramos esa dirección. Tocá el mapa donde está tu casa.",
        );
    } catch (causa) {
      setAviso(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setBuscando(false);
    }
  };

  const elegirRetiro = (s: SucursalPublica) =>
    onElegir({
      entrega: "PICKUP",
      sucursalId: s.id,
      direccion: eleccion?.direccion ?? null,
      latitud: punto?.latitud ?? null,
      longitud: punto?.longitud ?? null,
    });

  const confirmarEnvio = () => {
    if (!punto || !queEnvia || !direccion.trim()) return;
    onElegir({
      entrega: "DELIVERY",
      sucursalId: queEnvia.id,
      direccion: direccion.trim().slice(0, 200),
      latitud: punto.latitud,
      longitud: punto.longitud,
    });
  };

  const pestanaBoton = (
    valor: ModoDeEntrega,
    texto: string,
    icono: ReactNode,
  ) => (
    <button
      type="button"
      role="tab"
      aria-selected={pestana === valor}
      onClick={() => setPestana(valor)}
      className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
        pestana === valor
          ? "bg-white text-teal-800 shadow-sm"
          : "text-slate-600 hover:text-slate-900"
      }`}
    >
      {icono}
      {texto}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center sm:p-4">
      <button
        type="button"
        aria-label="Cerrar"
        tabIndex={-1}
        onClick={onCerrar}
        className="velo-carrito absolute inset-0 cursor-default bg-slate-900/40"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-entrega"
        className="hoja-filtros pie-seguro relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-3xl"
      >
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 pb-3 pt-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <MapPin size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="titulo-entrega" className="text-base font-bold">
              ¿Cómo querés recibir tu pedido?
            </h2>
            <p className="text-xs text-slate-500">
              Te mostramos los productos y el stock de esa sucursal.
            </p>
          </div>
          <button
            ref={cerrar}
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X size={20} aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {conEnvio && conRetiro ? (
            <div
              role="tablist"
              className="flex gap-1 rounded-2xl bg-slate-100 p-1"
            >
              {pestanaBoton(
                "DELIVERY",
                "Envío a domicilio",
                <Truck size={17} aria-hidden />,
              )}
              {pestanaBoton(
                "PICKUP",
                "Retiro en sucursal",
                <Store size={17} aria-hidden />,
              )}
            </div>
          ) : null}

          {aviso ? (
            <p
              role="alert"
              className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              {aviso}
            </p>
          ) : null}

          {pestana === "DELIVERY" ? (
            <>
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void buscar();
                }}
              >
                <label
                  className="text-sm font-semibold"
                  htmlFor="direccion-entrega"
                >
                  Tu dirección
                </label>
                <div className="flex gap-2">
                  <input
                    id="direccion-entrega"
                    value={direccion}
                    maxLength={200}
                    autoComplete="street-address"
                    placeholder="Calle y número, piso"
                    onChange={(event) => setDireccion(event.target.value)}
                    className="h-12 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[15px] outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                  <button
                    type="submit"
                    disabled={buscando || direccion.trim().length < 3}
                    className="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Search size={17} aria-hidden />
                    <span className="hidden sm:inline">
                      {buscando ? "Buscando…" : "Buscar"}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void usarMiUbicacion()}
                  disabled={ubicando}
                  className="flex h-10 items-center gap-2 self-start rounded-xl px-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                >
                  <LocateFixed size={17} aria-hidden />
                  {ubicando ? "Buscando tu ubicación…" : "Usar mi ubicación"}
                </button>
              </form>
              {encontradas && encontradas.length > 1 ? (
                <ul className="flex flex-col gap-1">
                  {encontradas.map((d) => (
                    <li key={`${d.latitud},${d.longitud}`}>
                      <button
                        type="button"
                        onClick={() =>
                          setPunto({ latitud: d.latitud, longitud: d.longitud })
                        }
                        className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm ${
                          punto?.latitud === d.latitud &&
                          punto.longitud === d.longitud
                            ? "border-teal-400 bg-teal-50"
                            : "border-slate-200 hover:border-teal-300"
                        }`}
                      >
                        <MapPin
                          size={15}
                          aria-hidden
                          className="shrink-0 text-teal-700"
                        />
                        {d.texto}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Contencion
                reemplazo={
                  <p className="grid h-24 place-items-center rounded-2xl border border-slate-200 text-sm text-slate-500">
                    No se pudo abrir el mapa. Buscá tu dirección arriba.
                  </p>
                }
              >
                <Suspense
                  fallback={
                    <p className="grid h-64 place-items-center rounded-2xl border border-slate-200 text-sm text-slate-500">
                      <span className="aparece-si-tarda">
                        Cargando el mapa…
                      </span>
                    </p>
                  }
                >
                  <Mapa
                    sucursales={enMapa}
                    elegida={queEnvia?.id ?? null}
                    punto={punto}
                    onMoverPunto={marcar}
                  />
                </Suspense>
              </Contencion>
              <p className="text-xs text-slate-500">
                {punto
                  ? "Si el punto azul no está justo en tu casa, tocá el mapa o arrastralo."
                  : "Buscá tu dirección, usá tu ubicación o tocá el mapa donde está tu casa."}
              </p>
              {punto ? (
                queEnvia ? (
                  <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                    <Truck size={17} aria-hidden className="mt-0.5 shrink-0" />
                    <span>
                      Te lo envía <strong>{queEnvia.nombre}</strong>
                      {queEnvia.distanciaKm != null
                        ? `, a ${distanciaLegible(queEnvia.distanciaKm)}`
                        : ""}
                      .
                    </span>
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                    <p>Ninguna sucursal llega con el envío a esa dirección.</p>
                    {masCercanaConRetiro && conRetiro ? (
                      <button
                        type="button"
                        onClick={() => elegirRetiro(masCercanaConRetiro)}
                        className="self-start rounded-lg bg-white px-3 py-1.5 font-semibold text-teal-800 shadow-sm hover:bg-teal-50"
                      >
                        Retirar en {masCercanaConRetiro.nombre}
                        {masCercanaConRetiro.distanciaKm != null
                          ? ` (a ${distanciaLegible(masCercanaConRetiro.distanciaKm)})`
                          : ""}
                      </button>
                    ) : null}
                  </div>
                )
              ) : null}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">
                  {punto ? "De la más cercana a la más lejana" : "Sucursales"}
                </p>
                <button
                  type="button"
                  onClick={() => void usarMiUbicacion()}
                  disabled={ubicando}
                  className="flex h-9 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                >
                  <LocateFixed size={16} aria-hidden />
                  {ubicando ? "Buscando…" : "Ordenar por cercanía"}
                </button>
              </div>
              <ul className="flex flex-col gap-2">
                {conRetiroAca.map((s) => {
                  const actual =
                    eleccion?.entrega === "PICKUP" &&
                    eleccion.sucursalId === s.id;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => elegirRetiro(s)}
                        className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors ${
                          actual
                            ? "border-teal-400 bg-teal-50"
                            : "border-slate-200 hover:border-teal-300"
                        }`}
                      >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-slate-200">
                          <Store size={19} aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-sm font-semibold">
                              {s.nombre}
                            </span>
                            {s.distanciaKm != null ? (
                              <span className="shrink-0 text-xs font-semibold text-teal-700">
                                {distanciaLegible(s.distanciaKm)}
                              </span>
                            ) : null}
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            {direccionCorta(s) || "Sin dirección cargada"}
                          </span>
                          {s.telefono ? (
                            <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                              <Phone size={12} aria-hidden /> {s.telefono}
                            </span>
                          ) : null}
                        </span>
                        {actual ? (
                          <Check
                            size={18}
                            aria-hidden
                            className="mt-1 shrink-0 text-teal-700"
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {enMapa.length ? (
                <Contencion reemplazo={null}>
                  <Suspense fallback={null}>
                    <Mapa
                      alto="h-56"
                      sucursales={enMapa}
                      elegida={eleccion?.sucursalId ?? null}
                      punto={punto}
                    />
                  </Suspense>
                </Contencion>
              ) : null}
            </>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => onElegir(null)}
            className="h-11 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Ver productos de todas las sucursales
          </button>
          {pestana === "DELIVERY" ? (
            <button
              type="button"
              onClick={confirmarEnvio}
              disabled={!punto || !queEnvia || !direccion.trim()}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Check size={18} aria-hidden />
              Confirmar dirección
            </button>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
