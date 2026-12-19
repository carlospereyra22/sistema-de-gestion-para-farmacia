import { useEffect, useRef, useState } from "react";

/**
 * Botón "Continuar con Google" (SISTEMA-172), con Google Identity Services.
 * El script de Google se carga sólo en las pantallas que muestran el botón.
 * Google devuelve un token firmado (`credential`) que la API verifica.
 */

type RespuestaGoogle = { credential?: string };
type GoogleId = {
  initialize: (opciones: {
    client_id: string;
    callback: (respuesta: RespuestaGoogle) => void;
    ux_mode?: "popup" | "redirect";
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    elemento: HTMLElement,
    opciones: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      logo_alignment?: "left" | "center";
      width?: number;
      locale?: string;
    },
  ) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const SCRIPT = "https://accounts.google.com/gsi/client";
let cargando: Promise<GoogleId> | null = null;

function cargarGoogle(): Promise<GoogleId> {
  if (window.google?.accounts?.id)
    return Promise.resolve(window.google.accounts.id);
  cargando ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.defer = true;
    script.onload = () =>
      window.google?.accounts?.id
        ? resolve(window.google.accounts.id)
        : reject(new Error("Google no respondió."));
    script.onerror = () => {
      cargando = null;
      reject(new Error("No se pudo cargar el ingreso con Google."));
    };
    document.head.appendChild(script);
  });
  return cargando;
}

export function BotonGoogle({
  clientId,
  texto = "continue_with",
  onCredencial,
  onError,
}: {
  clientId: string;
  texto?: "continue_with" | "signup_with" | "signin_with";
  onCredencial: (credential: string) => void;
  onError: (mensaje: string) => void;
}) {
  const lugar = useRef<HTMLDivElement>(null);
  const [listo, setListo] = useState(false);
  // Las funciones cambian en cada render; el botón de Google se pinta una vez.
  const avisos = useRef({ onCredencial, onError });
  avisos.current = { onCredencial, onError };

  useEffect(() => {
    let vigente = true;
    cargarGoogle()
      .then((google) => {
        if (!vigente || !lugar.current) return;
        google.initialize({
          client_id: clientId,
          ux_mode: "popup",
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: (respuesta) =>
            respuesta.credential
              ? avisos.current.onCredencial(respuesta.credential)
              : avisos.current.onError("Google no devolvió tu cuenta."),
        });
        lugar.current.innerHTML = "";
        google.renderButton(lugar.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: texto,
          shape: "rectangular",
          logo_alignment: "center",
          width: Math.min(lugar.current.clientWidth || 320, 400),
          locale: "es-419",
        });
        setListo(true);
      })
      .catch((error: unknown) => {
        if (vigente)
          avisos.current.onError(
            error instanceof Error ? error.message : String(error),
          );
      });
    return () => {
      vigente = false;
    };
  }, [clientId, texto]);

  return (
    <div
      ref={lugar}
      aria-label="Continuar con Google"
      className={`flex min-h-11 w-full justify-center ${listo ? "" : "animate-pulse rounded-xl bg-slate-100"}`}
    />
  );
}
