import { useEffect, useId, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ExternalLink,
  KeyRound,
  Link2,
  Link2Off,
  PlugZap,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { Espera } from "./espera";
import {
  cobrosOnlineApi,
  type ClavesDeCobros,
  type ConexionDeCobros,
  type ProveedorDeCobros,
} from "./lib/cobros-online-api";
import {
  PROVEEDORES_DE_COBRO,
  clavesGuardadas,
  clavesParaEnviar,
  faltaEnClaves,
  pasosDeCobro,
} from "./lib/cobros-online";
import type { PendientesDeCuentaMp } from "./lib/mercado-pago-api";
import { useRecordado } from "./lib/recordado";
import { PasosDeConexion } from "./pasos-de-conexion";
import { StatusToast } from "./status-toast";
import { field } from "./supplier-payables/dialog";
import { VentanaPopup } from "./ventana-popup";

const mensajeDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar.";

/**
 * MODO y Payway en Organización → Medios de cobro (SISTEMA-225): cada empresa
 * carga las claves de su cuenta, sin ayuda. Las prueba el servidor antes de
 * guardarlas y nunca vuelven a la pantalla.
 */
export function ConexionDeCobrosConfiguracion({
  token,
  organizationId,
  proveedor,
}: {
  token: string;
  organizationId: string;
  proveedor: ProveedorDeCobros;
}) {
  const {
    nombre,
    icono: Icono,
    para,
    comoSePiden,
  } = PROVEEDORES_DE_COBRO[proveedor];
  const [datos, setDatos] = useRecordado<ConexionDeCobros>(
    `cobros-online:${proveedor}`,
  );
  const [ocupado, setOcupado] = useState<"" | "conectar" | "probar" | "otro">(
    "",
  );
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [sinAcceso, setSinAcceso] = useState("");
  const [cambiando, setCambiando] = useState(false);
  const [desconectar, setDesconectar] = useState(false);

  useEffect(() => {
    let activo = true;
    void cobrosOnlineApi
      .leer(token, organizationId, proveedor)
      .then((valor) => {
        if (activo) setDatos(valor);
      })
      .catch((causa: unknown) => {
        if (activo) setSinAcceso(mensajeDe(causa));
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, proveedor, setDatos]);

  const hacer = async (
    que: "conectar" | "probar" | "otro",
    accion: () => Promise<ConexionDeCobros>,
    listo: string,
  ) => {
    if (ocupado) return false;
    setOcupado(que);
    setError("");
    try {
      setDatos(await accion());
      setAviso(listo);
      return true;
    } catch (causa) {
      setError(mensajeDe(causa));
      return false;
    } finally {
      setOcupado("");
    }
  };

  const encabezado = (
    <>
      <h2 className="flex items-center gap-2 font-semibold">
        <Icono size={20} aria-hidden className="text-teal-700" />
        {nombre}
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-slate-500">{para}</p>
    </>
  );
  if (!datos?.habilitado)
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        {encabezado}
        <p role="status" className="mt-5 text-sm text-slate-600">
          {datos
            ? `Tu empresa todavía no tiene habilitado ${nombre}. Pedíselo a Farmatec y vas a poder conectarlo desde acá.`
            : sinAcceso || <Espera>Revisando la conexión con {nombre}…</Espera>}
        </p>
      </section>
    );
  const { conexion } = datos;
  const guia = pasosDeCobro(datos);
  const pedirClaves = !conexion || conexion.estado === "REVINCULAR";
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      {aviso ? (
        <StatusToast key={aviso} message={aviso} onClose={() => setAviso("")} />
      ) : null}
      {encabezado}
      {datos.entorno === "PRUEBA" ? (
        <p className="mt-3 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-900">
          Este sistema es de prueba: acepta sólo cuentas de prueba y no mueve
          plata real
        </p>
      ) : null}
      {error && !desconectar ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </p>
      ) : null}
      <section className="mt-5 rounded-xl border border-teal-100 bg-teal-50/40 p-5">
        <h3 className="text-lg font-semibold text-slate-900">{guia.titulo}</h3>
        <PasosDeConexion pasos={guia.pasos} con={nombre} />
        <p className="mt-4 max-w-3xl text-sm text-slate-600">{guia.proximo}</p>
      </section>

      {conexion ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-3">
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-xs text-slate-500">Cuenta conectada</p>
            <p className="truncate text-sm font-semibold text-slate-800">
              {conexion.cuenta}
            </p>
          </div>
          <Boton
            icono={<PlugZap size={15} aria-hidden />}
            disabled={Boolean(ocupado)}
            ayuda={`Prueba las claves con ${nombre} sin hacer ningún cargo.`}
            onClick={() =>
              void hacer(
                "probar",
                () => cobrosOnlineApi.probar(token, organizationId, proveedor),
                `${nombre} aceptó las claves. No se hizo ningún cargo.`,
              )
            }
          >
            {ocupado === "probar" ? "Probando…" : "Probar conexión"}
          </Boton>
          {pedirClaves ? null : (
            <Boton
              icono={<KeyRound size={15} aria-hidden />}
              disabled={Boolean(ocupado)}
              aria-expanded={cambiando}
              onClick={() => {
                setError("");
                setCambiando(!cambiando);
              }}
            >
              Cambiar claves
            </Boton>
          )}
          <Boton
            icono={<Link2Off size={15} aria-hidden />}
            disabled={Boolean(ocupado)}
            onClick={() => {
              setError("");
              setDesconectar(true);
            }}
          >
            Desconectar
          </Boton>
        </div>
      ) : null}

      {pedirClaves || cambiando ? (
        <ClavesDeLaCuenta
          // Al cambiar la cuenta guardada, el formulario arranca de nuevo.
          key={`${conexion?.cuenta ?? ""}:${conexion?.verificadaAt ?? ""}`}
          datos={datos}
          conectando={ocupado === "conectar"}
          ocupado={Boolean(ocupado)}
          onCancelar={cambiando ? () => setCambiando(false) : undefined}
          onConectar={(claves) =>
            void hacer(
              "conectar",
              () =>
                cobrosOnlineApi.conectar(
                  token,
                  organizationId,
                  proveedor,
                  claves,
                ),
              `Cuenta de ${nombre} conectada. No se hizo ningún cargo.`,
            ).then((bien) => {
              if (bien) setCambiando(false);
            })
          }
        />
      ) : null}

      {conexion && datos.cobraEnLaTienda ? (
        <CobrarEnLaTienda
          nombre={nombre}
          conexion={conexion}
          ocupado={Boolean(ocupado)}
          onCambiar={(habilitar) =>
            void hacer(
              "otro",
              () =>
                cobrosOnlineApi.cambiarTienda(
                  token,
                  organizationId,
                  proveedor,
                  habilitar,
                ),
              habilitar
                ? `La cuenta ya puede cobrar. Prendé ${nombre} en Tienda online → Configuración → Cobros.`
                : `La tienda ya no cobra con ${nombre}. Los pagos en curso terminan igual.`,
            )
          }
        />
      ) : null}

      {conexion ? null : (
        <section className="mt-5 rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-900">
            ¿Todavía no tenés las claves?
          </h3>
          <ol className="mt-3 flex max-w-3xl list-decimal flex-col gap-2 pl-5 text-sm text-slate-600">
            {comoSePiden.map((paso) => (
              <li key={paso}>{paso}</li>
            ))}
          </ol>
        </section>
      )}

      {desconectar && conexion ? (
        <Desconectar
          token={token}
          organizationId={organizationId}
          proveedor={proveedor}
          ocupado={Boolean(ocupado)}
          error={error}
          onCerrar={() => {
            setError("");
            setDesconectar(false);
          }}
          onDesconectar={() =>
            void hacer(
              "otro",
              () =>
                cobrosOnlineApi.desconectar(token, organizationId, proveedor),
              `Cuenta de ${nombre} desconectada.`,
            ).then((bien) => {
              if (bien) setDesconectar(false);
            })
          }
        />
      ) : null}
    </section>
  );
}

