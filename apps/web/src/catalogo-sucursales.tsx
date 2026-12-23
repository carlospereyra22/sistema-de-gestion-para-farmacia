import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Building2,
  LocateFixed,
  MapPin,
  Save,
  Search,
  Store,
  Truck,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { Interruptor } from "./catalogo-configuracion";
import {
  buscarDireccionCatalogo,
  direccionDelPuntoCatalogo,
  getSucursalesCatalogo,
  guardarSucursalesCatalogo,
  type DireccionEncontrada,
  type ModoSucursales,
  type SucursalDelCatalogo,
  type SucursalesDelCatalogo,
} from "./lib/catalogo-online-api";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import {
  leerKm,
  sinLaCiudad,
  problemaDeSucursales,
  resumenDeLaSucursal,
} from "./lib/catalogo-sucursales";
import { VentanaPopup } from "./ventana-popup";
import { Espera } from "./espera";

// Con el mapa y Leaflet: se baja sólo al marcar una sucursal.
const Mapa = lazy(() => import("./preventa-mapa"));

const campo =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50";

const firma = (modo: ModoSucursales, sucursales: SucursalDelCatalogo[]) =>
  JSON.stringify([
    modo,
    sucursales.map((s) => [
      s.branchId,
      s.enabled,
      s.pickupEnabled,
      s.deliveryEnabled,
      s.deliveryRadiusKm,
      s.latitud,
      s.longitud,
      s.nombre,
      s.direccion,
      s.ciudad,
      s.provincia,
      s.telefono,
    ]),
  ]);

/**
 * Configuración → Sucursales del catálogo (SISTEMA-173): una sucursal para
 * todo (como siempre) o varias, donde cada cliente ve el stock de su sucursal
 * (la más cercana) y le pide a ella. Se guarda aparte de la configuración.
 */
export const CLAVE_SUCURSALES = "sucursales-del-catalogo";

