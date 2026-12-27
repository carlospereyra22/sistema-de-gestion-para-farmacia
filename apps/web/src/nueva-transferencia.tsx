import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ArrowLeftRight,
  Check,
  Minus,
  PackageCheck,
  Plus,
  ScanBarcode,
  Trash2,
  X,
} from "lucide-react";
import type { EmpresaDestino } from "@gestion/contracts";

import { Boton } from "./boton";
import { DestinoDeTransferencia } from "./destino-de-transferencia";
import { Espera } from "./espera";
import { Aviso, Dialogo } from "./finanzas/piezas";
import {
  createTransfer,
  type BranchListItem,
  type CatalogProduct,
  type DondeQuedo,
  type StockLot,
} from "./lib/api";
import { useBandejaVentas } from "./lib/bandeja-ventas";
import {
  useBuscarAlEscribir,
  useEstadoDeBusqueda,
} from "./lib/buscar-al-escribir";
import { lotesConPendientes, lotesSinEnviar } from "./lib/compras-sin-conexion";
import { useOrigenDeDatos } from "./lib/copia-de-trabajo";
import { destinoElegido } from "./lib/destino-de-transferencia";
import { useTextosDelRubro } from "./lib/empresas";
import { useEnPantalla } from "./lib/en-pantalla";
import { fichaDeProducto } from "./lib/ficha-producto";
import { opcionDeProducto } from "./lib/inventory-products";
import {
  filterInventoryOptions,
  type InventoryOption,
} from "./lib/inventory-search";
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
import { ProductThumbnail } from "./product-image";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { SinCoincidencias } from "./sin-coincidencias";
import { AvisoDeReceta } from "./transferencia-dialogos";

/** Un código de barras o interno, no un nombre a medio escribir. */
const pareceCodigo = (texto: string) =>
  /^(?=.*\d)[0-9a-z-]{8,}$/i.test(texto.trim());

const conMouse = () => window.matchMedia("(pointer: fine)").matches;

/** Los que se ven a la vez: para otro se escribe. */
const PRODUCTOS_A_LA_VISTA = 40;
/** Si los lotes no llegaron en este tiempo, se dice en vez de seguir esperando. */
const ESPERA_DE_LOTES_MS = 12_000;

