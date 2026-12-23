/** Donde ingresan los clientes: el dominio propio, no el de Netlify. */
const SISTEMA_EN_PRODUCCION = "https://farmatec.cosmostec.com.ar";

/**
 * A donde lleva "Ingresar". Compilada, siempre al sistema de produccion sin
 * depender de una variable: se publico una vez con la direccion vieja de Netlify
 * (SISTEMA-194). `VITE_APP_URL` queda para probar contra otro ambiente.
 */
export const direccionDelSistema = (desarrollo: boolean, elegida?: string) =>
  elegida || (desarrollo ? "http://localhost:5173" : SISTEMA_EN_PRODUCCION);

/**
 * Datos del sitio. Los de contacto son DE EJEMPLO: reemplazarlos antes de publicar.
 * El nombre comercial es provisorio.
 */
export const site = {
  name: "Farmatec",
  tagline: "Sistema de gestión para farmacias",
  /** Direccion del sistema (login). */
  appUrl: direccionDelSistema(
    import.meta.env.DEV,
    import.meta.env.VITE_APP_URL,
  ),
  contact: {
    /** Formato internacional sin "+" ni espacios (ej. 5493511234567). EJEMPLO. */
    whatsapp: "5490000000000",
    email: "contacto@ejemplo.com",
    instagram: "https://www.instagram.com/",
  },
  demoMessage: "Hola, quiero conocer Farmatec para mi farmacia.",
} as const;

export const whatsappUrl = (message: string = site.demoMessage) =>
  `https://wa.me/${site.contact.whatsapp}?text=${encodeURIComponent(message)}`;
