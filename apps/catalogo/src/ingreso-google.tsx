import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { BotonGoogle } from "./boton-google";
import type { ContextoCatalogo } from "./catalogo";
import { ingresarConGoogle } from "./lib/api";
import { destinoTrasIngresar, mensajeDe } from "./lib/registro";
import { AvisoError } from "./piezas-cuenta";

/**
 * Ingreso o registro con Google (SISTEMA-172). Sin `googleClientId` en la
 * portada (el servidor no lo tiene) no aparece nada.
 */
export function IngresoConGoogle({
  contexto,
  texto,
}: {
  contexto: ContextoCatalogo;
  texto: "continue_with" | "signup_with";
}) {
  const { slug, portada, recargar } = contexto;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [falla, setFalla] = useState("");
  const [enviando, setEnviando] = useState(false);
  const clientId = portada.registro?.googleClientId;
  if (!clientId) return null;

  const entrar = async (credential: string) => {
    setEnviando(true);
    setFalla("");
    try {
      await ingresarConGoogle(slug, credential);
      await recargar();
      navigate(destinoTrasIngresar(slug, params.get("volver")));
    } catch (cause) {
      setFalla(mensajeDe(cause));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col gap-2" aria-busy={enviando}>
      <BotonGoogle
        clientId={clientId}
        texto={texto}
        onCredencial={(credential) => void entrar(credential)}
        onError={setFalla}
      />
      {enviando ? (
        <p className="text-center text-xs text-slate-500">Ingresando…</p>
      ) : null}
      {falla ? <AvisoError>{falla}</AvisoError> : null}
    </div>
  );
}
