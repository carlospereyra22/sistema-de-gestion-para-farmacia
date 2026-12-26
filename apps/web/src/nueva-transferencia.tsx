import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { ArrowLeftRight, ScanBarcode, Trash2 } from "lucide-react";
import type { EmpresaDestino } from "@gestion/contracts";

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
import { SearchableSaleSelect } from "./searchable-sale-select";
import { TransferStockSummary } from "./transfer-stock-summary";
import { AvisoDeReceta } from "./transferencia-dialogos";

/** Un código de barras o interno, no un nombre a medio escribir. */
const pareceCodigo = (texto: string) =>
  /^(?=.*\d)[0-9a-z-]{8,}$/i.test(texto.trim());

/**
 * Armar una transferencia (SISTEMA-203): todos los productos que se mandan
 * juntos, a otra sucursal o a otra empresa del mismo dueño. Al elegir uno ya
 * queda en la lista; el lote y la cantidad de arriba son los del elegido.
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
  formulario,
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
  /** Para llegar desde la lista cuando va debajo (celular). */
  formulario: RefObject<HTMLElement | null>;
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

  const idDelTitulo = useId();
  const campoDeCodigo = useRef<HTMLInputElement>(null);
  const campoDeNombre = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState("");
  // El renglón al que se le cambia el lote y la cantidad, por su lote.
  const [activo, setActivo] = useEnPantalla("transferencia.activo", "");
  // Un código que tienen varios productos: se elige entre ésos.
  const [delCodigo, setDelCodigo] = useState<string[]>([]);
  // Al elegir por nombre se sigue por la cantidad; al escanear, con el próximo.
  const [enfocar, setEnfocar] = useState(false);
  const enfocado = useCallback(() => setEnfocar(false), []);
  const editar = (lotId: string) => {
    setActivo(lotId);
    setEnfocar(true);
  };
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
    setDelCodigo([]);
    const escaneado = conCodigo(escrito).some(({ id }) => id === productId);
    const yaEsta = desde.find((r) => r.productId === productId);
    if (yaEsta && !escaneado) return editar(yaEsta.lotId);
    const resultado = sumarProducto(
      desde,
      { id: productId, nombre: opcion.label, detalle: opcion.detail },
      lotesDe.get(productId) ?? [],
    );
    if ("motivo" in resultado)
      return setAviso(loQueNoEntro(resultado, opcion.label));
    poner(resultado.renglones);
    if (escaneado) setActivo(resultado.lotId);
    else editar(resultado.lotId);
  };

  // Escaneados que se buscaron en el servidor: entran cuando llegan sus lotes.
  const [porEntrar, setPorEntrar] = useState<CatalogProduct[]>([]);
  const { porCodigo } = trabajo;
  const escanear = (texto: string, desde = renglones): boolean => {
    const codigo = texto.trim();
    const suyos = conCodigo(codigo);
    const [unico, otro] = suyos;
    setDelCodigo([]);
    if (otro) {
      setAviso("Ese código lo tienen varios productos. Elegí el correcto.");
      setDelCodigo(suyos.map(({ id }) => id));
      campoDeNombre.current?.focus();
    } else if (unico) elegir(unico.id, codigo, desde);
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
      else {
        suma = resultado.renglones;
        setActivo(resultado.lotId);
      }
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

  const filas = renglones.map((renglon): Fila => {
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
  const actual = filas.find(({ renglon }) => renglon.lotId === activo);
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
    setReceta(undefined);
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
    <section
      ref={formulario}
      aria-labelledby={idDelTitulo}
      className="@container flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm max-sm:p-4"
    >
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
            poner([]);
            setAviso("");
            setDescartando(false);
          }}
        />
      ) : null}
      <header className="flex items-center gap-3 border-b border-slate-100 pb-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700">
          <ArrowLeftRight size={19} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2
            id={idDelTitulo}
            className="text-base font-semibold text-slate-800"
          >
            Nueva transferencia
          </h2>
          <p className="text-sm text-slate-500">
            Destino y productos que vas a enviar
          </p>
        </div>
      </header>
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
      <div className="mt-3 grid gap-x-4 gap-y-3 @lg:grid-cols-2">
        <CampoDeCodigo
          campo={campoDeCodigo}
          disabled={preparando}
          onCodigo={escanear}
        />
        <InventorySearchSelect
          label="Nombre del producto"
          labelClassName={etiqueta}
          // Debajo flota su laboratorio y presentación.
          className="mb-2"
          inputRef={campoDeNombre}
          value={actual?.renglon.productId ?? ""}
          onChange={(id, escrito) => (id ? elegir(id, escrito) : setActivo(""))}
          // Si lo tienen varios, quedan a la vista para elegir.
          onEnterSinOpcion={(texto) =>
            pareceCodigo(texto) &&
            conCodigo(texto).length < 2 &&
            escanear(texto)
          }
          onQueryChange={(texto) => {
            setDelCodigo([]);
            return buscarAlEscribir?.(texto);
          }}
          disabled={preparando}
          placeholder={
            preparando
              ? "Preparando productos…"
              : t("Nombre, laboratorio o código…")
          }
          options={
            delCodigo.length
              ? opciones.filter(({ value }) => delCodigo.includes(value))
              : opciones
          }
        />
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className={etiqueta}>Lote de origen</p>
            {actual?.libre ? (
              <button
                type="button"
                onClick={() => {
                  poner(
                    sumarOtroLote(renglones, actual.renglon, actual.libre!),
                  );
                  editar(actual.libre!.id);
                }}
                className="h-5 shrink-0 text-sm/5! font-medium text-teal-700 hover:underline"
              >
                Sumar otro lote
              </button>
            ) : null}
          </div>
          <SearchableSaleSelect
            label="Lote de origen"
            value={actual?.renglon.lotId ?? ""}
            onChange={(id) => {
              const nuevo = actual?.lotes.find((lote) => lote.id === id);
              if (!actual || !nuevo) return;
              poner(cambiarLote(renglones, actual.renglon.lotId, nuevo));
              setActivo(id);
            }}
            placeholder={actual ? "Elegir lote…" : "Primero elegí un producto"}
            floatingOptions
            disabled={!actual}
            options={
              actual?.lotes
                // Los que ya van en otro renglón no se eligen dos veces.
                .filter(
                  ({ id }) =>
                    id === activo ||
                    !renglones.some(({ lotId }) => lotId === id),
                )
                .map((lote) => ({
                  value: lote.id,
                  label: textoDelLote(lote),
                })) ?? []
            }
          />
        </div>
        <CampoDeCantidad
          fila={actual}
          enfocar={enfocar}
          onEnfocado={enfocado}
          onCantidad={(escrito) =>
            poner(cambiarCantidad(renglones, activo, escrito))
          }
          onEscaneo={(codigo, cantidad) => {
            const antes = cambiarCantidad(renglones, activo, cantidad);
            poner(antes);
            escanear(codigo, antes);
            campoDeCodigo.current?.focus();
          }}
          onSeguir={() => campoDeCodigo.current?.focus()}
        />
      </div>
      {/* El lugar está desde el principio: al cargar no se corre el botón. */}
      <div className="mt-4 flex flex-1 flex-col lg:min-h-44">
        {renglones.length ? (
          <>
            <TransferStockSummary
              available={actual?.lote?.quantity}
              sending={Number(actual?.renglon.cantidad) || 0}
            />
            <div className="mt-1 flex min-h-9 items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-800">
                {`${totales.productos} ${totales.productos === 1 ? "producto" : "productos"} · ${totales.unidades.toLocaleString("es-AR")} un.`}
              </h3>
              <button
                type="button"
                onClick={() => setDescartando(true)}
                className={`${botonTexto} -mr-2 shrink-0`}
              >
                <Trash2 size={14} aria-hidden />
                <span className="text-sm">Descartar</span>
              </button>
            </div>
          </>
        ) : null}
        {aviso ? (
          <p role="status" className="mb-1.5 text-sm text-amber-700">
            {aviso}
          </p>
        ) : porEntrar.length ? (
          <p className="mb-1.5 text-sm text-slate-500">
            <Espera>Buscando {porEntrar[0]!.name}…</Espera>
          </p>
        ) : null}
        {renglones.length ? (
          <ProductosAEnviar
            filas={filas}
            activo={activo}
            onElegir={editar}
            onQuitar={(id) => {
              poner(renglones.filter(({ lotId }) => lotId !== id));
              if (id === activo) setActivo("");
            }}
          />
        ) : null}
        {error ? (
          <div className="mt-auto pt-3">
            <Aviso tono="error">{error}</Aviso>
          </div>
        ) : null}
      </div>
      <button
        type="button"
        disabled={enviando || Boolean(destino.otra?.motivo)}
        onClick={() => void confirmar()}
        className="mt-3 h-10 w-full shrink-0 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Preparar transferencia
      </button>
    </section>
  );
}

