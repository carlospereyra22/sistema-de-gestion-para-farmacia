import { Espera } from "./espera";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Circle,
  Link2,
  ExternalLink,
  Link2Off,
  LocateFixed,
  Lock,
  MapPin,
  PlugZap,
  Save,
  ShieldCheck,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { IconoMercadoPago } from "./icono-mercado-pago";
import {
  mercadoPagoApi,
  type ConfiguracionMp,
  type PendientesDeCuentaMp,
  type UbicacionMp,
} from "./lib/mercado-pago-api";
import {
  anotarFarmacia,
  completarConElPunto,
  faltaEnUbicacion,
  opcionParecida,
  pasosMp,
  separarDireccion,
  tomarPermiso,
  type PasoMp,
} from "./lib/mercado-pago";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { StatusToast } from "./status-toast";
import { VentanaPopup } from "./ventana-popup";
import { useRecordado } from "./lib/recordado";

// Con el mapa y Leaflet: se baja sólo al dar de alta una sucursal.
const Mapa = lazy(() => import("./preventa-mapa"));

/** Con más error que esto (una cuadra), la dirección puede ser la de otro. */
const PRECISION_METROS = 100;

const mensajeDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar.";

type Sucursal = ConfiguracionMp["sucursales"][number];

const ICONO_PASO: Record<PasoMp["estado"], typeof Circle> = {
  completo: CheckCircle2,
  pendiente: Circle,
  problema: AlertTriangle,
  bloqueado: Lock,
};
const COLOR_PASO: Record<PasoMp["estado"], string> = {
  completo: "border-teal-200 bg-teal-50 text-teal-800",
  pendiente: "border-slate-200 bg-white text-slate-600",
  problema: "border-amber-200 bg-amber-50 text-amber-900",
  bloqueado: "border-slate-200 bg-slate-50 text-slate-400",
};

