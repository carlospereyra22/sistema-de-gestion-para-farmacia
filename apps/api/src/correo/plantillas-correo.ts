/**
 * Correos del catálogo online (SISTEMA-172): confirmar el registro, avisar que
 * el correo ya tiene usuario y recuperar la contraseña. Cada uno en texto y en
 * HTML simple (sin imágenes ni estilos externos, que los correos bloquean).
 */
export type Correo = { asunto: string; texto: string; html: string };

export function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Arma el HTML con un título, párrafos, un botón y el link a la vista. */
function html(
  farmacia: string,
  titulo: string,
  parrafos: string[],
  boton: { texto: string; link: string } | null,
  pie: string,
): string {
  const f = escaparHtml(farmacia);
  const cuerpo = parrafos
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#334155">${escaparHtml(p)}</p>`,
    )
    .join("");
  const accion = boton
    ? `<p style="margin:24px 0;text-align:center"><a href="${escaparHtml(boton.link)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:10px">${escaparHtml(boton.texto)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#64748b">Si el botón no funciona, copiá este link en el navegador:<br><a href="${escaparHtml(boton.link)}" style="color:#0f766e;word-break:break-all">${escaparHtml(boton.link)}</a></p>`
    : "";
  return `<!doctype html>
<html lang="es"><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;border:1px solid #e2e8f0">
<p style="margin:0 0 8px;font-size:13px;color:#64748b">${f}</p>
<h1 style="margin:0 0 20px;font-size:22px;color:#0f172a">${escaparHtml(titulo)}</h1>
${cuerpo}${accion}
<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#94a3b8">${escaparHtml(pie)}</p>
</div></body></html>`;
}

function texto(
  titulo: string,
  parrafos: string[],
  link: string | null,
  pie: string,
): string {
  return [titulo, "", ...parrafos, ...(link ? ["", link] : []), "", pie].join(
    "\n",
  );
}

const PIE_NO_FUISTE =
  "Si no fuiste vos, ignorá este correo: nadie puede entrar sin abrir el link.";

/** Link para confirmar el correo y terminar de crear el usuario. */
export function correoConfirmarRegistro(datos: {
  farmacia: string;
  nombre: string;
  link: string;
}): Correo {
  const titulo = "Confirmá tu correo";
  const parrafos = [
    `Hola, ${datos.nombre}. Te registraste en el catálogo de ${datos.farmacia}.`,
    "Para terminar, abrí el link. Vale por 24 horas.",
  ];
  return {
    asunto: `Confirmá tu correo para ${datos.farmacia}`,
    texto: texto(titulo, parrafos, datos.link, PIE_NO_FUISTE),
    html: html(
      datos.farmacia,
      titulo,
      parrafos,
      { texto: "Confirmar mi correo", link: datos.link },
      PIE_NO_FUISTE,
    ),
  };
}

/**
 * Alguien se quiso registrar con un correo que ya tiene usuario: se le avisa
 * al dueño en vez de decirlo en pantalla (así no se averigua quién es cliente).
 */
export function correoYaTenesCuenta(datos: {
  farmacia: string;
  nombre: string;
  linkIngresar: string;
  linkRecuperar: string | null;
}): Correo {
  const titulo = "Ya tenés usuario";
  const parrafos = [
    `Hola, ${datos.nombre}. Pediste crear un usuario en el catálogo de ${datos.farmacia}, pero este correo ya tiene uno.`,
    datos.linkRecuperar
      ? `Ingresá con tu contraseña o con Google. Si no te la acordás, armá una nueva acá: ${datos.linkRecuperar}`
      : "Ingresá con tu contraseña o con Google.",
  ];
  const pie = "Si no fuiste vos, ignorá este correo: tu usuario no cambió.";
  return {
    asunto: `Ya tenés usuario en ${datos.farmacia}`,
    texto: texto(titulo, parrafos, datos.linkIngresar, pie),
    html: html(
      datos.farmacia,
      titulo,
      parrafos,
      { texto: "Ingresar", link: datos.linkIngresar },
      pie,
    ),
  };
}

/** Link para elegir una contraseña nueva. */
export function correoRecuperarContrasena(datos: {
  farmacia: string;
  nombre: string;
  link: string;
}): Correo {
  const titulo = "Elegí una contraseña nueva";
  const parrafos = [
    `Hola, ${datos.nombre}. Pediste una contraseña nueva para el catálogo de ${datos.farmacia}.`,
    "Abrí el link y elegila. Vale por 1 hora y una sola vez; al usarlo se cierran tus sesiones abiertas.",
  ];
  const pie =
    "Si no fuiste vos, ignorá este correo: tu contraseña no cambia hasta que abras el link.";
  return {
    asunto: `Tu contraseña de ${datos.farmacia}`,
    texto: texto(titulo, parrafos, datos.link, pie),
    html: html(
      datos.farmacia,
      titulo,
      parrafos,
      { texto: "Elegir contraseña", link: datos.link },
      pie,
    ),
  };
}
