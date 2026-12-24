import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Plus,
  ScanBarcode,
  Trash2,
} from "lucide-react";
import type { EmpresaDestino } from "@gestion/contracts";

import { Boton } from "./boton";
import { DestinoDeTransferencia } from "./destino-de-transferencia";
import { Espera } from "./espera";
import { Aviso } from "./finanzas/piezas";
import { InventorySearchSelect } from "./inventory-search-select";
import {
  createTransfer,
  type BranchListItem,
  type CatalogProduct,
  type DondeQuedo,
  type StockLot,
} from "./lib/api";
import { useBandejaVentas } from "./lib/bandeja-ventas";
import { botonTexto } from "./lib/botones";
import { useBuscarAlEscribir } from "./lib/buscar-al-escribir";
import { lotesConPendientes, lotesSinEnviar } from "./lib/compras-sin-conexion";
import { useOrigenDeDatos } from "./lib/copia-de-trabajo";
import { destinoElegido } from "./lib/destino-de-transferencia";
import { useTextosDelRubro } from "./lib/empresas";
import { useEnPantalla } from "./lib/en-pantalla";
import { opcionDeProducto } from "./lib/inventory-products";
import {
  MAXIMO_DE_RENGLONES,
  cambiarCantidad,
  cambiarLote,
  loteLibre,
  lotesPorProducto,
  paraMandar,
  problemaDe,
  sumarOtroLote,
  sumarProducto,
  textoDelLote,
  totalesDe,
  type AlSumar,
  type Renglon,
} from "./lib/renglones-de-transferencia";
import { isQuantityScannerBurst } from "./lib/sale-quantity";
import {
  findTransferProductsByBarcode,
  prepararTransferenciaLocal,
} from "./lib/transfer-product-lookup";
import {
  FaltaAceptarReceta,
  prepararParaOtraEmpresa,
  type SucursalEnUso,
} from "./lib/transferencias-entre-empresas-api";
import { lotesParaTransferir } from "./lib/transferencias-sin-conexion";
import { useUnaVez } from "./lib/una-vez";
import { useCatalogoDeTrabajo } from "./lib/use-catalogo-de-trabajo";
import { OperationConfirmDialog } from "./operation-confirm-dialog";
import { ProductFilterSelect } from "./product-filter-select";
import { AvisoDeReceta } from "./transferencia-dialogos";

/** Un código de barras o interno, no un nombre a medio escribir. */
const pareceCodigo = (texto: string) =>
  /^(?=.*\d)[0-9a-z-]{8,}$/i.test(texto.trim());

const unidades = (n: number) => n.toLocaleString("es-AR");

/**
 * Armar una transferencia (SISTEMA-203): todos los productos que se mandan
 * juntos, a otra sucursal o a otra empresa del mismo dueño.
 */