/** Los datos que dio el proveedor. Se prueban antes de guardarlos. */
function ClavesDeLaCuenta({
  datos,
  conectando,
  ocupado,
  onConectar,
  onCancelar,
}: {
  datos: ConexionDeCobros;
  conectando: boolean;
  ocupado: boolean;
  onConectar: (claves: ClavesDeCobros) => void;
  onCancelar?: () => void;
}) {
  const id = useId();
  const { proveedor, conexion } = datos;
  const { nombre, campos } = PROVEEDORES_DE_COBRO[proveedor];
  const [escritas, setEscritas] = useState<ClavesDeCobros>(() =>
    clavesGuardadas(conexion),
  );
  const [falta, setFalta] = useState("");
  return (
    <form
      className="mt-5 rounded-xl border border-slate-200 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const problema = faltaEnClaves(proveedor, escritas, conexion);
        setFalta(problema ?? "");
        if (!problema) onConectar(clavesParaEnviar(proveedor, escritas));
      }}
    >
      <h3 className="font-semibold text-slate-900">
        {conexion ? `Claves de ${nombre}` : `Conectar la cuenta de ${nombre}`}
      </h3>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {campos.map(({ clave, etiqueta, ayuda, secreto }) => {
          const guardada =
            secreto && conexion?.cuenta === escritas.cuenta.trim();
          return (
            <label
              key={clave}
              className="block text-sm font-medium text-slate-700"
            >
              {etiqueta}
              <input
                // Sin que el navegador ofrezca guardarla como la clave de acceso.
                type={secreto ? "password" : "text"}
                autoComplete={secreto ? "new-password" : "off"}
                spellCheck={false}
                maxLength={200}
                value={escritas[clave] ?? ""}
                disabled={ocupado}
                placeholder={guardada ? "Guardada" : undefined}
                aria-describedby={`${id}-${clave}`}
                onChange={(event) =>
                  setEscritas({ ...escritas, [clave]: event.target.value })
                }
                className={`${field} mt-1 font-normal`}
              />
              <span
                id={`${id}-${clave}`}
                className="mt-1 block text-xs font-normal text-slate-500"
              >
                {guardada ? "Dejala vacía para no cambiarla." : ayuda}
              </span>
            </label>
          );
        })}
      </div>
      {falta ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {falta}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="flex max-w-xl items-start gap-2 text-xs text-slate-500">
          <ShieldCheck size={14} aria-hidden className="mt-px shrink-0" />
          Al conectar probamos los datos con {nombre} sin cobrar nada. La clave
          queda cifrada: nadie la puede volver a ver, tampoco Farmatec.
        </p>
        <div className="flex flex-wrap gap-2">
          {onCancelar ? (
            <Boton
              icono={<X size={15} aria-hidden />}
              disabled={ocupado}
              onClick={onCancelar}
            >
              Cancelar
            </Boton>
          ) : null}
          <Boton
            type="submit"
            variante="primario"
            icono={<Link2 size={15} aria-hidden />}
            disabled={ocupado}
          >
            {conectando
              ? "Probando las claves…"
              : conexion
                ? "Guardar y probar"
                : `Conectar ${nombre}`}
          </Boton>
        </div>
      </div>
    </form>
  );
}