export function CatalogoSucursales({
  token,
  organizationId,
  onError,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  onError: (mensaje: string) => void;
  onGuardado: (mensaje: string) => void;
}) {
  // La configuración ya las pidió al abrirse: están en el primer dibujo y no
  // empujan lo de abajo (SISTEMA-194).
  const [vistas, recordar] =
    useRecordado<SucursalesDelCatalogo>(CLAVE_SUCURSALES);
  // Lo cambiado sin guardar sigue al ir a otra pantalla y volver.
  const [modo, setModo] = useEnPantalla<ModoSucursales>(
    "sucursales-catalogo.modo",
    vistas?.modo ?? "UNICA",
  );
  const [sucursales, setSucursales] = useEnPantalla<SucursalDelCatalogo[]>(
    "sucursales-catalogo.lista",
    vistas?.sucursales ?? [],
  );
  const [guardada, setGuardada] = useEnPantalla(
    "sucursales-catalogo.guardada",
    vistas ? firma(vistas.modo, vistas.sucursales) : "",
  );
  const [cargando, setCargando] = useState(!vistas);
  const [guardando, setGuardando] = useState(false);
  const [ubicando, setUbicando] = useState<SucursalDelCatalogo | null>(null);

  const tocada = useRef(false);

  useEffect(() => {
    let activo = true;
    void getSucursalesCatalogo(token, organizationId)
      .then((datos) => {
        if (!activo) return;
        recordar(datos);
        // Si ya se tocó algo, lo recién leído no lo pisa.
        if (tocada.current) return;
        setModo(datos.modo);
        setSucursales(datos.sucursales);
        setGuardada(firma(datos.modo, datos.sucursales));
      })
      .catch((causa: unknown) => {
        if (activo)
          onError(causa instanceof Error ? causa.message : String(causa));
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [
    token,
    organizationId,
    onError,
    recordar,
    setModo,
    setSucursales,
    setGuardada,
  ]);

  const cambiada = !cargando && firma(modo, sucursales) !== guardada;
  tocada.current = cambiada;
  const problema = problemaDeSucursales(modo, sucursales);
  const cambiar = (branchId: string, cambio: Partial<SucursalDelCatalogo>) =>
    setSucursales((todas) =>
      todas.map((s) => (s.branchId === branchId ? { ...s, ...cambio } : s)),
    );

  const guardar = async () => {
    setGuardando(true);
    try {
      const datos = await guardarSucursalesCatalogo(token, organizationId, {
        modo,
        sucursales: sucursales.map((s) => ({
          branchId: s.branchId,
          enabled: s.enabled,
          pickupEnabled: s.pickupEnabled,
          deliveryEnabled: s.deliveryEnabled,
          deliveryRadiusKm: s.deliveryRadiusKm,
          latitud: s.latitud,
          longitud: s.longitud,
          // Los datos de la sucursal (se pueden editar desde acá).
          datos: {
            nombre: s.nombre,
            direccion: s.direccion,
            ciudad: s.ciudad,
            provincia: s.provincia,
            telefono: s.telefono,
          },
        })),
      });
      recordar(datos);
      setModo(datos.modo);
      setSucursales(datos.sucursales);
      setGuardada(firma(datos.modo, datos.sucursales));
      onGuardado("Sucursales del catálogo guardadas.");
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) return null;
  // Una farmacia con una sola sucursal no tiene nada que elegir.
  if (sucursales.length < 2 && modo === "UNICA") return null;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
          <Building2 size={18} aria-hidden />
        </span>
        <div>
          <h3 className="text-base font-semibold text-slate-800">
            Sucursales del catálogo
          </h3>
          <p className="text-sm text-slate-500">
            De dónde sale el stock que ven los clientes y a qué sucursal llegan
            los pedidos y los mensajes.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {(
          [
            [
              "UNICA",
              "Una sucursal para todo",
              "Todo sale de una sola sucursal: la que elegís en «Sucursal», más abajo. Ahí llegan los pedidos y los mensajes.",
            ],
            [
              "VARIAS",
              "Cada cliente compra en su sucursal",
              "Cada cliente ve el stock de la sucursal más cercana (por su ubicación o su dirección) y le pide a ella. Sin elegir, ve lo de todas.",
            ],
          ] as const
        ).map(([valor, titulo, texto]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={modo === valor}
            onClick={() => setModo(valor)}
            className={`flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors ${
              modo === valor
                ? "border-marca-908 bg-marca-970"
                : "border-slate-200 bg-white hover:border-teal-300"
            }`}
          >
            <span className="text-sm font-semibold text-slate-800">
              {titulo}
            </span>
            <span className="text-sm text-slate-500">{texto}</span>
          </button>
        ))}
      </div>

      {modo === "VARIAS" ? (
        <ul className="grid gap-3 xl:grid-cols-2">
          {sucursales.map((s) => (
            <TarjetaSucursal
              key={s.branchId}
              sucursal={s}
              onCambiar={(cambio) => cambiar(s.branchId, cambio)}
              onUbicar={() => setUbicando(s)}
            />
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {cambiada && problema ? (
          <p className="mr-auto text-sm text-amber-800">{problema}</p>
        ) : null}
        <Boton
          variante="primario"
          icono={<Save size={15} aria-hidden />}
          disabled={!cambiada || Boolean(problema) || guardando}
          onClick={() => void guardar()}
        >
          {guardando ? "Guardando…" : "Guardar sucursales"}
        </Boton>
      </div>

      {ubicando ? (
        <UbicacionDeLaSucursal
          token={token}
          organizationId={organizationId}
          sucursal={ubicando}
          onCerrar={() => setUbicando(null)}
          onElegir={(cambio) => {
            cambiar(ubicando.branchId, cambio);
            setUbicando(null);
          }}
        />
      ) : null}
    </section>
  );
}

function TarjetaSucursal({
  sucursal,
  onCambiar,
  onUbicar,
}: {
  sucursal: SucursalDelCatalogo;
  onCambiar: (cambio: Partial<SucursalDelCatalogo>) => void;
  onUbicar: () => void;
}) {
  const ubicada = sucursal.latitud !== null && sucursal.longitud !== null;
  const direccion = [sucursal.direccion, sucursal.ciudad]
    .filter(Boolean)
    .join(", ");
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800">
            {sucursal.nombre}
          </p>
          <p className="truncate text-sm text-slate-500">
            {direccion || "Sin dirección cargada"}
          </p>
          <p className="text-xs text-slate-500">
            {resumenDeLaSucursal(sucursal)}
          </p>
        </div>
        <Boton
          icono={<MapPin size={15} aria-hidden />}
          onClick={onUbicar}
          ayuda="Nombre, dirección y teléfono de la sucursal, y dónde está en el mapa: con eso el catálogo sabe cuál queda más cerca de cada cliente."
        >
          {ubicada ? "Datos y ubicación" : "Marcar en el mapa"}
        </Boton>
      </div>
      {sucursal.enabled && !ubicada ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Falta marcar dónde está: sin eso no se puede saber si es la más
          cercana.
        </p>
      ) : null}
      <div>
        <Interruptor
          label="En el catálogo"
          hint="Apagada, los clientes no la ven ni le pueden pedir."
          checked={sucursal.enabled}
          onChange={(enabled) => onCambiar({ enabled })}
        />
        {sucursal.enabled ? (
          <>
            <Interruptor
              label="Retiro en la sucursal"
              hint="El cliente puede elegirla para pasar a buscar el pedido."
              checked={sucursal.pickupEnabled}
              onChange={(pickupEnabled) => onCambiar({ pickupEnabled })}
            />
            <Interruptor
              label="Envío a domicilio"
              hint="Lleva los pedidos de las direcciones que quedan dentro del radio."
              checked={sucursal.deliveryEnabled}
              onChange={(deliveryEnabled) => onCambiar({ deliveryEnabled })}
            />
            {sucursal.deliveryEnabled ? (
              <CampoRadio
                nombre={sucursal.nombre}
                km={sucursal.deliveryRadiusKm}
                onCambiar={(deliveryRadiusKm) =>
                  onCambiar({ deliveryRadiusKm })
                }
              />
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  );
}

/** "Hasta X km": vacío es sin límite. Guarda el texto para no pisar la coma. */
function CampoRadio({
  nombre,
  km,
  onCambiar,
}: {
  nombre: string;
  km: number | null;
  onCambiar: (km: number | null) => void;
}) {
  const [texto, setTexto] = useState(
    km === null ? "" : String(km).replace(".", ","),
  );
  return (
    <label className="flex items-center justify-between gap-4 py-3 text-sm">
      <span>
        <span className="flex items-center gap-1.5 font-medium text-slate-800">
          <Truck size={15} aria-hidden className="text-teal-600" />
          Hasta cuántos km
        </span>
        <span className="block text-xs text-slate-500">
          En línea recta desde la sucursal. Vacío, sin límite.
        </span>
      </span>
      <span className="flex items-center gap-2">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-label={`Radio de envío de ${nombre} en km`}
          placeholder="Sin límite"
          value={texto}
          onChange={(event) => {
            const leido = leerKm(event.target.value);
            setTexto(leido.texto);
            onCambiar(leido.km);
          }}
          className="h-10 w-28 rounded-lg border border-slate-200 bg-white px-3 text-right text-sm tabular-nums outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
        />
        <span className="text-slate-500">km</span>
      </span>
    </label>
  );
}

type DatosDeLaSucursal = Pick<
  SucursalDelCatalogo,
  "nombre" | "direccion" | "ciudad" | "provincia" | "telefono"
>;

/**
 * Popup de la sucursal: sus datos (todos editables, pedido del usuario) y
 * dónde está en el mapa (buscar, tocar el mapa o "estoy en la sucursal").
 */
function UbicacionDeLaSucursal({
  token,
  organizationId,
  sucursal,
  onCerrar,
  onElegir,
}: {
  token: string;
  organizationId: string;
  sucursal: SucursalDelCatalogo;
  onCerrar: () => void;
  onElegir: (
    cambio: DatosDeLaSucursal & { latitud: number; longitud: number },
  ) => void;
}) {
  const [datos, setDatos] = useState<DatosDeLaSucursal>({
    nombre: sucursal.nombre,
    direccion: sucursal.direccion,
    ciudad: sucursal.ciudad,
    provincia: sucursal.provincia,
    telefono: sucursal.telefono,
  });
  const cambiarDato = (cambio: Partial<DatosDeLaSucursal>) =>
    setDatos((actual) => ({ ...actual, ...cambio }));
  const [punto, setPunto] = useState(
    sucursal.latitud !== null && sucursal.longitud !== null
      ? { latitud: sucursal.latitud, longitud: sucursal.longitud }
      : null,
  );
  const direccionCompleta = (d: DatosDeLaSucursal) =>
    [d.direccion, d.ciudad, d.provincia].filter((x) => x.trim()).join(", ");
  const [texto, setTexto] = useState(direccionCompleta(datos));
  const [encontradas, setEncontradas] = useState<DireccionEncontrada[] | null>(
    null,
  );
  const [buscando, setBuscando] = useState(false);
  const [completando, setCompletando] = useState(false);
  const [aviso, setAviso] = useState("");

  const buscar = async (consulta = texto) => {
    if (consulta.trim().length < 3) return;
    setBuscando(true);
    setAviso("");
    try {
      const lista = await buscarDireccionCatalogo(
        token,
        organizationId,
        consulta,
      );
      setEncontradas(lista);
      if (lista[0])
        setPunto({ latitud: lista[0].latitud, longitud: lista[0].longitud });
      if (!lista.length)
        setAviso("No la encontramos. Tocá el mapa donde está la sucursal.");
    } catch (causa) {
      setAviso(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setBuscando(false);
    }
  };

  // Al marcar el punto a mano (mapa o ubicación) se busca la dirección de ese
  // lugar: va al buscador y, si la sucursal no tiene dirección, también a
  // sus datos.
  const ultimoPunto = useRef("");
  const marcar = (nuevo: { latitud: number; longitud: number }) => {
    setPunto(nuevo);
    const clave = `${nuevo.latitud},${nuevo.longitud}`;
    ultimoPunto.current = clave;
    setCompletando(true);
    void direccionDelPuntoCatalogo(token, organizationId, nuevo)
      .then((direccion) => {
        if (ultimoPunto.current !== clave || !direccion) return;
        setTexto(direccion);
        setEncontradas(null);
        setDatos((actual) =>
          actual.direccion.trim() ? actual : { ...actual, direccion },
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (ultimoPunto.current === clave) setCompletando(false);
      });
  };

  const estoyAca = () =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setAviso("");
        marcar({
          latitud: Number(coords.latitude.toFixed(6)),
          longitud: Number(coords.longitude.toFixed(6)),
        });
      },
      () =>
        setAviso(
          "El navegador no dio la ubicación. Buscá la dirección o tocá el mapa.",
        ),
      { enableHighAccuracy: true, timeout: 10_000 },
    );

  // Estable: si cambiara en cada render, el mapa volvería a centrarse.
  const puntos = useMemo(
    () =>
      punto
        ? [
            {
              id: sucursal.branchId,
              latitude: punto.latitud,
              longitude: punto.longitud,
              titulo: datos.nombre || sucursal.nombre,
            },
          ]
        : [],
    [punto, sucursal.branchId, sucursal.nombre, datos.nombre],
  );

  const faltaNombre = !datos.nombre.trim();
  const campoDato = (
    clave: keyof DatosDeLaSucursal,
    etiqueta: string,
    largo: number,
    ayuda?: string,
  ) => (
    <label className="text-sm">
      {etiqueta}
      <input
        className={`${campo} mt-1`}
        value={datos[clave]}
        maxLength={largo}
        placeholder={ayuda}
        onChange={(event) => cambiarDato({ [clave]: event.target.value })}
      />
    </label>
  );

  return (
    <VentanaPopup
      titulo={`Sucursal ${datos.nombre || sucursal.nombre}`}
      subtitulo="Sus datos los ven los clientes. Con el punto del mapa el catálogo calcula qué sucursal queda más cerca y hasta dónde llega el envío."
      icono={<MapPin size={20} aria-hidden />}
      onCerrar={onCerrar}
      pie={
        <>
          {faltaNombre ? (
            <span className="mr-auto text-sm text-amber-800">
              Escribí el nombre de la sucursal.
            </span>
          ) : !punto ? (
            <span className="mr-auto text-sm text-amber-800">
              Falta marcar el punto en el mapa.
            </span>
          ) : null}
          <Boton
            icono={<X size={15} aria-hidden />}
            tecla="Esc"
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} aria-hidden />}
            disabled={!punto || faltaNombre}
            onClick={() =>
              punto &&
              onElegir({
                nombre: datos.nombre.trim(),
                direccion: datos.direccion.trim(),
                ciudad: datos.ciudad.trim(),
                provincia: datos.provincia.trim(),
                telefono: datos.telefono.trim(),
                ...punto,
              })
            }
          >
            Listo
          </Boton>
        </>
      }
    >
      <section className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold text-slate-800">
          Datos de la sucursal
        </h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {campoDato("nombre", "Nombre", 120)}
          {campoDato("telefono", "Teléfono", 40, "Ej.: 3764 123456")}
          {campoDato("direccion", "Dirección", 160, "Calle y número")}
          {campoDato("ciudad", "Ciudad", 100, "Ej.: Posadas")}
          {campoDato("provincia", "Provincia", 100, "Ej.: Misiones")}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold text-slate-800">
          Dónde está en el mapa
        </h4>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void buscar();
          }}
        >
          <label className="min-w-0 flex-1 basis-40 text-sm">
            Buscar en el mapa
            <input
              className={`${campo} mt-1`}
              value={texto}
              maxLength={160}
              placeholder="Calle y número, ciudad"
              onChange={(event) => setTexto(event.target.value)}
            />
          </label>
          <Boton
            type="submit"
            icono={<Search size={15} aria-hidden />}
            tecla="Enter"
            disabled={buscando || texto.trim().length < 3}
          >
            {buscando ? "Buscando…" : "Buscar"}
          </Boton>
          <Boton
            icono={<LocateFixed size={15} aria-hidden />}
            onClick={estoyAca}
          >
            Estoy en la sucursal
          </Boton>
        </form>
        <div className="flex flex-wrap gap-2">
          {direccionCompleta(datos) ? (
            <Boton
              icono={<Store size={15} aria-hidden />}
              disabled={buscando}
              onClick={() => {
                const consulta = direccionCompleta(datos);
                setTexto(consulta);
                void buscar(consulta);
              }}
              ayuda="Busca en el mapa la dirección que escribiste en los datos de la sucursal."
            >
              Ubicar la dirección de la sucursal
            </Boton>
          ) : null}
          {texto.trim() &&
          sinLaCiudad(texto, datos.ciudad) !== datos.direccion.trim() ? (
            <Boton
              icono={<ArrowUp size={15} aria-hidden />}
              onClick={() =>
                cambiarDato({ direccion: sinLaCiudad(texto, datos.ciudad) })
              }
              ayuda="Pone lo que dice el buscador como dirección de la sucursal."
            >
              Usar como dirección de la sucursal
            </Boton>
          ) : null}
        </div>
        {aviso ? <p className="text-sm text-amber-800">{aviso}</p> : null}
        {encontradas && encontradas.length > 1 ? (
          <ul className="flex flex-col gap-1">
            {encontradas.map((d) => (
              <li key={`${d.latitud},${d.longitud}`}>
                <button
                  type="button"
                  onClick={() =>
                    setPunto({ latitud: d.latitud, longitud: d.longitud })
                  }
                  className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-teal-300"
                >
                  <MapPin size={15} aria-hidden className="text-teal-600" />
                  {d.texto}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-sm text-slate-600">
          {completando ? (
            <Espera>Buscando la dirección de ese punto…</Espera>
          ) : (
            "Si el punto no está justo en la puerta, tocá el mapa donde está la sucursal: la dirección de ese lugar aparece en el buscador."
          )}
        </p>
        <Suspense
          fallback={
            <p className="aparece-si-tarda grid h-72 place-items-center rounded-xl border border-slate-200 text-sm text-slate-500">
              Cargando el mapa…
            </p>
          }
        >
          <Mapa
            alto="h-72"
            puntos={puntos}
            onTocarMapa={({ latitude, longitude }) =>
              marcar({ latitud: latitude, longitud: longitude })
            }
          />
        </Suspense>
      </section>
    </VentanaPopup>
  );
}