const etiqueta = "block text-sm font-medium text-slate-600";

/** Un producto cargado, con lo que se sabe ahora de su lote. */
type Fila = {
  renglon: Renglon;
  lotes: StockLot[];
  lote: StockLot | undefined;
  /** Otro lote del mismo producto que todavía no va. */
  libre: StockLot | undefined;
  problema: string | undefined;
};

/**
 * Las teclas del lector: llegan en milisegundos, no como las de una persona.
 * `antes` es lo que había en el campo cuando empezó.
 */
function useTeclasDelLector() {
  const teclas = useRef({ text: "", start: 0, last: 0, antes: "" });
  return useMemo(
    () => ({
      anotar(
        { key, ctrlKey, metaKey, timeStamp }: KeyboardEvent<HTMLInputElement>,
        antes: string,
      ) {
        if (key.length !== 1 || ctrlKey || metaKey) return;
        const { text, start, last, antes: previo } = teclas.current;
        teclas.current =
          text && timeStamp - last < 80
            ? { text: text + key, start, last: timeStamp, antes: previo }
            : { text: key, start: timeStamp, last: timeStamp, antes };
      },
      /** El código que leyó; undefined si lo escribió una persona. */
      leer(ahora = teclas.current.last) {
        const leido = teclas.current;
        teclas.current = { text: "", start: 0, last: 0, antes: "" };
        return isQuantityScannerBurst(leido, ahora) ? leido : undefined;
      },
    }),
    [],
  );
}

