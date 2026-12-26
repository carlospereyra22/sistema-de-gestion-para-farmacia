import { useId, useState, type ReactNode } from "react";
import {
  CalendarClock,
  Check,
  Package,
  PackageCheck,
  Pencil,
  X,
} from "lucide-react";
import type {
  ComoSeReconocio,
  ProductoDeDestino,
  ProductoPorRecibir,
  RecepcionEntreEmpresas,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { Aviso, Dialogo } from "./finanzas/piezas";
import type { CatalogNamedOption } from "./lib/api";
import { botonTexto } from "./lib/botones";
import { useBuscarAlEscribir } from "./lib/buscar-al-escribir";
import { fechaYHora, pesos } from "./lib/finanzas";
import { nombreDelLote } from "./lib/lote-interno";
import {
  candidatos,
  eleccionInicial,
  elegido,
  loQueFalta,
  lotesPorCargar,
  motivoParaNoCrear,
  NUEVO,
  paraEnviar,
  pasaAlPvp,
  pideVencimiento,
  resumenDe,
  unidadesDe,
  type Eleccion,
} from "./lib/recepcion-entre-empresas";
import { enUnidades } from "./lib/transferencias-entre-empresas";
import {
  buscarParaRecibir,
  recibirDeOtraEmpresa,
  type SucursalEnUso,
} from "./lib/transferencias-entre-empresas-api";
import { useUnaVez } from "./lib/una-vez";
import { textoMesAnio } from "./lib/vencimiento-mes";
import { MoneyInput } from "./money-input";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { SelectorVencimiento } from "./selector-vencimiento";
import { field } from "./supplier-payables/dialog";
import { DeEmpresaAEmpresa } from "./transferencia-dialogos";

const COMO_SE_RECONOCIO: Record<ComoSeReconocio, string> = {
  ANTES: "Ya entró acá antes",
  CODIGO: "Mismo código de barras",
  PVP: "Mismo medicamento y presentación",
};

const datosDe = (producto: {
  marca: string | null;
  codigo: string | null;
}): string[] => [producto.marca, producto.codigo].filter((d) => d !== null);

/**
 * Recibir lo que manda otra empresa (SISTEMA-203): cada empresa tiene su
 * catálogo, así que se elige a qué producto de acá entra cada uno. Se abre ya
 * con los datos leídos.
 */
export function RecibirDeOtraEmpresa({
  sucursal,
  recepcion,
  categorias,
  onRecibida,
  onCerrar,
}: {
  sucursal: SucursalEnUso;
  recepcion: RecepcionEntreEmpresas;
  categorias: readonly CatalogNamedOption[];
  /** Se cierra recién cuando la pantalla ya tiene los datos nuevos. */
  onRecibida: () => Promise<void>;
  onCerrar: () => void;
}) {
  const { productos, origen, destino, comprobante, despachadaEl } = recepcion;
  const [elecciones, setElecciones] = useState<Record<string, Eleccion>>(() =>
    Object.fromEntries(
      productos.map((producto) => [
        producto.id,
        eleccionInicial(producto, recepcion),
      ]),
    ),
  );
  const faltaEn = (producto: ProductoPorRecibir) =>
    loQueFalta(producto, elecciones[producto.id]!, recepcion);
  // Con varios se abren sólo los que piden una decisión; el resto se controla
  // de un vistazo.
  const varios = productos.length > 1;
  const [abiertos, setAbiertos] = useState<readonly string[]>(() =>
    productos
      .filter((producto) => !varios || faltaEn(producto))
      .map(({ id }) => id),
  );
  const alternar = (id: string) =>
    setAbiertos((actuales) =>
      actuales.includes(id)
        ? actuales.filter((abierto) => abierto !== id)
        : [...actuales, id],
    );
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const pendiente = productos
    .map((producto) => ({ producto, falta: faltaEn(producto) }))
    .find(({ falta }) => falta);
  const recibir = () =>
    void unaVez(async () => {
      setError("");
      try {
        await recibirDeOtraEmpresa(
          sucursal,
          recepcion.id,
          paraEnviar(productos, elecciones, recepcion),
        );
        await onRecibida();
      } catch (causa) {
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudo recibir la mercadería.",
        );
      }
    });
  return (
    <Dialogo
      titulo={`Recibir de ${origen.empresa}`}
      icono={<PackageCheck size={18} aria-hidden />}
      ancho="lg"
      onClose={onCerrar}
      pie={
        <>
          <p
            role="status"
            className="min-w-0 flex-1 basis-60 self-center text-sm text-slate-500"
          >
            {pendiente
              ? varios
                ? `${pendiente.producto.name}: ${pendiente.falta}`
                : pendiente.falta
              : null}
          </p>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<PackageCheck size={15} />}
            disabled={enviando || Boolean(pendiente)}
            onClick={recibir}
          >
            Recibir mercadería
          </Boton>
        </>
      }
    >
      <DeEmpresaAEmpresa origen={origen} destino={destino} />
      {comprobante || despachadaEl ? (
        <p className="mt-2 text-sm text-slate-500">
          {[
            comprobante ? `Remito o factura: ${comprobante}` : "",
            despachadaEl ? `Salió el ${fechaYHora(despachadaEl)}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      {varios ? (
        <p className="mt-4 text-sm text-slate-600">
          Llegan {productos.length} productos. Mirá a dónde entra cada uno y, si
          alguno no es, tocá «Cambiar».
        </p>
      ) : null}
      <div className="mt-4 space-y-3">
        {productos.map((producto) => (
          <ProductoQueLlega
            key={producto.id}
            producto={producto}
            eleccion={elecciones[producto.id]!}
            recepcion={recepcion}
            categorias={categorias}
            abierto={abiertos.includes(producto.id)}
            onAlternar={varios ? () => alternar(producto.id) : undefined}
            buscar={(texto) =>
              buscarParaRecibir(sucursal, recepcion.id, producto.id, texto)
            }
            onChange={(cambios) =>
              setElecciones((actuales) => ({
                ...actuales,
                [producto.id]: { ...actuales[producto.id]!, ...cambios },
              }))
            }
          />
        ))}
      </div>
      {error ? (
        <div className="mt-4">
          <Aviso tono="error">{error}</Aviso>
        </div>
      ) : null}
    </Dialogo>
  );
}

type PropsDeProducto = {
  producto: ProductoPorRecibir;
  eleccion: Eleccion;
  recepcion: RecepcionEntreEmpresas;
  onChange: (cambios: Partial<Eleccion>) => void;
};

function ProductoQueLlega({
  producto,
  eleccion,
  recepcion,
  categorias,
  abierto,
  onAlternar,
  buscar,
  onChange,
}: PropsDeProducto & {
  categorias: readonly CatalogNamedOption[];
  /** Cerrado se ve sólo lo elegido. */
  abierto: boolean;
  /** Sin él no se cierra: es el único. */
  onAlternar: (() => void) | undefined;
  buscar: (texto: string) => Promise<ProductoDeDestino[]>;
}) {
  const id = useId();
  const [{ texto, encontrados }, setBusqueda] = useState<{
    texto: string;
    encontrados: ProductoDeDestino[];
  }>({ texto: "", encontrados: [] });
  const alEscribir = useBuscarAlEscribir(async (escrito) =>
    setBusqueda({ texto: escrito, encontrados: await buscar(escrito) }),
  );
  const { reconocido, parecidos, lotes } = producto;
  const noSeCrea = motivoParaNoCrear(producto, recepcion);
  const falta = loQueFalta(producto, eleccion, recepcion);
  const resumen = resumenDe(
    producto,
    eleccion,
    recepcion,
    categorias.find(({ id: suya }) => suya === eleccion.categoria)?.name,
  );
  const elegir = (entraEn: string) => onChange({ entraEn });
  const etiqueta = (de: ProductoDeDestino) =>
    de.id === reconocido?.producto.id
      ? COMO_SE_RECONOCIO[reconocido.como]
      : parecidos.some((parecido) => parecido.id === de.id)
        ? "Se llama parecido"
        : undefined;
  return (
    <section
      aria-labelledby={id}
      className="rounded-xl border border-slate-200 p-3 sm:p-4"
    >
      {/* En el celular, sin ícono y con los datos a todo el ancho. */}
      <header className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <span className="row-span-2 hidden size-10 place-items-center rounded-lg bg-marca-970 text-marca-535 sm:grid">
          <Package size={19} aria-hidden />
        </span>
        <h3 id={id} className="break-words font-semibold text-slate-800">
          {producto.name}
        </h3>
        <p className="whitespace-nowrap font-semibold tabular-nums text-slate-800">
          {enUnidades(unidadesDe(producto))}
        </p>
        <div className="col-span-2 min-w-0">
          <p className="text-sm text-slate-500">
            {[
              ...datosDe(producto),
              ...(producto.bajoReceta ? ["Se vende bajo receta"] : []),
            ].join(" · ")}
          </p>
          <ul className="mt-1 text-sm text-slate-600">
            {lotes.map((lote) => (
              <li key={lote.itemId}>
                {[
                  lote.numero === null
                    ? "Sin número de lote"
                    : nombreDelLote(lote.numero),
                  lote.vence ? `vence ${textoMesAnio(lote.vence)}` : "",
                  lotes.length > 1 ? enUnidades(lote.unidades) : "",
                  lote.costoMinor === null
                    ? ""
                    : `costo ${pesos(lote.costoMinor)} por unidad`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      </header>
      {onAlternar ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-2.5 text-sm">
          <p className="min-w-0 flex-1 basis-52 break-words text-slate-600">
            {falta ? (
              <span className="text-amber-700">{falta}</span>
            ) : (
              <>
                <span className="font-medium text-slate-800">
                  {resumen.donde}
                </span>
                {` · ${resumen.precio}.`.replaceAll("$ ", "$\u00a0")}
              </>
            )}
          </p>
          <button
            type="button"
            aria-expanded={abierto}
            disabled={Boolean(falta)}
            aria-label={`${abierto ? "Listo con" : "Cambiar"} ${producto.name}`}
            onClick={onAlternar}
            className={`${botonTexto} max-sm:-ml-2`}
          >
            {abierto ? (
              <Check size={14} aria-hidden />
            ) : (
              <Pencil size={14} aria-hidden />
            )}
            <span className="text-sm">{abierto ? "Listo" : "Cambiar"}</span>
          </button>
        </div>
      ) : null}
      {abierto ? (
        <>
          <div
            role="radiogroup"
            aria-label={`A qué producto entra ${producto.name}`}
            className="mt-4 space-y-2"
          >
            <p className="text-sm font-medium text-slate-700">
              ¿A qué producto de acá entra?
            </p>
            {candidatos(producto, eleccion.buscado).map((de) => (
              <Opcion
                key={de.id}
                elegida={eleccion.entraEn === de.id}
                titulo={de.name}
                detalle={[
                  ...datosDe(de),
                  ...(de.precioMinor
                    ? [`se vende a ${pesos(de.precioMinor)}`]
                    : []),
                ].join(" · ")}
                etiqueta={etiqueta(de)}
                motivo={de.motivo}
                onElegir={() => elegir(de.id)}
              />
            ))}
            <Opcion
              elegida={eleccion.entraEn === NUEVO}
              titulo="Crear un producto nuevo"
              detalle="Con los datos y la foto de lo que llega."
              motivo={noSeCrea}
              onElegir={() => elegir(NUEVO)}
            />
            <SearchableSaleSelect
              floatingOptions
              label={`Buscar otro producto para ${producto.name}`}
              placeholder="¿Es otro? Nombre o código…"
              value=""
              options={encontrados.map((de) => ({
                value: de.id,
                label: [de.name, ...datosDe(de)].join(" · "),
                // El servidor también busca por la droga y los otros códigos.
                buscar: texto,
              }))}
              onQueryChange={alEscribir}
              onChange={(elegidoId) =>
                onChange({
                  entraEn: elegidoId,
                  buscado: encontrados.find((de) => de.id === elegidoId),
                })
              }
            />
          </div>
          <Precio
            producto={producto}
            eleccion={eleccion}
            recepcion={recepcion}
            categorias={categorias}
            onChange={onChange}
          />
          <Lotes
            producto={producto}
            eleccion={eleccion}
            recepcion={recepcion}
            onChange={onChange}
          />
        </>
      ) : null}
    </section>
  );
}

function Opcion({
  elegida,
  titulo,
  detalle,
  etiqueta,
  motivo,
  onElegir,
}: {
  elegida: boolean;
  titulo: string;
  detalle: string;
  /** Cómo se lo reconoció. */
  etiqueta?: string;
  /** Por qué no se puede elegir; null si se puede. */
  motivo: string | null;
  onElegir: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      disabled={motivo !== null}
      onClick={onElegir}
      className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed ${
        elegida
          ? "border-teal-600 bg-marca-970"
          : "border-slate-200 bg-white enabled:hover:border-marca-908"
      }`}
    >
      <span
        aria-hidden
        className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${elegida ? "border-teal-700" : "border-slate-300"}`}
      >
        {elegida ? <span className="size-2 rounded-full bg-teal-700" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span
            className={`min-w-0 break-words text-sm font-medium ${motivo ? "text-slate-500" : "text-slate-800"}`}
          >
            {titulo}
          </span>
          {etiqueta ? (
            <span className="shrink-0 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
              {etiqueta}
            </span>
          ) : null}
        </span>
        <span
          className={`block text-sm ${motivo ? "text-amber-700" : "text-slate-500"}`}
        >
          {motivo ?? detalle}
        </span>
      </span>
    </button>
  );
}

/** Qué pasa con el precio: el del producto que ya existe o el del nuevo. */
function Precio({
  producto,
  eleccion,
  recepcion,
  categorias,
  onChange,
}: PropsDeProducto & { categorias: readonly CatalogNamedOption[] }) {
  const { nuevo } = producto;
  if (eleccion.entraEn === NUEVO)
    return (
      <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
          Nombre
          <input
            value={eleccion.nombre}
            maxLength={250}
            onChange={(evento) => onChange({ nombre: evento.target.value })}
            className={`${field} mt-1 font-normal`}
          />
        </label>
        <div className="text-sm font-medium text-slate-700">
          Categoría (opcional)
          <SearchableSaleSelect
            floatingOptions
            label="Categoría"
            placeholder="Sin categoría"
            value={eleccion.categoria}
            options={categorias.map((categoria) => ({
              value: categoria.id,
              label: categoria.path ?? categoria.name,
            }))}
            onChange={(categoria) => onChange({ categoria })}
          />
        </div>
        {nuevo.siguePvp ? (
          <div className="text-sm font-medium text-slate-700">
            Precio de venta
            <p className="mt-1 flex h-10 items-center rounded-lg bg-slate-50 px-3 font-semibold tabular-nums text-slate-800">
              {pesos(nuevo.precioMinor)}
            </p>
            <p className="mt-1 font-normal text-slate-500">
              Sigue el PVP: se actualiza solo.
            </p>
          </div>
        ) : (
          <MoneyInput
            label="Precio de venta"
            labelClassName="block text-sm font-medium text-slate-700"
            value={eleccion.precio}
            onChange={(precio) => onChange({ precio })}
          />
        )}
      </div>
    );
  const destino = elegido(producto, eleccion);
  if (!destino) return null;
  const { estado, precioMinor, motivo } = destino.pvp;
  const actual = destino.precioMinor
    ? pesos(destino.precioMinor)
    : "sin precio";
  if (estado === "SE_PUEDE" && recepcion.puedeCambiarPrecios)
    return (
      <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-slate-100 pt-4">
        <input
          type="checkbox"
          checked={eleccion.seguirPvp}
          onChange={(evento) => onChange({ seguirPvp: evento.target.checked })}
          className="mt-0.5 size-4 shrink-0 accent-teal-700"
        />
        <span className="text-sm">
          <span className="block font-medium text-slate-800">
            Seguir el PVP
          </span>
          <span className="block text-slate-600">
            {pasaAlPvp(producto, eleccion, recepcion)
              ? `Su precio pasa de ${actual} a ${pesos(precioMinor)} y después se actualiza solo.`
              : `Su precio queda en ${actual}.`}
          </span>
        </span>
      </label>
    );
  const QUE_PASA: Record<typeof estado, string> = {
    SIN_PVP: `Su precio no cambia: ${actual}.`,
    YA_LO_SIGUE: `Ya sigue el PVP: se vende a ${actual} y se actualiza solo.`,
    A_MANO: `Su precio se puso a mano y no cambia: ${actual}.`,
    NO_PUEDE: `${motivo ?? ""} Su precio no cambia: ${actual}.`,
    SE_PUEDE: `Podría seguir el PVP (${pesos(precioMinor)}), pero no tenés permiso para cambiar precios. Queda en ${actual}.`,
  };
  return (
    <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-600">
      {QUE_PASA[estado]}
    </p>
  );
}

/** El lote y el vencimiento de lo que llega sin número. */
function Lotes({ producto, eleccion, recepcion, onChange }: PropsDeProducto) {
  const faltan = lotesPorCargar(producto, eleccion, recepcion);
  if (!faltan.length) return null;
  const conVencimiento = pideVencimiento(producto, eleccion, recepcion);
  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <CalendarClock size={16} aria-hidden className="text-teal-700" />
        Llega sin número de lote: miralo en el envase y cargalo.
      </p>
      <div className="mt-2 space-y-2">
        {faltan.map((lote) => {
          const cargado = eleccion.lotes[lote.itemId] ?? {
            numero: "",
            vence: "",
          };
          const cambiar = (cambios: Partial<typeof cargado>) =>
            onChange({
              lotes: {
                ...eleccion.lotes,
                [lote.itemId]: { ...cargado, ...cambios },
              },
            });
          return (
            <div
              key={lote.itemId}
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
            >
              <Rotulo texto={`Lote (${enUnidades(lote.unidades)})`}>
                <input
                  aria-label={`Número de lote de ${producto.name}`}
                  value={cargado.numero}
                  maxLength={100}
                  autoComplete="off"
                  onChange={(evento) =>
                    cambiar({ numero: evento.target.value })
                  }
                  className={field}
                />
              </Rotulo>
              {conVencimiento ? (
                <Rotulo
                  texto={lote.vence ? "Vencimiento" : "Vencimiento (opcional)"}
                >
                  <SelectorVencimiento
                    label={`Vencimiento de ${producto.name}`}
                    value={lote.vence ?? cargado.vence}
                    readOnly={lote.vence !== null}
                    onChange={(vence) => cambiar({ vence })}
                  />
                </Rotulo>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const Rotulo = ({
  texto,
  children,
}: {
  texto: string;
  children: ReactNode;
}) => (
  <div className="text-sm text-slate-600">
    <p className="mb-1">{texto}</p>
    {children}
  </div>
);
