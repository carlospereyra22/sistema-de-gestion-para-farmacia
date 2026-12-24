import type { ReactElement } from "react";

import type { EjemploDeBanner } from "./lib/ejemplos";

/**
 * Banner de ejemplo de un diseño (SISTEMA-194): dibujo y textos con los
 * colores de la empresa. Todo se mide con el tamaño del propio banner (cqw y
 * cqh): entra igual en un celular, en el centro de la página o de lado a lado,
 * con cualquiera de los altos del carrusel.
 */
const COLORES = {
  DEGRADE: {
    fondo:
      "bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white",
    bajada: "text-white/90",
    dibujo: "text-white",
    forma: "bg-white/10",
  },
  SUAVE: {
    fondo: "bg-gradient-to-br from-white via-teal-50 to-teal-100 text-teal-950",
    bajada: "text-teal-900/80",
    dibujo: "text-teal-700",
    forma: "bg-teal-600/10",
  },
  OFERTA: {
    fondo:
      "bg-gradient-to-br from-oferta-600 via-oferta-700 to-oferta-800 text-white",
    bajada: "text-white/90",
    dibujo: "text-white",
    forma: "bg-white/10",
  },
} as const;

export function BannerEjemplo({
  titulo,
  ejemplo,
}: {
  titulo: string;
  ejemplo: EjemploDeBanner;
}) {
  const c = COLORES[ejemplo.color];
  const Dibujo = DIBUJOS[ejemplo.dibujo];
  return (
    <span className="@container-[size] block size-full">
      <span
        className={`relative flex size-full items-center overflow-hidden ${c.fondo}`}
      >
        <span
          aria-hidden
          className={`absolute -right-[8cqw] -top-[30cqh] aspect-square h-[130cqh] rounded-full ${c.forma}`}
        />
        <span
          aria-hidden
          className={`absolute -bottom-[55cqh] right-[24cqw] aspect-square h-[95cqh] rounded-full ${c.forma}`}
        />
        <span className="relative z-10 flex w-[60%] flex-col gap-[3cqh] pl-[6cqw] pr-[2cqw]">
          <span className="titulo-diseno text-balance text-[min(5.4cqw,15cqh)] font-bold leading-[1.1] tracking-tight">
            {titulo}
          </span>
          <span
            className={`text-pretty text-[min(2.9cqw,8cqh)] font-medium leading-snug ${c.bajada}`}
          >
            {ejemplo.bajada}
          </span>
        </span>
        <svg
          viewBox="0 0 200 160"
          aria-hidden
          className={`absolute right-[4cqw] top-1/2 h-[min(82cqh,30cqw)] -translate-y-1/2 ${c.dibujo}`}
        >
          <Dibujo />
        </svg>
      </span>
    </span>
  );
}

/** Rellenos sobre `currentColor`: pleno, medio y suave, sin colores sueltos. */
const MEDIO = { fill: "currentColor", opacity: 0.55 } as const;
const SUAVE = { fill: "currentColor", opacity: 0.25 } as const;
const PLENO = { fill: "currentColor" } as const;
const LINEA = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const Piso = () => <ellipse cx="100" cy="150" rx="88" ry="6" {...SUAVE} />;

