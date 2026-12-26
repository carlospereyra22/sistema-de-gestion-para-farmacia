/**
 * Anteojos, tabla de letras y lente para el Inicio de una óptica (SISTEMA-206).
 * Va dentro del dibujo de `dashboard-welcome.tsx`: usa su degradé y los colores
 * de la marca.
 */
export function DibujoOptica() {
  const oscuro = {
    fill: "none",
    stroke: "var(--color-teal-900)",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <>
      {/* Tabla para medir la vista */}
      <g transform="translate(222 22)">
        <rect
          x="4"
          y="4"
          width="54"
          height="78"
          rx="7"
          style={{ fill: "var(--color-teal-700)" }}
          opacity=".2"
        />
        <rect
          width="54"
          height="78"
          rx="7"
          fill="white"
          style={{ stroke: "var(--color-teal-200)" }}
        />
        <path
          d="M21 10h12M21 10v18M21 19h9M21 28h12"
          strokeWidth="4"
          {...oscuro}
        />
        <path
          d="M13 38v10M13 38h6M13 43h5M27 38v10M24 38h6M36 48V38h4.5a2.7 2.7 0 0 1 0 5.4H36"
          strokeWidth="2.4"
          {...oscuro}
        />
        <path
          d="M11 57h7M23 57h7M35 57h8M10 65h5M19 65h5M28 65h5M37 65h7"
          strokeWidth="2.4"
          strokeLinecap="round"
          style={{ stroke: "var(--color-teal-500)" }}
        />
      </g>
      {/* Anteojos */}
      <g transform="translate(103 62)">
        <ellipse
          cx="56"
          cy="49"
          rx="58"
          ry="5"
          style={{ fill: "var(--color-teal-700)" }}
          opacity=".2"
        />
        <path
          d="M4 12 14-6M108 12 98-6"
          strokeWidth="5"
          strokeLinecap="round"
          style={{ stroke: "var(--color-teal-700)" }}
        />
        <rect width="49" height="40" rx="17" fill="url(#home-cross)" />
        <rect x="63" width="49" height="40" rx="17" fill="url(#home-cross)" />
        <rect x="6" y="6" width="37" height="28" rx="12" fill="white" />
        <rect x="69" y="6" width="37" height="28" rx="12" fill="white" />
        <path
          d="M47 14c4-6 14-6 18 0"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          style={{ stroke: "var(--color-teal-700)" }}
        />
        <path
          d="M15 26 27 12M23 28l9-11M78 26 90 12M86 28l9-11"
          strokeWidth="2.6"
          strokeLinecap="round"
          style={{ stroke: "var(--color-teal-300)" }}
        />
      </g>
    </>
  );
}
