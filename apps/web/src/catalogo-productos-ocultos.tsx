import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  FlaskConical,
  Package,
  Save,
  Search,
  SlidersHorizontal,
  Tags,
  X,
} from "lucide-react";

import { Boton } from "./boton";
import { CategorySymbol } from "./catalog-options-manager";
import { Interruptor } from "./catalogo-configuracion";
import {
  getCatalogOptions,
  getCatalogProducts,
  laboratoryLogo,
  type CatalogNamedOption,
  type CatalogOptions,
  type CatalogProduct,
} from "./lib/api";
import {
  getProductosOcultosCatalogo,
  guardarProductosOcultosCatalogo,
  type ProductosOcultosCatalogo,
} from "./lib/catalogo-online-api";
import {
  blisteresDe,
  categoriasOcultas,
  coincide,
  enOrdenDeArbol,
  firmaDeOcultos,
  motivoOculto,
  productosPorCategoria,
  resumenDeOcultos,
  subarbol,
  textoDelProducto,
  type ElegidosOcultos,
  type ReglasDeOcultos,
} from "./lib/catalogo-ocultos";
import { ProductThumbnail } from "./product-image";
import { useTextosDelRubro } from "./lib/empresas";

type Lista = "productos" | "categorias" | "laboratorios";
/** Filas a la vista: con todo el catálogo, buscar acota el resto. */
const LIMITE = 60;
/** Productos que se ven al desplegar una categoría o un laboratorio. */
const LIMITE_DENTRO = 12;

const numero = (n: number) => n.toLocaleString("es-AR");
const cantidadProductos = (n: number) =>
  `${numero(n)} ${n === 1 ? "producto" : "productos"}`;

function elegidosDe(guardados: ProductosOcultosCatalogo): ElegidosOcultos {
  return {
    productos: guardados.productos.map((p) => ({
      id: p.id,
      nombre: [p.name, p.presentation].filter(Boolean).join(" · "),
    })),
    categorias: guardados.categorias.map((c) => ({ id: c.id, nombre: c.name })),
    laboratorios: guardados.laboratorios.map((l) => ({
      id: l.id,
      nombre: l.name,
    })),
    blisteres: guardados.hideOpenedBoxUnits,
  };
}