/** El lector suma solo, con o sin Enter al final; a mano, con Enter. */
function CampoDeCodigo({
  campo,
  disabled,
  onCodigo,
}: {
  campo: RefObject<HTMLInputElement | null>;
  disabled: boolean;
  onCodigo: (codigo: string) => void;
}) {
  const [codigo, setCodigo] = useState("");
  const lector = useTeclasDelLector();
  const espera = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  const tomar = (texto: string) => {
    window.clearTimeout(espera.current);
    setCodigo("");
    if (texto.trim()) onCodigo(texto.trim());
  };
  return (
    <label className="block min-w-0">
      <span className={etiqueta}>Código de barras</span>
      <span className="mt-1 flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:border-teal-500">
        <ScanBarcode size={18} aria-hidden className="shrink-0 text-teal-700" />
        <input
          ref={campo}
          type="text"
          value={codigo}
          disabled={disabled}
          autoComplete="off"
          placeholder="Escaneá el código"
          onKeyDown={(evento) => {
            if (evento.key === "Enter") {
              evento.preventDefault();
              lector.leer();
              tomar(codigo);
            } else lector.anotar(evento, codigo);
          }}
          onChange={(evento) => {
            const escrito = evento.target.value;
            setCodigo(escrito);
            window.clearTimeout(espera.current);
            espera.current = window.setTimeout(() => {
              if (lector.leer()) tomar(escrito);
            }, 120);
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-sm font-normal text-slate-700 outline-none placeholder:text-slate-400"
        />
      </span>
    </label>
  );
}

function CampoDeCantidad({
  fila,
  enfocar,
  onEnfocado,
  onCantidad,
  onEscaneo,
  onSeguir,
}: {
  /** El producto elegido; sin él no hay qué escribir. */
  fila: Fila | undefined;
  enfocar: boolean;
  onEnfocado: () => void;
  onCantidad: (escrito: string) => void;
  /** Con la cantidad que había antes de que el lector escribiera encima. */
  onEscaneo: (codigo: string, cantidad: string) => void;
  onSeguir: () => void;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const lector = useTeclasDelLector();
  const cantidad = fila?.renglon.cantidad;
  const { lote, problema } = fila ?? {};
  useEffect(() => {
    if (!enfocar || !fila) return;
    campo.current?.focus();
    campo.current?.select();
    onEnfocado();
  }, [enfocar, fila, onEnfocado]);
  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className={etiqueta}>
        Cantidad a enviar
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={id}
          ref={campo}
          inputMode="numeric"
          autoComplete="off"
          disabled={!fila}
          value={cantidad ?? "1"}
          aria-invalid={Boolean(problema)}
          aria-describedby={problema ? `${id}-problema` : undefined}
          onFocus={(evento) => evento.currentTarget.select()}
          onChange={(evento) => onCantidad(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key !== "Enter")
              return lector.anotar(evento, cantidad ?? "");
            evento.preventDefault();
            // El lector con el cursor acá: es el próximo producto.
            const leido = lector.leer(evento.timeStamp);
            if (leido) onEscaneo(leido.text, leido.antes);
            else onSeguir();
          }}
          className={`h-10 min-w-0 flex-1 rounded-lg border bg-white px-3 text-sm tabular-nums text-slate-800 outline-none focus:border-teal-500 disabled:bg-slate-50 disabled:text-slate-400 ${problema ? "border-rose-300" : "border-slate-200"}`}
        />
        <button
          type="button"
          disabled={!lote}
          onClick={() => lote && onCantidad(String(lote.quantity))}
          aria-label="Enviar todo el lote"
          className="h-10 shrink-0 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-teal-700 shadow-sm hover:border-teal-300 hover:bg-teal-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-white"
        >
          Todo
        </button>
      </div>
      {problema ? (
        <p
          id={`${id}-problema`}
          role="alert"
          className="absolute inset-x-0 top-full truncate text-xs leading-4 text-rose-700"
        >
          {problema}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Lo que va en la transferencia. En la PC ocupa lo que queda del panel, crece
 * hasta unos cuatro productos y después se recorre acá adentro.
 */
function ProductosAEnviar({
  filas,
  activo,
  onElegir,
  onQuitar,
}: {
  filas: readonly Fila[];
  activo: string;
  /** Para cambiarle el lote o la cantidad arriba. */
  onElegir: (lotId: string) => void;
  onQuitar: (lotId: string) => void;
}) {
  const lista = useRef<HTMLUListElement>(null);
  // El que se está cargando queda a la vista, sin mover el resto de la página.
  useEffect(() => {
    const ul = lista.current;
    const fila = ul?.querySelector<HTMLElement>("[aria-current=true]");
    if (!ul || !fila) return;
    const { offsetTop: arriba, offsetHeight: alto } = fila;
    if (arriba < ul.scrollTop) ul.scrollTop = arriba;
    else if (arriba + alto > ul.scrollTop + ul.clientHeight)
      ul.scrollTop = arriba + alto - ul.clientHeight;
  }, [activo, filas.length]);
  return (
    <div
      style={{ minHeight: `${Math.min(filas.length, 4) * 3.25}rem` }}
      className="relative flex-1 rounded-xl border border-slate-200"
    >
      <ul
        ref={lista}
        aria-label="Productos a enviar"
        className="relative divide-y divide-slate-100 overflow-hidden rounded-xl lg:absolute lg:inset-0 lg:overflow-y-auto"
      >
        {filas.map(({ renglon, lote, problema }) => {
          const { lotId, nombre, cantidad } = renglon;
          const elegido = lotId === activo;
          return (
            <li
              key={lotId}
              aria-current={elegido}
              className={`flex items-center gap-1 pr-1 text-sm ${elegido ? "bg-teal-50" : "hover:bg-slate-50"}`}
            >
              <button
                type="button"
                onClick={() => onElegir(lotId)}
                aria-label={`Cambiar ${nombre}, ${renglon.lote}`}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg py-1.5 pl-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600"
              >
                <span className="min-w-0">
                  <span className="block break-words font-medium text-slate-800">
                    {nombre}
                  </span>
                  <span
                    className={`block break-words ${lote?.expiryStatus === "EXPIRED" ? "font-medium text-amber-700" : "text-slate-500"}`}
                  >
                    {renglon.lote}
                  </span>
                  {problema ? (
                    <span className="block text-rose-700">{problema}</span>
                  ) : null}
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${problema ? "text-rose-700" : "text-slate-800"}`}
                >
                  {Number(cantidad || 0).toLocaleString("es-AR")} un.
                </span>
              </button>
              <button
                type="button"
                onClick={() => onQuitar(lotId)}
                aria-label={`Quitar ${nombre}, ${renglon.lote}`}
                className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 size={17} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
