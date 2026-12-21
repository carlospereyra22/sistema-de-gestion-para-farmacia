import { palabra } from "./lib/palabras";
import { useState, type ReactNode } from "react";
import {
  BadgePercent,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  LayoutGrid,
  Search,
  X,
} from "lucide-react";

import {
  arbolDeCategorias,
  buscarCategorias,
  contieneCategoria,
  incluye,
  normalizarBusqueda,
  SIN_FILTROS,
  type Filtros,
  type NodoCategoria,
} from "./lib/filtros";
import { SelectorFiltro } from "./selector-filtro";

/**
 * Columna de la izquierda del catálogo (SISTEMA-124): ofertas, categorías con sus
 * subcategorías y laboratorios, en grupos que se abren y cierran. Sólo en
 * pantallas anchas; en el celular quedan los selectores de arriba.
 */
export function ColumnaFiltros({
  filtros,
  onFiltros,
  categorias,
  laboratorios,
  ofertas,
  enHoja = false,
}: {
  filtros: Filtros;
  onFiltros: (filtros: Filtros) => void;
  categorias: { id: string; name: string }[];
  laboratorios: { id: string; name: string; productos: number }[];
  ofertas: { id: string; name: string }[];
  /**
   * Dentro de la hoja del celular (SISTEMA-133): sin "Quitar filtros" (la hoja
   * tiene su "Limpiar"), los grupos cerrados con lo elegido a la vista y cada
   * lista con su alto, porque la hoja entera se desplaza.
   */
  enHoja?: boolean;
}) {
  const arbol = arbolDeCategorias(categorias);
  const elegir = (cambio: Partial<Filtros>) =>
    onFiltros({ ...filtros, ...cambio });
  const algunFiltro =
    filtros.categoria ||
    filtros.laboratorio ||
    filtros.oferta ||
    filtros.productos;

  return (
    // Ocupa el alto que le da la página: el último grupo (laboratorios) llena
    // lo que queda y su lista se desplaza adentro de la tarjeta (SISTEMA-124).
    <nav
      aria-label="Filtros"
      className={`flex flex-col gap-3 ${enHoja ? "" : "h-full min-h-0"}`}
    >
      {algunFiltro && !enHoja ? (
        <button
          type="button"
          onClick={() => onFiltros({ ...SIN_FILTROS, q: filtros.q })}
          className="inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1 text-sm font-medium text-teal-700 hover:bg-teal-50"
        >
          <X size={15} aria-hidden /> Quitar filtros
        </button>
      ) : null}

      {ofertas.length ? (
        <Grupo
          titulo="Ofertas"
          icono={<BadgePercent size={17} aria-hidden />}
          abiertoAlEmpezar={!enHoja}
          enHoja={enHoja}
          resumen={nombreDe(ofertas, filtros.oferta) ?? "Todas"}
        >
          <Opcion
            activa={!filtros.oferta}
            onClick={() => elegir({ oferta: "" })}
          >
            Todas
          </Opcion>
          {ofertas.map((oferta) => (
            <Opcion
              key={oferta.id}
              activa={incluye(filtros.oferta, oferta.id)}
              onClick={() =>
                elegir({
                  oferta: filtros.oferta === oferta.id ? "" : oferta.id,
                })
              }
            >
              {oferta.name}
            </Opcion>
          ))}
        </Grupo>
      ) : null}

      {arbol.length ? (
        // Como Laboratorios: abierta, su lista se desplaza adentro y, si los
        // dos están abiertos, se reparten el alto (SISTEMA-124: abierta tapaba a
        // Laboratorios y no se podía bajar).
        <Grupo
          titulo="Categorías"
          icono={<LayoutGrid size={17} aria-hidden />}
          abiertoAlEmpezar={!enHoja}
          llenar={!enHoja}
          enHoja={enHoja}
          resumen={nombreDe(categorias, filtros.categoria) ?? "Todas"}
        >
          <ListaCategorias
            categorias={categorias}
            arbol={arbol}
            elegida={filtros.categoria}
            onElegir={(id) => elegir({ categoria: id })}
          />
        </Grupo>
      ) : null}

      {laboratorios.length ? (
        <Grupo
          titulo={palabra("Laboratorios")}
          icono={<FlaskConical size={17} aria-hidden />}
          abiertoAlEmpezar={!enHoja}
          llenar={!enHoja}
          enHoja={enHoja}
          resumen={nombreDe(laboratorios, filtros.laboratorio) ?? "Todos"}
        >
          <ListaLaboratorios
            laboratorios={laboratorios}
            elegido={filtros.laboratorio}
            onElegir={(id) =>
              elegir({ laboratorio: filtros.laboratorio === id ? "" : id })
            }
          />
        </Grupo>
      ) : null}
    </nav>
  );
}

