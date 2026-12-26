import type { CSSProperties, ReactElement } from "react";

import type { NombreDeDibujo } from "./lib/dibujo-de-tema";

// Ilustraciones de los diseños del catálogo (SISTEMA-194 y 204): van donde
// todavía no hay una foto del negocio. Son del color que las rodea, así sirven
// sobre cualquier tarjeta y con la paleta de cada empresa (`colorDelDibujo`).

/** Rellenos sobre `currentColor`: pleno, medio y suave, sin colores sueltos. */
const MEDIO = { fill: "currentColor", opacity: 0.55 } as const;
const SUAVE = { fill: "currentColor", opacity: 0.25 } as const;
const PLENO = { fill: "currentColor" } as const;
/** Detalles sobre el pleno: blancos con `dibujo-en-color`; si no, se distinguen
 * con el dibujo en blanco o en oscuro. */
const DETALLE = "var(--detalle-del-dibujo, darkgray)";
const LINEA = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const Piso = () => <ellipse cx="100" cy="150" rx="88" ry="6" {...SUAVE} />;

const DIBUJOS: Record<NombreDeDibujo, () => ReactElement> = {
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
      <path d="M83 88h10v9h9v10h-9v9H83v-9h-9V97h9z" fill={DETALLE} />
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
      <g fill={DETALLE}>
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
  // Anteojos de receta con brillo en los cristales y su estuche.
  ANTEOJOS: () => (
    <>
      <Piso />
      <path
        d="M26 128h148a8 8 0 0 1 8 8c0 7-6 12-14 12H32c-8 0-14-5-14-12a8 8 0 0 1 8-8z"
        {...MEDIO}
      />
      <path d="M22 74 34 44M178 74l-12-30" strokeWidth="8" {...LINEA} />
      <rect x="16" y="58" width="74" height="56" rx="24" {...PLENO} />
      <rect x="110" y="58" width="74" height="56" rx="24" {...PLENO} />
      <path d="M88 78c6-8 18-8 24 0" strokeWidth="8" {...LINEA} />
      <g fill={DETALLE}>
        <rect x="25" y="67" width="56" height="38" rx="17" />
        <rect x="119" y="67" width="56" height="38" rx="17" />
      </g>
      <path
        d="M38 94l16-18M50 98l12-14M132 94l16-18M144 98l12-14"
        strokeWidth="4"
        {...LINEA}
      />
    </>
  ),
  // Anteojos oscuros debajo del sol.
  ANTEOJOS_DE_SOL: () => (
    <>
      <Piso />
      <circle cx="150" cy="42" r="17" {...MEDIO} />
      <path
        d="M150 12v6M150 66v6M120 42h6M174 42h6M129 21l4 4M167 59l4 4M171 21l-4 4M133 59l-4 4"
        strokeWidth="5"
        {...LINEA}
      />
      <path d="M14 82h172" strokeWidth="9" {...LINEA} />
      <path d="M18 84h68v20c0 20-14 32-32 32s-36-12-36-32z" {...PLENO} />
      <path d="M114 84h68v20c0 20-18 32-36 32s-32-12-32-32z" {...PLENO} />
      <path
        d="M32 98l14-8M34 112l24-14M130 98l14-8M132 112l24-14"
        stroke={DETALLE}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  // Estuche de lentes de contacto y frasco de solución.
  CONTACTO: () => (
    <>
      <Piso />
      <path
        d="M136 52h32c8 6 12 12 12 22v62a12 12 0 0 1-12 12h-32a12 12 0 0 1-12-12V74c0-10 4-16 12-22z"
        {...MEDIO}
      />
      <path d="M144 26h16l4 24h-24z" {...PLENO} />
      <rect x="124" y="84" width="56" height="38" {...PLENO} />
      <path
        d="M152 91c7 8 10 12 10 17a10 10 0 0 1-20 0c0-5 3-9 10-17z"
        fill={DETALLE}
      />
      <rect x="52" y="108" width="24" height="16" {...MEDIO} />
      <circle cx="38" cy="116" r="30" {...PLENO} />
      <circle cx="90" cy="116" r="30" {...PLENO} />
      <circle cx="38" cy="116" r="19" fill={DETALLE} />
      <circle cx="90" cy="116" r="19" fill={DETALLE} />
      <path
        d="M28 116a10 10 0 0 1 10-10M80 116a10 10 0 0 1 10-10"
        strokeWidth="4"
        {...LINEA}
      />
      <path d="M42 58c8 10 36 10 44 0" strokeWidth="6" {...LINEA} />
    </>
  ),
  // Estuche abierto con los anteojos adentro y el paño.
  ESTUCHE: () => (
    <>
      <Piso />
      <path d="M34 92c0-32 24-50 66-50s66 18 66 50z" {...MEDIO} />
      <path
        d="M24 92h152v26c0 18-12 30-30 30H54c-18 0-30-12-30-30z"
        {...PLENO}
      />
      <g transform="translate(58 66)">
        <circle cx="18" cy="16" r="15" {...PLENO} />
        <circle cx="66" cy="16" r="15" {...PLENO} />
        <path d="M32 14c4-5 16-5 20 0" strokeWidth="5" {...LINEA} />
        <circle cx="18" cy="16" r="9" fill={DETALLE} />
        <circle cx="66" cy="16" r="9" fill={DETALLE} />
      </g>
      <rect x="24" y="92" width="152" height="10" {...PLENO} />
      <rect x="88" y="98" width="24" height="12" rx="4" fill={DETALLE} />
      <path d="M150 120l34 6-8 24-32-4z" fill={DETALLE} opacity="0.85" />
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
      <g fill={DETALLE}>
        <circle cx="87" cy="50" r="4" />
        <circle cx="113" cy="50" r="4" />
        <ellipse cx="100" cy="66" rx="7" ry="5" />
      </g>
      <path
        d="M100 70v6M91 77q4.5 5 9 0 4.5 5 9 0"
        fill="none"
        stroke={DETALLE}
        strokeWidth="2.5"
        strokeLinecap="round"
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
        stroke={DETALLE}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  // Celular con la lista del pedido y el carrito.
  CELULAR: () => (
    <>
      <Piso />
      <rect x="52" y="8" width="82" height="140" rx="14" {...PLENO} />
      <rect x="59" y="20" width="68" height="114" rx="6" fill={DETALLE} />
      {[30, 62, 94].map((y) => (
        <g key={y}>
          <rect x="65" y={y} width="20" height="22" rx="5" {...MEDIO} />
          <rect x="91" y={y + 3} width="30" height="5" rx="2.5" {...MEDIO} />
          <rect x="91" y={y + 13} width="19" height="5" rx="2.5" {...SUAVE} />
        </g>
      ))}
      <circle cx="148" cy="106" r="32" fill={DETALLE} />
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
        <circle cx="144" cy="81" r="6" fill={DETALLE} />
        <g fill="none" stroke={DETALLE} strokeWidth="8" strokeLinecap="round">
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
      <path d="M99 94c9 8 9 16 0 23-9-7-9-15 0-23z" fill={DETALLE} />
      <rect x="140" y="112" width="48" height="36" rx="8" {...SUAVE} />
      <rect x="137" y="100" width="54" height="15" rx="5" {...PLENO} />
      <path d="M12 98c26-6 42 8 40 40-26 2-42-12-40-40z" {...MEDIO} />
      <path d="M18 104c14 8 24 20 32 40" strokeWidth="3.5" {...LINEA} />
    </>
  ),
  // Pote de crema abierto, pomo y gotas.
  CREMA: () => (
    <>
      <Piso />
      <path d="M28 94c0-18 22-14 28-32 10 16 38 10 38 32z" {...MEDIO} />
      <rect x="14" y="92" width="96" height="16" rx="6" {...PLENO} />
      <path
        d="M20 108h84v26a14 14 0 0 1-14 14H34a14 14 0 0 1-14-14z"
        {...PLENO}
      />
      <rect x="38" y="120" width="48" height="8" rx="4" fill={DETALLE} />
      <path d="M124 22h54l-6 98h-42z" {...MEDIO} />
      <path d="M126 54h50l-2 34h-46z" {...PLENO} />
      <circle cx="151" cy="71" r="9" fill={DETALLE} />
      <rect x="131" y="122" width="40" height="26" rx="6" {...PLENO} />
      <path
        d="M84 18c10 12 14 18 14 25a14 14 0 0 1-28 0c0-7 4-13 14-25z"
        {...PLENO}
      />
      <path d="M40 30c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17z" {...MEDIO} />
    </>
  ),
  // Pañal con cintas y paquete.
  PANAL: () => (
    <>
      <Piso />
      <rect x="118" y="40" width="66" height="106" rx="10" {...SUAVE} />
      <rect x="118" y="58" width="66" height="34" {...MEDIO} />
      <path
        d="M18 62h100l-6 34c-20 4-28 20-30 48H54c-2-28-10-44-30-48z"
        {...PLENO}
      />
      <path d="M10 64h22v18H14zM104 64h22l-4 18h-18z" {...MEDIO} />
      <path
        d="M44 84q24 14 48 0"
        strokeWidth="4"
        {...LINEA}
        className="opacity-40"
      />
    </>
  ),
  // Mamadera, chupete y pote.
  MAMADERA: () => (
    <>
      <Piso />
      <path d="M66 36c0-12 6-20 14-20s14 8 14 20z" {...MEDIO} />
      <rect x="56" y="36" width="48" height="14" rx="5" {...PLENO} />
      <path
        d="M58 54h44c6 7 8 14 8 24v58a12 12 0 0 1-12 12H62a12 12 0 0 1-12-12V78c0-10 2-17 8-24z"
        {...SUAVE}
      />
      <path
        d="M50 88h60v48a12 12 0 0 1-12 12H62a12 12 0 0 1-12-12z"
        {...PLENO}
      />
      <path d="M152 116c-12-4-20-2-24 6 6 12 18 18 28 14z" {...PLENO} />
      <ellipse
        cx="152"
        cy="116"
        rx="9"
        ry="24"
        transform="rotate(-18 152 116)"
        {...MEDIO}
      />
      <circle cx="172" cy="106" r="13" strokeWidth="6" {...LINEA} />
    </>
  ),
  // Lata de leche en polvo con su cuchara.
  LECHE: () => (
    <>
      <Piso />
      <rect x="28" y="18" width="92" height="18" rx="7" {...PLENO} />
      <path
        d="M32 40h84v98a10 10 0 0 1-10 10H42a10 10 0 0 1-10-10z"
        {...MEDIO}
      />
      <rect x="32" y="58" width="84" height="62" {...PLENO} />
      <path
        d="M74 66c11 13 16 20 16 28a16 16 0 0 1-32 0c0-8 5-15 16-28z"
        fill={DETALLE}
      />
      <path d="M134 112h52c0 22-10 36-26 36s-26-14-26-36z" {...PLENO} />
      <path d="M136 108c6-18 42-18 48 0z" {...SUAVE} />
      <path d="M180 108l10-44" strokeWidth="8" {...LINEA} />
    </>
  ),
  // Paquete de toallitas con una afuera.
  TOALLITAS: () => (
    <>
      <Piso />
      <path d="M76 60c4-22 14-34 30-40 8 14 22 18 24 40z" {...MEDIO} />
      <rect x="24" y="60" width="152" height="86" rx="16" {...PLENO} />
      <rect x="62" y="50" width="78" height="26" rx="10" {...SUAVE} />
      <path
        d="M100 132c-12-8-20-15-20-24a10 10 0 0 1 20-4 10 10 0 0 1 20 4c0 9-8 16-20 24z"
        fill={DETALLE}
      />
    </>
  ),
  // Body y percha.
  ROPA: () => (
    <>
      <Piso />
      <path
        d="M100 34V24a9 9 0 1 0-9-9M100 34l44 18M100 34L56 52"
        strokeWidth="5"
        {...LINEA}
      />
      <path
        d="M74 46q26 22 52 0l38 22-16 28-14-6v26l-20 30H86l-20-30V90l-14 6-16-28z"
        {...PLENO}
      />
      <path
        d="M86 146q14-12 28 0"
        strokeWidth="4"
        fill="none"
        stroke={DETALLE}
      />
      <circle cx="100" cy="92" r="9" fill={DETALLE} />
    </>
  ),
  // Cubos, pelota y sonajero.
  JUGUETES: () => (
    <>
      <Piso />
      <rect x="28" y="96" width="50" height="50" rx="8" {...PLENO} />
      <rect x="82" y="96" width="50" height="50" rx="8" {...MEDIO} />
      <rect x="54" y="42" width="50" height="50" rx="8" {...SUAVE} />
      <path d="M53 108l12 26H41zM98 112h18v18H98z" fill={DETALLE} />
      <circle cx="79" cy="67" r="12" {...PLENO} />
      <circle cx="160" cy="120" r="26" {...PLENO} />
      <path
        d="M136 112q24 18 48 0"
        strokeWidth="5"
        fill="none"
        stroke={DETALLE}
      />
      <path d="M132 56l-18 22" strokeWidth="7" {...LINEA} />
      <circle cx="144" cy="42" r="18" {...MEDIO} />
    </>
  ),
  // Sol y pomo de protector.
  SOL: () => (
    <>
      <Piso />
      <circle cx="66" cy="66" r="28" {...PLENO} />
      <path
        d="M66 14v14M66 104v14M14 66h14M104 66h14M29 29l10 10M93 93l10 10M103 29L93 39M39 93l-10 10"
        strokeWidth="7"
        {...LINEA}
      />
      <path d="M122 46h52l-7 82h-38z" {...MEDIO} />
      <rect x="126" y="128" width="44" height="20" rx="5" {...PLENO} />
      <rect x="118" y="38" width="60" height="11" rx="4" {...PLENO} />
      <circle cx="148" cy="86" r="13" fill={DETALLE} />
    </>
  ),
  // Frasco de perfume con vaporizador.
  PERFUME: () => (
    <>
      <Piso />
      <rect x="84" y="14" width="32" height="24" rx="5" {...PLENO} />
      <rect x="92" y="38" width="16" height="14" {...MEDIO} />
      <rect x="54" y="52" width="92" height="96" rx="18" {...SUAVE} />
      <path
        d="M54 88h92v42a18 18 0 0 1-18 18H72a18 18 0 0 1-18-18z"
        {...PLENO}
      />
      <path d="M100 72l14 18-14 26-14-26z" fill={DETALLE} />
      <g {...MEDIO}>
        <circle cx="136" cy="24" r="4" />
        <circle cx="152" cy="14" r="4" />
        <circle cx="154" cy="32" r="4" />
        <circle cx="170" cy="24" r="4" />
      </g>
    </>
  ),
  // Labial, polvo compacto y pincel.
  MAQUILLAJE: () => (
    <>
      <Piso />
      <path d="M34 62V36l24-16v42z" {...PLENO} />
      <rect x="28" y="62" width="36" height="28" {...MEDIO} />
      <rect x="22" y="90" width="48" height="58" rx="6" {...PLENO} />
      <circle cx="114" cy="58" r="34" {...SUAVE} />
      <circle cx="114" cy="58" r="24" {...MEDIO} />
      <ellipse cx="114" cy="124" rx="36" ry="22" {...PLENO} />
      <ellipse cx="114" cy="120" rx="25" ry="13" fill={DETALLE} />
      <path d="M158 20c14 10 14 30 6 42h-12c-8-12-8-32 6-42z" {...MEDIO} />
      <rect x="151" y="62" width="14" height="12" {...PLENO} />
      <path d="M152 74h12l-3 74h-6z" {...PLENO} />
    </>
  ),
  // Shampoo, acondicionador y peine.
  CABELLO: () => (
    <>
      <Piso />
      <path d="M34 20h26v10H46v14H36z" {...PLENO} />
      <rect x="18" y="46" width="50" height="102" rx="12" {...PLENO} />
      <rect x="28" y="74" width="30" height="42" rx="4" fill={DETALLE} />
      <rect x="86" y="38" width="30" height="16" rx="4" {...MEDIO} />
      <rect x="78" y="56" width="46" height="92" rx="12" {...MEDIO} />
      <rect x="140" y="20" width="16" height="128" rx="6" {...PLENO} />
      <path
        d="M156 28h26M156 42h26M156 56h26M156 70h26M156 84h26M156 98h26M156 112h26M156 126h26"
        strokeWidth="6"
        {...LINEA}
      />
    </>
  ),
  // Frasco de vitaminas y cápsulas.
  VITAMINAS: () => (
    <>
      <Piso />
      <rect x="38" y="20" width="66" height="22" rx="6" {...PLENO} />
      <rect x="30" y="46" width="82" height="102" rx="14" {...MEDIO} />
      <rect x="30" y="72" width="82" height="48" {...PLENO} />
      <path
        d="M58 82l13 28 13-28"
        strokeWidth="7"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="rotate(-35 152 70)">
        <rect x="124" y="58" width="56" height="24" rx="12" {...SUAVE} />
        <path d="M152 58h16a12 12 0 0 1 0 24h-16z" {...PLENO} />
      </g>
      <g transform="rotate(20 154 126)">
        <rect x="126" y="114" width="56" height="24" rx="12" {...PLENO} />
        <path d="M154 114h16a12 12 0 0 1 0 24h-16z" {...MEDIO} />
      </g>
    </>
  ),
  // Corazón con pulso y termómetro.
  SALUD: () => (
    <>
      <Piso />
      <path
        d="M84 138C42 110 20 88 20 60a32 32 0 0 1 64-14 32 32 0 0 1 64 14c0 28-22 50-64 78z"
        {...PLENO}
      />
      <path
        d="M34 78h24l10-20 16 40 12-20h36"
        strokeWidth="7"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="rotate(24 164 100)">
        <rect x="156" y="42" width="18" height="84" rx="9" {...MEDIO} />
        <circle cx="165" cy="130" r="16" {...PLENO} />
        <path d="M165 126V74" strokeWidth="7" {...LINEA} />
      </g>
    </>
  ),
  // Botiquín, venda y gasas.
  BOTIQUIN: () => (
    <>
      <Piso />
      <path
        d="M72 52V36a10 10 0 0 1 10-10h36a10 10 0 0 1 10 10v16"
        strokeWidth="9"
        {...LINEA}
      />
      <rect x="28" y="52" width="144" height="94" rx="14" {...PLENO} />
      <circle cx="100" cy="99" r="33" fill={DETALLE} />
      <path d="M92 77h16v14h14v16h-14v14H92v-14H78V91h14z" {...PLENO} />
    </>
  ),
  // Pesa y botella.
  DEPORTE: () => (
    <>
      <Piso />
      <path d="M40 104h88" strokeWidth="12" {...LINEA} />
      <rect x="32" y="66" width="20" height="76" rx="8" {...PLENO} />
      <rect x="14" y="80" width="16" height="48" rx="7" {...MEDIO} />
      <rect x="108" y="66" width="20" height="76" rx="8" {...PLENO} />
      <rect x="130" y="80" width="16" height="48" rx="7" {...MEDIO} />
      <rect x="160" y="26" width="18" height="16" rx="4" {...PLENO} />
      <rect x="153" y="44" width="32" height="104" rx="10" {...MEDIO} />
      <rect x="153" y="78" width="32" height="34" {...PLENO} />
    </>
  ),
  // Luna, estrellas y crema.
  NOCHE: () => (
    <>
      <Piso />
      <path d="M92 14a52 52 0 1 0 46 76A46 46 0 0 1 92 14z" {...PLENO} />
      <path
        d="M150 20l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM118 44l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"
        {...MEDIO}
      />
      <rect x="126" y="108" width="58" height="40" rx="9" {...MEDIO} />
      <rect x="122" y="96" width="66" height="16" rx="6" {...PLENO} />
    </>
  ),
  // Bolsa de alimento con huella y comedero.
  ALIMENTO: () => (
    <>
      <Piso />
      <path d="M30 24h76l-6 12 8 112H28l8-112z" {...MEDIO} />
      <path d="M30 24h76l-6 14H36z" {...PLENO} />
      <g {...PLENO}>
        <ellipse cx="68" cy="106" rx="19" ry="15" />
        <ellipse cx="45" cy="88" rx="7" ry="10" />
        <ellipse cx="60" cy="76" rx="7" ry="10" />
        <ellipse cx="77" cy="76" rx="7" ry="10" />
        <ellipse cx="92" cy="88" rx="7" ry="10" />
      </g>
      <path d="M126 112q26-26 52 0z" {...MEDIO} />
      <path d="M120 112h64l10 36h-84z" {...PLENO} />
    </>
  ),
  // Gato sentado y ovillo.
  GATO: () => (
    <>
      <Piso />
      <path d="M130 136c36 4 40-26 24-46" strokeWidth="10" {...LINEA} />
      <path d="M56 148c-6-42 10-64 38-64s44 22 38 64z" {...MEDIO} />
      <path
        d="M60 14l22 16q12-4 24 0l22-16 2 42c0 24-16 36-36 36S58 80 58 56z"
        {...PLENO}
      />
      <g fill={DETALLE}>
        <ellipse cx="80" cy="54" rx="4" ry="6" />
        <ellipse cx="108" cy="54" rx="4" ry="6" />
        <path d="M89 66h10l-5 6z" />
      </g>
      <path
        d="M50 62H30M50 72l-18 5M138 62h20M138 72l18 5"
        strokeWidth="3"
        {...LINEA}
      />
      <circle cx="28" cy="130" r="18" {...PLENO} />
      <path
        d="M14 124q14 12 28 0M20 142q6-14 20-18"
        strokeWidth="3"
        fill="none"
        stroke={DETALLE}
      />
    </>
  ),
  // Collar con chapita y correa.
  COLLAR: () => (
    <>
      <Piso />
      <ellipse cx="82" cy="64" rx="58" ry="40" strokeWidth="16" {...LINEA} />
      <path
        d="M138 76c30 6 46 24 30 46s-44 4-34 26"
        strokeWidth="8"
        {...LINEA}
        className="opacity-50"
      />
      <circle cx="82" cy="126" r="22" {...PLENO} />
      <path
        d="M82 138c-7-5-11-9-11-14a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 5-4 9-11 14z"
        fill={DETALLE}
      />
      <rect x="66" y="94" width="32" height="18" rx="4" {...MEDIO} />
    </>
  ),
  // Cucha con almohadón.
  CUCHA: () => (
    <>
      <Piso />
      <path d="M100 14l84 58-10 12-74-50-74 50-10-12z" {...PLENO} />
      <path d="M36 82l64-44 64 44v66H36z" {...MEDIO} />
      <path d="M70 148v-34a30 30 0 0 1 60 0v34z" fill={DETALLE} />
      <ellipse cx="100" cy="144" rx="38" ry="10" {...PLENO} />
    </>
  ),
  // Hueso, pelota y soga.
  HUESO: () => (
    <>
      <Piso />
      <g transform="rotate(-18 92 74)">
        <rect x="46" y="60" width="92" height="28" {...PLENO} />
        <circle cx="42" cy="58" r="18" {...PLENO} />
        <circle cx="42" cy="90" r="18" {...PLENO} />
        <circle cx="142" cy="58" r="18" {...PLENO} />
        <circle cx="142" cy="90" r="18" {...PLENO} />
      </g>
      <circle cx="152" cy="124" r="24" {...MEDIO} />
      <path
        d="M132 112q20 12 40 0M132 137q20-12 40 0"
        strokeWidth="4"
        {...LINEA}
      />
    </>
  ),
  // Camioneta de reparto.
  ENVIO: () => (
    <>
      <Piso />
      <rect x="12" y="40" width="108" height="84" rx="8" {...PLENO} />
      <path d="M124 66h32l28 30v28h-60z" {...MEDIO} />
      <path d="M134 76h18l16 20h-34z" fill={DETALLE} />
      <g>
        <circle cx="48" cy="128" r="19" {...PLENO} />
        <circle cx="48" cy="128" r="8" fill={DETALLE} />
        <circle cx="150" cy="128" r="19" {...PLENO} />
        <circle cx="150" cy="128" r="8" fill={DETALLE} />
      </g>
      <path
        d="M40 60h48M40 76h30"
        strokeWidth="6"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
      />
    </>
  ),
  // Frente de un local.
  LOCAL: () => (
    <>
      <Piso />
      <rect x="28" y="60" width="144" height="88" {...MEDIO} />
      <path d="M30 20h140l16 40H14z" {...PLENO} />
      <path
        d="M14 60a17 14 0 0 0 34 0 17 14 0 0 0 35 0 17 14 0 0 0 34 0 17 14 0 0 0 35 0 17 14 0 0 0 34 0z"
        {...PLENO}
      />
      <rect x="42" y="88" width="62" height="40" rx="4" fill={DETALLE} />
      <rect x="120" y="86" width="36" height="62" rx="4" {...PLENO} />
      <circle cx="148" cy="118" r="3" fill={DETALLE} />
    </>
  ),
  // Dos tarjetas.
  TARJETA: () => (
    <>
      <Piso />
      <g transform="rotate(-12 90 70)">
        <rect x="24" y="26" width="128" height="82" rx="10" {...SUAVE} />
      </g>
      <rect x="42" y="50" width="136" height="88" rx="11" {...PLENO} />
      <rect x="42" y="66" width="136" height="18" fill={DETALLE} />
      <rect x="56" y="98" width="28" height="20" rx="4" fill={DETALLE} />
      <path
        d="M112 118h50"
        strokeWidth="6"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
      />
    </>
  ),
  // Frente de un banco y las dos flechas de una transferencia.
  BANCO: () => (
    <>
      <Piso />
      <path d="M78 14l66 34v12H12V48z" {...PLENO} />
      <circle cx="78" cy="40" r="8" fill={DETALLE} />
      <rect x="20" y="60" width="116" height="66" {...SUAVE} />
      {[26, 56, 86, 116].map((x) => (
        <rect key={x} x={x} y="66" width="14" height="54" rx="3" {...MEDIO} />
      ))}
      <rect x="12" y="126" width="132" height="20" rx="5" {...PLENO} />
      <circle cx="154" cy="98" r="36" {...PLENO} />
      <path
        d="M136 88h34l-9-9M172 108h-34l9 9"
        strokeWidth="7"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  // Billetes y monedas.
  EFECTIVO: () => (
    <>
      <Piso />
      <rect x="30" y="34" width="150" height="72" rx="8" {...SUAVE} />
      <rect x="16" y="52" width="150" height="76" rx="8" {...PLENO} />
      <circle cx="91" cy="90" r="22" fill={DETALLE} />
      <path
        d="M91 74v32M99 82q-8-6-15 0 0 6 8 8 8 2 7 9-8 6-16 0"
        strokeWidth="4"
        {...LINEA}
      />
      <ellipse cx="160" cy="136" rx="24" ry="9" {...MEDIO} />
      <ellipse cx="160" cy="126" rx="24" ry="9" {...PLENO} />
    </>
  ),
  // Código QR en un marco.
  QR: () => (
    <>
      <path
        d="M36 44V20h24M164 44V20h-24M36 116v24h24M164 116v24h-24"
        strokeWidth="8"
        {...LINEA}
      />
      <g {...PLENO}>
        <path
          d="M58 38h34v34H58zm10 10v14h14V48zM108 38h34v34h-34zm10 10v14h14V48zM58 88h34v34H58zm10 10v14h14V98z"
          fillRule="evenodd"
        />
        <path d="M108 88h12v12h-12zM130 88h12v12h-12zM119 99h12v12h-12zM108 110h12v12h-12zM130 110h12v12h-12z" />
      </g>
    </>
  ),
  // Receta con cruz y lapicera.
  RECETA: () => (
    <>
      <Piso />
      <path d="M42 14h72l28 28v106H42z" {...PLENO} />
      <path d="M114 14v28h28z" {...SUAVE} />
      <path d="M62 34h10v10h10v10H72v10H62V54H52V44h10z" fill={DETALLE} />
      <path
        d="M58 84h66M58 102h66M58 120h40"
        strokeWidth="6"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
      />
      <path d="M176 60l-44 60-4 20 18-8 44-60z" {...MEDIO} />
    </>
  ),
  // Dos globos de conversación.
  CHAT: () => (
    <>
      <path
        d="M26 20h92a14 14 0 0 1 14 14v44a14 14 0 0 1-14 14H62l-24 22V92H26a14 14 0 0 1-14-14V34a14 14 0 0 1 14-14z"
        {...PLENO}
      />
      <path
        d="M142 56h32a14 14 0 0 1 14 14v42a14 14 0 0 1-14 14h-10v20l-24-20H92a14 14 0 0 1-14-14v-6h46a18 18 0 0 0 18-18z"
        {...MEDIO}
      />
      <g fill={DETALLE}>
        <circle cx="46" cy="56" r="7" />
        <circle cx="72" cy="56" r="7" />
        <circle cx="98" cy="56" r="7" />
      </g>
    </>
  ),
  // Reloj.
  RELOJ: () => (
    <>
      <circle cx="100" cy="80" r="66" {...SUAVE} />
      <circle cx="100" cy="80" r="52" {...PLENO} />
      <path
        d="M100 48v34l22 14"
        strokeWidth="9"
        fill="none"
        stroke={DETALLE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
};

/** El dibujo solo, para ubicarlo donde iría la foto. */
export function Dibujo({
  nombre,
  className,
  style,
}: {
  nombre: NombreDeDibujo;
  className?: string;
  style?: CSSProperties;
}) {
  const Trazos = DIBUJOS[nombre];
  return (
    <svg viewBox="0 0 200 160" aria-hidden className={className} style={style}>
      <Trazos />
    </svg>
  );
}