function CobrarEnLaTienda({
  nombre,
  conexion,
  ocupado,
  onCambiar,
}: {
  nombre: string;
  conexion: NonNullable<ConexionDeCobros["conexion"]>;
  ocupado: boolean;
  onCambiar: (habilitar: boolean) => void;
}) {
  const navegar = useNavigate();
  const { catalogo } = conexion;
  const caida = conexion.estado === "REVINCULAR";
  let estado: ReactNode = "Apagado: la tienda no cobra con esta cuenta.";
  if (caida) estado = `${nombre} rechazó las claves: volvé a cargarlas.`;
  else if (catalogo)
    estado = `Elegí si ofrecer ${nombre} en Tienda online → Configuración → Cobros.`;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-3">
      <Store size={17} aria-hidden className="shrink-0 text-teal-700" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-semibold text-slate-800">
          Cobrar en la tienda online
        </p>
        <p
          className={`text-xs ${catalogo && !caida ? "text-emerald-700" : "text-slate-500"}`}
        >
          {estado}
        </p>
      </div>
      {catalogo && !caida ? (
        <Boton
          icono={<ExternalLink size={15} aria-hidden />}
          onClick={() => void navegar("/?pagina=catalogo")}
        >
          Ir a Tienda online
        </Boton>
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={catalogo}
        aria-label={`Cobrar con ${nombre} en la tienda online`}
        disabled={ocupado || (caida && !catalogo)}
        onClick={() => onCambiar(!catalogo)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60 ${catalogo ? "bg-teal-600" : "bg-slate-300"}`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${catalogo ? "left-[22px]" : "left-0.5"}`}
        />
      </button>
    </div>
  );
}

/** Confirma y, si hay pagos sin terminar, dice cuáles y qué hacer. */
function Desconectar({
  token,
  organizationId,
  proveedor,
  ocupado,
  error,
  onCerrar,
  onDesconectar,
}: {
  token: string;
  organizationId: string;
  proveedor: ProveedorDeCobros;
  ocupado: boolean;
  error: string;
  onCerrar: () => void;
  onDesconectar: () => void;
}) {
  const { nombre } = PROVEEDORES_DE_COBRO[proveedor];
  const navegar = useNavigate();
  const [pedidos, setPedidos] = useState<PendientesDeCuentaMp["pedidos"]>([]);
  useEffect(() => {
    let vigente = true;
    void cobrosOnlineApi
      .pendientes(token, organizationId, proveedor)
      .then((lista) => {
        if (vigente) setPedidos(lista.pedidos);
      })
      .catch(() => {
        // Sin la lista, el botón igual avisa si no se puede.
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, proveedor]);
  return (
    <VentanaPopup
      titulo={`Desconectar ${nombre}`}
      icono={<Link2Off size={20} aria-hidden />}
      ancho="640px"
      ocupado={ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          <Boton
            icono={<X size={15} aria-hidden />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            icono={<Link2Off size={15} aria-hidden />}
            disabled={ocupado || pedidos.length > 0}
            onClick={onDesconectar}
          >
            Desconectar
          </Boton>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        La tienda online deja de cobrar con {nombre} y se borran las claves
        guardadas. Las ventas ya cobradas no cambian, pero mientras tanto no se
        pueden devolver por {nombre} desde acá.
      </p>
      {pedidos.length ? (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">No se puede desconectar todavía:</p>
          <ul className="mt-2 flex flex-col gap-2">
            {pedidos.map((item) => (
              <li
                key={item.orderId}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="min-w-0 flex-1 basis-40">{item.texto}</span>
                {/* Un cobro en curso se cierra solo y ese pedido no está en la
                    lista: no hay nada para abrir. */}
                {item.tipo !== "COBRO_EN_CURSO" ? (
                  <Boton
                    icono={<ExternalLink size={15} aria-hidden />}
                    onClick={() =>
                      void navegar(`/?pagina=catalogo&pedido=${item.orderId}`)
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
  );
}