function Grupo({
  titulo,
  icono,
  abiertoAlEmpezar = false,
  llenar = false,
  enHoja = false,
  resumen,
  children,
}: {
  titulo: string;
  icono: ReactNode;
  abiertoAlEmpezar?: boolean;
  /** En la hoja del celular: la lista abierta tiene alto propio. */
  enHoja?: boolean;
  /** Lo elegido, debajo del título (sólo en la hoja). */
  resumen?: string;
  /** Abierto, ocupa el alto que queda y su contenido se desplaza adentro. */
  llenar?: boolean;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(abiertoAlEmpezar);
  const ocupa = llenar && abierto;
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${
        ocupa ? "flex min-h-48 flex-1 flex-col" : "shrink-0"
      }`}
    >
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        className="flex w-full shrink-0 items-center gap-2.5 px-4 py-3 text-left"
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          {icono}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-800">
            {titulo}
          </span>
          {enHoja && resumen ? (
            <span className="block truncate text-xs text-slate-500">
              {resumen}
            </span>
          ) : null}
        </span>
        <ChevronDown
          size={17}
          aria-hidden
          className={`text-slate-400 transition-transform ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      {abierto ? (
        <div
          className={`flex flex-col gap-0.5 border-t border-slate-100 px-2 py-2 ${
            // Sólo se desplaza hacia abajo: lo largo baja de línea.
            ocupa
              ? "min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
              : enHoja
                ? "max-h-[45dvh] overflow-y-auto overflow-x-hidden overscroll-contain"
                : ""
          }`}
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}

function Opcion({
  activa,
  onClick,
  sangria = 0,
  extra,
  ancho = "w-full",
  children,
}: {
  activa: boolean;
  onClick: () => void;
  sangria?: number;
  extra?: ReactNode;
  /** Al lado de la flecha de una rama ocupa sólo lo que queda de la fila. */
  ancho?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      style={{ paddingLeft: `${0.625 + sangria * 0.875}rem` }}
      className={`flex ${ancho} items-center gap-2 rounded-lg py-1.5 pr-2.5 text-left text-sm transition-colors ${
        activa
          ? "bg-teal-50 font-semibold text-teal-800"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      {/* Un nombre largo baja de línea: nunca se corta ni se desplaza. */}
      <span className="min-w-0 flex-1 break-words leading-snug">
        {children}
      </span>
      {extra}
    </button>
  );
}

function RamaCategoria({
  nodo,
  nivel,
  elegida,
  onElegir,
}: {
  nodo: NodoCategoria;
  nivel: number;
  elegida: string;
  onElegir: (id: string) => void;
}) {
  const [abierta, setAbierta] = useState(() =>
    contieneCategoria(nodo, elegida),
  );
  if (!nodo.hijos.length)
    return (
      <Opcion
        activa={incluye(elegida, nodo.id)}
        sangria={nivel}
        onClick={() => onElegir(nodo.id)}
      >
        {nodo.nombre}
      </Opcion>
    );
  return (
    <div>
      <div className="flex items-start">
        <button
          type="button"
          aria-label={`${abierta ? "Cerrar" : "Abrir"} ${nodo.nombre}`}
          aria-expanded={abierta}
          onClick={() => setAbierta(!abierta)}
          style={{ marginLeft: `${nivel * 0.875}rem` }}
          className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <ChevronRight
            size={15}
            aria-hidden
            className={`transition-transform ${abierta ? "rotate-90" : ""}`}
          />
        </button>
        {nodo.id ? (
          <Opcion
            activa={incluye(elegida, nodo.id)}
            ancho="min-w-0 flex-1"
            onClick={() => onElegir(nodo.id)}
          >
            {nodo.nombre}
          </Opcion>
        ) : (
          <button
            type="button"
            onClick={() => setAbierta(!abierta)}
            className="min-w-0 flex-1 rounded-lg px-1 py-1.5 text-left text-slate-700 hover:bg-slate-50"
          >
            {/* En un span: "font: inherit" de los botones pisaría la letra. */}
            <span className="block break-words text-sm font-medium leading-snug">
              {nodo.nombre}
            </span>
          </button>
        )}
      </div>
      {abierta
        ? nodo.hijos.map((hijo) => (
            <RamaCategoria
              key={hijo.nombre}
              nodo={hijo}
              nivel={nivel + 1}
              elegida={elegida}
              onElegir={onElegir}
            />
          ))
        : null}
    </div>
  );
}

/** Selector de laboratorio con buscador (SISTEMA-124): columna y celular. */
export function SelectorLaboratorio({
  laboratorios,
  value,
  onChange,
  className,
  listaClassName,
}: {
  laboratorios: { id: string; name: string; productos: number }[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  listaClassName?: string;
}) {
  return (
    <SelectorFiltro
      etiqueta={palabra("Laboratorio")}
      icono={<FlaskConical size={17} aria-hidden />}
      value={value}
      buscable
      className={className}
      listaClassName={listaClassName}
      options={[
        { value: "", label: "Todos" },
        ...laboratorios.map((l) => ({
          value: l.id,
          label: l.name,
          extra: String(l.productos),
        })),
      ]}
      onChange={onChange}
    />
  );
}

/** A partir de cuántos elementos aparece el buscador de la lista. */
const LABORATORIOS_CON_BUSCADOR = 12;

/** Buscador fijo arriba de una lista que se desplaza (SISTEMA-124). */
function BuscadorDeLista({
  valor,
  onCambio,
  etiqueta,
}: {
  valor: string;
  onCambio: (valor: string) => void;
  etiqueta: string;
}) {
  return (
    <div className="sticky -top-2 z-10 -mx-2 -mt-2 mb-1 bg-white px-2 pb-1 pt-2">
      <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-2.5 focus-within:border-teal-500">
        <Search size={15} className="text-slate-400" aria-hidden />
        <input
          type="search"
          value={valor}
          onChange={(event) => onCambio(event.target.value)}
          placeholder={etiqueta}
          aria-label={etiqueta}
          className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-slate-400"
        />
      </label>
    </div>
  );
}

/**
 * Categorías con buscador (SISTEMA-124, pedido del usuario: como laboratorios).
 * Sin buscar, el árbol con sus subcategorías; buscando, las que coinciden
 * con su ruta completa ("Dermocosmética › Solares"), en una lista.
 */
function ListaCategorias({
  categorias,
  arbol,
  elegida,
  onElegir,
}: {
  categorias: { id: string; name: string }[];
  arbol: NodoCategoria[];
  elegida: string;
  onElegir: (id: string) => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const texto = busqueda.trim();
  const encontradas = buscarCategorias(categorias, texto);
  const alternar = (id: string) => onElegir(elegida === id ? "" : id);
  return (
    <>
      {categorias.length > LABORATORIOS_CON_BUSCADOR ? (
        <BuscadorDeLista
          valor={busqueda}
          onCambio={setBusqueda}
          etiqueta="Buscar categoría"
        />
      ) : null}
      {texto ? (
        encontradas.length ? (
          encontradas.map((categoria) => (
            <Opcion
              key={categoria.id}
              activa={incluye(elegida, categoria.id)}
              onClick={() => alternar(categoria.id)}
            >
              {categoria.name}
            </Opcion>
          ))
        ) : (
          <p className="px-2.5 py-1.5 text-sm text-slate-500">
            No hay categorías con ese nombre.
          </p>
        )
      ) : (
        <>
          <Opcion activa={!elegida} onClick={() => onElegir("")}>
            Todas
          </Opcion>
          {arbol.map((nodo) => (
            <RamaCategoria
              key={nodo.nombre}
              nodo={nodo}
              nivel={0}
              elegida={elegida}
              onElegir={alternar}
            />
          ))}
        </>
      )}
    </>
  );
}

/**
 * Todos los laboratorios: la lista se desplaza adentro de su tarjeta y el
 * buscador queda fijo arriba (SISTEMA-124).
 */
function ListaLaboratorios({
  laboratorios,
  elegido,
  onElegir,
}: {
  laboratorios: { id: string; name: string; productos: number }[];
  elegido: string;
  onElegir: (id: string) => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const visibles = busqueda.trim()
    ? laboratorios.filter((l) =>
        normalizarBusqueda(l.name).includes(
          normalizarBusqueda(busqueda.trim()),
        ),
      )
    : laboratorios;

  return (
    <>
      {laboratorios.length > LABORATORIOS_CON_BUSCADOR ? (
        <BuscadorDeLista
          valor={busqueda}
          onCambio={setBusqueda}
          etiqueta={palabra("Buscar laboratorio")}
        />
      ) : null}
      {visibles.map((laboratorio) => (
        <Opcion
          key={laboratorio.id}
          activa={incluye(elegido, laboratorio.id)}
          onClick={() => onElegir(laboratorio.id)}
          extra={
            <span className="text-xs tabular-nums text-slate-400">
              {laboratorio.productos}
            </span>
          }
        >
          {laboratorio.name}
        </Opcion>
      ))}
      {!visibles.length ? (
        <p className="px-2.5 py-1.5 text-sm text-slate-500">
          No hay laboratorios con ese nombre.
        </p>
      ) : null}
    </>
  );
}

/** Nombre de lo elegido; con varios, cuántos (sólo para la hoja). */
function nombreDe(
  lista: { id: string; name: string }[],
  valor: string,
): string | undefined {
  if (!valor) return undefined;
  const ids = valor.split(",").filter(Boolean);
  if (ids.length > 1) return `${ids.length} elegidos`;
  return lista.find((item) => item.id === ids[0])?.name;
}
