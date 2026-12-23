import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  BookOpenText,
  ChevronDown,
  Lightbulb,
  Printer,
  TriangleAlert,
} from "lucide-react";
import { A4PreviewDialog } from "../a4-preview-dialog";
import { Boton } from "../boton";
import { prefiereMenosMovimiento } from "../lib/animacion-reportes";
import { estilosDeLaPagina, guiaA4Html } from "../lib/guia-impresion";

/**
 * La guía que explica Tesorería y Contabilidad dentro de cada pantalla
 * (SISTEMA-191). Acá está la forma (índice, secciones, impresión y piezas de
 * texto); los gráficos, en guia-graficos.tsx, y lo que dice cada una, en
 * guia-tesoreria.tsx y guia-contabilidad.tsx.
 */

export type SeccionDeGuia = {
  /** Único en la página: es el ancla del índice. */
  id: string;
  titulo: string;
  icono: ReactNode;
  /** La idea de la sección en una frase, para quien no lee el resto. */
  enBreve: string;
  /** Botón que lleva a la pestaña real de la que habla la sección. */
  ir?: { texto: string; onClick: () => void };
  contenido: ReactNode;
};

/** Un tramo de la guía: entender, cada pestaña o para consultar. */
export type ParteDeGuia = {
  titulo: string;
  detalle: string;
  secciones: SeccionDeGuia[];
};

