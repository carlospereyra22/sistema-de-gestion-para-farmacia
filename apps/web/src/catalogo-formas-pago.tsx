import { useEffect, useState, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CircleDashed,
  CreditCard,
  Landmark,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Wallet,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Boton } from "./boton";
import { Interruptor } from "./catalogo-configuracion";
import { DataTable, DataTableCell, DataTableRow } from "./data-table";
import { ProductFilterSelect } from "./product-filter-select";
import {
  getFormasDePagoCatalogo,
  guardarFormasDePagoCatalogo,
  verificarCuotasCatalogo,
  type DatosDeTransferencia,
  type FormaDelCatalogo,
  type FormasDePagoCatalogo,
  type FormasDePagoParaGuardar,
  type ProveedorDeCobro,
} from "./lib/catalogo-online-api";
import {
  AYUDA_FORMA,
  avisoAlias,
  avisoCbu,
  cbuLegible,
  cuentasParaGuardar,
  cuentasQueCobran,
  cuentaVacia,
  digitosCbu,
  estadoDeConexion,
  firmaDeFormas,
  GRUPOS_DE_FORMAS,
  MAXIMO_CUENTAS,
  OPCIONES_DE_TOPE,
  planesQueSeOfrecen,
  problemaDeFormasDePago,
  SECCION_DE_PROVEEDOR,
  TITULO_FORMA,
} from "./lib/catalogo-formas-pago";
import { nombreDeQuienCobra } from "./lib/cobro-online";
import { avisoCuit, digitosCuit, formatearCuit } from "./lib/cuit";
import { useBorrador } from "./lib/use-borrador";
import { CatalogoConvenios } from "./catalogo-convenios";

const campo =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50";

type Interruptores = Pick<
  FormasDePagoParaGuardar,
  | "cashEnabled"
  | "transferEnabled"
  | "cardEnabled"
  | "mercadoPagoEnabled"
  | "modoEnabled"
>;

const CLAVE: Record<FormaDelCatalogo, keyof Interruptores> = {
  CASH: "cashEnabled",
  TRANSFER: "transferEnabled",
  CARD: "cardEnabled",
  MERCADO_PAGO: "mercadoPagoEnabled",
  MODO: "modoEnabled",
};

/** Cómo se ve una cuenta guardada al editarla: CBU en grupos y CUIT con guiones. */
const cuentaParaEditar = (
  cuenta: DatosDeTransferencia,
): DatosDeTransferencia => ({
  ...cuenta,
  cbu: cuenta.cbu ? cbuLegible(cuenta.cbu) : null,
  cuit: cuenta.cuit ? formatearCuit(cuenta.cuit) : null,
});

const paraEditar = (leidas: FormasDePagoCatalogo): FormasDePagoParaGuardar => {
  const una = (forma: FormaDelCatalogo) =>
    leidas.formas.find((f) => f.forma === forma);
  const prendida = (forma: FormaDelCatalogo) => una(forma)?.prendida ?? false;
  const modo = una("MODO");
  return {
    cashEnabled: prendida("CASH"),
    // Una API vieja no lo manda: como antes, en las dos entregas.
    cashDeliveryEnabled: leidas.efectivo?.envio ?? true,
    cashPickupEnabled: leidas.efectivo?.retiro ?? true,
    transferEnabled: prendida("TRANSFER"),
    cardEnabled: prendida("CARD"),
    mercadoPagoEnabled: prendida("MERCADO_PAGO"),
    // Sólo si la empresa la tiene habilitada: una API vieja la rechazaría.
    ...(modo ? { modoEnabled: modo.prendida } : {}),
    cardMaxInstallments: leidas.cuotas.maximo,
    cardCreditEnabled: leidas.cuotas.credito,
    cardDebitEnabled: leidas.cuotas.debito,
    cuentas: leidas.cuentas.map(cuentaParaEditar),
  };
};

// Enter en un campo no manda el formulario de toda la configuración.
const sinEnviar = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === "Enter") event.preventDefault();
};

const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * Catálogo online → Formas de pago (SISTEMA-179): qué acepta la empresa
 * (todas arrancan apagadas), agrupadas en tarjetas y billeteras, que cobra el
 * procesador conectado, y otros medios (efectivo, transferencia con sus
 * cuentas). Más las cuotas y los convenios con bancos y billeteras.
 */
