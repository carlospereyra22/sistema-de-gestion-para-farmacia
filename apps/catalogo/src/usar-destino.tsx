import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import type { DestinoPublicoDiseno } from "@gestion/contracts";

import { accionDeDestino, bajarAlCatalogo, rutaConFiltros } from "./lib/diseno";
import { VentanaTexto } from "./ventana-texto";

/**
 * Abrir un destino del diseño propio desde lo que está en todas las páginas
 * (la barra de arriba, el menú, el pie y la ventana de entrada). El inicio
 * tiene el suyo (`pagina-disenada.tsx`), que además abre la ficha ahí mismo.
 */
export function useAbrirDestino(slug: string, conCatalogo: boolean) {
  const navigate = useNavigate();
  const [texto, setTexto] = useState<{ titulo: string; texto: string }>();
  const cerrar = useCallback(() => setTexto(undefined), []);
  const abrir = useCallback(
    (destino: DestinoPublicoDiseno) => {
      const accion = accionDeDestino(slug, destino, conCatalogo);
      if (!accion) return;
      switch (accion.tipo) {
        case "IR":
          navigate(accion.ruta);
          return;
        case "FILTRAR":
          navigate(rutaConFiltros(slug, accion.filtros, conCatalogo));
          if (conCatalogo) bajarAlCatalogo();
          return;
        case "PRODUCTO":
          // La ficha la abre el catálogo (?ver=<id>), como desde el chat.
          navigate(
            `/${slug}${conCatalogo ? "" : "/buscar"}?ver=${encodeURIComponent(accion.id)}`,
          );
          return;
        case "TEXTO":
          setTexto({ titulo: accion.titulo, texto: accion.texto });
          return;
        case "ENLACE":
          window.open(accion.url, "_blank", "noopener,noreferrer");
      }
    },
    [conCatalogo, navigate, slug],
  );
  // Al <body>: el encabezado tiene desenfoque de fondo y una ventana "fixed"
  // adentro quedaba encerrada en él.
  const ventana = texto
    ? createPortal(
        <VentanaTexto
          titulo={texto.titulo}
          texto={texto.texto}
          onCerrar={cerrar}
        />,
        document.body,
      )
    : null;
  return { abrir, ventana };
}