export function Guia({
  titulo,
  resumen,
  partes,
}: {
  titulo: string;
  resumen: string;
  /** En orden de lectura: nada se usa antes de explicarlo. */
  partes: ParteDeGuia[];
}) {
  const secciones = partes.flatMap((parte) => parte.secciones);
  const numero = (seccion: SeccionDeGuia) => secciones.indexOf(seccion) + 1;
  const articulo = useRef<HTMLElement>(null);
  const [actual, setActual] = useState(secciones[0]?.id);
  const [impresion, setImpresion] = useState("");
  const ids = secciones.map((seccion) => seccion.id).join(" ");

  // La sección que se está leyendo queda marcada en el índice.
  useEffect(() => {
    const observador = new IntersectionObserver(
      (entradas) => {
        const visible = entradas.find((entrada) => entrada.isIntersecting);
        if (visible) setActual(visible.target.id);
      },
      { rootMargin: "-18% 0px -72% 0px" },
    );
    for (const id of ids.split(" ")) {
      const seccion = document.getElementById(id);
      if (seccion) observador.observe(seccion);
    }
    return () => observador.disconnect();
  }, [ids]);

  const irA = (evento: MouseEvent, id: string) => {
    // Sin tocar la dirección: el menú lateral se guía por ella.
    evento.preventDefault();
    const seccion = document.getElementById(id);
    if (!seccion) return;
    seccion.scrollIntoView({
      behavior: prefiereMenosMovimiento() ? "auto" : "smooth",
    });
    seccion.focus({ preventScroll: true });
  };

  // La pestaña real se abre desde arriba, no a la altura que tenía la guía.
  const abrir = (seccion: SeccionDeGuia) => {
    seccion.ir?.onClick();
    window.scrollTo({ top: 0 });
  };

  const indice = (
    <div className="space-y-3">
      {partes.map((parte) => (
        <div key={parte.titulo}>
          <p className="mb-1 px-2.5 text-sm font-semibold text-slate-900">
            {parte.titulo}
          </p>
          <ol className="space-y-0.5">
            {parte.secciones.map((seccion) => (
              <li key={seccion.id}>
                <a
                  href={`#${seccion.id}`}
                  aria-current={actual === seccion.id ? "location" : undefined}
                  onClick={(evento) => irA(evento, seccion.id)}
                  className={`flex gap-2 rounded-lg px-2.5 py-1.5 text-sm leading-5 transition-colors ${
                    actual === seccion.id
                      ? "bg-marca-970 font-semibold text-marca-535"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <span className="w-5 shrink-0 text-right tabular-nums text-slate-500">
                    {numero(seccion)}
                  </span>
                  {seccion.titulo}
                </a>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <nav
        aria-label="Índice de la guía"
        className="rounded-xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-[calc(var(--workspace-header-height)+12px)] lg:max-h-[calc(100dvh-var(--workspace-header-height)-24px)] lg:overflow-y-auto lg:p-3"
      >
        <details className="group lg:hidden">
          <summary className="flex h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
            En esta guía
            <ChevronDown
              size={16}
              aria-hidden
              className="text-slate-500 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="border-t border-slate-100 p-2">{indice}</div>
        </details>
        <div className="hidden lg:block">{indice}</div>
      </nav>

      <article
        ref={articulo}
        aria-label={titulo}
        className="@container min-w-0 space-y-4 text-base leading-7 text-slate-700 [&_strong]:font-semibold [&_strong]:text-slate-900"
      >
        <header className="flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535"
          >
            <BookOpenText size={22} />
          </span>
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="text-xl font-semibold leading-7 text-slate-900">
              {titulo}
            </h1>
            <p className="mt-0.5">{resumen}</p>
          </div>
          <Boton
            variante="primario"
            icono={<Printer size={15} />}
            ayuda="Arma la guía completa en hojas A4 para imprimirla o guardarla como PDF."
            onClick={() =>
              articulo.current &&
              setImpresion(
                guiaA4Html({
                  titulo,
                  cuerpo: articulo.current.innerHTML,
                  estilos: estilosDeLaPagina(document),
                }),
              )
            }
          >
            Imprimir guía
          </Boton>
        </header>
        {partes.map((parte) => (
          <div key={parte.titulo} className="space-y-4">
            <div data-junto className="px-1 pt-3">
              <p className="text-lg font-semibold leading-6 text-slate-900">
                {parte.titulo}
              </p>
              <p>{parte.detalle}</p>
            </div>
            {parte.secciones.map((seccion) => (
              <section
                key={seccion.id}
                id={seccion.id}
                data-seccion
                tabIndex={-1}
                aria-labelledby={`${seccion.id}-titulo`}
                className="scroll-mt-[calc(var(--workspace-header-height)+12px)] rounded-xl border border-slate-200 bg-white p-4 shadow-sm outline-none sm:p-6"
              >
                <div
                  data-junto
                  className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2.5"
                >
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
                  >
                    {seccion.icono}
                  </span>
                  <h2
                    id={`${seccion.id}-titulo`}
                    className="min-w-0 flex-1 basis-[calc(100%-3rem)] text-lg font-semibold leading-6 text-slate-900 @min-[36rem]:basis-0"
                  >
                    {numero(seccion)}. {seccion.titulo}
                  </h2>
                  {seccion.ir && (
                    <Boton
                      variante="suave"
                      icono={<ArrowUpRight size={15} />}
                      onClick={() => abrir(seccion)}
                    >
                      {seccion.ir.texto}
                    </Boton>
                  )}
                </div>
                <div className="space-y-5">
                  <p
                    data-junto
                    className="rounded-xl bg-marca-970 px-4 py-3 text-marca-437"
                  >
                    <strong className="!text-marca-437">En breve: </strong>
                    {seccion.enBreve}
                  </p>
                  {seccion.contenido}
                </div>
              </section>
            ))}
          </div>
        ))}
      </article>
      {impresion && (
        <A4PreviewDialog
          title={titulo}
          html={impresion}
          onClose={() => setImpresion("")}
        />
      )}
    </div>
  );
}

/** Si la guía no se pudo descargar (por ejemplo, se publicó una versión nueva). */
export function GuiaNoDisponible() {
  return (
    <p
      role="alert"
      className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600"
    >
      No se pudo abrir la guía. Recargá la página e intentá de nuevo.
    </p>
  );
}

export const AbriendoGuia = () => (
  <p className="aparece-si-tarda py-10 text-center text-sm text-slate-500">
    Abriendo la guía…
  </p>
);

// --- Piezas de texto ---

export const Texto = ({ children }: { children: ReactNode }) => (
  <p>{children}</p>
);

export const Subtitulo = ({ children }: { children: ReactNode }) => (
  <h3 className="mb-2 pt-2 text-[1.0625rem] font-semibold leading-6 text-slate-900">
    {children}
  </h3>
);

/**
 * Texto de un lado y gráfico del otro cuando hay lugar; si no, apilados. Las
 * dos mitades arrancan a la misma altura; con `parejas` también terminan igual
 * (dos recuadros juntos).
 */
export const DosColumnas = ({
  parejas = false,
  children,
}: {
  parejas?: boolean;
  children: ReactNode;
}) => (
  <div
    className={`grid gap-5 @min-[52rem]:grid-cols-2 [&>*]:min-w-0 ${parejas ? "" : "items-start"}`}
  >
    {children}
  </div>
);

/** Dos listas enfrentadas: "se anota solo" y "lo cargás vos". */
export const DosListas = ({
  listas,
}: {
  listas: { titulo: string; icono: ReactNode; items: ReactNode[] }[];
}) => (
  <DosColumnas parejas>
    {listas.map((lista) => (
      <div
        key={lista.titulo}
        data-entero
        className="rounded-xl border border-slate-200 p-4"
      >
        <p className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
          >
            {lista.icono}
          </span>
          {lista.titulo}
        </p>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-teal-600">
          {lista.items.map((item, indice) => (
            <li key={indice}>{item}</li>
          ))}
        </ul>
      </div>
    ))}
  </DosColumnas>
);

/** El nombre de un botón, una pestaña o un campo, tal como se lee en pantalla. */
export const EnPantalla = ({ children }: { children: ReactNode }) => (
  <span className="whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-sm font-semibold text-slate-800">
    {children}
  </span>
);

export const Lista = ({ children }: { children: ReactNode }) => (
  <ul className="list-disc space-y-1.5 pl-5 marker:text-teal-600">
    {children}
  </ul>
);

/** Pasos numerados: qué hacer, en orden. */
export function Pasos({
  pasos,
}: {
  pasos: { titulo: string; detalle: ReactNode }[];
}) {
  return (
    <ol className="space-y-3">
      {pasos.map((paso, indice) => (
        <li key={paso.titulo} className="flex gap-3">
          <span
            aria-hidden
            className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-teal-700 text-xs font-semibold text-white"
          >
            {indice + 1}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{paso.titulo}</p>
            <div>{paso.detalle}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Un caso contado con números. */
export const Ejemplo = ({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) => (
  <div
    data-entero
    className="rounded-xl border border-marca-908 bg-marca-985 p-4"
  >
    <p className="mb-1 font-semibold text-marca-437">Ejemplo: {titulo}</p>
    <div className="space-y-2">{children}</div>
  </div>
);

export function Nota({
  tono = "dato",
  children,
}: {
  tono?: "dato" | "cuidado";
  children: ReactNode;
}) {
  const cuidado = tono === "cuidado";
  return (
    <div
      data-entero
      className={`flex gap-3 rounded-xl border p-3.5 ${cuidado ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}
    >
      <span
        aria-hidden
        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-white ${cuidado ? "text-amber-600" : "text-teal-700"}`}
      >
        {cuidado ? <TriangleAlert size={16} /> : <Lightbulb size={16} />}
      </span>
      <div className="min-w-0">
        <strong>{cuidado ? "Cuidado: " : "Tené en cuenta: "}</strong>
        {children}
      </div>
    </div>
  );
}

export function Preguntas({
  preguntas,
}: {
  preguntas: { pregunta: string; respuesta: ReactNode }[];
}) {
  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
      {preguntas.map(({ pregunta, respuesta }) => (
        <details key={pregunta} className="group px-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold text-slate-900 hover:text-teal-700 [&::-webkit-details-marker]:hidden">
            {pregunta}
            <ChevronDown
              size={16}
              aria-hidden
              className="shrink-0 text-slate-500 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="space-y-2 pb-4">{respuesta}</div>
        </details>
      ))}
    </div>
  );
}

/** Palabra y qué quiere decir, en orden alfabético. */
export function Glosario({
  palabras,
}: {
  palabras: { palabra: string; significado: string }[];
}) {
  const ordenadas = [...palabras].sort((a, b) =>
    a.palabra.localeCompare(b.palabra, "es"),
  );
  return (
    <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 @5xl:grid-cols-3">
      {ordenadas.map(({ palabra, significado }) => (
        <div key={palabra} data-entero>
          <dt className="font-semibold text-slate-900">{palabra}</dt>
          <dd className="leading-6">{significado}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Tabla de lectura. En el celular cada renglón se vuelve una ficha con el
 * título de cada dato, para no tener que desplazarla de costado.
 */
export function TablaGuia({
  etiqueta,
  columnas,
  filas,
}: {
  etiqueta: string;
  /** Con `obvia`, la ficha del celular no repite el título: se entiende solo. */
  columnas: { titulo: string; derecha?: boolean; obvia?: boolean }[];
  filas: { clave: string; celdas: ReactNode[]; fuerte?: boolean }[];
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table
        role="table"
        aria-label={etiqueta}
        className="block w-full text-sm leading-6 @min-[36rem]:table"
      >
        <thead
          role="rowgroup"
          className="hidden bg-niebla-973 text-left text-slate-600 @min-[36rem]:table-header-group"
        >
          <tr role="row">
            {columnas.map((columna) => (
              <th
                key={columna.titulo}
                role="columnheader"
                scope="col"
                className={`px-4 py-2.5 font-semibold ${columna.derecha ? "text-right" : ""}`}
              >
                {columna.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          role="rowgroup"
          className="block divide-y divide-slate-100 @min-[36rem]:table-row-group"
        >
          {filas.map((fila) => (
            <tr
              key={fila.clave}
              role="row"
              className={`block py-2.5 @min-[36rem]:table-row ${
                fila.fuerte ? "bg-slate-50 font-semibold text-slate-900" : ""
              }`}
            >
              {fila.celdas.map((celda, indice) => {
                const columna = columnas[indice];
                const conTitulo = indice > 0 && !columna?.obvia;
                return (
                  <td
                    key={columna?.titulo ?? indice}
                    role="cell"
                    className={`px-4 py-0.5 align-top empty:hidden @min-[36rem]:table-cell @min-[36rem]:py-2.5 @min-[36rem]:empty:table-cell ${
                      columna?.derecha
                        ? "flex justify-between gap-4 whitespace-nowrap text-right tabular-nums"
                        : "block"
                    } ${indice === 0 && !fila.fuerte ? "font-medium text-slate-900" : ""}`}
                  >
                    {conTitulo && (
                      <span
                        aria-hidden
                        className={`font-normal text-slate-500 @min-[36rem]:hidden ${
                          columna?.derecha ? "" : "mr-1.5"
                        }`}
                      >
                        {columna?.titulo}:
                      </span>
                    )}
                    {celda}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
