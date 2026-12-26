import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Eye,
  Glasses,
  Package,
  PencilLine,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  TIPOS_DE_RENGLON_DE_TRABAJO,
  TIPOS_DE_TRABAJO,
  type FichaDeTrabajo,
  type RecetaDeOptica,
  type TipoDeRenglonDeTrabajo,
  type TipoDeTrabajo,
  type UsoDeReceta,
} from "@gestion/contracts";

import { Boton } from "./boton";
import { ElegirCliente } from "./elegir-cliente";
import { getParties, type CatalogProduct, type Party } from "./lib/api";
import { botonTexto } from "./lib/botones";
import { useBuscarAlEscribir } from "./lib/buscar-al-escribir";
import { aTextoDeImporte, fechaCorta, pesos } from "./lib/finanzas";
import { hoyEnArgentina, masPlazo, mensajeDe } from "./lib/mascotas";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { graduacionEnTexto, nombreDeUso } from "./lib/optica";
import { cambiarTrabajo, crearTrabajo, getRecetas } from "./lib/optica-api";
import {
  CRISTALES,
  cuentaDe,
  datosDelTrabajo,
  descripcionDe,
  estaVacio,
  MATERIALES,
  renglonesDeEntrada,
  renglonNuevo,
  trabajoParaEditar,
  trabajoParaRepetir,
  trabajoVacio,
  TRATAMIENTOS,
  type RenglonEscrito,
  type TrabajoEscrito,
} from "./lib/optica-trabajo";
import {
  buscarProductos,
  productosDeLista,
  productosPorIds,
} from "./lib/productos-api";
import { useUnaVez } from "./lib/una-vez";
import { Campo, Pie, type AlGuardar } from "./mascota-dialogos";
import { MoneyInput } from "./money-input";
import { EditorDeReceta } from "./optica-receta";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { SelectorFecha } from "./selector-fecha";
import { PayableDialog, field } from "./supplier-payables/dialog";

const PARA_CUANDO = [
  { texto: "3 días", dias: 3 },
  { texto: "7 días", dias: 7 },
  { texto: "15 días", dias: 15 },
] as const;
const REPONER = [
  { texto: "1 mes", meses: 1 },
  { texto: "3 meses", meses: 3 },
  { texto: "6 meses", meses: 6 },
] as const;

const CRISTAL_DEL_USO: Partial<Record<UsoDeReceta, string>> = {
  LEJOS: "Monofocal",
  CERCA: "Monofocal",
  BIFOCAL: "Bifocal",
  MULTIFOCAL: "Multifocal",
  OCUPACIONAL: "Ocupacional",
};

const nombreDelProducto = (p: CatalogProduct) =>
  [p.name, p.presentation].filter(Boolean).join(" · ").slice(0, 120);

type Hallado = {
  producto: CatalogProduct;
  precioMinor: string | null;
  stock: number | undefined;
};

