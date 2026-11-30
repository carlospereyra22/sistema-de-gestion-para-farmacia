/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API: en producción "/api/v1" (proxy de Netlify, mismo origen). */
  readonly VITE_API_URL?: string;
}

// Letra Inter de la gestión (SISTEMA-127): el paquete sólo trae CSS.
declare module "@fontsource-variable/inter";
