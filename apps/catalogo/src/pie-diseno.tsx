import { useState, type FormEvent, type ReactNode } from "react";
import {
  ChevronRight,
  Clock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
} from "lucide-react";
import type { DisenoPublicoCatalogo, PieDiseno } from "@gestion/contracts";

import { EnlaceDeDestino } from "./destino-diseno";
import { useAbrirDestino } from "./usar-destino";
import { EnlacesDeRedes } from "./iconos-redes";
import {
  imagenDeDiseno,
  sumarseANovedades,
  type PortadaCatalogo,
} from "./lib/api";
import { fondoDeMenu } from "./lib/diseno";
import { hayRedes } from "./lib/redes";
import { VentanaArrepentimiento } from "./ventana-arrepentimiento";

/**
 * Pie completo del catálogo (SISTEMA-189): novedades por mail y redes, columnas
 * de enlaces, contacto, logos (medios de pago, Data Fiscal, cámaras), el botón
 * de arrepentimiento y la línea legal. Cada parte se muestra si la farmacia la
 * cargó. Sin él, el catálogo tiene el pie simple de siempre.
 */
export function PieDelCatalogo({
  slug,
  portada,
  diseno,
  pie,
  ancho,
  marcada = false,
}: {
  slug: string;
  portada: PortadaCatalogo;
  diseno: DisenoPublicoCatalogo;
  pie: NonNullable<DisenoPublicoCatalogo["pie"]>;
  ancho: string;
  marcada?: boolean;
}) {
  const { abrir, ventana } = useAbrirDestino(slug, diseno.conCatalogo);
  const [arrepentido, setArrepentido] = useState(false);
  const pintura = fondoDeMenu(pie.color);
  const oscuro = pintura.oscuro;
  const linea = oscuro ? "border-white/30" : "border-slate-300";
  const conRedes = pie.redes && hayRedes(diseno.redes);
  const columnas = pie.columnas.filter((c) => c.enlaces.length);
  const logos = pie.logos.filter((g) => g.items.length);
  const { contacto } = pie;
  const conContacto = contacto.visible || pie.arrepentimiento;
  return (
    <footer
      data-etiqueta={marcada ? "Pie de página" : undefined}
      className={`relative mb-[calc(4rem+env(safe-area-inset-bottom))] md:mb-0 ${
        marcada ? "seccion-marcada" : ""
      }`}
    >
      {pie.novedades.visible || conRedes ? (
        <FranjaNovedades pie={pie} ancho={ancho}>
          {pie.novedades.visible ? (
            <Novedades slug={slug} texto={pie.novedades.texto} />
          ) : (
            <span />
          )}
          {conRedes ? (
            <EnlacesDeRedes
              redes={diseno.redes}
              size={32}
              className="gap-2 md:justify-end max-md:justify-center"
            />
          ) : null}
        </FranjaNovedades>
      ) : null}

      <div
        style={pintura.estilo}
        className={`${pintura.clase} ${oscuro ? "text-white" : "text-slate-800"}`}
      >
        <div
          className={`mx-auto ${ancho} grid grid-cols-1 gap-x-8 gap-y-8 px-4 py-8 text-sm min-[26rem]:grid-cols-2 md:grid-cols-3 md:py-10 lg:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]`}
        >
          {columnas.map((columna, i) => (
            <Columna key={i} titulo={columna.titulo} linea={linea}>
              <ul className="flex flex-col gap-1">
                {columna.enlaces.map((enlace, n) => (
                  <li key={n}>
                    <EnlaceDeDestino
                      destino={enlace.destino}
                      onAbrir={abrir}
                      className={`flex items-start gap-1.5 py-1 text-left leading-snug ${
                        enlace.destino
                          ? "underline-offset-4 hover:underline"
                          : ""
                      }`}
                    >
                      <ChevronRight
                        size={14}
                        aria-hidden
                        className="mt-0.5 shrink-0 opacity-70"
                      />
                      {enlace.texto}
                    </EnlaceDeDestino>
                  </li>
                ))}
              </ul>
            </Columna>
          ))}
          {conContacto ? (
            <Columna titulo={contacto.titulo || "Contacto"} linea={linea}>
              {contacto.visible ? (
                <div className="flex flex-col gap-2.5">
                  <p className="font-bold">
                    {contacto.nombre || portada.organizationName}
                  </p>
                  <Dato icono={<MapPin size={15} aria-hidden />}>
                    {portada.address}
                  </Dato>
                  <Dato
                    icono={<Phone size={15} aria-hidden />}
                    href={`tel:${portada.phone.replace(/[^\d+]/g, "")}`}
                  >
                    {portada.phone}
                  </Dato>
                  <Dato
                    icono={<Mail size={15} aria-hidden />}
                    href={`mailto:${contacto.mail}`}
                  >
                    {contacto.mail}
                  </Dato>
                  <Dato icono={<Clock size={15} aria-hidden />}>
                    {contacto.horario}
                  </Dato>
                </div>
              ) : null}
              {pie.arrepentimiento ? (
                <button
                  type="button"
                  onClick={() => setArrepentido(true)}
                  className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-oferta-600 px-4 py-2 text-left text-sm md:max-lg:px-3 md:max-lg:text-xs font-semibold text-white hover:bg-oferta-700"
                >
                  <RotateCcw size={16} aria-hidden className="shrink-0" />
                  Botón de arrepentimiento
                </button>
              ) : null}
            </Columna>
          ) : null}
          {logos.map((grupo, i) => (
            <Columna key={i} titulo={grupo.titulo} linea={linea}>
              <ul className="flex flex-wrap items-center gap-3">
                {grupo.items.map((logo, n) => (
                  <li key={n}>
                    <EnlaceDeDestino
                      destino={logo.destino}
                      onAbrir={abrir}
                      className="block"
                    >
                      <img
                        src={imagenDeDiseno(slug, logo.imagen)}
                        alt={logo.nombre}
                        loading="lazy"
                        className="max-h-20 max-w-24 object-contain"
                      />
                    </EnlaceDeDestino>
                  </li>
                ))}
              </ul>
            </Columna>
          ))}
        </div>
        <p
          className={`mx-auto ${ancho} px-4 pb-6 text-center text-[13px] leading-relaxed opacity-90`}
        >
          {pie.legal ||
            `© ${new Date().getFullYear()} ${portada.organizationName}. Todos los derechos reservados.`}
        </p>
      </div>
      {ventana}
      {arrepentido ? (
        <VentanaArrepentimiento
          slug={slug}
          usuario={portada.user}
          onCerrar={() => setArrepentido(false)}
        />
      ) : null}
    </footer>
  );
}

