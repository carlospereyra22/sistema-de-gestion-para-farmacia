/**
 * Mamadera y osito para el Inicio de una pañalera (SISTEMA-192). Va dentro del
 * dibujo de `dashboard-welcome.tsx`: usa su degradé y los colores de la marca.
 */
export function DibujoPanalera() {
  return (
    <>
      {/* Mamadera */}
      <rect
        x="150"
        y="42"
        width="50"
        height="72"
        rx="14"
        style={{ fill: "var(--color-teal-700)" }}
        opacity=".2"
        transform="translate(5 3)"
      />
      <path
        d="M161 32c0-8 8-8 8-17a6 6 0 0 1 12 0c0 9 8 9 8 17Z"
        style={{ fill: "var(--color-teal-200)" }}
      />
      <rect
        x="150"
        y="44"
        width="50"
        height="70"
        rx="14"
        fill="white"
        style={{ stroke: "var(--color-teal-200)" }}
      />
      <path
        d="M151 66q12-6 24 0t24 0v34a13 13 0 0 1-13 13h-22a13 13 0 0 1-13-13Z"
        fill="url(#home-cross)"
      />
      <path
        d="M186 58h7M182 69h11M186 80h7M182 91h11"
        stroke="white"
        strokeOpacity=".85"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <rect
        x="147"
        y="31"
        width="56"
        height="15"
        rx="5"
        style={{ fill: "var(--color-teal-700)" }}
      />
      <path
        d="M157 35v7M166 35v7M175 35v7M184 35v7M193 35v7"
        stroke="white"
        strokeOpacity=".35"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Osito */}
      <g transform="translate(237 87)">
        <g style={{ fill: "var(--color-teal-500)" }}>
          <circle cx="-17" cy="-18" r="9" />
          <circle cx="17" cy="-18" r="9" />
        </g>
        <g style={{ fill: "var(--color-teal-100)" }}>
          <circle cx="-17" cy="-18" r="4.5" />
          <circle cx="17" cy="-18" r="4.5" />
        </g>
        <circle r="25" fill="url(#home-cross)" />
        <ellipse cy="9" rx="12" ry="9.5" fill="white" />
        <g style={{ fill: "var(--color-teal-900)" }}>
          <circle cx="-9" cy="-5" r="2.6" />
          <circle cx="9" cy="-5" r="2.6" />
          <ellipse cy="5" rx="3.8" ry="2.7" />
        </g>
        <path
          d="M0 7.5v3.5M-4.5 11q4.5 4 9 0"
          fill="none"
          style={{ stroke: "var(--color-teal-900)" }}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </>
  );
}