/**
 * Armar una transferencia (SISTEMA-203): todos los productos que se mandan
 * juntos, a otra sucursal o a otra empresa del mismo dueño. En una ventana
 * amplia (SISTEMA-209, pedido del usuario): a la izquierda los productos con
 * stock, cada uno con su «Cargar»; a la derecha lo que se envía, con el lote y la
 * cantidad en su renglón.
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
  onCerrar,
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
  /** Lo cargado queda para seguir después. */
  onCerrar: () => void;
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
  const { estado, seguir } = useEstadoDeBusqueda(
    enLinea ? "buscando" : "lista",
  );
  // Para que la lista no arranque vacía: la primera tanda con stock.
  useEffect(() => {
    if (enLinea) seguir(buscarEnTrabajo("", { stock: "available" }));
  }, [enLinea, buscarEnTrabajo, seguir]);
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
  const alBuscador = () => buscador.current?.focus();
  // Con mouse se arranca escribiendo o escaneando; en el celular, el teclado
  // taparía la lista.
  useEffect(() => {
    if (!conMouse()) return;
    const cuadro = requestAnimationFrame(alBuscador);
    return () => cancelAnimationFrame(cuadro);
  }, []);
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState("");
  // El último cargado o tocado, por su lote: queda marcado y a la vista.
  const [activo, setActivo] = useEnPantalla("transferencia.activo", "");
  // Un código que tienen varios productos: se elige entre ésos.
  const [delCodigo, setDelCodigo] = useState<string[]>([]);
  // Al cargar uno se sigue por su cantidad; al escanear, con el próximo.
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
    // En el celular lo que se envía va debajo: ir a la cantidad obligaría a subir
    // de nuevo por cada producto. Ahí se cambia tocando «Cargado».
    if (escaneado || !conMouse()) setActivo(resultado.lotId);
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
      alBuscador();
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
  const totales = totalesDe(renglones);
  const cuantoVa = `${totales.productos} ${totales.productos === 1 ? "producto" : "productos"} · ${totales.unidades.toLocaleString("es-AR")} ${totales.unidades === 1 ? "unidad" : "unidades"}`;
  const falta = !renglones.length
    ? "Sumá al menos un producto."
    : filas.some(({ problema }) => problema)
      ? "Corregí lo que está marcado en rojo."
      : !destino.sucursal
        ? "Elegí a dónde va."
        : "";

  const { enviando, unaVez } = useUnaVez();
  // Mientras se manda no se cierra: si algo falla, hay que verlo.
  const cerrar = () => {
    if (!enviando) onCerrar();
  };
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

  // --- Los productos para cargar ---
  const alEscribir = (escrito: string) => {
    setTexto(escrito);
    setDelCodigo([]);
    setAviso("");
    seguir(buscarAlEscribir(escrito));
  };
  const encontrados = useMemo(
    () =>
      delCodigo.length
        ? opciones.filter(({ value }) => delCodigo.includes(value))
        : filterInventoryOptions(opciones, texto),
    [opciones, texto, delCodigo],
  );
  const aLaVista = encontrados.slice(0, PRODUCTOS_A_LA_VISTA);
  const productoDe = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  // Con conexión, primero llegan los productos y después sus lotes: hasta
  // entonces no se sabe cuáles tienen stock.
  const faltanLotes =
    delServidor && products.some(({ id }) => !trabajo.listo(id));
  const [demoraron, setDemoraron] = useState(false);
  useEffect(() => {
    setDemoraron(false);
    if (!faltanLotes) return;
    const reloj = window.setTimeout(
      () => setDemoraron(true),
      ESPERA_DE_LOTES_MS,
    );
    return () => window.clearTimeout(reloj);
  }, [faltanLotes]);
  const estadoDeLaLista =
    estado === "lista" && (faltanLotes || preparando)
      ? demoraron
        ? "fallo"
        : "buscando"
      : estado;
  const alEnter = (escrito: string, escaneado: boolean) => {
    if (!escrito.trim()) return;
    if (escaneado || pareceCodigo(escrito) || conCodigo(escrito).length) {
      alEscribir("");
      escanear(escrito);
    } else if (encontrados.length === 1) {
      elegir(encontrados[0]!.value);
      alEscribir("");
    } else if (encontrados.length)
      setAviso("Hay varios. Tocá «Cargar» en el que vas a mandar.");
  };

  return (
    <Dialogo
      titulo="Nueva transferencia"
      icono={<ArrowLeftRight size={18} />}
      ancho="xl"
      onClose={cerrar}
      pie={
        <>
          {/* Acá se ve siempre, también con la ventana recorrida. */}
          {error ? (
            <div className="mb-2 w-full">
              <Aviso tono="error">{error}</Aviso>
            </div>
          ) : null}
          <div className="mr-auto flex min-h-10 items-center gap-2 max-sm:w-full max-sm:justify-between">
            <p
              role="status"
              // En la PC ya está a la vista, arriba de los productos.
              className="text-sm font-semibold tabular-nums text-slate-800 lg:sr-only"
            >
              {renglones.length ? cuantoVa : "Sin productos cargados"}
            </p>
            {renglones.length ? (
              <Boton
                variante="peligro"
                icono={<Trash2 size={15} />}
                disabled={enviando}
                onClick={() => setDescartando(true)}
              >
                Descartar
              </Boton>
            ) : null}
          </div>
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            onClick={cerrar}
            disabled={enviando}
            className="max-sm:flex-1"
          >
            Cerrar
          </Boton>
          <Boton
            variante="primario"
            icono={<PackageCheck size={15} />}
            disabled={enviando || Boolean(destino.otra?.motivo)}
            onClick={() => void confirmar()}
            className="max-sm:flex-1"
          >
            Preparar<span className="max-sm:hidden"> transferencia</span>
          </Boton>
        </>
      }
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
      {/* En la PC cada columna se recorre sola; en el celular, todo junto. */}
      <div className="flex h-full flex-col gap-4 overflow-y-auto lg:overflow-hidden">
        <section
          aria-label="A dónde va"
          className="@container shrink-0 rounded-xl border border-slate-200 bg-slate-50/60 px-4 pb-4 pt-1"
        >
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
        </section>
        <div className="grid min-h-0 flex-1 gap-4 max-lg:flex-none lg:grid-cols-2">
          <section
            aria-label="Productos para cargar"
            className="flex min-h-0 min-w-0 flex-col"
          >
            <BuscadorDeProductos
              campo={buscador}
              texto={texto}
              disabled={preparando}
              placeholder={
                preparando
                  ? "Preparando productos…"
                  : t("Escaneá o buscá por nombre, laboratorio o código…")
              }
              onTexto={alEscribir}
              onEnter={alEnter}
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
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200 max-lg:max-h-[42dvh] max-lg:min-h-40">
              {aLaVista.length ? (
                <ul
                  aria-label="Productos con stock"
                  className="divide-y divide-slate-100"
                >
                  {aLaVista.map((opcion) => (
                    <ProductoParaCargar
                      key={opcion.value}
                      opcion={opcion}
                      foto={
                        <FotoDelProducto
                          token={token}
                          organizationId={organizationId}
                          opcion={opcion}
                          producto={productoDe.get(opcion.value)}
                        />
                      }
                      lotes={lotesDe.get(opcion.value) ?? []}
                      cargadas={
                        totalesDe(
                          renglones.filter(
                            ({ productId }) => productId === opcion.value,
                          ),
                        ).unidades
                      }
                      cargado={renglones.some(
                        ({ productId }) => productId === opcion.value,
                      )}
                      onCargar={() => elegir(opcion.value)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-10 text-center text-sm text-slate-500">
                  <SinCoincidencias
                    estado={estadoDeLaLista}
                    texto={
                      texto.trim()
                        ? "No hay productos con stock que coincidan."
                        : "No hay productos con stock en esta sucursal."
                    }
                  />
                </p>
              )}
              {encontrados.length > aLaVista.length ? (
                <p className="border-t border-slate-100 px-4 py-2.5 text-center text-sm text-slate-500">
                  Hay más. Escribí para encontrar el que buscás.
                </p>
              ) : null}
            </div>
          </section>
          <section
            aria-label="Productos que vas a enviar"
            className="flex min-h-0 min-w-0 flex-col"
          >
            <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-2.5 rounded-xl border border-marca-908 bg-marca-970 px-3.5 py-2 text-marca-535">
              <PackageCheck size={19} aria-hidden className="shrink-0" />
              <h3 className="font-semibold">Productos que vas a enviar</h3>
              {renglones.length ? (
                <p className="ml-auto text-sm font-semibold tabular-nums max-lg:hidden">
                  {cuantoVa}
                </p>
              ) : null}
            </div>
            <ProductosAEnviar
              filas={filas}
              usados={renglones}
              activo={activo}
              enfocar={enfocar}
              onEnfocado={enfocado}
              onActivo={setActivo}
              onQuitar={(id) => {
                poner(renglones.filter(({ lotId }) => lotId !== id));
                if (id === activo) setActivo("");
              }}
              onLote={(fila, lote) => {
                poner(cambiarLote(renglones, fila.renglon.lotId, lote));
                setActivo(lote.id);
              }}
              onOtroLote={(fila, lote) => {
                poner(sumarOtroLote(renglones, fila.renglon, lote));
                editar(lote.id);
              }}
              onCantidad={(lotId, escrito) =>
                poner(cambiarCantidad(renglones, lotId, escrito))
              }
              onEscaneo={(lotId, codigo, cantidad) => {
                const antes = cambiarCantidad(renglones, lotId, cantidad);
                poner(antes);
                escanear(codigo, antes);
                alBuscador();
              }}
              onSeguir={() => {
                alBuscador();
                buscador.current?.select();
              }}
            />
          </section>
        </div>
      </div>
    </Dialogo>
  );
}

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
        {
          key,
          ctrlKey,
          metaKey,
          timeStamp,
        }: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "timeStamp">,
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

/**
 * Un solo campo para escribir o escanear. El lector suma solo, con o sin Enter al
 * final; lo escrito a mano filtra la lista.
 */
function BuscadorDeProductos({
  campo,
  texto,
  disabled,
  placeholder,
  onTexto,
  onEnter,
}: {
  campo: RefObject<HTMLInputElement | null>;
  texto: string;
  disabled: boolean;
  placeholder: string;
  onTexto: (texto: string) => void;
  onEnter: (texto: string, escaneado: boolean) => void;
}) {
  const lector = useTeclasDelLector();
  const espera = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  // Lo que se hace con lo leído depende de lo cargado hasta ese momento.
  const alLeer = useRef(onEnter);
  useEffect(() => {
    alLeer.current = onEnter;
  }, [onEnter]);
  // Con el foco en un botón («+», «Todo»), el Enter del lector lo apretaría: lo
  // que se escanea o se escribe ahí va al buscador.
  useEffect(() => {
    const alTeclear = (evento: globalThis.KeyboardEvent) => {
      const { key, ctrlKey, metaKey, altKey, target } = evento;
      if (key.length !== 1 || key === " " || ctrlKey || metaKey || altKey)
        return;
      const input = campo.current;
      if (!input || input.disabled) return;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select")
      )
        return;
      // Con otra ventana encima (receta, descartar) no se carga nada.
      if (
        [...document.querySelectorAll("dialog[open]")].at(-1) !==
        input.closest("dialog")
      )
        return;
      lector.anotar(evento, input.value);
      input.focus();
      input.select();
    };
    window.addEventListener("keydown", alTeclear, true);
    return () => window.removeEventListener("keydown", alTeclear, true);
  }, [campo, lector]);
  return (
    <label className="inventory-scan-field flex h-12 shrink-0 items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-3.5 shadow-sm">
      <ScanBarcode size={19} aria-hidden className="shrink-0 text-teal-700" />
      <input
        ref={campo}
        type="text"
        aria-label="Escaneá o buscá un producto"
        value={texto}
        disabled={disabled}
        autoComplete="off"
        placeholder={placeholder}
        onKeyDown={(evento) => {
          if (evento.key !== "Enter") return lector.anotar(evento, texto);
          evento.preventDefault();
          window.clearTimeout(espera.current);
          // Con algo escrito de antes, vale sólo lo que leyó el lector.
          const leido = lector.leer(evento.timeStamp);
          onEnter(leido?.text ?? texto, Boolean(leido));
        }}
        onChange={(evento) => {
          const escrito = evento.target.value;
          onTexto(escrito);
          window.clearTimeout(espera.current);
          espera.current = window.setTimeout(() => {
            const leido = lector.leer();
            if (leido) alLeer.current(leido.text, true);
          }, 120);
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
      />
      {texto ? (
        <button
          type="button"
          aria-label="Borrar la búsqueda"
          onClick={() => {
            onTexto("");
            campo.current?.focus();
          }}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X size={16} aria-hidden />
        </button>
      ) : null}
    </label>
  );
}

/** «Sin marca» donde no hay laboratorios. */
function DetalleDelProducto({ texto }: { texto: string }) {
  const t = useTextosDelRubro();
  return texto.replace(/^Sin laboratorio/, t("Sin laboratorio"));
}

/** La foto; al tocarla se ven también los datos del producto. */
function FotoDelProducto({
  token,
  organizationId,
  opcion,
  producto,
}: {
  token: string;
  organizationId: string;
  opcion: InventoryOption;
  producto: CatalogProduct | undefined;
}) {
  return (
    <ProductThumbnail
      token={token}
      organizationId={organizationId}
      productId={opcion.value}
      name={opcion.label}
      version={producto?.image?.updatedAt}
      ficha={producto ? fichaDeProducto(producto) : undefined}
    />
  );
}

/** Un producto con stock y su botón «Cargar». */
function ProductoParaCargar({
  opcion,
  foto,
  lotes,
  cargado,
  cargadas,
  onCargar,
}: {
  opcion: InventoryOption;
  foto: ReactNode;
  lotes: readonly StockLot[];
  cargado: boolean;
  cargadas: number;
  onCargar: () => void;
}) {
  const hay = lotes.reduce((suma, { quantity }) => suma + quantity, 0);
  return (
    <li
      className={`flex items-center gap-3 px-3 py-2.5 text-sm ${cargado ? "bg-teal-50/60" : "hover:bg-slate-50"}`}
    >
      {foto}
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium text-slate-800">{opcion.label}</p>
        <p className="break-words text-xs text-slate-500">
          <DetalleDelProducto texto={opcion.detail} />
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          <span className="font-semibold tabular-nums text-slate-700">
            {hay.toLocaleString("es-AR")} en stock
          </span>
          {cargado ? (
            <span className="font-semibold tabular-nums text-teal-700">
              {" "}
              · Enviás {cargadas.toLocaleString("es-AR")}
            </span>
          ) : null}
        </p>
      </div>
      <Boton
        variante={cargado ? "secundario" : "suave"}
        icono={cargado ? <Check size={15} /> : <Plus size={15} />}
        aria-label={
          cargado
            ? `${opcion.label} ya está cargado: cambiar la cantidad`
            : `Cargar ${opcion.label}`
        }
        onClick={onCargar}
        className="shrink-0"
      >
        {cargado ? "Cargado" : "Cargar"}
      </Boton>
    </li>
  );
}

/** Lo que va en la transferencia: cada uno con su lote y su cantidad. */
function ProductosAEnviar({
  filas,
  usados,
  activo,
  enfocar,
  onEnfocado,
  onActivo,
  onQuitar,
  onLote,
  onOtroLote,
  onCantidad,
  onEscaneo,
  onSeguir,
}: {
  filas: readonly Fila[];
  usados: readonly Renglon[];
  activo: string;
  /** Poner el cursor en la cantidad del activo. */
  enfocar: boolean;
  onEnfocado: () => void;
  onActivo: (lotId: string) => void;
  onQuitar: (lotId: string) => void;
  onLote: (fila: Fila, lote: StockLot) => void;
  onOtroLote: (fila: Fila, lote: StockLot) => void;
  onCantidad: (lotId: string, escrito: string) => void;
  /** Con la cantidad que había antes de que el lector escribiera encima. */
  onEscaneo: (lotId: string, codigo: string, cantidad: string) => void;
  onSeguir: () => void;
}) {
  const lista = useRef<HTMLUListElement>(null);
  // El último cargado queda a la vista, sin mover el resto de la ventana.
  useEffect(() => {
    const ul = lista.current;
    const fila = ul?.querySelector<HTMLElement>("[aria-current=true]");
    if (!ul || !fila) return;
    const { offsetTop: arriba, offsetHeight: alto } = fila;
    if (arriba < ul.scrollTop) ul.scrollTop = arriba;
    else if (arriba + alto > ul.scrollTop + ul.clientHeight)
      ul.scrollTop = arriba + alto - ul.clientHeight;
  }, [activo, filas.length]);
  if (!filas.length)
    return (
      <div className="flex min-h-40 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 mt-3 px-6 py-8 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-teal-50 text-teal-700">
          <ArrowLeftRight size={22} aria-hidden />
        </span>
        <p className="mt-3 text-sm font-semibold text-slate-800">
          Todavía no cargaste nada
        </p>
        <p className="mt-1 max-w-xs text-sm text-slate-500">
          Tocá «Cargar» en cada producto que vas a mandar, o escanealo.
        </p>
      </div>
    );
  return (
    <ul
      ref={lista}
      aria-label="Productos a enviar"
      className="relative min-h-0 flex-1 divide-y divide-slate-100 mt-3 rounded-xl border border-slate-200 lg:overflow-y-auto"
    >
      {filas.map((fila) => {
        const { lotId } = fila.renglon;
        const elegido = lotId === activo;
        return (
          <RenglonAEnviar
            key={lotId}
            fila={fila}
            usados={usados}
            elegido={elegido}
            enfocar={elegido && enfocar}
            onEnfocado={onEnfocado}
            onActivo={() => onActivo(lotId)}
            onQuitar={() => onQuitar(lotId)}
            onLote={(lote) => onLote(fila, lote)}
            onOtroLote={(lote) => onOtroLote(fila, lote)}
            onCantidad={(escrito) => onCantidad(lotId, escrito)}
            onEscaneo={(codigo, antes) => onEscaneo(lotId, codigo, antes)}
            onSeguir={onSeguir}
          />
        );
      })}
    </ul>
  );
}

const paso =
  "grid size-9 shrink-0 place-items-center text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-white";

function RenglonAEnviar({
  fila: { renglon, lotes, lote, libre, problema },
  usados,
  elegido,
  enfocar,
  onEnfocado,
  onActivo,
  onQuitar,
  onLote,
  onOtroLote,
  onCantidad,
  onEscaneo,
  onSeguir,
}: {
  fila: Fila;
  usados: readonly Renglon[];
  elegido: boolean;
  enfocar: boolean;
  onEnfocado: () => void;
  onActivo: () => void;
  onQuitar: () => void;
  onLote: (lote: StockLot) => void;
  onOtroLote: (lote: StockLot) => void;
  onCantidad: (escrito: string) => void;
  onEscaneo: (codigo: string, antes: string) => void;
  onSeguir: () => void;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const lector = useTeclasDelLector();
  const { nombre, detalle, cantidad } = renglon;
  const cual = `${nombre}, ${renglon.lote}`;
  const van = Number(cantidad) || 0;
  const queda = lote ? lote.quantity - van : 0;
  useEffect(() => {
    if (!enfocar) return;
    campo.current?.focus();
    campo.current?.select();
    onEnfocado();
  }, [enfocar, onEnfocado]);
  return (
    <li
      aria-current={elegido}
      onFocus={onActivo}
      className={`flex gap-x-3 gap-y-1.5 px-3 py-2.5 text-sm max-sm:flex-col sm:items-center ${elegido ? "bg-teal-50/60" : ""}`}
    >
      <div className="min-w-0 sm:flex-1">
        <p className="break-words font-medium leading-snug text-slate-800">
          {nombre}
        </p>
        <p className="break-words text-xs text-slate-500">
          <DetalleDelProducto texto={detalle} />
        </p>
        {lotes.length > 1 ? (
          <div className="max-w-64">
            <SearchableSaleSelect
              label={`Lote de ${nombre}`}
              value={renglon.lotId}
              onChange={(elegidoId) => {
                const nuevo = lotes.find((otro) => otro.id === elegidoId);
                if (nuevo) onLote(nuevo);
              }}
              floatingOptions
              compact
              options={lotes
                // Los que ya van en otro renglón no se eligen dos veces.
                .filter(
                  (otro) =>
                    otro.id === renglon.lotId ||
                    !usados.some(({ lotId }) => lotId === otro.id),
                )
                .map((otro) => ({
                  value: otro.id,
                  label: textoDelLote(otro),
                }))}
            />
          </div>
        ) : (
          <p
            className={`break-words text-xs ${lote?.expiryStatus === "EXPIRED" ? "font-medium text-amber-700" : "text-slate-500"}`}
          >
            {renglon.lote}
          </p>
        )}
        {libre ? (
          <button
            type="button"
            onClick={() => onOtroLote(libre)}
            className="mt-1 font-medium text-teal-700 hover:underline"
          >
            <span className="text-xs">Sumar otro lote</span>
          </button>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-x-3 gap-y-1.5 max-sm:flex-row-reverse max-sm:justify-between sm:flex-col sm:items-end">
        <div className="flex items-center gap-1.5">
          <span
            className={`inventory-scan-field flex h-9 items-center divide-x divide-slate-200 overflow-hidden rounded-xl border shadow-sm ${problema ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-white"}`}
          >
            <button
              type="button"
              aria-label={`Una menos de ${cual}`}
              disabled={van <= 1}
              onClick={() => onCantidad(String(van - 1))}
              className={paso}
            >
              <Minus size={16} aria-hidden />
            </button>
            <input
              ref={campo}
              inputMode="numeric"
              autoComplete="off"
              aria-label={`Cantidad a enviar de ${cual}`}
              value={cantidad}
              aria-invalid={Boolean(problema)}
              aria-describedby={`${id}-stock`}
              onFocus={(evento) => evento.currentTarget.select()}
              onChange={(evento) => onCantidad(evento.target.value)}
              onKeyDown={(evento) => {
                if (evento.key !== "Enter")
                  return lector.anotar(evento, cantidad);
                evento.preventDefault();
                // El lector con el cursor acá: es el próximo producto.
                const leido = lector.leer(evento.timeStamp);
                if (leido) onEscaneo(leido.text, leido.antes);
                else onSeguir();
              }}
              className="h-full w-12 bg-transparent text-center text-sm font-semibold tabular-nums text-slate-800 outline-none"
            />
            <button
              type="button"
              aria-label={`Una más de ${cual}`}
              disabled={!lote || van >= lote.quantity}
              onClick={() => onCantidad(String(van + 1))}
              className={paso}
            >
              <Plus size={16} aria-hidden />
            </button>
          </span>
          <button
            type="button"
            disabled={!lote}
            onClick={() => lote && onCantidad(String(lote.quantity))}
            aria-label={`Enviar todo el lote de ${cual}`}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-teal-700 shadow-sm hover:border-teal-300 hover:bg-teal-50 disabled:cursor-not-allowed disabled:text-slate-400"
          >
            <span className="text-sm">Todo</span>
          </button>
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar ${cual}`}
            title="Quitar"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 size={17} aria-hidden />
          </button>
        </div>
        <p
          id={`${id}-stock`}
          className="text-xs font-semibold tabular-nums sm:text-right sm:text-sm"
        >
          {problema ? (
            <span role="alert" className="text-rose-700">
              {problema}
            </span>
          ) : lote ? (
            <span className={queda ? "text-slate-700" : "text-amber-700"}>
              {queda
                ? `Te ${queda === 1 ? "queda" : "quedan"} ${queda.toLocaleString("es-AR")} de ${lote.quantity.toLocaleString("es-AR")}`
                : "No te queda ninguno"}
              {lotes.length > 1 ? " en este lote" : ""}
            </span>
          ) : null}
        </p>
      </div>
    </li>
  );
}