function FranjaNovedades({
  pie,
  ancho,
  children,
}: {
  pie: Pick<PieDiseno, "novedades">;
  ancho: string;
  children: ReactNode;
}) {
  const pintura = fondoDeMenu(pie.novedades.color);
  return (
    <div
      style={pintura.estilo}
      className={`${pintura.clase} ${pintura.oscuro ? "text-white" : "text-slate-800"}`}
    >
      <div
        className={`mx-auto flex ${ancho} flex-col gap-5 px-4 py-6 md:flex-row md:items-center md:justify-between`}
      >
        {children}
      </div>
    </div>
  );
}

function Columna({
  titulo,
  linea,
  children,
}: {
  titulo: string;
  linea: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      {titulo ? (
        <h2
          className={`titulo-diseno mb-3 border-b pb-2 text-[15px] font-bold ${linea}`}
        >
          {titulo}
        </h2>
      ) : null}
      {children}
    </div>
  );
}

function Dato({
  icono,
  href,
  children,
}: {
  icono: ReactNode;
  href?: string;
  children: string;
}) {
  if (!children) return null;
  const adentro = (
    <>
      <span className="mt-0.5 shrink-0 opacity-80">{icono}</span>
      <span className="min-w-0 break-words">{children}</span>
    </>
  );
  return href ? (
    <a
      href={href}
      className="flex items-start gap-2 underline-offset-4 hover:underline"
    >
      {adentro}
    </a>
  ) : (
    <p className="flex items-start gap-2">{adentro}</p>
  );
}

/** Dejar el mail para recibir novedades. */
function Novedades({ slug, texto }: { slug: string; texto: string }) {
  const [mail, setMail] = useState("");
  const [estado, setEstado] = useState<"" | "enviando" | "listo">("");
  const [falla, setFalla] = useState("");
  const enviar = (event: FormEvent) => {
    event.preventDefault();
    if (estado === "enviando") return;
    setEstado("enviando");
    setFalla("");
    void sumarseANovedades(slug, mail.trim())
      .then(() => {
        setEstado("listo");
        setMail("");
      })
      .catch((cause: unknown) => {
        setEstado("");
        setFalla(cause instanceof Error ? cause.message : String(cause));
      });
  };
  return (
    <form onSubmit={enviar} className="flex w-full max-w-md flex-col gap-2.5">
      <label htmlFor="mail-novedades" className="text-[15px] leading-snug">
        {texto || "Dejanos tu mail y enterate de nuestras novedades"}
      </label>
      {estado === "listo" ? (
        <p role="status" className="font-semibold">
          ¡Listo! Te vamos a escribir cuando haya novedades.
        </p>
      ) : (
        <span className="flex h-12 items-center overflow-hidden rounded-lg bg-white text-slate-900">
          <input
            id="mail-novedades"
            type="email"
            required
            maxLength={160}
            autoComplete="email"
            value={mail}
            onChange={(event) => setMail(event.target.value)}
            placeholder="Tu mail"
            className="h-full min-w-0 flex-1 bg-transparent px-4 text-sm outline-none placeholder:text-slate-400"
          />
          <button
            type="submit"
            aria-label="Suscribirme"
            disabled={estado === "enviando"}
            className="flex h-full w-14 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-50"
          >
            <Mail size={18} aria-hidden />
          </button>
        </span>
      )}
      {falla ? (
        <p role="alert" className="text-sm font-semibold">
          {falla}
        </p>
      ) : null}
    </form>
  );
}