/** Los pasos y el avance, con la misma forma que la guía de ARCA. */
export function GuiaMercadoPago({
  datos,
  ocupado,
  onConectar,
  onSucursales,
  onVender,
}: {
  datos: ConfiguracionMp;
  ocupado: boolean;
  onConectar: () => void;
  onSucursales: () => void;
  onVender: () => void;
}) {
  const { titulo, pasos, siguiente } = pasosMp(datos);
  const completos = pasos.filter(({ estado }) => estado === "completo").length;
  const avance = Math.round((completos / pasos.length) * 100);
  const proximo = siguiente === undefined ? undefined : pasos[siguiente];
  return (
    <section className="mt-5 rounded-xl border border-teal-100 bg-teal-50/40 p-5">
      <h3 className="text-lg font-semibold text-slate-900">{titulo}</h3>
      <ol
        aria-label="Pasos para conectar Mercado Pago"
        className="mt-4 grid gap-2 sm:grid-cols-3"
      >
        {pasos.map((paso, indice) => {
          const Icono = ICONO_PASO[paso.estado];
          return (
            <li
              key={paso.nombre}
              data-signo="bien"
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${COLOR_PASO[paso.estado]}`}
            >
              <Icono size={18} aria-hidden className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                <span className="block font-medium">
                  {indice + 1}. {paso.nombre}
                </span>
                <span className="block text-xs opacity-80">
                  {paso.estado === "problema" ? "con problema" : paso.estado}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label="Avance de la conexión con Mercado Pago"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance}
      >
        <div
          className="h-full rounded-full bg-teal-600"
          style={{ width: `${avance}%` }}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-600">
          {proximo
            ? `Próximo: ${proximo.nombre}. ${proximo.detalle}`
            : "En Ventas elegí «Mercado Pago» al cobrar y mostrale el QR al cliente."}
        </p>
        {siguiente === 0 ? (
          <Boton
            variante="primario"
            icono={<Link2 size={15} aria-hidden />}
            disabled={ocupado || !datos.disponible}
            onClick={onConectar}
          >
            {datos.conexion ? "Volver a conectar" : "Conectar con Mercado Pago"}
          </Boton>
        ) : siguiente === 1 ? (
          <Boton
            variante="primario"
            icono={<ArrowRight size={15} aria-hidden />}
            disabled={ocupado}
            onClick={onSucursales}
          >
            Continuar: Activar las sucursales
          </Boton>
        ) : (
          <Boton
            variante="primario"
            icono={<ShoppingCart size={15} aria-hidden />}
            onClick={onVender}
          >
            Ir a Ventas
          </Boton>
        )}
      </div>
      {siguiente === 0 ? (
        datos.disponible ? (
          <p className="mt-3 flex items-start gap-2 text-xs text-slate-500">
            <ShieldCheck size={14} aria-hidden className="mt-px shrink-0" />
            Te llevamos a la página de Mercado Pago y volvés acá al terminar. Tu
            contraseña la ve sólo Mercado Pago y podés desconectar la cuenta
            cuando quieras.
          </p>
        ) : (
          <p className="mt-3 text-sm text-amber-800">
            Todavía no se puede conectar: falta configurar la aplicación de
            Mercado Pago en el servidor. Avisale al soporte de Farmatec.
          </p>
        )
      ) : null}
    </section>
  );
}

/**
 * Pestaña Mercado Pago de Organización (SISTEMA-136): cada farmacia conecta su
 * cuenta y elige en qué sucursales cobra con QR, paso a paso y sin ayuda.
 */
export function MercadoPagoConfiguracion({
  token,
  organizationId,
}: {
  token: string;
  organizationId: string;
}) {
  const [datos, setDatos] = useRecordado<ConfiguracionMp>(
    "configuracion-de-mercado-pago",
  );
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [sucursal, setSucursal] = useState<Sucursal>();
  const [desconectar, setDesconectar] = useState(false);
  // Qué impide desconectar (SISTEMA-182): se consulta al abrir el diálogo.
  const [pendientes, setPendientes] = useState<PendientesDeCuentaMp>();
  useEffect(() => {
    if (!desconectar) return;
    let vigente = true;
    setPendientes(undefined);
    void mercadoPagoApi
      .pendientesDeCuenta(token, organizationId)
      .then((lista) => {
        if (vigente) setPendientes(lista);
      })
      .catch(() => {
        // Sin la lista, el botón igual avisa si no se puede.
      });
    return () => {
      vigente = false;
    };
  }, [desconectar, token, organizationId]);
  const hayPendientes = Boolean(
    pendientes && (pendientes.enVentas || pendientes.pedidos.length),
  );
  const [sinAcceso, setSinAcceso] = useState("");
  const navegar = useNavigate();

  useEffect(() => {
    let activo = true;
    const permiso = tomarPermiso(window.sessionStorage, organizationId);
    const cargar = () =>
      mercadoPagoApi.configuracion(token, organizationId).then((valor) => {
        if (activo) setDatos(valor);
      });
    void (async () => {
      if (permiso?.rechazado && activo)
        setError(
          "No se dio el permiso en Mercado Pago, así que la cuenta no quedó conectada.",
        );
      if (permiso?.code && permiso.state)
        try {
          const valor = await mercadoPagoApi.vincular(token, organizationId, {
            code: permiso.code,
            state: permiso.state,
          });
          // El permiso ya se usó: se muestra aunque el efecto se haya repetido.
          setDatos(valor);
          setAviso("Cuenta de Mercado Pago conectada.");
          return;
        } catch (causa) {
          setError(mensajeDe(causa));
        }
      await cargar().catch((causa: unknown) => {
        if (activo) setSinAcceso(mensajeDe(causa));
      });
    })();
    return () => {
      activo = false;
    };
  }, [token, organizationId, setDatos]);

  const hacer = async (
    accion: () => Promise<ConfiguracionMp>,
    listo: string,
  ) => {
    if (ocupado) return false;
    setOcupado(true);
    setError("");
    try {
      setDatos(await accion());
      setAviso(listo);
      return true;
    } catch (causa) {
      setError(mensajeDe(causa));
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const conectar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    try {
      const { url } = await mercadoPagoApi.conectar(token, organizationId);
      anotarFarmacia(window.sessionStorage, organizationId);
      window.location.assign(url);
    } catch (causa) {
      setError(mensajeDe(causa));
      setOcupado(false);
    }
  };

  const encabezado = (
    <>
      <h2 className="flex items-center gap-2 font-semibold">
        <IconoMercadoPago className="h-5 w-auto text-teal-700" />
        Mercado Pago
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        Cobrá en Ventas con un QR por el importe exacto y en la tienda online
        con tarjeta o con la cuenta de Mercado Pago. La plata entra en la cuenta
        de la empresa y la venta se registra sola.
      </p>
    </>
  );
  if (!datos?.habilitado)
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        {encabezado}
        <p role="status" className="mt-5 text-sm text-slate-600">
          {datos
            ? "Tu empresa todavía no tiene habilitado el cobro con Mercado Pago. Pedíselo a Farmatec y vas a poder conectarlo desde acá."
            : sinAcceso || (
                <Espera>Revisando la conexión con Mercado Pago…</Espera>
              )}
        </p>
      </section>
    );
  const { conexion } = datos;
  const revincular = conexion?.estado === "REVINCULAR";
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      {aviso && (
        <StatusToast key={aviso} message={aviso} onClose={() => setAviso("")} />
      )}
      {encabezado}
      {conexion?.esPrueba ? (
        <p className="mt-3 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-900">
          Cuenta de prueba: los cobros no mueven plata real
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </p>
      ) : null}
      <GuiaMercadoPago
        datos={datos}
        ocupado={ocupado}
        onConectar={() => void conectar()}
        onSucursales={() => setSucursal(datos.sucursales.find((s) => !s.alta))}
        onVender={() => void navegar("/?pagina=ventas")}
      />
      {conexion ? (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Cuenta conectada</p>
              <p className="truncate text-sm font-semibold text-slate-800">
                {conexion.nombre ?? conexion.cuenta}
              </p>
            </div>
            <Boton
              icono={<Link2Off size={15} aria-hidden />}
              disabled={ocupado}
              onClick={() => {
                setError("");
                setDesconectar(true);
              }}
            >
              Desconectar
            </Boton>
          </div>
          <CatalogoConMercadoPago
            conexion={conexion}
            ocupado={ocupado}
            onCambiar={(habilitar) =>
              void hacer(
                () =>
                  mercadoPagoApi.cambiarCatalogo(
                    token,
                    organizationId,
                    habilitar,
                  ),
                habilitar
                  ? "La cuenta ya puede cobrar en la tienda online."
                  : "La tienda online ya no cobra con esta cuenta. Los pagos en curso terminan igual.",
              )
            }
            onProbar={async () => {
              setError("");
              try {
                const prueba = await mercadoPagoApi.probar(
                  token,
                  organizationId,
                );
                setAviso(
                  prueba.conClavePublica
                    ? `Conexión correcta con ${prueba.nombre ?? prueba.cuenta}. No se hizo ningún cargo.`
                    : "La cuenta responde, pero falta la clave pública: tocá «Volver a conectar».",
                );
              } catch (causa) {
                setError(mensajeDe(causa));
              }
            }}
          />
          <h3 className="mt-5 font-semibold">Sucursales</h3>
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {datos.sucursales.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <Building2
                  size={17}
                  aria-hidden
                  className="shrink-0 text-teal-700"
                />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-semibold text-slate-800">
                    {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.activa
                      ? "Cobra con QR"
                      : item.alta
                        ? "El cobro con QR está apagado"
                        : "Falta confirmar la dirección para cobrar con QR"}
                  </p>
                </div>
                {item.alta ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.activa}
                    aria-label={`Cobrar con QR en ${item.name}`}
                    disabled={ocupado}
                    onClick={() =>
                      void hacer(
                        () =>
                          mercadoPagoApi.cambiarSucursal(
                            token,
                            organizationId,
                            item.id,
                            !item.activa,
                          ),
                        item.activa
                          ? `${item.name} ya no cobra con QR.`
                          : `${item.name} cobra con QR.`,
                      )
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60 ${item.activa ? "bg-teal-600" : "bg-slate-300"}`}
                  >
                    <span
                      className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${item.activa ? "left-[22px]" : "left-0.5"}`}
                    />
                  </button>
                ) : (
                  <Boton
                    variante="suave"
                    icono={<MapPin size={15} aria-hidden />}
                    disabled={ocupado || revincular}
                    onClick={() => setSucursal(item)}
                  >
                    Activar cobro con QR
                  </Boton>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {sucursal ? (
        <AltaDeSucursal
          token={token}
          organizationId={organizationId}
          sucursal={sucursal}
          provincias={datos.provincias}
          ocupado={ocupado}
          error={error}
          onCerrar={() => {
            setError("");
            setSucursal(undefined);
          }}
          onGuardar={(ubicacion) =>
            void hacer(
              () =>
                mercadoPagoApi.activarSucursal(
                  token,
                  organizationId,
                  sucursal.id,
                  ubicacion,
                ),
              `${sucursal.name} ya puede cobrar con QR.`,
            ).then((bien) => {
              if (bien) setSucursal(undefined);
            })
          }
        />
      ) : null}
      {desconectar && conexion ? (
        <VentanaPopup
          titulo="Desconectar Mercado Pago"
          icono={<Link2Off size={20} aria-hidden />}
          ancho="640px"
          ocupado={ocupado}
          onCerrar={() => setDesconectar(false)}
          pie={
            <>
              <Boton
                icono={<X size={15} aria-hidden />}
                tecla="Esc"
                disabled={ocupado}
                onClick={() => setDesconectar(false)}
              >
                Cancelar
              </Boton>
              <Boton
                variante="peligro"
                icono={<Link2Off size={15} aria-hidden />}
                disabled={ocupado || hayPendientes}
                onClick={() =>
                  void hacer(
                    () => mercadoPagoApi.desconectar(token, organizationId),
                    "Cuenta de Mercado Pago desconectada.",
                    // Si no se pudo, el diálogo queda abierto con el motivo
                    // (SISTEMA-182: el aviso quedaba arriba, lejos del botón).
                  ).then((bien) => {
                    if (bien) setDesconectar(false);
                  })
                }
              >
                Desconectar
              </Boton>
            </>
          }
        >
          <p className="text-sm text-slate-600">
            Ninguna sucursal va a poder cobrar con QR hasta que vuelvas a
            conectar una cuenta. Las ventas ya cobradas no cambian, pero
            mientras tanto no se pueden devolver por Mercado Pago desde acá.
          </p>
          {hayPendientes && pendientes ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-semibold">No se puede desconectar todavía:</p>
              <ul className="mt-2 flex flex-col gap-2">
                {pendientes.enVentas ? (
                  <li>
                    Hay cobros con QR sin venta o devoluciones pendientes:
                    resolvelos en Ventas.
                  </li>
                ) : null}
                {pendientes.pedidos.map((item) => (
                  <li
                    key={item.orderId}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="min-w-0 flex-1 basis-40">
                      {item.texto}
                    </span>
                    {/* Un cobro en curso se cierra solo y ese pedido no se
                        ve en la lista: no hay nada para abrir. */}
                    {item.tipo !== "COBRO_EN_CURSO" ? (
                      <Boton
                        icono={<ExternalLink size={15} aria-hidden />}
                        onClick={() =>
                          navegar(`/?pagina=catalogo&pedido=${item.orderId}`)
                        }
                      >
                        Ver pedido
                      </Boton>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {error}
            </p>
          ) : null}
        </VentanaPopup>
      ) : null}
    </section>
  );
}

/**
 * Cobro en el catálogo online con la misma cuenta (SISTEMA-179). Es aparte de
 * las cajas QR: no hace falta ninguna sucursal activada para cobrar online.
 */
function CatalogoConMercadoPago({
  conexion,
  ocupado,
  onCambiar,
  onProbar,
}: {
  conexion: NonNullable<ConfiguracionMp["conexion"]>;
  ocupado: boolean;
  onCambiar: (habilitar: boolean) => void;
  onProbar: () => Promise<void>;
}) {
  const [probando, setProbando] = useState(false);
  const estado = !conexion.conClavePublica
    ? "Falta la clave pública: tocá «Volver a conectar» y Mercado Pago la envía."
    : conexion.estado === "REVINCULAR"
      ? "Mercado Pago pide volver a conectar la cuenta."
      : conexion.catalogo
        ? "Cobra con tarjeta y con Mercado Pago en la tienda. Elegí qué ofrecer en Tienda online → Formas de pago."
        : "Apagado: la tienda no cobra con esta cuenta.";
  return (
    <>
      <h3 className="mt-5 font-semibold">Tienda online</h3>
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-3">
        <Store size={17} aria-hidden className="shrink-0 text-teal-700" />
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-sm font-semibold text-slate-800">
            Habilitar en la tienda online
          </p>
          <p
            className={`text-xs ${conexion.catalogo && conexion.conClavePublica ? "text-emerald-700" : "text-slate-500"}`}
          >
            {estado}
          </p>
        </div>
        <Boton
          icono={<PlugZap size={15} aria-hidden />}
          disabled={ocupado || probando}
          ayuda="Consulta la cuenta en Mercado Pago sin hacer ningún cargo."
          onClick={() => {
            setProbando(true);
            void onProbar().finally(() => setProbando(false));
          }}
        >
          {probando ? "Probando…" : "Probar conexión"}
        </Boton>
        <button
          type="button"
          role="switch"
          aria-checked={conexion.catalogo}
          aria-label="Habilitar Mercado Pago en la tienda online"
          disabled={
            ocupado || (!conexion.catalogo && !conexion.conClavePublica)
          }
          onClick={() => onCambiar(!conexion.catalogo)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60 ${conexion.catalogo ? "bg-teal-600" : "bg-slate-300"}`}
        >
          <span
            className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${conexion.catalogo ? "left-[22px]" : "left-0.5"}`}
          />
        </button>
      </div>
    </>
  );
}

function AltaDeSucursal({
  token,
  organizationId,
  sucursal,
  provincias,
  ocupado,
  error,
  onCerrar,
  onGuardar,
}: {
  token: string;
  organizationId: string;
  sucursal: Sucursal;
  provincias: string[];
  ocupado: boolean;
  error: string;
  onCerrar: () => void;
  onGuardar: (ubicacion: UbicacionMp) => void;
}) {
  const [ubicacion, setUbicacion] = useState<Partial<UbicacionMp>>(
    () =>
      sucursal.ubicacion ?? {
        ...separarDireccion(sucursal.address),
        provincia: opcionParecida(provincias, sucursal.province),
      },
  );
  const [ciudades, setCiudades] = useState<string[]>([]);
  const [errorCiudades, setErrorCiudades] = useState("");
  const cambiar = (cambio: Partial<UbicacionMp>) =>
    setUbicacion((actual) => ({ ...actual, ...cambio }));

  const { provincia } = ubicacion;
  useEffect(() => {
    if (!provincia) return;
    let activo = true;
    setCiudades([]);
    setErrorCiudades("");
    void mercadoPagoApi
      .ciudades(token, organizationId, provincia)
      .then(({ ciudades: lista }) => {
        if (!activo) return;
        setCiudades(lista);
        setUbicacion((actual) => ({
          ...actual,
          ciudad:
            (actual.ciudad && lista.includes(actual.ciudad)
              ? actual.ciudad
              : undefined) ?? opcionParecida(lista, sucursal.city),
        }));
      })
      .catch((causa: unknown) => {
        if (activo) setErrorCiudades(mensajeDe(causa));
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, provincia, sucursal.city]);

  const falta = faltaEnUbicacion(ubicacion);
  // Estable: si cambiara en cada letra, el mapa volvería a centrarse.
  const { latitud, longitud } = ubicacion;
  const punto = useMemo(
    () =>
      latitud !== undefined && longitud !== undefined
        ? [
            {
              id: sucursal.id,
              latitude: latitud,
              longitude: longitud,
              titulo: sucursal.name,
            },
          ]
        : [],
    [latitud, longitud, sucursal.id, sucursal.name],
  );
  const [avisoUbicacion, setAvisoUbicacion] = useState("");
  const [buscando, setBuscando] = useState(false);
  // Lo escrito a mano no lo pisa un toque en el mapa; el botón completa todo.
  const [aMano, setAMano] = useState(() =>
    Boolean(ubicacion.calle && ubicacion.numero),
  );
  const pedido = useRef(0);
  useEffect(
    () => () => {
      pedido.current += 1;
    },
    [],
  );
  const completar = async (
    punto: { latitud: number; longitud: number },
    { todo, aviso }: { todo: boolean; aviso: string },
  ) => {
    cambiar(punto);
    setAvisoUbicacion(aviso);
    // Un pedido anterior que todavía no contestó ya no cuenta.
    const este = ++pedido.current;
    if (!todo && aMano) return setBuscando(false);
    setBuscando(true);
    const direccion = await mercadoPagoApi
      .direccion(token, organizationId, punto)
      .then((respuesta) => respuesta.direccion)
      .catch(() => null);
    if (pedido.current !== este) return;
    setBuscando(false);
    if (!direccion?.calle)
      setAvisoUbicacion("No encontramos la dirección: escribila a mano.");
    if (!direccion) return;
    setAMano(false);
    setUbicacion((actual) =>
      completarConElPunto(actual, direccion, sucursal.address),
    );
  };
  const usarMiUbicacion = () => {
    const este = ++pedido.current;
    const sinUbicacion = () => {
      if (pedido.current !== este) return;
      setBuscando(false);
      setAvisoUbicacion(
        "El navegador no dio la ubicación. Tocá el local en el mapa y se completa solo.",
      );
    };
    if (!navigator.geolocation) return sinUbicacion();
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (pedido.current !== este) return;
        void completar(
          {
            latitud: Number(coords.latitude.toFixed(6)),
            longitud: Number(coords.longitude.toFixed(6)),
          },
          {
            todo: true,
            // Una PC sin GPS ni wifi da la ubicación de su proveedor de internet.
            aviso:
              coords.accuracy > PRECISION_METROS
                ? "La ubicación de esta PC es aproximada. Si el local no está ahí, tocalo en el mapa y se corrige solo."
                : "",
          },
        );
      },
      sinUbicacion,
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const campo =
    "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50";
  return (
    <VentanaPopup
      titulo={`Cobrar con QR en ${sucursal.name}`}
      subtitulo="Mercado Pago pide la ubicación exacta de la empresa: la usa para los impuestos."
      icono={<MapPin size={20} aria-hidden />}
      ocupado={ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <span aria-live="polite" className="mr-auto text-sm text-slate-500">
            {buscando ? "Buscando la dirección…" : falta}
          </span>
          <Boton
            icono={<X size={15} aria-hidden />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} aria-hidden />}
            disabled={ocupado || buscando || Boolean(falta)}
            onClick={() => onGuardar(ubicacion as UbicacionMp)}
          >
            {ocupado ? "Activando…" : "Activar cobro con QR"}
          </Boton>
        </>
      }
    >
      {error || errorCiudades ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error || errorCiudades}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="text-sm">
          <p>Provincia</p>
          <div className="mt-1">
            <ProductFilterSelect
              compact
              label="Provincia"
              value={provincia ?? ""}
              disabled={ocupado}
              icon={<MapPin size={16} aria-hidden />}
              options={[
                ...(provincia
                  ? []
                  : [{ value: "", label: "Elegí la provincia" }]),
                ...provincias.map((nombre) => ({
                  value: nombre,
                  label: nombre,
                })),
              ]}
              onChange={(valor) =>
                cambiar({ provincia: valor || undefined, ciudad: undefined })
              }
            />
          </div>
        </div>
        <div className="text-sm">
          <p>Ciudad o barrio</p>
          <div className="mt-1">
            <SearchableSaleSelect
              floatingOptions
              disabled={ocupado || !ciudades.length}
              label="Ciudad o barrio"
              value={ubicacion.ciudad ?? ""}
              options={ciudades.map((nombre) => ({
                value: nombre,
                label: nombre,
              }))}
              onChange={(valor) => cambiar({ ciudad: valor || undefined })}
            />
          </div>
        </div>
        <label className="text-sm">
          Calle
          <input
            className={campo}
            value={ubicacion.calle ?? ""}
            maxLength={120}
            disabled={ocupado}
            onChange={(event) => {
              setAMano(true);
              cambiar({ calle: event.target.value });
            }}
          />
        </label>
        <label className="text-sm">
          Número
          <input
            className={campo}
            value={ubicacion.numero ?? ""}
            maxLength={20}
            disabled={ocupado}
            onChange={(event) => {
              setAMano(true);
              cambiar({ numero: event.target.value });
            }}
          />
        </label>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            Tocá el mapa donde está el local
            {avisoUbicacion ? (
              <span role="status" className="block text-xs text-amber-800">
                {avisoUbicacion}
              </span>
            ) : null}
          </p>
          <Boton
            icono={<LocateFixed size={15} aria-hidden />}
            disabled={ocupado || buscando}
            onClick={usarMiUbicacion}
          >
            Estoy en el local
          </Boton>
        </div>
        <Suspense
          fallback={
            <p className="aparece-si-tarda grid h-72 place-items-center rounded-xl border border-slate-200 text-sm text-slate-500">
              Cargando el mapa…
            </p>
          }
        >
          <Mapa
            puntos={punto}
            onTocarMapa={({ latitude, longitude }) =>
              void completar(
                { latitud: latitude, longitud: longitude },
                { todo: false, aviso: "" },
              )
            }
          />
        </Suspense>
      </div>
    </VentanaPopup>
  );
}