export function CatalogoFormasDePago({
  token,
  organizationId,
  onError,
  onGuardado,
  onFormas,
  parte = "medios",
}: {
  token: string;
  organizationId: string;
  onError: (mensaje: string) => void;
  onGuardado: (mensaje: string) => void;
  /** Al guardar: si quedó al menos una con la que se pueda pagar. */
  onFormas?: (hayAlguna: boolean) => void;
  /**
   * Qué pestaña de la configuración: los medios y las cuentas, o las cuotas y
   * los convenios. Las dos leen y guardan lo mismo.
   */
  parte?: "medios" | "cuotas";
}) {
  // Cobros y Cuotas editan lo mismo: al pasar de una a la otra, o al ir a otra
  // pantalla y volver, sigue lo que no se guardó (SISTEMA-194).
  const {
    leido: leidas,
    borrador: datos,
    recibir,
    guardado: usarGuardadas,
    cambiar: setDatos,
  } = useBorrador("formas-de-pago", paraEditar, firmaDeFormas);
  const [guardando, setGuardando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const navegar = useNavigate();

  useEffect(() => {
    let activo = true;
    void getFormasDePagoCatalogo(token, organizationId)
      .then((respuesta) => {
        if (activo) recibir(respuesta);
      })
      .catch((causa: unknown) => {
        if (activo)
          onError(causa instanceof Error ? causa.message : String(causa));
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, onError, recibir]);

  if (!leidas || !datos || !leidas.configurado) return null;

  const cambiada = firmaDeFormas(datos) !== firmaDeFormas(paraEditar(leidas));
  const problema = problemaDeFormasDePago(datos);
  const sinFormas = leidas.publicado && !leidas.disponibles.length;
  // Con la transferencia prendida siempre hay al menos una cuenta para llenar.
  const cuentas = datos.cuentas.length ? datos.cuentas : [cuentaVacia()];
  const cambiarCuenta = (
    indice: number,
    cambio: Partial<DatosDeTransferencia>,
  ) =>
    setDatos({
      ...datos,
      cuentas: cuentas.map((cuenta, i) =>
        i === indice ? { ...cuenta, ...cambio } : cuenta,
      ),
    });
  const visible = (forma: FormaDelCatalogo) =>
    leidas.formas.some((f) => f.forma === forma);
  const conexiones = cuentasQueCobran(leidas);

  const guardar = async () => {
    setGuardando(true);
    try {
      const guardadas = await guardarFormasDePagoCatalogo(
        token,
        organizationId,
        { ...datos, cuentas: cuentasParaGuardar(datos.cuentas) },
      );
      usarGuardadas(guardadas);
      onGuardado("Formas de pago guardadas.");
      onFormas?.(guardadas.disponibles.length > 0);
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setGuardando(false);
    }
  };

  const verificar = async () => {
    setVerificando(true);
    try {
      recibir(await verificarCuotasCatalogo(token, organizationId));
      onGuardado("Listo: estas son las cuotas que tiene activas tu cuenta.");
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setVerificando(false);
    }
  };

  const interruptor = (forma: FormaDelCatalogo) => {
    const prendida = datos[CLAVE[forma]] ?? false;
    const motivo = leidas.formas.find((f) => f.forma === forma)?.motivo;
    return (
      <div key={forma}>
        <Interruptor
          label={TITULO_FORMA[forma]}
          hint={AYUDA_FORMA[forma]}
          checked={prendida}
          onChange={(valor) => setDatos({ ...datos, [CLAVE[forma]]: valor })}
        />
        {/* Prendida y guardada pero sin ofrecer: por qué. */}
        {prendida && motivo && !cambiada ? (
          <p className="-mt-2 pb-3 text-xs text-amber-700">{motivo}</p>
        ) : null}
        {/* Efectivo prendido: en qué entregas vale (SISTEMA-182). */}
        {forma === "CASH" && prendida ? (
          <div className="mb-2 ml-1 border-l-2 border-marca-908 pl-4">
            <Interruptor
              label="Con envío a domicilio"
              hint="El cliente paga en efectivo al recibir el pedido."
              checked={datos.cashDeliveryEnabled}
              onChange={(valor) =>
                setDatos({ ...datos, cashDeliveryEnabled: valor })
              }
            />
            <Interruptor
              label="Al retirar en el local"
              hint="El cliente paga en efectivo cuando pasa a buscar el pedido."
              checked={datos.cashPickupEnabled}
              onChange={(valor) =>
                setDatos({ ...datos, cashPickupEnabled: valor })
              }
            />
          </div>
        ) : null}
      </div>
    );
  };

  const botonGuardar = (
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
        {guardando
          ? "Guardando…"
          : parte === "cuotas"
            ? "Guardar cuotas"
            : "Guardar formas de pago"}
      </Boton>
    </div>
  );

  // Pestaña «Cuotas y beneficios»: lo que se ofrece con tarjeta y billetera.
  if (parte === "cuotas")
    return (
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
            <Layers size={18} aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-slate-800">
              Cuotas y beneficios
            </h3>
            <p className="text-sm text-slate-500">
              Cuántas cuotas ofrece el formulario de tarjeta, cuáles salen sin
              interés y los convenios con bancos y billeteras.
            </p>
          </div>
        </div>
        {datos.cardEnabled || datos.mercadoPagoEnabled ? null : (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Prendé «Tarjeta de crédito o débito» o «Mercado Pago» en la pestaña
            Cobros para que la tienda los use.
          </p>
        )}
        <CuotasYFinanciacion
          datos={datos}
          leidas={leidas}
          verificando={verificando}
          onCambiar={(cambio) => setDatos({ ...datos, ...cambio })}
          onVerificar={() => void verificar()}
        />
        {botonGuardar}
        <CatalogoConvenios
          token={token}
          organizationId={organizationId}
          onError={onError}
          onGuardado={onGuardado}
        />
      </section>
    );

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
          <CreditCard size={18} aria-hidden />
        </span>
        <div>
          <h3 className="text-base font-semibold text-slate-800">
            Formas de pago
          </h3>
          <p className="text-sm text-slate-500">
            Cómo te pueden pagar los clientes en la tienda. La cuenta corriente
            se ofrece sola a los clientes que la tienen habilitada. Las cuotas y
            los convenios están en «Cuotas y beneficios».
          </p>
        </div>
      </div>

      {sinFormas ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
        >
          <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden />
          Tu tienda está publicada pero no tiene ninguna forma de pago: los
          clientes no pueden hacer pedidos (salvo a cuenta corriente). Prendé al
          menos una.
        </p>
      ) : null}

      {GRUPOS_DE_FORMAS.map((grupo) => (
        <div
          key={grupo.titulo}
          className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            {grupo.online ? (
              <Wallet size={16} className="text-teal-700" aria-hidden />
            ) : (
              <Landmark size={16} className="text-teal-700" aria-hidden />
            )}
            {grupo.titulo}
          </p>
          {grupo.online ? (
            <div
              className={`grid gap-2 ${conexiones.length > 1 ? "xl:grid-cols-2" : ""}`}
            >
              {conexiones.map((proveedor) => (
                <ConexionDeCobro
                  key={proveedor}
                  proveedor={proveedor}
                  estado={leidas.proveedores.find(
                    (p) => p.proveedor === proveedor,
                  )}
                  onIr={() =>
                    void navegar(
                      `/?pagina=organizacion&seccion=${SECCION_DE_PROVEEDOR[proveedor]}`,
                    )
                  }
                />
              ))}
            </div>
          ) : null}
          <div className="grid gap-x-8 md:grid-cols-2">
            {grupo.formas.filter(visible).map(interruptor)}
          </div>
        </div>
      ))}

      {datos.transferEnabled ? (
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800">
              Cuentas para transferir
            </p>
            <p className="text-xs text-slate-500">
              Una o varias (tu banco, tu Mercado Pago…). El cliente las ve todas
              al confirmar un pedido por transferencia. En cada una alcanza con
              el CBU, el CVU o el alias.
            </p>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            {cuentas.map((cuenta, indice) => (
              <EditorDeCuenta
                key={indice}
                numero={indice + 1}
                cuenta={cuenta}
                onCambiar={(cambio) => cambiarCuenta(indice, cambio)}
                onQuitar={
                  cuentas.length > 1
                    ? () =>
                        setDatos({
                          ...datos,
                          cuentas: cuentas.filter((_, i) => i !== indice),
                        })
                    : undefined
                }
              />
            ))}
          </div>
          {cuentas.length < MAXIMO_CUENTAS ? (
            <div>
              <Boton
                variante="suave"
                icono={<Plus size={15} aria-hidden />}
                onClick={() =>
                  setDatos({ ...datos, cuentas: [...cuentas, cuentaVacia()] })
                }
              >
                Agregar otra cuenta
              </Boton>
            </div>
          ) : null}
        </div>
      ) : null}

      {botonGuardar}
    </section>
  );
}

/** Estado de una cuenta que cobra online (tarjetas y billetera, o MODO) y qué falta. */
function ConexionDeCobro({
  proveedor,
  estado: conexion,
  onIr,
}: {
  proveedor: ProveedorDeCobro["proveedor"];
  estado: ProveedorDeCobro | undefined;
  onIr: () => void;
}) {
  const nombre = nombreDeQuienCobra(proveedor);
  const estado = estadoDeConexion(conexion);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2">
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-lg ${estado.listo ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
      >
        {estado.listo ? (
          <BadgeCheck size={16} aria-hidden />
        ) : (
          <CircleDashed size={16} aria-hidden />
        )}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-xs text-slate-500">
          {proveedor === "MODO"
            ? "Cuenta de MODO"
            : `Tarjetas y billetera: ${nombre}`}
        </p>
        <p
          className={`text-sm font-semibold ${estado.listo ? "text-emerald-700" : "text-amber-800"}`}
        >
          {estado.titulo}
        </p>
        {estado.detalle ? (
          <p className="text-xs text-slate-500">{estado.detalle}</p>
        ) : null}
      </div>
      {!estado.listo ? (
        <Boton
          variante="suave"
          icono={<ArrowRight size={15} aria-hidden />}
          onClick={onIr}
        >
          Ir a {nombre}
        </Boton>
      ) : null}
    </div>
  );
}

/**
 * Cuotas y financiación (SISTEMA-179). Farmatec controla qué tarjetas se
 * aceptan y hasta cuántas cuotas ofrece el formulario; las cuotas sin interés
 * que paga el local y sus costos se definen en la cuenta del procesador.
 */
function CuotasYFinanciacion({
  datos,
  leidas,
  verificando,
  onCambiar,
  onVerificar,
}: {
  datos: FormasDePagoParaGuardar;
  leidas: FormasDePagoCatalogo;
  verificando: boolean;
  onCambiar: (cambio: Partial<FormasDePagoParaGuardar>) => void;
  onVerificar: () => void;
}) {
  const verificacion = leidas.cuotas.verificacion;
  // La tabla muestra lo que el formulario va a ofrecer con lo elegido, aunque
  // todavía no esté guardado (SISTEMA-182).
  const afueraDelTope = (verificacion?.marcas ?? []).reduce(
    (total, marca) =>
      total +
      planesQueSeOfrecen(
        marca.planes,
        datos.cardMaxInstallments,
        datos.cardCreditEnabled,
      ).afuera,
    0,
  );
  const avisoDelTope = !datos.cardCreditEnabled
    ? "Con las tarjetas de crédito apagadas la tienda no ofrece cuotas: todo se cobra en un pago."
    : datos.cardMaxInstallments === 1
      ? "Con «Sólo en un pago» la tienda no ofrece cuotas, aunque Mercado Pago las tenga activas."
      : `Con el tope de ${datos.cardMaxInstallments} cuotas la tienda no ofrece ${afueraDelTope === 1 ? "1 plan" : `${afueraDelTope} planes`} que Mercado Pago tiene activos. Se ven sólo los que entran.`;
  const conectada = leidas.proveedores.some(
    (p) => p.proveedor === leidas.proveedorTarjeta && p.conectada,
  );
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Layers size={16} className="text-teal-700" aria-hidden />
        Cuotas y financiación
      </p>
      <div className="grid gap-x-8 md:grid-cols-2">
        <Interruptor
          label="Tarjetas de crédito"
          hint="En un pago o en cuotas, según lo que ofrezca el procesador para esa tarjeta."
          checked={datos.cardCreditEnabled}
          onChange={(valor) => onCambiar({ cardCreditEnabled: valor })}
        />
        <Interruptor
          label="Tarjetas de débito"
          hint="Siempre en un pago, al precio de contado."
          checked={datos.cardDebitEnabled}
          onChange={(valor) => onCambiar({ cardDebitEnabled: valor })}
        />
      </div>
      <div className="max-w-sm text-sm">
        <p className="font-medium text-slate-700">Hasta cuántas cuotas</p>
        <div className="mt-1">
          <ProductFilterSelect
            compact
            label="Tope de cuotas"
            icon={<Layers size={15} aria-hidden />}
            value={String(datos.cardMaxInstallments ?? "")}
            options={OPCIONES_DE_TOPE}
            onChange={(valor) =>
              onCambiar({ cardMaxInstallments: valor ? Number(valor) : null })
            }
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Sólo limita la cantidad: no vuelve gratis un plan con interés.
        </p>
      </div>
      <div className="grid gap-3 text-sm lg:grid-cols-2">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="font-medium text-slate-800">
            Qué se controla desde acá
          </p>
          <ul className="mt-1 list-disc pl-5 text-slate-600">
            <li>Crédito, débito y el tope de cuotas del formulario.</li>
            <li>
              El cliente ve cada plan con el valor de la cuota, el total, CFT y
              TEA antes de pagar. Un pago siempre al precio de contado.
            </li>
            <li>
              Las cuotas con interés las cotiza y las cobra el emisor: el local
              recibe el precio de contado.
            </li>
          </ul>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="font-medium text-slate-800">
            Cuotas sin interés que paga el local
          </p>
          <ol className="mt-1 list-decimal pl-5 text-slate-600">
            <li>
              Entrá a tu cuenta de Mercado Pago → Tu negocio → Costos y cuotas.
            </li>
            <li>
              Elegí qué cuotas sin interés ofrecés y revisá cuánto te cuestan:
              ese costo lo pagás vos y se descuenta en la liquidación.
            </li>
            <li>Volvé acá y tocá «Verificar configuración».</li>
          </ol>
          <p className="mt-1 text-xs text-slate-500">
            Ese ajuste vale para todos los cobros online de esa cuenta, no sólo
            para la tienda. Guardar acá no lo activa.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Boton
          icono={<RefreshCw size={15} aria-hidden />}
          disabled={!conectada || verificando}
          ayuda="Consulta a Mercado Pago qué cuotas tiene activas tu cuenta. No cambia nada ni cobra nada."
          onClick={onVerificar}
        >
          {verificando ? "Verificando…" : "Verificar configuración"}
        </Boton>
        <p className="text-xs text-slate-500">
          {verificacion
            ? `Última verificación: ${fechaYHora(verificacion.at)} · Costo para el local: pendiente de confirmar en la liquidación.`
            : "Todavía no se verificó. Sin verificar no se muestra nada como activo."}
        </p>
      </div>
      {verificacion?.marcas.length ? (
        <div className="flex flex-col gap-2">
          {afueraDelTope ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {avisoDelTope}
            </p>
          ) : null}
          <DataTable
            label="Cuotas que ofrece la tienda, por tarjeta"
            columns={[
              { label: "Tarjeta", className: "w-32" },
              { label: "Sin interés", className: "w-40" },
              { label: "Con interés para el cliente" },
            ]}
          >
            {verificacion.marcas.map((marca) => {
              const { sinInteres: sin, conInteres: con } = planesQueSeOfrecen(
                marca.planes,
                datos.cardMaxInstallments,
                datos.cardCreditEnabled,
              );
              return (
                <DataTableRow key={marca.marca}>
                  <DataTableCell className="align-top">
                    <span className="font-medium capitalize text-slate-800">
                      {marca.marca}
                    </span>
                  </DataTableCell>
                  <DataTableCell className="align-top">
                    {sin.length ? (
                      <PlanesDeCuotas planes={sin} sinInteres />
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </DataTableCell>
                  <DataTableCell className="align-top">
                    {con.length ? (
                      <PlanesDeCuotas planes={con} />
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </DataTableCell>
                </DataTableRow>
              );
            })}
          </DataTable>
          <p className="text-xs text-slate-500">
            «Sin interés» puede depender del banco emisor: es lo que Mercado
            Pago tenía activo para tu cuenta en la última verificación. CFT:
            costo financiero total del plan para el cliente.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Los planes de una tarjeta, cada uno en su recuadro: cuotas arriba y CFT
 * abajo. Pasan a la línea siguiente cuando no entran (SISTEMA-182).
 */
function PlanesDeCuotas({
  planes,
  sinInteres = false,
}: {
  planes: { cuotas: number; cft: string | null }[];
  sinInteres?: boolean;
}) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {planes.map((plan) => (
        <li
          key={plan.cuotas}
          className={`min-w-20 rounded-lg border px-2.5 py-1 ${
            sinInteres
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
        >
          <span className="block text-sm font-semibold tabular-nums">
            {plan.cuotas} cuotas
          </span>
          <span
            className={`block text-xs tabular-nums ${sinInteres ? "text-emerald-700" : "text-slate-500"}`}
          >
            {sinInteres ? "Sin interés" : `CFT ${plan.cft ?? "s/d"}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Una cuenta para transferir, en su tarjeta (SISTEMA-179). */
function EditorDeCuenta({
  numero,
  cuenta,
  onCambiar,
  onQuitar,
}: {
  numero: number;
  cuenta: DatosDeTransferencia;
  onCambiar: (cambio: Partial<DatosDeTransferencia>) => void;
  /** Sin él (una sola cuenta), no se puede quitar. */
  onQuitar?: () => void;
}) {
  const avisoDelCbu = avisoCbu(digitosCbu(cuenta.cbu ?? ""));
  const avisoDelAlias = avisoAlias(cuenta.alias ?? "");
  const avisoDelCuit = avisoCuit(digitosCuit(cuenta.cuit ?? ""));
  const titulo = cuenta.banco?.trim() || `Cuenta ${numero}`;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Landmark size={16} className="text-teal-700" aria-hidden />
          {titulo}
        </p>
        {onQuitar ? (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar ${titulo}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
          >
            <Trash2 size={15} aria-hidden /> Quitar
          </button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Banco o billetera
          <input
            className={campo}
            value={cuenta.banco ?? ""}
            maxLength={80}
            placeholder="Banco Macro, Mercado Pago…"
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ banco: event.target.value })}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          CBU o CVU
          <input
            className={`${campo} font-mono`}
            value={cuenta.cbu ?? ""}
            inputMode="numeric"
            maxLength={30}
            placeholder="22 números"
            aria-invalid={Boolean(avisoDelCbu)}
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ cbu: event.target.value })}
          />
          {avisoDelCbu ? (
            <span className="mt-1 block text-xs font-normal text-amber-700">
              {avisoDelCbu}
            </span>
          ) : null}
        </label>
        <label className="text-sm font-medium text-slate-700">
          Alias
          <input
            className={campo}
            value={cuenta.alias ?? ""}
            maxLength={20}
            placeholder="local.ejemplo"
            aria-invalid={Boolean(avisoDelAlias)}
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ alias: event.target.value })}
          />
          {avisoDelAlias ? (
            <span className="mt-1 block text-xs font-normal text-amber-700">
              {avisoDelAlias}
            </span>
          ) : null}
        </label>
        <label className="text-sm font-medium text-slate-700">
          Titular de la cuenta
          <input
            className={campo}
            value={cuenta.titular ?? ""}
            maxLength={120}
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ titular: event.target.value })}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          CUIT del titular
          <input
            className={`${campo} font-mono`}
            value={cuenta.cuit ?? ""}
            inputMode="numeric"
            maxLength={13}
            placeholder="30-12345678-9"
            aria-invalid={Boolean(avisoDelCuit)}
            onKeyDown={sinEnviar}
            onChange={(event) =>
              onCambiar({ cuit: formatearCuit(event.target.value) })
            }
          />
          {avisoDelCuit ? (
            <span className="mt-1 block text-xs font-normal text-amber-700">
              {avisoDelCuit}
            </span>
          ) : null}
        </label>
        <label className="text-sm font-medium text-slate-700">
          Aclaración{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <input
            className={campo}
            value={cuenta.nota ?? ""}
            maxLength={200}
            placeholder="Mandanos el comprobante por el chat"
            onKeyDown={sinEnviar}
            onChange={(event) => onCambiar({ nota: event.target.value })}
          />
        </label>
      </div>
    </div>
  );
}