/** Se ve / Oculto: el estado a la vista y el botón que lo cambia. */
function BotonVisible({
  oculto,
  nombre,
  chico = false,
  onClick,
}: {
  oculto: boolean;
  nombre: string;
  chico?: boolean;
  onClick: () => void;
}) {
  const Icono = oculto ? EyeOff : Eye;
  return (
    <button
      type="button"
      aria-pressed={oculto}
      aria-label={`${oculto ? "Volver a mostrar" : "Ocultar"} ${nombre}`}
      title={
        oculto ? "Oculto: tocá para mostrarlo" : "Se ve: tocá para ocultarlo"
      }
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${chico ? "size-8 justify-center" : "h-9 px-3 text-xs"} ${oculto ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" : "border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700"}`}
    >
      <Icono size={15} aria-hidden />
      {chico ? null : oculto ? "Oculto" : "Se ve"}
    </button>
  );
}

/** El motivo cuando lo oculta otra regla (categoría, laboratorio, blíster). */
function MotivoHeredado({ texto }: { texto: string }) {
  return (
    <span className="inline-flex max-w-56 shrink-0 items-center gap-1 truncate rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-700">
      <EyeOff size={12} aria-hidden className="shrink-0" />
      <span className="truncate">{texto}</span>
    </span>
  );
}

function LogoLaboratorio({
  token,
  organizationId,
  laboratorio,
}: {
  token: string;
  organizationId: string;
  laboratorio: CatalogNamedOption;
}) {
  const caja = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [logo, setLogo] = useState<string>();
  useEffect(() => {
    const elemento = caja.current;
    if (!elemento || !laboratorio.logoUpdatedAt) return;
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) {
        setVisible(true);
        observador.disconnect();
      }
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [laboratorio.logoUpdatedAt]);
  useEffect(() => {
    if (!visible) return;
    const control = new AbortController();
    void laboratoryLogo(
      token,
      organizationId,
      laboratorio.id,
      undefined,
      control.signal,
    )
      .then((url) => {
        if (!control.signal.aborted) setLogo(url);
      })
      .catch(() => {
        /* Sin logo queda la sigla. */
      });
    return () => control.abort();
  }, [visible, token, organizationId, laboratorio.id]);
  return (
    <span
      ref={caja}
      aria-hidden
      className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm font-bold text-teal-700"
    >
      {logo ? (
        <img src={logo} alt="" className="size-full object-contain p-1" />
      ) : (
        laboratorio.name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

/**
 * Productos del catálogo (SISTEMA-163): de entrada se muestra todo y la
 * farmacia saca productos sueltos, categorías enteras (con sus subcategorías)
 * y laboratorios enteros, y oculta los blísteres de cajas abiertas. La API
 * aplica la regla en listado, búsqueda, ofertas, vitrina, carrito y chat.
 */
export function CatalogoProductosOcultos({
  token,
  organizationId,
  branchId,
  onError,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  onError: (message: string) => void;
  onGuardado: (mensaje: string) => void;
}) {
  const t = useTextosDelRubro();
  const [guardados, setGuardados] = useState<ProductosOcultosCatalogo>();
  const [elegidos, setElegidos] = useState<ElegidosOcultos>();
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [opciones, setOpciones] = useState<CatalogOptions>();
  const [productos, setProductos] = useState<CatalogProduct[]>();
  const [pestana, setPestana] = useState<Lista>("productos");
  const [busqueda, setBusqueda] = useState("");
  const [soloOcultos, setSoloOcultos] = useState(false);
  const [desplegada, setDesplegada] = useState<string>();
  /** "Ver todos en Productos" desde una categoría o un laboratorio. */
  const [filtro, setFiltro] = useState<{
    tipo: "categoria" | "laboratorio";
    id: string;
    nombre: string;
  }>();

  useEffect(() => {
    void getProductosOcultosCatalogo(token, organizationId)
      .then((leidos) => {
        setGuardados(leidos);
        setElegidos(elegidosDe(leidos));
      })
      .catch((cause: unknown) =>
        onError(cause instanceof Error ? cause.message : String(cause)),
      );
  }, [token, organizationId, onError]);

  // Las listas para elegir, sólo cuando se abre (el catálogo puede ser grande).
  useEffect(() => {
    if (!abierto || opciones) return;
    const falla = (cause: unknown) =>
      onError(cause instanceof Error ? cause.message : String(cause));
    void getCatalogOptions(token, organizationId)
      .then(setOpciones)
      .catch(falla);
    void getCatalogProducts(token, organizationId, branchId)
      .then(setProductos)
      .catch(falla);
  }, [abierto, opciones, token, organizationId, branchId, onError]);

  const categorias = useMemo(() => opciones?.categories ?? [], [opciones]);
  const ocultosDirectos = useMemo(
    () => new Set(elegidos?.productos.map(({ id }) => id)),
    [elegidos],
  );
  // Los activos, y los inactivos que igual quedaron ocultos a mano.
  const delCatalogo = useMemo(
    () =>
      (productos ?? []).filter(
        (producto) => producto.active || ocultosDirectos.has(producto.id),
      ),
    [productos, ocultosDirectos],
  );
  const reglas = useMemo<ReglasDeOcultos>(
    () => ({
      productos: ocultosDirectos,
      categorias: categoriasOcultas(categorias, elegidos?.categorias ?? []),
      laboratorios: new Map(
        elegidos?.laboratorios.map(({ id, nombre }) => [id, nombre]),
      ),
      blisteres: elegidos?.blisteres ? blisteresDe(productos ?? []) : new Set(),
    }),
    [ocultosDirectos, categorias, elegidos, productos],
  );
  const porCategoria = useMemo(
    () => productosPorCategoria(categorias, delCatalogo),
    [categorias, delCatalogo],
  );
  const porLaboratorio = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const { laboratory } of delCatalogo)
      if (laboratory)
        cuenta.set(laboratory.id, (cuenta.get(laboratory.id) ?? 0) + 1);
    return cuenta;
  }, [delCatalogo]);
  const nombreCategoria = useMemo(
    () => new Map(categorias.map(({ id, name }) => [id, name])),
    [categorias],
  );

  if (!guardados || !elegidos) return null;
  const cambios =
    firmaDeOcultos(elegidos) !== firmaDeOcultos(elegidosDe(guardados));

  const alternar = (lista: Lista, id: string, nombre: string) =>
    setElegidos((actual) => {
      if (!actual) return actual;
      const ya = actual[lista].some((item) => item.id === id);
      return {
        ...actual,
        [lista]: ya
          ? actual[lista].filter((item) => item.id !== id)
          : [...actual[lista], { id, nombre }],
      };
    });
  const alternarProducto = (producto: CatalogProduct) =>
    alternar(
      "productos",
      producto.id,
      [producto.name, producto.presentation].filter(Boolean).join(" · "),
    );

  const guardar = async () => {
    setGuardando(true);
    try {
      const nuevos = await guardarProductosOcultosCatalogo(
        token,
        organizationId,
        {
          productIds: elegidos.productos.map(({ id }) => id),
          categoryIds: elegidos.categorias.map(({ id }) => id),
          laboratoryIds: elegidos.laboratorios.map(({ id }) => id),
          hideOpenedBoxUnits: elegidos.blisteres,
        },
      );
      setGuardados(nuevos);
      setElegidos(elegidosDe(nuevos));
      setAbierto(false);
      onGuardado("Listo: el catálogo ya muestra sólo lo elegido.");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGuardando(false);
    }
  };
  const cancelar = () => {
    setElegidos(elegidosDe(guardados));
    setAbierto(false);
  };
  const cambiarPestana = (nueva: Lista) => {
    setPestana(nueva);
    setBusqueda("");
    setDesplegada(undefined);
    if (nueva !== "productos") setFiltro(undefined);
  };
  const verEnProductos = (
    tipo: "categoria" | "laboratorio",
    id: string,
    nombre: string,
  ) => {
    cambiarPestana("productos");
    setSoloOcultos(false);
    setFiltro({ tipo, id, nombre });
  };

  const descripcion = (producto: CatalogProduct) =>
    [producto.presentation, producto.laboratory?.name, producto.category?.name]
      .filter(Boolean)
      .join(" · ");

  /** Los productos de una categoría o de un laboratorio, desplegados. */
  const productosDentro = (
    tipo: "categoria" | "laboratorio",
    id: string,
    nombre: string,
  ) => {
    const ramas = tipo === "categoria" ? subarbol(categorias, id) : undefined;
    const dentro = delCatalogo.filter((producto) =>
      ramas
        ? Boolean(producto.category && ramas.has(producto.category.id))
        : producto.laboratory?.id === id,
    );
    if (!dentro.length)
      return (
        <p className="px-4 pb-3 text-xs text-slate-500">
          No tiene productos en el catálogo.
        </p>
      );
    return (
      <div className="px-3 pb-3">
        <ul className="grid gap-2 rounded-xl bg-slate-50 p-2 sm:grid-cols-2 xl:grid-cols-3">
          {dentro.slice(0, LIMITE_DENTRO).map((producto) => {
            const motivo = motivoOculto(producto, reglas);
            const directo = ocultosDirectos.has(producto.id);
            return (
              <li
                key={producto.id}
                className={`flex min-w-0 items-center gap-2 rounded-lg border bg-white p-1.5 ${motivo ? "border-rose-100" : "border-slate-200"}`}
              >
                <div className={motivo ? "opacity-50" : ""}>
                  <ProductThumbnail
                    token={token}
                    organizationId={organizationId}
                    productId={producto.id}
                    name={producto.name}
                    version={producto.image?.updatedAt}
                    preview={false}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-medium text-slate-800"
                    title={producto.name}
                  >
                    {producto.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {motivo && !directo
                      ? motivo
                      : (producto.presentation ?? "")}
                  </p>
                </div>
                {motivo && !directo ? null : (
                  <BotonVisible
                    chico
                    oculto={directo}
                    nombre={producto.name}
                    onClick={() => alternarProducto(producto)}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {dentro.length > LIMITE_DENTRO
              ? `Se ven ${LIMITE_DENTRO} de ${numero(dentro.length)}.`
              : cantidadProductos(dentro.length)}
          </span>
          <Boton
            variante="suave"
            icono={<Package size={15} />}
            onClick={() => verEnProductos(tipo, id, nombre)}
          >
            Ver {dentro.length > 1 ? `los ${numero(dentro.length)}` : "el"} en
            Productos
          </Boton>
        </div>
      </div>
    );
  };

  const desplegar = (clave: string, nombre: string) => (
    <button
      type="button"
      aria-expanded={desplegada === clave}
      aria-label={`${desplegada === clave ? "Cerrar" : "Ver"} los productos de ${nombre}`}
      onClick={() =>
        setDesplegada((actual) => (actual === clave ? undefined : clave))
      }
      className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600"
    >
      <ChevronRight
        size={17}
        aria-hidden
        className={`transition-transform ${desplegada === clave ? "rotate-90" : ""}`}
      />
    </button>
  );

  const pie = (vistas: number, total: number) =>
    total > vistas ? (
      <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
        Se ven {numero(vistas)} de {numero(total)}. Escribí en el buscador para
        encontrar el resto.
      </p>
    ) : null;
  const vacio = (texto: string) => (
    <p className="px-4 py-8 text-center text-sm text-slate-500">{texto}</p>
  );

  const listaProductos = () => {
    const ramas =
      filtro?.tipo === "categoria"
        ? subarbol(categorias, filtro.id)
        : undefined;
    const encontrados = delCatalogo.filter((producto) => {
      if (
        filtro?.tipo === "laboratorio" &&
        producto.laboratory?.id !== filtro.id
      )
        return false;
      if (ramas && !(producto.category && ramas.has(producto.category.id)))
        return false;
      if (soloOcultos && !motivoOculto(producto, reglas)) return false;
      return coincide(busqueda, textoDelProducto(producto));
    });
    if (!encontrados.length)
      return vacio(
        soloOcultos
          ? "No hay productos ocultos."
          : "No hay productos con esa búsqueda.",
      );
    return (
      <>
        <ul className="divide-y divide-slate-100">
          {encontrados.slice(0, LIMITE).map((producto) => {
            const motivo = motivoOculto(producto, reglas);
            const directo = ocultosDirectos.has(producto.id);
            return (
              <li
                key={producto.id}
                className={`flex items-center gap-3 px-3 py-2 ${motivo ? "bg-rose-50/40" : ""}`}
              >
                <div className={motivo ? "opacity-50" : ""}>
                  <ProductThumbnail
                    token={token}
                    organizationId={organizationId}
                    productId={producto.id}
                    name={producto.name}
                    version={producto.image?.updatedAt}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-sm font-medium ${motivo ? "text-slate-500" : "text-slate-900"}`}
                    title={producto.name}
                  >
                    {producto.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {descripcion(producto)}
                  </p>
                </div>
                {motivo && !directo ? (
                  <MotivoHeredado texto={motivo} />
                ) : (
                  <BotonVisible
                    oculto={directo}
                    nombre={producto.name}
                    onClick={() => alternarProducto(producto)}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {pie(Math.min(LIMITE, encontrados.length), encontrados.length)}
      </>
    );
  };

  const listaCategorias = () => {
    const filas = enOrdenDeArbol(categorias).filter(({ categoria }) => {
      if (soloOcultos && !reglas.categorias.has(categoria.id)) return false;
      return coincide(busqueda, [categoria.path ?? categoria.name]);
    });
    if (!filas.length)
      return vacio(
        soloOcultos
          ? "No hay categorías ocultas."
          : "No hay categorías con esa búsqueda.",
      );
    // Buscando se ve la lista plana con la ruta; sin buscar, el árbol.
    const plano = busqueda.trim() !== "" || soloOcultos;
    return (
      <ul className="divide-y divide-slate-100">
        {filas.map(({ categoria, nivel }) => {
          const directa = elegidos.categorias.some(
            ({ id }) => id === categoria.id,
          );
          const heredada = !directa && reglas.categorias.get(categoria.id);
          const madre = categoria.parentId
            ? nombreCategoria.get(categoria.parentId)
            : undefined;
          const total = porCategoria.get(categoria.id) ?? 0;
          return (
            <li
              key={categoria.id}
              className={
                reglas.categorias.has(categoria.id) ? "bg-rose-50/40" : ""
              }
            >
              <div
                className="flex items-center gap-2 py-2 pr-3"
                style={{
                  paddingLeft: `${0.5 + (plano ? 0 : nivel) * 1.75}rem`,
                }}
              >
                {desplegar(categoria.id, categoria.name)}
                <span
                  className={
                    reglas.categorias.has(categoria.id) ? "opacity-50" : ""
                  }
                >
                  <CategorySymbol
                    name={categoria.name}
                    icon={categoria.icon}
                    color={categoria.color}
                  />
                </span>
                <div className="min-w-0 flex-1 pl-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {categoria.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {[
                      plano && madre ? `En ${madre}` : "",
                      cantidadProductos(total),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {heredada ? (
                  <MotivoHeredado texto={`Oculta por ${heredada}`} />
                ) : (
                  <BotonVisible
                    oculto={directa}
                    nombre={categoria.name}
                    onClick={() =>
                      alternar("categorias", categoria.id, categoria.name)
                    }
                  />
                )}
              </div>
              {desplegada === categoria.id
                ? productosDentro("categoria", categoria.id, categoria.name)
                : null}
            </li>
          );
        })}
      </ul>
    );
  };

  const listaLaboratorios = () => {
    const encontrados = (opciones?.laboratories ?? [])
      .filter((laboratorio) => {
        if (soloOcultos && !reglas.laboratorios.has(laboratorio.id))
          return false;
        return coincide(busqueda, [laboratorio.name]);
      })
      // Primero los que más productos tienen: son los que más pesan.
      .sort(
        (a, b) =>
          (porLaboratorio.get(b.id) ?? 0) - (porLaboratorio.get(a.id) ?? 0) ||
          a.name.localeCompare(b.name, "es-AR"),
      );
    if (!encontrados.length)
      return vacio(
        soloOcultos
          ? t("No hay laboratorios ocultos.")
          : t("No hay laboratorios con esa búsqueda."),
      );
    return (
      <>
        <ul className="divide-y divide-slate-100">
          {encontrados.slice(0, LIMITE).map((laboratorio) => {
            const oculto = reglas.laboratorios.has(laboratorio.id);
            return (
              <li
                key={laboratorio.id}
                className={oculto ? "bg-rose-50/40" : ""}
              >
                <div className="flex items-center gap-2 py-2 pr-3 pl-2">
                  {desplegar(laboratorio.id, laboratorio.name)}
                  <span className={oculto ? "opacity-50" : ""}>
                    <LogoLaboratorio
                      token={token}
                      organizationId={organizationId}
                      laboratorio={laboratorio}
                    />
                  </span>
                  <div className="min-w-0 flex-1 pl-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {laboratorio.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {cantidadProductos(
                        porLaboratorio.get(laboratorio.id) ?? 0,
                      )}
                    </p>
                  </div>
                  <BotonVisible
                    oculto={oculto}
                    nombre={laboratorio.name}
                    onClick={() =>
                      alternar("laboratorios", laboratorio.id, laboratorio.name)
                    }
                  />
                </div>
                {desplegada === laboratorio.id
                  ? productosDentro(
                      "laboratorio",
                      laboratorio.id,
                      laboratorio.name,
                    )
                  : null}
              </li>
            );
          })}
        </ul>
        {pie(Math.min(LIMITE, encontrados.length), encontrados.length)}
      </>
    );
  };

  const pestanas: { clave: Lista; titulo: string; icono: ReactNode }[] = [
    { clave: "productos", titulo: "Productos", icono: <Package size={16} /> },
    { clave: "categorias", titulo: "Categorías", icono: <Tags size={16} /> },
    {
      clave: "laboratorios",
      titulo: t("Laboratorios"),
      icono: <FlaskConical size={16} />,
    },
  ];
  const textoBuscador: Record<Lista, string> = {
    productos: "Buscá por nombre, marca o código",
    categorias: "Buscá una categoría",
    laboratorios: t("Buscá un laboratorio"),
  };

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white p-4 ${
        !abierto && guardados.configurado
          ? "cursor-pointer transition-colors hover:border-teal-300"
          : ""
      }`}
    >
      {/* Toda la cabecera abre y cierra la elección, como el chat; el botón
          queda para el teclado. Cerrar no descarta lo elegido. */}
      <div
        className="flex flex-wrap items-center gap-4"
        onClick={() => {
          if (guardados.configurado) setAbierto((antes) => !antes);
        }}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
          <EyeOff size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-800">
            Productos del catálogo
          </p>
          <p className="text-xs text-slate-500">
            {t(
              `${resumenDeOcultos(elegidosDe(guardados), guardados.blisteres)} De entrada se muestra todo; sacá productos, categorías enteras o laboratorios enteros.`,
            )}
          </p>
          {!abierto && cambios ? (
            <p className="mt-1 text-xs font-medium text-amber-700">
              Tenés cambios sin guardar: abrí para guardarlos.
            </p>
          ) : null}
        </div>
        <Boton
          variante="suave"
          icono={
            abierto ? <ChevronUp size={15} /> : <SlidersHorizontal size={15} />
          }
          disabled={!guardados.configurado}
          aria-expanded={abierto}
          ayuda={
            !guardados.configurado
              ? "Guardá primero la configuración del catálogo."
              : abierto
                ? "Cierra la elección; lo que cambiaste queda hasta que guardes o canceles."
                : "Elegí qué no se muestra en el catálogo."
          }
          onClick={(evento) => {
            // La cabecera también abre y cierra: que no lo haga dos veces.
            evento.stopPropagation();
            setAbierto((antes) => !antes);
          }}
        >
          {abierto ? "Cerrar" : "Elegir qué se oculta"}
        </Boton>
      </div>

      {abierto ? (
        <div className="mt-4 border-t border-slate-100 pt-2">
          <Interruptor
            label="Ocultar blísteres de cajas abiertas"
            hint={`Los productos que salen de abrir una caja (por ejemplo, el blíster de una caja x100): ${numero(guardados.blisteres)} en tu catálogo.`}
            checked={elegidos.blisteres}
            onChange={(blisteres) =>
              setElegidos((actual) =>
                actual ? { ...actual, blisteres } : actual,
              )
            }
          />
          {!opciones || !productos ? (
            <p className="py-4 text-sm text-slate-500">Cargando el catálogo…</p>
          ) : (
            <div className="mt-3">
              <div
                role="tablist"
                aria-label="Qué ocultar"
                className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
              >
                {pestanas.map(({ clave, titulo, icono }) => {
                  const activa = pestana === clave;
                  const ocultos = elegidos[clave].length;
                  return (
                    <button
                      key={clave}
                      type="button"
                      role="tab"
                      aria-selected={activa}
                      onClick={() => cambiarPestana(clave)}
                      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${activa ? "bg-white text-marca-535 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                    >
                      <span
                        aria-hidden
                        className={activa ? "text-teal-600" : ""}
                      >
                        {icono}
                      </span>
                      {titulo}
                      {ocultos ? (
                        <span className="rounded-md bg-rose-100 px-1.5 text-xs text-rose-700">
                          {numero(ocultos)}{" "}
                          {ocultos === 1 ? "oculto" : "ocultos"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="relative min-w-60 flex-1">
                  <span className="sr-only">{textoBuscador[pestana]}</span>
                  <Search
                    size={16}
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(evento) => setBusqueda(evento.target.value)}
                    placeholder={textoBuscador[pestana]}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none"
                  />
                </label>
                <div
                  role="group"
                  aria-label="Qué mostrar"
                  className="flex rounded-xl border border-slate-200 p-0.5 text-sm"
                >
                  {[
                    { valor: false, texto: "Todos" },
                    { valor: true, texto: "Sólo ocultos" },
                  ].map(({ valor, texto }) => (
                    <button
                      key={texto}
                      type="button"
                      aria-pressed={soloOcultos === valor}
                      onClick={() => setSoloOcultos(valor)}
                      className={`rounded-lg px-3 py-1.5 font-medium ${soloOcultos === valor ? "bg-marca-970 text-marca-535" : "text-slate-600 hover:text-slate-900"}`}
                    >
                      {texto}
                    </button>
                  ))}
                </div>
              </div>

              {filtro && pestana === "productos" ? (
                <p className="mt-2 inline-flex items-center gap-1 rounded-lg border border-marca-908 bg-marca-970 py-1 pr-1 pl-2.5 text-xs text-marca-535">
                  {filtro.tipo === "categoria" ? "Categoría" : t("Laboratorio")}
                  : {filtro.nombre}
                  <button
                    type="button"
                    aria-label="Ver todos los productos"
                    onClick={() => setFiltro(undefined)}
                    className="grid size-5 place-items-center rounded-md hover:bg-white"
                  >
                    <X size={13} aria-hidden />
                  </button>
                </p>
              ) : null}

              <div className="mt-3 max-h-[32rem] overflow-y-auto rounded-xl border border-slate-200">
                {pestana === "productos"
                  ? listaProductos()
                  : pestana === "categorias"
                    ? listaCategorias()
                    : listaLaboratorios()}
              </div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            {cambios ? (
              <p className="mr-auto text-xs text-amber-700">
                Hay cambios sin guardar.
              </p>
            ) : null}
            <Boton icono={<X size={15} />} onClick={cancelar}>
              Cancelar
            </Boton>
            <Boton
              variante="primario"
              icono={<Save size={15} />}
              disabled={guardando || !cambios}
              onClick={() => void guardar()}
            >
              {guardando ? "Guardando…" : "Guardar"}
            </Boton>
          </div>
        </div>
      ) : null}
    </section>
  );
}