/** Alta, corrección o repetición de un trabajo. */
export function EditorDeTrabajo({
  token,
  organizationId,
  branchId,
  veCostos,
  trabajo,
  repetir,
  cliente: fijo,
  receta: conReceta,
  onCerrar,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  veCostos: boolean;
  /** El que se corrige. */
  trabajo?: FichaDeTrabajo;
  /** Uno anterior del que se copia todo menos las fechas. */
  repetir?: FichaDeTrabajo;
  /** Ya se sabe de quién es: no se elige. */
  cliente?: { id: string; name: string };
  /** Recién cargada: el trabajo sale con ella. */
  receta?: RecetaDeOptica;
  onCerrar: () => void;
  onGuardado: AlGuardar;
}) {
  const hoy = hoyEnArgentina();
  const memoria = useMemoriaDePantallas();
  const deQuien =
    fijo ?? conReceta?.cliente ?? repetir?.cliente ?? trabajo?.cliente;
  const [t, setT] = useState<TrabajoEscrito>(() =>
    trabajo
      ? trabajoParaEditar(trabajo)
      : repetir
        ? trabajoParaRepetir(repetir)
        : {
            ...trabajoVacio(deQuien?.id),
            ...(conReceta
              ? {
                  recetaId: conReceta.id,
                  tipoDeCristal: CRISTAL_DEL_USO[conReceta.uso] ?? "",
                  ...(conReceta.uso === "CONTACTO"
                    ? {
                        tipo: "CONTACTO" as const,
                        renglones: renglonesDeEntrada("CONTACTO"),
                      }
                    : {}),
                }
              : {}),
          },
  );
  const cambiar = (cambio: Partial<TrabajoEscrito>) =>
    setT((antes) => ({ ...antes, ...cambio }));
  const [cliente, setCliente] = useState<Party | undefined>(() =>
    memoria?.clientes?.find(({ id }) => id === deQuien?.id),
  );
  // La del trabajo se ve desde el principio; las demás llegan enseguida.
  const [recetas, setRecetas] = useState<RecetaDeOptica[]>(() => {
    const suya = conReceta ?? (trabajo ?? repetir)?.receta;
    return suya && !suya.anulada ? [suya] : [];
  });
  // De quién son las que ya llegaron: antes no se dice que no tiene.
  const [recetasDe, setRecetasDe] = useState("");
  const [laboratorios, setLaboratorios] = useState<Party[]>([]);
  const [altaDeReceta, setAltaDeReceta] = useState(false);
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  // El mismo id en cada reintento: no se carga dos veces.
  const id = useRef(crypto.randomUUID());
  const cobrado = Boolean(trabajo?.cobrado || trabajo?.coberturaCobrada);
  const entregado = trabajo?.estado === "ENTREGADO";
  const deAnteojos = t.tipo === "ANTEOJOS";

  useEffect(() => {
    let vigente = true;
    void getParties(token, organizationId, "suppliers")
      .then((leidos) => vigente && setLaboratorios(leidos))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId]);

  // De quién es ya se sabe, pero falta su lista de precios.
  const deQuienId = deQuien?.id;
  const sinFicha = !cliente;
  useEffect(() => {
    if (!deQuienId || !sinFicha) return;
    let vigente = true;
    void getParties(token, organizationId, "customers")
      .then(
        (leidos) =>
          vigente && setCliente(leidos.find(({ id }) => id === deQuienId)),
      )
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, deQuienId, sinFicha]);

  const { clienteId } = t;
  useEffect(() => {
    if (!clienteId) return setRecetas([]);
    let vigente = true;
    void getRecetas(token, organizationId, { cliente: clienteId })
      .then(({ items }) => {
        if (!vigente) return;
        setRecetas(items.filter(({ anulada }) => !anulada));
        setRecetasDe(clienteId);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, clienteId]);

  // Al repetir uno viejo, lo del stock va al precio de hoy.
  const priceListId = cliente?.priceListId ?? undefined;
  const viejos = useRef(
    repetir?.renglones.flatMap((r) => r.productId ?? []) ?? [],
  );
  useEffect(() => {
    if (!viejos.current.length) return;
    let vigente = true;
    void productosPorIds(token, organizationId, branchId, viejos.current)
      .then((productos) => {
        if (!vigente) return;
        setT((antes) => ({
          ...antes,
          renglones: antes.renglones.map((r) => {
            if (!r.productId) return r;
            const hoyVale = productos.find((p) => p.id === r.productId);
            return {
              ...r,
              precio: hoyVale?.prices[0]
                ? aTextoDeImporte(hoyVale.prices[0].amountMinor)
                : "",
            };
          }),
        }));
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId]);

  const buscar = async (texto: string): Promise<Hallado[]> => {
    const [{ items, stock }, lista] = await Promise.all([
      buscarProductos(
        token,
        organizationId,
        branchId,
        { texto, estado: "active" },
        1,
        20,
      ),
      // Un cliente con su lista paga ese precio, como en Ventas.
      priceListId
        ? productosDeLista(
            token,
            organizationId,
            priceListId,
            { texto },
            1,
            50,
          ).catch(() => undefined)
        : undefined,
    ]);
    return items.map((producto) => ({
      producto,
      precioMinor:
        lista?.precios.find((p) => p.productId === producto.id)?.amountMinor ??
        producto.prices[0]?.amountMinor ??
        null,
      stock: stock.find((s) => s.productId === producto.id)?.vendible,
    }));
  };

  const cambiarRenglon = (
    renglonId: string,
    cambio: Partial<RenglonEscrito>,
  ) => {
    setT((antes) => ({
      ...antes,
      renglones: antes.renglones.map((r) =>
        r.id === renglonId ? { ...r, ...cambio } : r,
      ),
    }));
  };
  const elegirTipo = (tipo: TipoDeTrabajo) =>
    cambiar({
      tipo,
      // Lo que ya se cargó no se pisa.
      ...(t.renglones.every(estaVacio)
        ? { renglones: renglonesDeEntrada(tipo) }
        : {}),
    });
  const elegirReceta = (recetaId: string) => {
    const uso = recetas.find((r) => r.id === recetaId)?.uso;
    cambiar({
      recetaId,
      ...(uso && deAnteojos && !t.tipoDeCristal.trim()
        ? { tipoDeCristal: CRISTAL_DEL_USO[uso] ?? "" }
        : {}),
    });
  };

  const guardar = () =>
    unaVez(async () => {
      const listo = datosDelTrabajo(t, veCostos);
      if ("error" in listo) return setError(listo.error);
      setError("");
      try {
        const guardado = trabajo
          ? await cambiarTrabajo(token, organizationId, trabajo.id, {
              ...listo.datos,
              expectedUpdatedAt: trabajo.updatedAt,
            })
          : await crearTrabajo(token, organizationId, {
              ...listo.datos,
              id: id.current,
              branchId,
            });
        await onGuardado(
          trabajo
            ? "Trabajo guardado."
            : `Trabajo N° ${guardado.numero} cargado.`,
          guardado.id,
        );
      } catch (causa) {
        setError(mensajeDe(causa));
      }
    });

  const receta = recetas.find((r) => r.id === t.recetaId);
  const opcionesDeReceta = [
    {
      value: "",
      label:
        !recetas.length && t.clienteId && recetasDe === t.clienteId
          ? "No tiene cargadas"
          : "Sin receta",
    },
    ...recetas.map((r) => ({
      value: r.id,
      label: `${fechaCorta(r.fecha)} · ${nombreDeUso(r.uso)}`,
    })),
  ];
  const opcionesDeLaboratorio = useMemo(() => {
    const activos = laboratorios
      .filter((l) => l.active)
      .map((l) => ({ value: l.id, label: l.name }));
    const suyo = trabajo?.laboratorio ?? repetir?.laboratorio;
    return [
      { value: "", label: "Sin elegir" },
      ...(suyo && !activos.some((o) => o.value === suyo.id)
        ? [{ value: suyo.id, label: suyo.name }]
        : []),
      ...activos,
    ];
  }, [laboratorios, trabajo, repetir]);
  const cuenta = cuentaDe(t);

  return (
    <>
      <PayableDialog
        amplio
        title={
          trabajo
            ? `Editar trabajo N° ${trabajo.numero}`
            : repetir
              ? `Otro igual al N° ${repetir.numero}`
              : "Nuevo trabajo"
        }
        icono={<Glasses size={20} />}
        onClose={onCerrar}
      >
        <form
          onSubmit={(evento) => {
            evento.preventDefault();
            void guardar();
          }}
        >
          {cobrado ? (
            <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              Ya se cobró: lo que lleva, los precios y la obra social no se
              cambian. Para corregirlos, anulá primero la venta.
            </p>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-2">
            <Campo titulo="Cliente">
              {deQuien ? (
                <p className="flex h-10 items-center rounded-lg bg-slate-50 px-3 font-medium text-slate-800">
                  {deQuien.name}
                </p>
              ) : (
                <ElegirCliente
                  token={token}
                  organizationId={organizationId}
                  branchId={branchId}
                  etiqueta="Cliente"
                  valor={t.clienteId}
                  onElegir={(nuevo, suyo) => {
                    setCliente(suyo);
                    cambiar({ clienteId: nuevo, recetaId: "" });
                  }}
                />
              )}
            </Campo>
            <Campo titulo="Receta">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 basis-48">
                  <ProductFilterSelect
                    compact
                    label="Receta"
                    icon={null}
                    disabled={!t.clienteId || entregado}
                    value={t.recetaId}
                    options={opcionesDeReceta}
                    onChange={elegirReceta}
                  />
                </div>
                <Boton
                  variante="suave"
                  icono={<Eye size={15} />}
                  disabled={!t.clienteId || entregado}
                  onClick={() => setAltaDeReceta(true)}
                >
                  Cargar receta
                </Boton>
              </div>
              {receta ? (
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  {graduacionEnTexto(receta.graduacion)}
                </p>
              ) : null}
            </Campo>
          </div>

          <Titulo>Qué es</Titulo>
          <div
            role="radiogroup"
            aria-label="Qué trabajo es"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {TIPOS_DE_TRABAJO.map(({ codigo, nombre }) => (
              <button
                key={codigo}
                type="button"
                role="radio"
                aria-checked={t.tipo === codigo}
                onClick={() => elegirTipo(codigo)}
                className={`h-10 rounded-lg border px-2 ${t.tipo === codigo ? "border-teal-600 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-700 hover:border-marca-908"}`}
              >
                <span className="text-sm font-medium">{nombre}</span>
              </button>
            ))}
          </div>

          {deAnteojos ? (
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <ConSugerencias
                titulo="Tipo de cristal"
                valor={t.tipoDeCristal}
                sugerencias={CRISTALES}
                onCambiar={(tipoDeCristal) => cambiar({ tipoDeCristal })}
              />
              <ConSugerencias
                titulo="Material"
                valor={t.material}
                sugerencias={MATERIALES}
                onCambiar={(material) => cambiar({ material })}
              />
              <Tratamientos
                elegidos={t.tratamientos}
                onCambiar={(tratamientos) => cambiar({ tratamientos })}
              />
            </div>
          ) : null}

          <fieldset disabled={cobrado} className="min-w-0">
            <Titulo>Qué lleva y cuánto se cobra</Titulo>
            <div className="grid gap-2">
              {t.renglones.map((r) => (
                <Renglon
                  key={r.id}
                  renglon={r}
                  sugerida={descripcionDe({ ...r, descripcion: "" }, t)}
                  buscar={buscar}
                  onCambiar={(cambio) => cambiarRenglon(r.id, cambio)}
                  onQuitar={() =>
                    cambiar({
                      renglones: t.renglones.filter((x) => x.id !== r.id),
                    })
                  }
                />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TIPOS_DE_RENGLON_DE_TRABAJO.map(({ codigo, nombre }) => (
                <button
                  key={codigo}
                  type="button"
                  disabled={t.renglones.length >= 20}
                  onClick={() =>
                    cambiar({
                      renglones: [...t.renglones, renglonNuevo(codigo)],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-1 text-teal-700 hover:bg-teal-100 disabled:opacity-50"
                >
                  <Plus size={13} aria-hidden />
                  <span className="text-xs font-medium">{nombre}</span>
                </button>
              ))}
            </div>

            <Titulo>Obra social (opcional)</Titulo>
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]">
              <Campo titulo="Cuál (se guarda como un cliente)">
                <ElegirCliente
                  opcional
                  token={token}
                  organizationId={organizationId}
                  branchId={branchId}
                  etiqueta="Obra social"
                  placeholder="Buscá la obra social…"
                  nuevo="Nueva"
                  valor={t.obraSocialId}
                  {...((trabajo ?? repetir)?.obraSocial
                    ? { inicial: (trabajo ?? repetir)!.obraSocial! }
                    : {})}
                  onElegir={(obraSocialId) =>
                    cambiar({
                      obraSocialId,
                      ...(obraSocialId ? {} : { cobertura: "" }),
                    })
                  }
                />
              </Campo>
              {t.obraSocialId ? (
                <>
                  <MoneyInput
                    label="Cuánto cubre"
                    ariaLabel="Cuánto cubre la obra social"
                    labelClassName="text-sm text-slate-500"
                    required={false}
                    value={t.cobertura}
                    onChange={(cobertura) => cambiar({ cobertura })}
                  />
                  <Campo titulo="N° de afiliado">
                    <input
                      aria-label="Número de afiliado"
                      maxLength={40}
                      value={t.afiliado}
                      onChange={(e) => cambiar({ afiliado: e.target.value })}
                      className={field}
                    />
                  </Campo>
                  <Campo titulo="Autorización">
                    <input
                      aria-label="Número de autorización"
                      maxLength={40}
                      value={t.autorizacion}
                      onChange={(e) =>
                        cambiar({ autorizacion: e.target.value })
                      }
                      className={field}
                    />
                  </Campo>
                </>
              ) : null}
            </div>
          </fieldset>

          <Titulo>Laboratorio y fechas</Titulo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo titulo="Laboratorio que lo hace (se cargan en Proveedores)">
              <SearchableSaleSelect
                floatingOptions
                label="Laboratorio que lo hace"
                placeholder="Sin elegir"
                value={t.laboratorioId}
                options={opcionesDeLaboratorio}
                maxResults={30}
                onChange={(laboratorioId) => cambiar({ laboratorioId })}
              />
            </Campo>
            {veCostos ? (
              <MoneyInput
                label="Lo que cobra el laboratorio (opcional, sólo lo ves vos)"
                ariaLabel="Lo que cobra el laboratorio"
                labelClassName="text-sm text-slate-500"
                required={false}
                value={t.costo}
                onChange={(costo) => cambiar({ costo })}
              />
            ) : null}
            <FechaConPlazos
              titulo="Prometido para el"
              valor={t.prometidoPara}
              desde={hoy}
              plazos={PARA_CUANDO}
              onCambiar={(prometidoPara) => cambiar({ prometidoPara })}
            />
            {t.tipo === "CONTACTO" ? (
              <FechaConPlazos
                titulo="Reponer el (opcional): te lo recordamos"
                valor={t.reponerEl}
                desde={hoy}
                plazos={REPONER}
                onCambiar={(reponerEl) => cambiar({ reponerEl })}
              />
            ) : null}
            {deAnteojos ? (
              <Campo titulo="Medidas del armazón (opcional)">
                <input
                  aria-label="Medidas del armazón"
                  maxLength={60}
                  placeholder="Ej.: 52-18-140"
                  value={t.medidas}
                  onChange={(e) => cambiar({ medidas: e.target.value })}
                  className={field}
                />
              </Campo>
            ) : null}
            <Campo
              titulo="Indicaciones para el laboratorio (opcional)"
              className="sm:col-span-2"
            >
              <textarea
                aria-label="Indicaciones para el laboratorio"
                rows={2}
                maxLength={1000}
                value={t.indicaciones}
                onChange={(e) => cambiar({ indicaciones: e.target.value })}
                className={`${field} h-auto py-2`}
              />
            </Campo>
            <Campo
              titulo="Notas internas (opcional): no se imprimen"
              className="sm:col-span-2"
            >
              <textarea
                aria-label="Notas internas"
                rows={2}
                maxLength={1000}
                value={t.notas}
                onChange={(e) => cambiar({ notas: e.target.value })}
                className={`${field} h-auto py-2`}
              />
            </Campo>
          </div>

          <dl className="mt-4 flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600 tabular-nums">
            <Importe que="Total" minor={cuenta.total} />
            {cuenta.cobertura > 0n ? (
              <Importe que="Cubre la obra social" minor={cuenta.cobertura} />
            ) : null}
            <Importe que="Paga el cliente" minor={cuenta.cliente} fuerte />
          </dl>
          <Pie error={error}>
            <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
              Cancelar
            </Boton>
            <Boton
              type="submit"
              variante="primario"
              icono={<Save size={15} />}
              disabled={enviando}
            >
              Guardar trabajo
            </Boton>
          </Pie>
        </form>
      </PayableDialog>
      {altaDeReceta ? (
        <EditorDeReceta
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          cliente={
            deQuien ?? { id: t.clienteId, name: cliente?.name ?? "Cliente" }
          }
          {...(t.tipo === "CONTACTO" ? { uso: "CONTACTO" as const } : {})}
          onCerrar={() => setAltaDeReceta(false)}
          onGuardada={async (_, nueva) => {
            const { items } = await getRecetas(token, organizationId, {
              cliente: t.clienteId,
            });
            const suyas = items.filter(({ anulada }) => !anulada);
            const uso = suyas.find((r) => r.id === nueva)?.uso;
            setRecetas(suyas);
            cambiar({
              recetaId: nueva,
              ...(uso && deAnteojos && !t.tipoDeCristal.trim()
                ? { tipoDeCristal: CRISTAL_DEL_USO[uso] ?? "" }
                : {}),
            });
            setAltaDeReceta(false);
          }}
        />
      ) : null}
    </>
  );
}

function Titulo({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-5 mb-2 text-sm font-semibold text-slate-800">
      {children}
    </h3>
  );
}

function Importe({
  que,
  minor,
  fuerte = false,
}: {
  que: string;
  minor: bigint;
  fuerte?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <dt>{que}</dt>
      <dd
        className={
          fuerte
            ? "text-base font-semibold text-marca-535"
            : "font-medium text-slate-800"
        }
      >
        {pesos(minor)}
      </dd>
    </div>
  );
}

const pastilla = (elegida: boolean) =>
  `rounded-md px-2 py-1 ${elegida ? "bg-teal-700 text-white" : "bg-teal-50 text-teal-700 hover:bg-teal-100"}`;

function ConSugerencias({
  titulo,
  valor,
  sugerencias,
  onCambiar,
}: {
  titulo: string;
  valor: string;
  sugerencias: readonly string[];
  onCambiar: (valor: string) => void;
}) {
  return (
    <Campo titulo={titulo}>
      <input
        aria-label={titulo}
        maxLength={60}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        className={field}
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {sugerencias.map((texto) => (
          <button
            key={texto}
            type="button"
            aria-pressed={valor === texto}
            onClick={() => onCambiar(valor === texto ? "" : texto)}
            className={pastilla(valor === texto)}
          >
            <span className="text-xs font-medium">{texto}</span>
          </button>
        ))}
      </div>
    </Campo>
  );
}

function Tratamientos({
  elegidos,
  onCambiar,
}: {
  elegidos: readonly string[];
  onCambiar: (elegidos: string[]) => void;
}) {
  const [otro, setOtro] = useState("");
  const alternar = (texto: string) =>
    onCambiar(
      elegidos.includes(texto)
        ? elegidos.filter((x) => x !== texto)
        : [...elegidos, texto],
    );
  const sumar = () => {
    const texto = otro.trim();
    if (texto && !elegidos.includes(texto) && elegidos.length < 12)
      onCambiar([...elegidos, texto]);
    setOtro("");
  };
  return (
    <Campo titulo="Tratamientos" className="lg:col-span-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          ...TRATAMIENTOS,
          ...elegidos.filter((x) => !TRATAMIENTOS.includes(x)),
        ].map((texto) => (
          <button
            key={texto}
            type="button"
            aria-pressed={elegidos.includes(texto)}
            onClick={() => alternar(texto)}
            className={pastilla(elegidos.includes(texto))}
          >
            <span className="text-xs font-medium">{texto}</span>
          </button>
        ))}
        <input
          aria-label="Otro tratamiento"
          placeholder="Otro…"
          maxLength={40}
          value={otro}
          onChange={(e) => setOtro(e.target.value)}
          onBlur={sumar}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            sumar();
          }}
          className="h-7 w-28 rounded-md border border-slate-200 bg-white px-2 text-xs outline-none focus:border-teal-500"
        />
      </div>
    </Campo>
  );
}

function FechaConPlazos({
  titulo,
  valor,
  desde,
  plazos,
  onCambiar,
}: {
  titulo: string;
  valor: string;
  desde: string;
  plazos: readonly ({ texto: string } & (
    { dias: number } | { meses: number }
  ))[];
  onCambiar: (valor: string) => void;
}) {
  return (
    <Campo titulo={titulo}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <SelectorFecha
            compact
            label={titulo}
            value={valor}
            onChange={onCambiar}
          />
        </div>
        {plazos.map((plazo) => (
          <button
            key={plazo.texto}
            type="button"
            aria-label={`Dentro de ${plazo.texto}`}
            onClick={() => onCambiar(masPlazo(desde, plazo))}
            className="h-10 whitespace-nowrap rounded-md bg-slate-100 px-2.5 text-slate-700 hover:bg-teal-50 hover:text-teal-700"
          >
            <span className="text-xs font-medium">{plazo.texto}</span>
          </button>
        ))}
      </div>
    </Campo>
  );
}

const NOMBRE_DE_RENGLON = (tipo: TipoDeRenglonDeTrabajo) =>
  TIPOS_DE_RENGLON_DE_TRABAJO.find(({ codigo }) => codigo === tipo)!.nombre;

/** Un armazón del stock o algo escrito a mano, con su cantidad y su precio. */
function Renglon({
  renglon: r,
  sugerida,
  buscar,
  onCambiar,
  onQuitar,
}: {
  renglon: RenglonEscrito;
  /** Lo que se guarda si no se escribe nada. */
  sugerida: string;
  buscar: (texto: string) => Promise<Hallado[]>;
  onCambiar: (cambio: Partial<RenglonEscrito>) => void;
  onQuitar: () => void;
}) {
  const [hallados, setHallados] = useState<Hallado[]>([]);
  const alEscribir = useBuscarAlEscribir(async (texto) =>
    setHallados(await buscar(texto)),
  );
  const nombre = NOMBRE_DE_RENGLON(r.tipo);
  const elegido = hallados.find((h) => h.producto.id === r.productId);
  const opciones = hallados.map(({ producto, precioMinor, stock }) => ({
    value: producto.id,
    label: [
      nombreDelProducto(producto),
      precioMinor ? pesos(precioMinor) : "sin precio",
      stock === undefined ? null : `stock ${stock}`,
      producto.barcodes[0]?.code,
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)_36px] items-end gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[minmax(0,1fr)_72px_160px_36px]">
      <div className="col-span-3 min-w-0 text-sm text-slate-500 md:col-span-1">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span>{nombre}</span>
          {r.productId ? (
            elegido?.stock !== undefined && elegido.stock < 1 ? (
              <span className="text-xs text-amber-700">Sin stock hoy</span>
            ) : null
          ) : (
            <button
              type="button"
              onClick={() => onCambiar({ aMano: !r.aMano, descripcion: "" })}
              className={`${botonTexto} py-0!`}
            >
              {r.aMano ? (
                <Package size={13} aria-hidden />
              ) : (
                <PencilLine size={13} aria-hidden />
              )}
              {r.aMano ? "Buscar en el stock" : "Escribirlo a mano"}
            </button>
          )}
        </div>
        {r.productId ? (
          <p className="flex h-10 items-center gap-2 rounded-lg border border-marca-908 bg-marca-970 px-3 text-marca-535">
            <Package size={15} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium">
              {r.descripcion}
            </span>
            <button
              type="button"
              aria-label={`Cambiar ${r.descripcion}`}
              onClick={() =>
                onCambiar({ productId: null, descripcion: "", precio: "" })
              }
              className="grid size-6 shrink-0 place-items-center rounded hover:bg-white"
            >
              <X size={14} aria-hidden />
            </button>
          </p>
        ) : r.aMano ? (
          <input
            aria-label={`${nombre}: qué es`}
            maxLength={120}
            placeholder={sugerida || "Ej.: soldadura de patilla"}
            value={r.descripcion}
            onChange={(e) => onCambiar({ descripcion: e.target.value })}
            className={field}
          />
        ) : (
          <SearchableSaleSelect
            compact
            floatingOptions
            label={`${nombre}: buscar en el stock`}
            placeholder="Buscá por nombre o código, o escanealo"
            value=""
            options={opciones}
            maxResults={20}
            onQueryChange={alEscribir}
            onChange={(productId) => {
              const hallado = hallados.find((h) => h.producto.id === productId);
              if (hallado)
                onCambiar({
                  productId,
                  descripcion: nombreDelProducto(hallado.producto),
                  precio: hallado.precioMinor
                    ? aTextoDeImporte(hallado.precioMinor)
                    : "",
                });
            }}
          />
        )}
      </div>
      <label className="text-sm text-slate-500">
        Cant.
        <input
          aria-label={`${nombre}: cantidad`}
          inputMode="numeric"
          maxLength={3}
          value={r.cantidad}
          onChange={(e) => onCambiar({ cantidad: e.target.value })}
          className={`${field} mt-1 text-center`}
        />
      </label>
      <MoneyInput
        label={r.cantidad.trim() === "1" ? "Precio" : "Precio de cada uno"}
        ariaLabel={`${nombre}: precio`}
        labelClassName="min-w-0 text-sm text-slate-500"
        required={false}
        value={r.precio}
        onChange={(precio) => onCambiar({ precio })}
      />
      <button
        type="button"
        aria-label={`Quitar ${nombre.toLocaleLowerCase("es")}`}
        onClick={onQuitar}
        className="grid h-10 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700"
      >
        <Trash2 size={16} aria-hidden />
      </button>
    </div>
  );
}
