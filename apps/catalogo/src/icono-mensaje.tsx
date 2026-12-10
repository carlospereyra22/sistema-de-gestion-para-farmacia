/**
 * Globo de mensaje del chat (DRO-39), con la forma del ícono que eligió el
 * usuario (`assets/mensaje.png`: globo con colita y tres puntos), en blanco
 * y con los puntos del color principal de cada droguería (`teal-700`, ver
 * docs/COLORES.md). Va dentro del botón redondo del chat, que pone el fondo.
 */
export function IconoMensaje({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path
        className="fill-white"
        d="M10 6h44a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8H30L17.5 60.5Q14 63 14 59v-9h-4a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8Z"
      />
      <circle className="fill-teal-700" cx="19" cy="28" r="4.5" />
      <circle className="fill-teal-700" cx="32" cy="28" r="4.5" />
      <circle className="fill-teal-700" cx="45" cy="28" r="4.5" />
    </svg>
  );
}
