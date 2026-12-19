import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { KeyRound, MailCheck, Save, Send } from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import { pedirRecuperacion, restablecerContrasena } from "./lib/api";
import {
  conVolver,
  destinoTrasIngresar,
  errorDeContrasenaNueva,
  mensajeDe,
} from "./lib/registro";
import {
  AvisoError,
  CampoContrasena,
  TarjetaCuenta,
  clasesBotonPrincipal,
  clasesCampo,
  clasesEnlace,
} from "./piezas-cuenta";

/**
 * "Olvidé mi contraseña" del catálogo (SISTEMA-172): le llega un link para
 * elegir una nueva. Dice lo mismo exista o no el correo.
 */
export function CatalogoPublicoOlvide({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada } = contexto;
  const [params] = useSearchParams();
  const volver = params.get("volver");
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState("");
  const [enviadoA, setEnviadoA] = useState<string | null>(null);

  const enviar = async () => {
    setEnviando(true);
    setFalla("");
    try {
      setEnviadoA((await pedirRecuperacion(slug, email.trim())).email);
    } catch (cause) {
      setFalla(mensajeDe(cause));
    } finally {
      setEnviando(false);
    }
  };

  const volverAIngresar = (
    <Link to={conVolver(`/${slug}/ingresar`, volver)} className={clasesEnlace}>
      Volver a ingresar
    </Link>
  );

  if (!portada.registro?.recuperar)
    return (
      <TarjetaCuenta
        icono={<KeyRound size={24} aria-hidden />}
        titulo="¿Olvidaste tu contraseña?"
        bajada="Pedile a la farmacia que te arme una nueva."
      >
        {volverAIngresar}
      </TarjetaCuenta>
    );

  if (enviadoA)
    return (
      <TarjetaCuenta
        icono={<MailCheck size={24} aria-hidden />}
        titulo="Revisá tu correo"
        bajada={
          <>
            Si <strong>{enviadoA}</strong> tiene usuario en {portada.name}, te
            llega un link para elegir una contraseña nueva. Vale por 1 hora.
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Si no lo ves en unos minutos, mirá en la carpeta de spam.
        </p>
        {volverAIngresar}
      </TarjetaCuenta>
    );

  return (
    <TarjetaCuenta
      icono={<KeyRound size={24} aria-hidden />}
      titulo="¿Olvidaste tu contraseña?"
      bajada="Escribí tu correo y te mandamos un link para elegir una nueva."
      onSubmit={() => void enviar()}
    >
      <label className="text-sm font-medium">
        Correo
        <input
          type="email"
          inputMode="email"
          required
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="tu@correo.com"
          className={clasesCampo}
        />
      </label>
      {falla ? <AvisoError>{falla}</AvisoError> : null}
      <button
        type="submit"
        disabled={enviando}
        className={clasesBotonPrincipal}
      >
        <Send size={18} aria-hidden />
        {enviando ? "Mandando…" : "Mandarme el link"}
      </button>
      {volverAIngresar}
    </TarjetaCuenta>
  );
}

/** Contraseña nueva con el link del correo; queda ingresado (SISTEMA-172). */
export function CatalogoPublicoRestablecer({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, recargar } = contexto;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [repetida, setRepetida] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState(token ? "" : "El link está incompleto.");
  // Un doble clic no manda el link dos veces: el segundo diría "ya se usó".
  const enCurso = useRef(false);

  const enviar = async () => {
    if (enCurso.current) return;
    const error = errorDeContrasenaNueva(password, repetida);
    if (error) {
      setFalla(error);
      return;
    }
    enCurso.current = true;
    setEnviando(true);
    setFalla("");
    try {
      await restablecerContrasena(slug, token, password);
      await recargar();
      navigate(destinoTrasIngresar(slug, null), { replace: true });
    } catch (cause) {
      setFalla(mensajeDe(cause));
      enCurso.current = false;
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaCuenta
      icono={<KeyRound size={24} aria-hidden />}
      titulo="Elegí una contraseña nueva"
      bajada="Al guardarla se cierran tus sesiones abiertas en otros dispositivos."
      onSubmit={() => void enviar()}
    >
      <CampoContrasena
        label="Contraseña nueva (al menos 8 caracteres)"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
      />
      <CampoContrasena
        label="Repetila"
        value={repetida}
        onChange={setRepetida}
        autoComplete="new-password"
      />
      {falla ? <AvisoError>{falla}</AvisoError> : null}
      <button
        type="submit"
        disabled={enviando || !token}
        className={clasesBotonPrincipal}
      >
        <Save size={18} aria-hidden />
        {enviando ? "Guardando…" : "Guardar y entrar"}
      </button>
      <Link to={`/${slug}/olvide`} className={clasesEnlace}>
        Pedir otro link
      </Link>
    </TarjetaCuenta>
  );
}