export function NuevaTransferencia({
  sucursal,
  branches,
  deOtrasEmpresas,
  products: productosCompletos,
  stock: stockCompleto,
  revisionDeDatos,
  alcance,
  renglones,
  onRenglones,
  onPreparada,
  onVolver,
}: {
  sucursal: SucursalEnUso;
  branches: BranchListItem[];
  deOtrasEmpresas: {
    empresas: EmpresaDestino[] | undefined;
    fallo: boolean;
    reintentar: () => void;
  };
  /** Sin conexión: el catálogo de la PC. Con conexión no se usa. */
  products: CatalogProduct[];
  stock: StockLot[];
  revisionDeDatos?: string;
  alcance: string | undefined;
  renglones: Renglon[];
  onRenglones: (renglones: Renglon[]) => void;
  /** Se vuelve a la lista recién cuando ya la tiene. */
  onPreparada: (donde: DondeQuedo) => Promise<void>;
  onVolver: () => void;
}) {
  const t = useTextosDelRubro();
  const { token, organizationId, branchId } = sucursal;
  // Catálogo de trabajo (SISTEMA-180): con conexión no se usa el catálogo ni el
  // stock enteros; el buscador pide al servidor sólo productos con stock. Sin
  // conexión, lo de la PC.
  const { pedir: enLinea, delServidor } = useOrigenDeDatos(token);
  const trabajo = useCatalogoDeTrabajo({
    token,
    organizationId,
    branchId,
    recarga: revisionDeDatos ?? stockCompleto,
    activo: enLinea,
    recordar: "transferencias",
  });
  const products = delServidor ? trabajo.productos : productosCompletos;
  const stock = delServidor ? trabajo.lotes : stockCompleto;
  const { buscar: buscarEnTrabajo, asegurar } = trabajo;
  // Para que el buscador no arranque vacío: la primera tanda con stock.
  useEffect(() => {
    if (enLinea)
      void buscarEnTrabajo("", { stock: "available" }).catch(() => {});
  }, [enLinea, buscarEnTrabajo]);
  // Los de la que quedó a medio armar, para saber cuánto hay ahora.
  const cargados = [...new Set(renglones.map(({ productId }) => productId))]
    .sort()
    .join();
  useEffect(() => {
    if (enLinea && cargados) void asegurar(cargados.split(",")).catch(() => {});
  }, [enLinea, cargados, asegurar]);
  const buscarAlEscribir = useBuscarAlEscribir(
    enLinea
      ? (texto) => buscarEnTrabajo(texto, { stock: "available" })
      : undefined,
  );

  // Sin conexión (SISTEMA-71): el stock que se ve resta lo despachado y lo
  // vendido sin enviar, y suma los lotes recibidos en compras sin enviar.
  const bandeja = useBandejaVentas(alcance);
  const disponibles = useMemo(
    () =>
      lotesParaTransferir(
        lotesConPendientes(
          stock,
          lotesSinEnviar(bandeja.deLaPc, organizationId, branchId).map(
            (lot) => ({ ...lot, unitCostMinor: "0" }) as StockLot,
          ),
        ),
        stock,
        bandeja.deLaPc,
        organizationId,
        branchId,
      ),
    [stock, bandeja.deLaPc, organizationId, branchId],
  );
  const lotesDe = useMemo(() => lotesPorProducto(disponibles), [disponibles]);

  const porTandas = !delServidor && products.length > 4000;
  const [preparada, setPreparada] = useState<{
    products: CatalogProduct[];
    disponibles: StockLot[];
    datos: Awaited<ReturnType<typeof prepararTransferenciaLocal>>;
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    setPreparada(undefined);
    if (!porTandas) return;
    const ctrl = new AbortController();
    void prepararTransferenciaLocal(products, disponibles, ctrl.signal)
      .then((datos) => {
        if (!ctrl.signal.aborted)
          setPreparada({ products, disponibles, datos });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setError("No se pudieron preparar los productos de la PC.");
      });
    return () => ctrl.abort();
  }, [porTandas, products, disponibles]);
  const local =
    preparada?.products === products && preparada.disponibles === disponibles
      ? preparada.datos
      : undefined;
  const preparando = porTandas && !local;
  const conStock = useMemo(
    () =>
      porTandas ? [] : products.filter((product) => lotesDe.has(product.id)),
    [products, lotesDe, porTandas],
  );
  const opciones = useMemo(
    () => local?.opciones ?? conStock.map(opcionDeProducto),
    [local, conStock],
  );
  const conCodigo = useCallback(
    (codigo: string) =>
      porTandas
        ? (local?.porCodigo.get(codigo.trim().toUpperCase()) ?? [])
        : findTransferProductsByBarcode(conStock, disponibles, codigo),
    [porTandas, local, conStock, disponibles],
  );

  const buscador = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState("");
  // Al elegir por nombre se sigue por la cantidad; al escanear, con el próximo.
  const [enfocar, setEnfocar] = useState("");
  const enfocado = useCallback(() => setEnfocar(""), []);
  const poner = (nuevos: Renglon[]) => {
    onRenglones(nuevos);
    setError("");
  };
  const loQueNoEntro = (
    { motivo }: Extract<AlSumar, { motivo: string }>,
    nombre: string,
  ) =>
    motivo === "SIN_STOCK"
      ? `${nombre} no tiene stock en esta sucursal.`
      : motivo === "TODO_CARGADO"
        ? `Ya cargaste todo lo que hay de ${nombre}.`
        : `Una transferencia lleva hasta ${MAXIMO_DE_RENGLONES} renglones. Prepará ésta y armá otra.`;

  const elegir = (productId: string, escrito = "", desde = renglones) => {
    const opcion = opciones.find(({ value }) => value === productId);
    if (!opcion) return;
    setAviso("");
    const escaneado = conCodigo(escrito).some(({ id }) => id === productId);
    const yaEsta = desde.find((r) => r.productId === productId);
    if (yaEsta && !escaneado) return setEnfocar(yaEsta.lotId);
    const resultado = sumarProducto(
      desde,
      { id: productId, nombre: opcion.label, detalle: opcion.detail },
      lotesDe.get(productId) ?? [],
    );
    if ("motivo" in resultado)
      return setAviso(loQueNoEntro(resultado, opcion.label));
    poner(resultado.renglones);
    if (!escaneado) setEnfocar(resultado.lotId);
  };

  // Escaneados que se buscaron en el servidor: entran cuando llegan sus lotes.
  const [porEntrar, setPorEntrar] = useState<CatalogProduct[]>([]);
  const { porCodigo } = trabajo;
  const escanear = (texto: string, desde = renglones): boolean => {
    if (!pareceCodigo(texto)) return false;
    const codigo = texto.trim();
    const [unico, otro] = conCodigo(codigo);
    if (otro) {
      setAviso("Ese código lo tienen varios productos. Elegí el correcto.");
      return false;
    }
    if (unico) elegir(unico.id, codigo, desde);
    else if (!enLinea)
      setAviso(`No hay stock de un producto con el código ${codigo}.`);
    else {
      setAviso("");
      void porCodigo(codigo).then(
        (producto) =>
          producto
            ? setPorEntrar((antes) => [...antes, producto])
            : setAviso(`No hay un producto con el código ${codigo}.`),
        () =>
          setAviso(
            `No se pudo buscar el código ${codigo}. Escanealo otra vez.`,
          ),
      );
    }
    return true;
  };
  const listos = porEntrar.filter(({ id }) => trabajo.listo(id));
  const idsListos = listos.map(({ id }) => id).join();
  useEffect(() => {
    if (!listos.length) return;
    let suma = renglones;
    let noEntro = "";
    for (const producto of listos) {
      const { value, label, detail } = opcionDeProducto(producto);
      const resultado = sumarProducto(
        suma,
        { id: value, nombre: label, detalle: detail },
        lotesDe.get(value) ?? [],
      );
      if ("motivo" in resultado) noEntro = loQueNoEntro(resultado, label);
      else suma = resultado.renglones;
    }
    if (suma !== renglones) poner(suma);
    setAviso(noEntro);
    setPorEntrar((antes) => antes.filter((p) => !listos.includes(p)));
  }, [idsListos]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- A dónde va ---
  const [destinationBranchId, setDestinationBranchId] = useEnPantalla(
    "transferencia.destino",
    "",
  );
  // A otra empresa del mismo dueño: "" es la de siempre.
  const [empresaId, setEmpresaId] = useEnPantalla("transferencia.empresa", "");
  const propias = branches.filter(
    ({ active, id }) => active && id !== branchId,
  );
  const destino = destinoElegido({
    empresaId,
    sucursalId: destinationBranchId,
    propias,
    empresas: deOtrasEmpresas.empresas ?? [],
  });

  const filas = renglones.map((renglon) => {
    const lotes = lotesDe.get(renglon.productId) ?? [];
    const lote = lotes.find(({ id }) => id === renglon.lotId);
    const leido = delServidor ? trabajo.listo(renglon.productId) : !preparando;
    return {
      renglon,
      lotes,
      lote,
      libre: loteLibre(renglones, lotes),
      problema: problemaDe(renglon, lote, leido),
    };
  });
  const totales = totalesDe(renglones);
  const falta = !renglones.length
    ? "Sumá al menos un producto."
    : filas.some(({ problema }) => problema)
      ? "Corregí lo que está marcado en rojo."
      : !destino.sucursal
        ? "Elegí a dónde va."
        : "";

  const { enviando, unaVez } = useUnaVez();
  const [receta, setReceta] = useState<FaltaAceptarReceta>();
  const [descartando, setDescartando] = useState(false);
  const preparar = async (confirmaReceta?: boolean) => {
    const datos = {
      destinationBranchId: destino.sucursal!.id,
      items: paraMandar(renglones),
    };
    // Las de otra empresa necesitan internet: no quedan guardadas en la PC.
    const donde = destino.otra
      ? await prepararParaOtraEmpresa(sucursal, {
          ...datos,
          ...(confirmaReceta ? { confirmaReceta } : {}),
        }).then(() => "SERVIDOR" as const)
      : await createTransfer(token, organizationId, branchId, datos);
    await onPreparada(donde);
  };
  const confirmar = () =>
    unaVez(async () => {
      if (falta) return setError(falta);
      setError("");
      try {
        await preparar();
      } catch (causa) {
        if (causa instanceof FaltaAceptarReceta) return setReceta(causa);
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudo preparar la transferencia.",
        );
      }
    });

  return (
    <div className="workspace-split grid flex-1 items-start gap-5">
      {receta ? (
        <AvisoDeReceta
          aviso={receta}
          onCancelar={() => setReceta(undefined)}
          onAceptar={() => preparar(true)}
        />
      ) : null}
      {descartando ? (
        <OperationConfirmDialog
          title="Descartar transferencia"
          description={`Se quitan ${totales.productos === 1 ? "el producto que cargaste" : `los ${totales.productos} productos que cargaste`}. El stock no cambia.`}
          onClose={() => setDescartando(false)}
          onConfirm={async () => {
            onRenglones([]);
            onVolver();
          }}
        />
      ) : null}
      <section className="@container flex min-h-[360px] flex-col self-stretch rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 max-sm:px-4">
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="text-base font-semibold text-slate-800">
              Nueva transferencia
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Sumá todos los productos que vas a mandar juntos.
            </p>
          </div>
          <Boton icono={<ArrowLeft size={15} />} onClick={onVolver}>
            Volver
          </Boton>
        </header>
        <div className="px-5 pt-4 pb-5 max-sm:px-4">
          <InventorySearchSelect
            label="Producto"
            labelClassName="block text-sm font-medium text-slate-600"
            className=""
            icono={<ScanBarcode size={18} aria-hidden />}
            inputRef={buscador}
            value=""
            onChange={(id, escrito) => elegir(id, escrito)}
            onEnterSinOpcion={(texto) => escanear(texto)}
            onQueryChange={buscarAlEscribir}
            disabled={preparando}
            placeholder={
              preparando
                ? "Preparando productos…"
                : t("Escaneá el código o buscá por nombre o laboratorio…")
            }
            options={opciones}
          />
          {aviso ? (
            <p role="status" className="mt-2 text-sm text-amber-700">
              {aviso}
            </p>
          ) : porEntrar.length ? (
            <p className="mt-2 text-sm text-slate-500">
              <Espera>Buscando {porEntrar[0]!.name}…</Espera>
            </p>
          ) : null}
        </div>
        {filas.length ? (
          <>
            <div
              aria-hidden
              className={`hidden border-y border-slate-200 bg-niebla-973 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 @3xl:grid ${COLUMNAS}`}
            >
              <span>Producto y lote</span>
              <span className="text-right">Hay</span>
              <span className="text-right">Mandás</span>
              <span className="text-right">Quedan</span>
            </div>
            <ul className="divide-y divide-slate-100 border-t border-slate-100 @3xl:border-t-0">
              {filas.map(({ renglon, lotes, lote, libre, problema }) => (
                <FilaDeRenglon
                  key={renglon.lotId}
                  renglon={renglon}
                  lotes={lotes.filter(
                    ({ id }) =>
                      id === renglon.lotId ||
                      !renglones.some(({ lotId }) => lotId === id),
                  )}
                  lote={lote}
                  problema={problema}
                  enfocar={enfocar === renglon.lotId}
                  onEnfocado={enfocado}
                  onCantidad={(escrito) =>
                    poner(cambiarCantidad(renglones, renglon.lotId, escrito))
                  }
                  onLote={(id) => {
                    const nuevo = lotes.find((l) => l.id === id);
                    if (nuevo)
                      poner(cambiarLote(renglones, renglon.lotId, nuevo));
                  }}
                  onOtroLote={
                    libre
                      ? () => {
                          poner(sumarOtroLote(renglones, renglon, libre));
                          setEnfocar(libre.id);
                        }
                      : undefined
                  }
                  onEscaneo={(codigo, cantidad) => {
                    const antes = cambiarCantidad(
                      renglones,
                      renglon.lotId,
                      cantidad,
                    );
                    poner(antes);
                    escanear(codigo, antes);
                    buscador.current?.focus();
                  }}
                  onSeguir={() => buscador.current?.focus()}
                  onQuitar={() =>
                    poner(
                      renglones.filter(({ lotId }) => lotId !== renglon.lotId),
                    )
                  }
                />
              ))}
            </ul>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center border-t border-slate-100 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-teal-50 text-teal-700">
              <ArrowLeftRight size={22} aria-hidden />
            </span>
            <p className="mt-4 text-sm font-semibold text-slate-800">
              Todavía no sumaste productos
            </p>
            <p className="mt-1 max-w-xs text-sm leading-5 text-slate-500">
              Escaneá o buscá el primero. Podés sumar todos los que quieras.
            </p>
          </div>
        )}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-4 max-sm:p-4">
        <h2 className="text-base font-semibold text-slate-800">¿A dónde va?</h2>
        <DestinoDeTransferencia
          empresas={deOtrasEmpresas.empresas}
          fallo={deOtrasEmpresas.fallo}
          onReintentar={deOtrasEmpresas.reintentar}
          propias={propias}
          destino={destino}
          onChange={(empresa, sucursalElegida) => {
            setEmpresaId(empresa);
            setDestinationBranchId(sucursalElegida);
            setError("");
          }}
        />
        <dl className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Productos</dt>
            <dd className="font-semibold tabular-nums text-slate-800">
              {unidades(totales.productos)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Unidades</dt>
            <dd className="font-semibold tabular-nums text-slate-800">
              {unidades(totales.unidades)}
            </dd>
          </div>
        </dl>
        {error ? (
          <div className="mt-4">
            <Aviso tono="error">{error}</Aviso>
          </div>
        ) : null}
        <Boton
          variante="primario"
          icono={<ArrowRight size={15} />}
          disabled={enviando || Boolean(destino.otra?.motivo)}
          onClick={() => void confirmar()}
          className="mt-4 w-full"
        >
          Preparar transferencia
        </Boton>
        <p className="mt-3 text-sm leading-5 text-slate-500">
          Queda lista para despachar. El stock baja recién cuando la despachás.
        </p>
        {renglones.length ? (
          <button
            type="button"
            onClick={() => setDescartando(true)}
            className={`${botonTexto} mt-2 -ml-2`}
          >
            <Trash2 size={14} aria-hidden />
            <span className="text-sm">Descartar</span>
          </button>
        ) : null}
      </section>
    </div>
  );
}