const DIBUJOS: Record<EjemploDeBanner["dibujo"], () => ReactElement> = {
  // Frasco con cruz, blíster y pomo.
  REMEDIOS: () => (
    <>
      <Piso />
      <rect x="66" y="24" width="44" height="18" rx="4" {...PLENO} />
      <path
        d="M72 42h32v8c10 4 16 12 16 24v62a12 12 0 0 1-12 12H68a12 12 0 0 1-12-12V74c0-12 6-20 16-24z"
        {...MEDIO}
      />
      <rect x="56" y="80" width="64" height="44" {...PLENO} />
      <path
        d="M83 88h10v9h9v10h-9v9H83v-9h-9V97h9z"
        className="mix-blend-soft-light"
        fill="black"
        opacity=".55"
      />
      <g transform="rotate(12 156 100)">
        <rect x="132" y="56" width="46" height="88" rx="7" {...SUAVE} />
        {[70, 90, 110, 130].map((y) => (
          <g key={y}>
            <circle cx="145" cy={y} r="7" {...PLENO} />
            <circle cx="165" cy={y} r="7" {...PLENO} />
          </g>
        ))}
      </g>
      <g transform="rotate(-10 28 112)">
        <path d="M14 78h28l-4 58H18z" {...MEDIO} />
        <rect x="17" y="136" width="22" height="13" rx="3" {...PLENO} />
        <rect x="12" y="72" width="32" height="8" rx="3" {...PLENO} />
      </g>
    </>
  ),
  // Mamadera, osito y paquete.
  BEBE: () => (
    <>
      <Piso />
      <rect x="122" y="70" width="62" height="78" rx="10" {...SUAVE} />
      <rect x="122" y="70" width="62" height="20" rx="10" {...MEDIO} />
      <path
        d="M153 128c-11-7-17-13-17-20a9 9 0 0 1 17-4 9 9 0 0 1 17 4c0 7-6 13-17 20z"
        {...PLENO}
      />
      <circle cx="74" cy="56" r="11" {...MEDIO} />
      <circle cx="114" cy="56" r="11" {...MEDIO} />
      <ellipse cx="94" cy="122" rx="32" ry="28" {...MEDIO} />
      <circle cx="94" cy="74" r="27" {...PLENO} />
      <ellipse cx="68" cy="142" rx="13" ry="9" {...PLENO} />
      <ellipse cx="120" cy="142" rx="13" ry="9" {...PLENO} />
      <g fill="black" opacity=".45" className="mix-blend-soft-light">
        <circle cx="84" cy="70" r="3.6" />
        <circle cx="104" cy="70" r="3.6" />
        <ellipse cx="94" cy="81" rx="6" ry="4.4" />
      </g>
      <path d="M22 44c0-9 5-14 11-14s11 5 11 14z" {...PLENO} />
      <rect x="16" y="44" width="34" height="11" rx="4" {...PLENO} />
      <path
        d="M18 58h30c5 6 6 12 6 20v60a10 10 0 0 1-10 10H22a10 10 0 0 1-10-10V78c0-8 1-14 6-20z"
        {...MEDIO}
      />
      <path
        d="M36 84h12M42 98h6M36 112h12M42 126h6"
        strokeWidth="4"
        {...LINEA}
      />
    </>
  ),
  // Perro sentado, comedero y huella.
  MASCOTA: () => (
    <>
      <Piso />
      <path d="M62 148c-6-44 8-66 38-66s44 22 38 66z" {...MEDIO} />
      <path d="M136 132c22 2 30-16 24-32" strokeWidth="9" {...LINEA} />
      <ellipse cx="82" cy="146" rx="15" ry="8" {...PLENO} />
      <ellipse cx="118" cy="146" rx="15" ry="8" {...PLENO} />
      <ellipse cx="100" cy="56" rx="34" ry="36" {...PLENO} />
      <path d="M78 26C58 18 48 38 52 62c3 13 15 13 18 1z" {...MEDIO} />
      <path d="M122 26c20-8 30 12 26 36-3 13-15 13-18 1z" {...MEDIO} />
      <g fill="black" opacity=".6">
        <circle cx="87" cy="50" r="4" />
        <circle cx="113" cy="50" r="4" />
        <ellipse cx="100" cy="66" rx="7" ry="5" />
      </g>
      <path
        d="M100 70v6M91 77q4.5 5 9 0 4.5 5 9 0"
        fill="none"
        stroke="black"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity=".6"
      />
      <path d="M14 122h38l7 26H7z" {...PLENO} />
      <ellipse cx="33" cy="122" rx="19" ry="6" {...MEDIO} />
      <g {...SUAVE}>
        <ellipse cx="172" cy="44" rx="12" ry="10" />
        <ellipse cx="157" cy="33" rx="4.5" ry="6.5" />
        <ellipse cx="167" cy="25" rx="4.5" ry="6.5" />
        <ellipse cx="178" cy="25" rx="4.5" ry="6.5" />
        <ellipse cx="188" cy="33" rx="4.5" ry="6.5" />
      </g>
    </>
  ),
  // Bolsa de compras con cajas.
  BOLSA: () => (
    <>
      <Piso />
      <rect x="126" y="84" width="54" height="64" rx="6" {...SUAVE} />
      <rect x="146" y="84" width="14" height="26" {...MEDIO} />
      <rect x="18" y="104" width="42" height="44" rx="6" {...SUAVE} />
      <rect x="33" y="104" width="12" height="18" {...MEDIO} />
      <path
        d="M54 58h84l9 80a10 10 0 0 1-10 10H55a10 10 0 0 1-10-10z"
        {...PLENO}
      />
      <path d="M76 72V50a20 20 0 0 1 40 0v22" strokeWidth="6" {...LINEA} />
      <path
        d="M78 104l13 13 25-27"
        fill="none"
        stroke="black"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity=".5"
        className="mix-blend-soft-light"
      />
    </>
  ),
  // Celular con la lista del pedido y el carrito.
  CELULAR: () => (
    <>
      <Piso />
      <rect x="52" y="8" width="82" height="140" rx="14" {...PLENO} />
      <rect
        x="59"
        y="20"
        width="68"
        height="114"
        rx="6"
        fill="white"
        opacity=".92"
      />
      {[30, 62, 94].map((y) => (
        <g key={y}>
          <rect x="65" y={y} width="20" height="22" rx="5" {...MEDIO} />
          <rect x="91" y={y + 3} width="30" height="5" rx="2.5" {...MEDIO} />
          <rect x="91" y={y + 13} width="19" height="5" rx="2.5" {...SUAVE} />
        </g>
      ))}
      <circle cx="148" cy="106" r="32" fill="white" opacity=".95" />
      <circle cx="148" cy="106" r="32" {...SUAVE} />
      <path d="M130 92h7l5 23h20l5-16h-27" strokeWidth="5" {...LINEA} />
      <circle cx="145" cy="124" r="4" {...PLENO} />
      <circle cx="160" cy="124" r="4" {...PLENO} />
      <path
        d="M22 60v18M13 69h18M32 112v12M26 118h12"
        strokeWidth="5"
        {...LINEA}
      />
    </>
  ),
  // Etiqueta con porcentaje.
  OFERTAS: () => (
    <>
      <Piso />
      <g transform="rotate(-14 100 80)">
        <path
          d="M42 40h76a12 12 0 0 1 9 4l36 32a7 7 0 0 1 0 10l-36 32a12 12 0 0 1-9 4H42a12 12 0 0 1-12-12V52a12 12 0 0 1 12-12z"
          {...PLENO}
        />
        <circle cx="144" cy="81" r="6" fill="black" opacity=".35" />
        <g
          fill="none"
          stroke="black"
          strokeWidth="8"
          strokeLinecap="round"
          opacity=".5"
          className="mix-blend-soft-light"
        >
          <path d="M60 104l44-46" />
          <circle cx="64" cy="63" r="8" />
          <circle cx="100" cy="99" r="8" />
        </g>
      </g>
      <path
        d="M176 26v20M166 36h20M22 120v14M15 127h14M30 22v10M25 27h10"
        strokeWidth="5"
        {...LINEA}
      />
    </>
  ),
  // Dosificador, crema y hoja.
  CUIDADO: () => (
    <>
      <Piso />
      <path d="M84 22h34a8 8 0 0 1 8 8h-20v16h-14V32h-8z" {...PLENO} />
      <rect x="82" y="46" width="34" height="12" rx="3" {...PLENO} />
      <rect x="66" y="60" width="66" height="88" rx="12" {...MEDIO} />
      <rect x="66" y="86" width="66" height="38" {...PLENO} />
      <path
        d="M99 94c9 8 9 16 0 23-9-7-9-15 0-23z"
        fill="black"
        opacity=".5"
        className="mix-blend-soft-light"
      />
      <rect x="140" y="112" width="48" height="36" rx="8" {...SUAVE} />
      <rect x="137" y="100" width="54" height="15" rx="5" {...PLENO} />
      <path d="M12 98c26-6 42 8 40 40-26 2-42-12-40-40z" {...MEDIO} />
      <path d="M18 104c14 8 24 20 32 40" strokeWidth="3.5" {...LINEA} />
    </>
  ),
};
