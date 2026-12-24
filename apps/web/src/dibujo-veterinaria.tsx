/**
 * Perro, gato y huella para el Inicio de una veterinaria (SISTEMA-202). Va
 * dentro del dibujo de `dashboard-welcome.tsx`: usa su degradé y los colores de
 * la marca.
 */
export function DibujoVeterinaria() {
  const oscuro = { fill: "var(--color-teal-900)" };
  return (
    <>
      {/* Perro */}
      <g transform="translate(178 72)">
        <ellipse
          cx="5"
          cy="8"
          rx="33"
          ry="35"
          style={{ fill: "var(--color-teal-700)" }}
          opacity=".2"
        />
        <ellipse rx="31" ry="33" fill="url(#home-cross)" />
        <g style={{ fill: "var(--color-teal-700)" }}>
          <path d="M-20-26C-38-32-46-14-42 6c2 11 13 11 16 1Z" />
          <path d="M20-26C38-32 46-14 42 6c-2 11-13 11-16 1Z" />
        </g>
        <ellipse cy="14" rx="16" ry="13" fill="white" />
        <g style={oscuro}>
          <circle cx="-12" cy="-7" r="3.2" />
          <circle cx="12" cy="-7" r="3.2" />
          <ellipse cy="8" rx="5.2" ry="3.7" />
        </g>
        <path
          d="M0 11v5M-7 16q3.5 4.5 7 0q3.5 4.5 7 0"
          fill="none"
          style={{ stroke: "var(--color-teal-900)" }}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </g>
      {/* Gato */}
      <g transform="translate(243 88)">
        <path
          d="M-21-8-19-31-6-22ZM21-8 19-31 6-22Z"
          style={{ fill: "var(--color-teal-500)" }}
        />
        <ellipse rx="23" ry="21" fill="url(#home-cross)" />
        <ellipse cy="8" rx="10" ry="7" fill="white" />
        <g style={oscuro}>
          <ellipse cx="-9" cy="-3" rx="2.3" ry="3.3" />
          <ellipse cx="9" cy="-3" rx="2.3" ry="3.3" />
          <path d="M-2.8 4h5.6L0 7.2Z" />
        </g>
        <path
          d="M-14 7-28 4M-14 10-27 13M14 7 28 4M14 10 27 13"
          style={{ stroke: "var(--color-teal-200)" }}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
      {/* Huella */}
      <g
        transform="translate(112 104) rotate(-18)"
        style={{ fill: "var(--color-teal-500)" }}
      >
        <ellipse cy="5" rx="7.5" ry="6" />
        <ellipse cx="-9" cy="-2" rx="2.9" ry="4" />
        <ellipse cx="-3.2" cy="-7" rx="2.9" ry="4.2" />
        <ellipse cx="3.2" cy="-7" rx="2.9" ry="4.2" />
        <ellipse cx="9" cy="-2" rx="2.9" ry="4" />
      </g>
    </>
  );
}