/** Con lugar, columnas; si no, una tarjeta por producto. */
const COLUMNAS =
  "@3xl:grid-cols-[minmax(0,1fr)_4rem_9.5rem_4rem_2.25rem] @3xl:gap-x-5";

function FilaDeRenglon({
  renglon,
  lotes,
  lote,
  problema,
  enfocar,
  onEnfocado,
  onCantidad,
  onLote,
  onOtroLote,
  onEscaneo,
  onSeguir,
  onQuitar,
}: {
  renglon: Renglon;
  /** El suyo y los que todavía no están en la transferencia. */
  lotes: StockLot[];
  lote: StockLot | undefined;
  problema: string | undefined;
  enfocar: boolean;
  onEnfocado: () => void;
  onCantidad: (escrito: string) => void;
  onLote: (lotId: string) => void;
  /** Hay más de este producto en un lote que no se está mandando. */
  onOtroLote: (() => void) | undefined;
  /** Con la cantidad que había antes de que el lector escribiera encima. */
  onEscaneo: (codigo: string, cantidad: string) => void;
  onSeguir: () => void;
  onQuitar: () => void;
}) {
  const { nombre, detalle, cantidad } = renglon;
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!enfocar) return;
    campo.current?.focus();
    campo.current?.select();
    onEnfocado();
  }, [enfocar, onEnfocado]);
  // El lector con el cursor acá: es el próximo producto, no la cantidad.
  const rafaga = useRef({ text: "", start: 0, last: 0, antes: "" });
  const quedan = lote ? lote.quantity - Number(cantidad || 0) : undefined;
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-5 py-3 text-sm max-sm:px-4 ${COLUMNAS}`}
    >
      <div className="col-span-2 col-start-1 row-start-1 min-w-0 @3xl:col-span-1 @3xl:col-start-auto @3xl:row-start-auto">
        <p className="break-words font-medium text-slate-800 @max-3xl:pr-11">
          {nombre}
        </p>
        {detalle ? (
          <p className="break-words text-slate-500 @max-3xl:pr-11">{detalle}</p>
        ) : null}
        {lotes.length > 1 ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="w-full max-w-72">
              <ProductFilterSelect
                compact
                label={`Lote de ${nombre}`}
                icon={null}
                value={renglon.lotId}
                options={lotes.map((opcion) => ({
                  value: opcion.id,
                  label: `${textoDelLote(opcion)} · hay ${unidades(opcion.quantity)}`,
                }))}
                onChange={onLote}
              />
            </div>
            {onOtroLote ? (
              <button
                type="button"
                onClick={onOtroLote}
                className={`${botonTexto} h-9 @max-3xl:-ml-2`}
              >
                <Plus size={14} aria-hidden />
                <span className="text-sm">Sumar otro lote</span>
              </button>
            ) : null}
          </div>
        ) : (
          <p
            className={`break-words ${lote?.expiryStatus === "EXPIRED" ? "font-medium text-amber-700" : "text-slate-500"}`}
          >
            {renglon.lote}
          </p>
        )}
      </div>
      <p className="hidden text-right tabular-nums text-slate-600 @3xl:block">
        {lote ? unidades(lote.quantity) : "—"}
      </p>
      <div className="col-span-2 flex flex-wrap items-center gap-2 @3xl:col-span-1 @3xl:justify-end">
        <input
          ref={campo}
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Cantidad de ${nombre}, ${renglon.lote}`}
          aria-invalid={Boolean(problema)}
          value={cantidad}
          onFocus={(evento) => evento.currentTarget.select()}
          onChange={(evento) => onCantidad(evento.target.value)}
          onKeyDown={(evento) => {
            const ahora = evento.timeStamp;
            const { text, start, last, antes } = rafaga.current;
            if (evento.key.length === 1 && !evento.ctrlKey && !evento.metaKey) {
              const sigue = text && ahora - last < 80;
              rafaga.current = sigue
                ? { text: text + evento.key, start, last: ahora, antes }
                : {
                    text: evento.key,
                    start: ahora,
                    last: ahora,
                    antes: cantidad,
                  };
            }
            if (evento.key !== "Enter") return;
            evento.preventDefault();
            if (isQuantityScannerBurst(rafaga.current, ahora))
              onEscaneo(text, antes);
            else onSeguir();
            rafaga.current = { text: "", start: 0, last: 0, antes: "" };
          }}
          className={`h-10 w-20 rounded-lg border bg-white px-3 text-right text-sm tabular-nums text-slate-800 outline-none focus:border-teal-500 ${problema ? "border-rose-300" : "border-slate-200"}`}
        />
        <button
          type="button"
          disabled={!lote || quedan === 0}
          onClick={() => lote && onCantidad(String(lote.quantity))}
          aria-label={`Mandar todo el lote de ${nombre}`}
          className={`${botonTexto} h-10 @3xl:order-first`}
        >
          <span className="text-sm">Todo</span>
        </button>
        {lote ? (
          <span className="text-slate-500 @3xl:hidden">
            Hay {unidades(lote.quantity)}
            {!problema ? ` · quedan ${unidades(quedan!)}` : ""}
          </span>
        ) : null}
      </div>
      <p className="hidden text-right tabular-nums text-slate-600 @3xl:block">
        {lote && !problema ? unidades(quedan!) : "—"}
      </p>
      <button
        type="button"
        onClick={onQuitar}
        aria-label={`Quitar ${nombre}`}
        className="col-start-2 row-start-1 grid size-9 place-items-center self-start justify-self-end @3xl:self-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 @3xl:col-start-auto @3xl:row-start-auto"
      >
        <Trash2 size={17} aria-hidden />
      </button>
      {problema ? (
        <p
          role="alert"
          className="col-span-2 text-rose-700 @3xl:col-span-5 @3xl:text-right"
        >
          {problema}
        </p>
      ) : null}
    </li>
  );
}
