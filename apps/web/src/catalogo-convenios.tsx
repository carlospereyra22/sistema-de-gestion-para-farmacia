import { useCallback, useEffect, useState } from "react";
import { useRecordado } from "./lib/recordado";
import {
  BadgePercent,
  Eye,
  Pause,
  Pencil,
  Play,
  Plus,
  Save,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { Interruptor } from "./catalogo-configuracion";
import { MoneyInput } from "./money-input";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { VentanaPopup } from "./ventana-popup";
import {
  AYUDA_TIPO,
  convenioParaGuardar,
  DIAS,
  estadoDeConvenio,
  formularioDe,
  formularioVacio,
  MARCAS,
  resumenDeConvenio,
  TIPOS_DE_TARJETA,
  TITULO_CANAL,
  TITULO_TIPO,
  type CanalDeConvenio,
  type Convenio,
  type FormularioDeConvenio,
  type TipoDeConvenio,
} from "./lib/catalogo-convenios";
import {
  cambiarEstadoConvenio,
  getConveniosCatalogo,
  guardarConvenioCatalogo,
  vistaPreviaConvenios,
  type BeneficioEvaluado,
} from "./lib/catalogo-online-api";
import { pesos } from "./lib/catalogo-online";
import { pesosAMinor } from "./lib/oferta-formulario";

const campo =
  "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50";

const TONO = {
  bien: "text-emerald-700",
  atencion: "text-amber-700",
  neutro: "text-slate-500",
};

const hoyEnArgentina = () =>
  new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * Convenios y beneficios de pago (SISTEMA-179): los contrata cada empresa con
 * su banco, billetera o procesador y los carga acá para que el catálogo los
 * reconozca. Quedan como «Declarado por el comercio»: ningún proveedor permite
 * hoy comprobarlos. Para ofrecerse, alguien los confirma y los activa.
 */
export function CatalogoConvenios({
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
  const [convenios, setConvenios] = useRecordado<Convenio[]>("convenios");
  const [editando, setEditando] = useState<Convenio | "nuevo">();
  const [activando, setActivando] = useState<Convenio>();
  const [previa, setPrevia] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(
    () =>
      getConveniosCatalogo(token, organizationId)
        .then(({ convenios: lista }) => setConvenios(lista))
        .catch((causa: unknown) =>
          onError(causa instanceof Error ? causa.message : String(causa)),
        ),
    [token, organizationId, onError, setConvenios],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cambiarEstado = async (
    convenio: Convenio,
    estado: Convenio["status"],
    confirmo = false,
  ) => {
    setOcupado(true);
    try {
      await cambiarEstadoConvenio(
        token,
        organizationId,
        convenio.id,
        estado,
        confirmo,
      );
      onGuardado(
        estado === "ACTIVO"
          ? `${convenio.entity}: activo en el catálogo.`
          : `${convenio.entity}: pausado.`,
      );
      setActivando(undefined);
      await cargar();
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <BadgePercent size={16} className="text-teal-700" aria-hidden />
            Convenios y beneficios
          </p>
          <p className="text-xs text-slate-500">
            Los acuerdos que tu empresa tiene con bancos y billeteras. El
            catálogo los muestra cuando el cliente elige la tarjeta. Un
            reintegro lo paga el banco: no baja lo que se cobra.
          </p>
        </div>
        <div className="flex gap-2">
          {convenios?.length ? (
            <Boton
              icono={<Eye size={15} aria-hidden />}
              onClick={() => setPrevia(true)}
            >
              Vista previa
            </Boton>
          ) : null}
          <Boton
            variante="suave"
            icono={<Plus size={15} aria-hidden />}
            onClick={() => setEditando("nuevo")}
          >
            Agregar convenio
          </Boton>
        </div>
      </div>
      {convenios && !convenios.length ? (
        <p className="text-sm text-slate-500">
          No hay convenios cargados. El catálogo cobra igual con todas las
          tarjetas que acepte tu procesador.
        </p>
      ) : null}
      {convenios?.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {convenios.map((convenio) => {
            const estado = estadoDeConvenio(convenio);
            return (
              <li
                key={convenio.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-semibold text-slate-800">
                    {convenio.entity}{" "}
                    <span
                      className={`text-xs font-medium ${TONO[estado.tono]}`}
                    >
                      · {estado.texto}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {resumenDeConvenio(convenio)} · Declarado por el comercio
                  </p>
                </div>
                <Boton
                  icono={<Pencil size={15} aria-hidden />}
                  disabled={ocupado}
                  ayuda="Al editarlo vuelve a borrador hasta que lo confirmes otra vez."
                  onClick={() => setEditando(convenio)}
                >
                  Editar
                </Boton>
                {convenio.status === "ACTIVO" ? (
                  <Boton
                    icono={<Pause size={15} aria-hidden />}
                    disabled={ocupado}
                    onClick={() => void cambiarEstado(convenio, "PAUSADO")}
                  >
                    Pausar
                  </Boton>
                ) : (
                  <Boton
                    icono={<Play size={15} aria-hidden />}
                    disabled={ocupado || convenio.vencido}
                    onClick={() => setActivando(convenio)}
                  >
                    Activar
                  </Boton>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {editando ? (
        <EditorDeConvenio
          convenio={editando === "nuevo" ? undefined : editando}
          onCerrar={() => setEditando(undefined)}
          onGuardar={async (datos) => {
            await guardarConvenioCatalogo(
              token,
              organizationId,
              datos,
              editando === "nuevo" ? undefined : editando.id,
            );
            onGuardado(
              "Convenio guardado en borrador. Activalo para que se ofrezca.",
            );
            setEditando(undefined);
            await cargar();
          }}
          onError={onError}
        />
      ) : null}
      {activando ? (
        <VentanaPopup
          titulo={`Activar ${activando.entity}`}
          icono={<Play size={20} aria-hidden />}
          ancho="640px"
          ocupado={ocupado}
          onCerrar={() => setActivando(undefined)}
          pie={
            <>
              <Boton
                icono={<X size={15} aria-hidden />}
                tecla="Esc"
                disabled={ocupado}
                onClick={() => setActivando(undefined)}
              >
                Cancelar
              </Boton>
              <Boton
                variante="primario"
                icono={<Play size={15} aria-hidden />}
                disabled={ocupado}
                onClick={() => void cambiarEstado(activando, "ACTIVO", true)}
              >
                Confirmo y activo
              </Boton>
            </>
          }
        >
          <p className="text-sm text-slate-600">
            {resumenDeConvenio(activando)}
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Confirmás que tu empresa tiene este acuerdo vigente con{" "}
            {activando.entity} y que las condiciones son las que cargaste. Queda
            registrado quién lo confirmó y cuándo. El catálogo lo va a mostrar
            como beneficio del comercio: el banco no lo verificó.
          </p>
        </VentanaPopup>
      ) : null}
      {previa ? (
        <VistaPrevia
          token={token}
          organizationId={organizationId}
          onCerrar={() => setPrevia(false)}
          onError={onError}
        />
      ) : null}
    </div>
  );
}

function EditorDeConvenio({
  convenio,
  onCerrar,
  onGuardar,
  onError,
}: {
  convenio?: Convenio;
  onCerrar: () => void;
  onGuardar: (
    datos: Extract<
      ReturnType<typeof convenioParaGuardar>,
      { datos: unknown }
    >["datos"],
  ) => Promise<void>;
  onError: (mensaje: string) => void;
}) {
  const [f, setF] = useState<FormularioDeConvenio>(() =>
    convenio ? formularioDe(convenio) : formularioVacio(hoyEnArgentina()),
  );
  const [guardando, setGuardando] = useState(false);
  const resultado = convenioParaGuardar(f);
  const cambiar = (cambio: Partial<FormularioDeConvenio>) =>
    setF({ ...f, ...cambio });
  const guardar = async () => {
    if (!("datos" in resultado)) return;
    setGuardando(true);
    try {
      await onGuardar(resultado.datos);
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setGuardando(false);
    }
  };
  const cuotas = f.type === "CUOTAS_SIN_INTERES";
  return (
    <VentanaPopup
      titulo={convenio ? `Editar ${convenio.entity}` : "Nuevo convenio"}
      subtitulo="Cargá sólo lo que dice el acuerdo con la entidad."
      icono={<BadgePercent size={20} aria-hidden />}
      ancho="960px"
      ocupado={guardando}
      onCerrar={onCerrar}
      pie={
        <>
          {"problema" in resultado ? (
            <p className="mr-auto text-sm text-amber-800">
              {resultado.problema}
            </p>
          ) : null}
          <Boton
            icono={<X size={15} aria-hidden />}
            tecla="Esc"
            disabled={guardando}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} aria-hidden />}
            disabled={guardando || "problema" in resultado}
            onClick={() => void guardar()}
          >
            {guardando ? "Guardando…" : "Guardar en borrador"}
          </Boton>
        </>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Banco, billetera o entidad
          <input
            className={campo}
            value={f.entity}
            maxLength={80}
            placeholder="Banco, billetera o tarjeta"
            onChange={(e) => cambiar({ entity: e.target.value })}
          />
        </label>
        <div className="text-sm">
          <p className="font-medium text-slate-700">Tipo de beneficio</p>
          <div className="mt-1">
            <ProductFilterSelect
              compact
              label="Tipo de beneficio"
              icon={<BadgePercent size={15} aria-hidden />}
              value={f.type}
              options={(Object.keys(TITULO_TIPO) as TipoDeConvenio[]).map(
                (value) => ({ value, label: TITULO_TIPO[value] }),
              )}
              onChange={(valor) => cambiar({ type: valor as TipoDeConvenio })}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">{AYUDA_TIPO[f.type]}</p>
        </div>
        <div className="text-sm">
          <p className="font-medium text-slate-700">Cómo tiene que pagar</p>
          <div className="mt-1">
            <ProductFilterSelect
              compact
              label="Canal del beneficio"
              icon={<BadgePercent size={15} aria-hidden />}
              value={f.channel}
              options={(Object.keys(TITULO_CANAL) as CanalDeConvenio[]).map(
                (value) => ({ value, label: TITULO_CANAL[value] }),
              )}
              onChange={(valor) =>
                cambiar({ channel: valor as CanalDeConvenio })
              }
            />
          </div>
        </div>
        {f.channel === "TARJETA" ? (
          <>
            <div className="text-sm">
              <p className="font-medium text-slate-700">Tarjeta</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Marca de la tarjeta"
                  icon={<BadgePercent size={15} aria-hidden />}
                  value={f.cardBrand}
                  options={MARCAS}
                  onChange={(valor) => cambiar({ cardBrand: valor })}
                />
              </div>
            </div>
            <div className="text-sm">
              <p className="font-medium text-slate-700">Crédito o débito</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Tipo de tarjeta"
                  icon={<BadgePercent size={15} aria-hidden />}
                  value={f.cardType}
                  options={TIPOS_DE_TARJETA}
                  onChange={(valor) => cambiar({ cardType: valor })}
                />
              </div>
            </div>
          </>
        ) : null}
        <label className="text-sm font-medium text-slate-700">
          Banco emisor{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <input
            className={campo}
            value={f.issuerName}
            maxLength={80}
            placeholder="Sólo si el acuerdo exige un banco"
            onChange={(e) => cambiar({ issuerName: e.target.value })}
          />
        </label>
        {cuotas ? (
          <label className="text-sm font-medium text-slate-700">
            Cuotas sin interés
            <input
              className={campo}
              value={f.cuotas}
              inputMode="numeric"
              maxLength={2}
              placeholder="Ej.: 3"
              onChange={(e) =>
                cambiar({ cuotas: e.target.value.replace(/\D/g, "") })
              }
            />
          </label>
        ) : (
          <>
            <label className="text-sm font-medium text-slate-700">
              Porcentaje
              <span className="mt-1 grid h-10 grid-cols-[minmax(0,1fr)_40px] overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-50">
                <input
                  className="min-w-0 px-3 text-sm font-normal outline-none"
                  value={f.porcentaje}
                  inputMode="decimal"
                  maxLength={6}
                  placeholder="Ej.: 20"
                  onChange={(e) => cambiar({ porcentaje: e.target.value })}
                />
                <span
                  aria-hidden
                  className="grid place-items-center border-l border-slate-200 bg-slate-50 font-semibold text-slate-500"
                >
                  %
                </span>
              </span>
            </label>
            <MoneyInput
              label={
                <span className="font-medium text-slate-700">
                  Tope por compra{" "}
                  <span className="font-normal text-slate-500">(opcional)</span>
                </span>
              }
              labelClassName="block text-sm"
              required={false}
              value={f.tope}
              onChange={(valor) => cambiar({ tope: valor })}
            />
          </>
        )}
        <MoneyInput
          label={
            <span className="font-medium text-slate-700">
              Compra mínima{" "}
              <span className="font-normal text-slate-500">(opcional)</span>
            </span>
          }
          labelClassName="block text-sm"
          required={false}
          value={f.minimo}
          onChange={(valor) => cambiar({ minimo: valor })}
        />
        <div className="text-sm">
          <p className="font-medium text-slate-700">Desde</p>
          <div className="mt-1">
            <SelectorFecha
              compact
              label="Vale desde"
              value={f.validFrom}
              permitirVacio={false}
              max={f.validTo || undefined}
              onChange={(valor) => cambiar({ validFrom: valor })}
            />
          </div>
        </div>
        <div className="text-sm">
          <p className="font-medium text-slate-700">Hasta (opcional)</p>
          <div className="mt-1">
            <SelectorFecha
              compact
              label="Vale hasta"
              value={f.validTo}
              vacio="Sin fecha de fin"
              min={f.validFrom}
              onChange={(valor) => cambiar({ validTo: valor })}
            />
          </div>
        </div>
        <div className="text-sm md:col-span-2">
          <p className="font-medium text-slate-700">
            Días{" "}
            <span className="font-normal text-slate-500">
              (sin marcar, todos)
            </span>
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((numero) => {
              const dia = DIAS[numero]!;
              const marcado = f.weekdays.includes(numero);
              return (
                <button
                  key={dia}
                  type="button"
                  aria-pressed={marcado}
                  onClick={() =>
                    cambiar({
                      weekdays: marcado
                        ? f.weekdays.filter((d) => d !== numero)
                        : [...f.weekdays, numero],
                    })
                  }
                  className={`h-9 rounded-lg border px-3 ${marcado ? "border-marca-908 bg-marca-970 text-marca-535" : "border-slate-200 text-slate-600"}`}
                >
                  <span className="text-sm font-medium">{dia}</span>
                </button>
              );
            })}
          </div>
        </div>
        <label className="text-sm font-medium text-slate-700">
          Qué tiene que hacer el cliente{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <input
            className={campo}
            value={f.activation}
            maxLength={200}
            placeholder="Activalo antes en la app del banco"
            onChange={(e) => cambiar({ activation: e.target.value })}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Referencia de la adhesión{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <input
            className={campo}
            value={f.reference}
            maxLength={200}
            placeholder="Número o mail del acuerdo"
            onChange={(e) => cambiar({ reference: e.target.value })}
          />
        </label>
        <label className="text-sm font-medium text-slate-700 md:col-span-2">
          Términos y condiciones{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <textarea
            className={`${campo} h-20 py-2`}
            value={f.terms}
            maxLength={1000}
            onChange={(e) => cambiar({ terms: e.target.value })}
          />
        </label>
        <div className="md:col-span-2">
          <Interruptor
            label="Se puede sumar con otros convenios"
            hint="Sólo si el acuerdo lo permite. Si no, se usa el de más prioridad."
            checked={f.stackable}
            onChange={(valor) => cambiar({ stackable: valor })}
          />
        </div>
      </div>
    </VentanaPopup>
  );
}

/** Qué vería el cliente con una tarjeta y un importe de prueba. */
function VistaPrevia({
  token,
  organizationId,
  onCerrar,
  onError,
}: {
  token: string;
  organizationId: string;
  onCerrar: () => void;
  onError: (mensaje: string) => void;
}) {
  const [canal, setCanal] = useState<CanalDeConvenio>("TARJETA");
  const [marca, setMarca] = useState("visa");
  const [tipo, setTipo] = useState("credit_card");
  const [emisor, setEmisor] = useState("");
  const [total, setTotal] = useState("100.000");
  const [resultado, setResultado] = useState<{
    aplican: BeneficioEvaluado[];
    otros: BeneficioEvaluado[];
  }>();
  const probar = async () => {
    const totalMinor = pesosAMinor(total);
    if (!totalMinor) return onError("Escribí un importe de prueba.");
    try {
      setResultado(
        await vistaPreviaConvenios(token, organizationId, {
          canal,
          ...(canal === "TARJETA" ? { marca, tipo } : {}),
          ...(emisor.trim() ? { emisor: emisor.trim() } : {}),
          totalMinor: String(totalMinor),
        }),
      );
    } catch (causa) {
      onError(causa instanceof Error ? causa.message : String(causa));
    }
  };
  return (
    <VentanaPopup
      titulo="Vista previa de convenios"
      subtitulo="Un carrito de prueba: no se guarda nada."
      icono={<Eye size={20} aria-hidden />}
      ancho="820px"
      onCerrar={onCerrar}
      pie={
        <>
          <Boton
            icono={<X size={15} aria-hidden />}
            tecla="Esc"
            onClick={onCerrar}
          >
            Cerrar
          </Boton>
          <Boton
            variante="primario"
            icono={<Eye size={15} aria-hidden />}
            onClick={() => void probar()}
          >
            Ver qué aplica
          </Boton>
        </>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <div className="text-sm">
          <p className="font-medium text-slate-700">Cómo paga</p>
          <div className="mt-1">
            <ProductFilterSelect
              compact
              label="Canal de prueba"
              icon={<BadgePercent size={15} aria-hidden />}
              value={canal}
              options={(Object.keys(TITULO_CANAL) as CanalDeConvenio[]).map(
                (value) => ({ value, label: TITULO_CANAL[value] }),
              )}
              onChange={(valor) => setCanal(valor as CanalDeConvenio)}
            />
          </div>
        </div>
        <MoneyInput
          label={<span className="font-medium text-slate-700">Total</span>}
          labelClassName="block text-sm"
          value={total}
          onChange={setTotal}
        />
        {canal === "TARJETA" ? (
          <>
            <div className="text-sm">
              <p className="font-medium text-slate-700">Tarjeta</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Tarjeta de prueba"
                  icon={<BadgePercent size={15} aria-hidden />}
                  value={marca}
                  options={MARCAS.filter((m) => m.value)}
                  onChange={setMarca}
                />
              </div>
            </div>
            <div className="text-sm">
              <p className="font-medium text-slate-700">Crédito o débito</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Tipo de prueba"
                  icon={<BadgePercent size={15} aria-hidden />}
                  value={tipo}
                  options={TIPOS_DE_TARJETA.filter((t) => t.value)}
                  onChange={setTipo}
                />
              </div>
            </div>
          </>
        ) : null}
        <label className="text-sm font-medium text-slate-700">
          Banco emisor{" "}
          <span className="font-normal text-slate-500">(opcional)</span>
          <input
            className={campo}
            value={emisor}
            maxLength={80}
            onChange={(e) => setEmisor(e.target.value)}
          />
        </label>
      </div>
      {resultado ? (
        <div className="mt-4 flex flex-col gap-2 text-sm">
          {!resultado.aplican.length && !resultado.otros.length ? (
            <p className="text-slate-500">
              Ningún convenio aplica. El cliente paga normalmente.
            </p>
          ) : null}
          {[...resultado.aplican, ...resultado.otros].map((b) => (
            <div
              key={b.id}
              className="rounded-lg border border-slate-200 px-3 py-2"
            >
              <p className="font-semibold text-slate-800">
                {b.entidad} ·{" "}
                <span
                  className={
                    b.estado === "CONFIRMADO"
                      ? "text-emerald-700"
                      : b.estado === "POSIBLE"
                        ? "text-amber-700"
                        : "text-slate-500"
                  }
                >
                  {b.estado === "CONFIRMADO"
                    ? "Aplica"
                    : b.estado === "POSIBLE"
                      ? "Puede aplicar"
                      : "No aplica"}
                </span>
              </p>
              <p className="text-slate-600">
                {TITULO_TIPO[b.tipo]}
                {b.importeMinor !== "0" ? `: ${pesos(b.importeMinor)}` : ""}
                {b.motivo ? ` — ${b.motivo}` : ""}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </VentanaPopup>
  );
}
