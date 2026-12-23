import { FAMILIA_DOCUMENTOS, fuenteDocumentos } from "./fuente-documentos";

/**
 * La guía de Tesorería o de Contabilidad en hojas A4 (SISTEMA-191): el mismo
 * HTML de la pantalla, con sus estilos, en el marco de `A4PreviewDialog`. Sale
 * siempre en claro (el marco no lleva la clase `dark`) y con los colores de la
 * empresa, que vienen en los estilos de la página.
 */

/** Los estilos de la página, para que la hoja se vea igual que la pantalla. */
export function estilosDeLaPagina(documento: Document): string {
  return [
    ...documento.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(
      'link[rel="stylesheet"], style',
    ),
  ]
    .map((nodo) =>
      nodo instanceof HTMLLinkElement
        ? `<link rel="stylesheet" href="${nodo.href}">`
        : `<style>${nodo.textContent ?? ""}</style>`,
    )
    .join("");
}

const escapar = (texto: string) =>
  texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Sin botones ni índice, y con las preguntas abiertas: en papel no se pueden
 * desplegar. Como los demás A4, la página no lleva margen (así el navegador no
 * agrega su fecha y dirección) y el margen va adentro de la hoja.
 *
 * La hoja es un contenedor (`container-type`) con letra de 10 pt: así entran las
 * tablas y las dos columnas de la pantalla grande. Sin eso, en papel saldría la
 * versión del celular. Lo marcado con `data-junto` (títulos y «En breve») no queda
 * solo al pie de una hoja.
 */
export function guiaA4Html({
  titulo,
  cuerpo,
  estilos,
}: {
  titulo: string;
  /** El HTML de la guía tal como está en pantalla. */
  cuerpo: string;
  estilos: string;
}): string {
  const abierto = cuerpo.replace(
    /<details(?![^>]*\sopen)/g,
    '<details open=""',
  );
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapar(titulo)}</title>${estilos}<style>
${fuenteDocumentos()}
@page{size:A4;margin:0}
html{scrollbar-gutter:auto;font-size:10pt}
html,body{margin:0;min-height:0!important;background:white!important;font-family:${FAMILIA_DOCUMENTOS}}
*{print-color-adjust:exact;-webkit-print-color-adjust:exact}
.hoja{width:210mm;box-sizing:border-box;padding:12mm;box-decoration-break:clone;-webkit-box-decoration-break:clone;container-type:inline-size}
button,[data-solo-pantalla]{display:none!important}
section[data-seccion]{border:0!important;box-shadow:none!important;padding:0 0 7mm!important;margin:0!important}
h3,[data-junto]{break-inside:avoid;break-after:avoid}
figure,tr,li,details,[data-entero]{break-inside:avoid}
summary{list-style:none}
summary svg{display:none}
</style></head><body><main class="hoja">${abierto}</main></body></html>`;
}
