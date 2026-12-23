import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LogIn, Store } from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import { IngresoConGoogle } from "./ingreso-google";
import { ingresarAlCatalogo } from "./lib/api";
import {
  conVolver,
  destinoTrasIngresar,
  mensajeDe,
  puedeCrearUsuario,
} from "./lib/registro";
import {
  AvisoError,
  CampoContrasena,
  SeparadorO,
  TarjetaCuenta,
  clasesBotonPrincipal,
  clasesCampo,
  clasesEnlace,
} from "./piezas-cuenta";

/**
 * Ingreso de un cliente al catálogo con su usuario del portal (SISTEMA-107).
 * Desde SISTEMA-172 también con Google, "Olvidé mi contraseña" y, si la
 * farmacia lo permite, "Creá tu cuenta".
 */
export function CatalogoPublicoIngresar({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada, recargar } = contexto;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const volver = params.get("volver");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState("");
  const registro = portada.registro;

  const enviar = async () => {
    setEnviando(true);
    setFalla("");
    try {
      await ingresarAlCatalogo(slug, email, password);
      await recargar();
      navigate(destinoTrasIngresar(slug, volver));
    } catch (cause) {
      setFalla(mensajeDe(cause));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaCuenta
      icono={<Store size={24} aria-hidden />}
      titulo="Ingresá"
      bajada={
        puedeCrearUsuario(registro)
          ? `Ingresá o creá tu usuario para ver tus precios y hacer pedidos en ${portada.name}.`
          : `Con el usuario que te dio ${portada.name} vas a ver tus precios y hacer pedidos.`
      }
      onSubmit={() => void enviar()}
    >
      {registro?.googleClientId ? (
        <>
          <IngresoConGoogle contexto={contexto} texto="continue_with" />
          <SeparadorO />
        </>
      ) : null}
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
      <CampoContrasena
        label="Contraseña"
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
      />
      {registro?.recuperar ? (
        <Link
          to={conVolver(`/${slug}/olvide`, volver)}
          className="-mt-2 self-end text-sm font-medium text-teal-700 hover:text-teal-900"
        >
          ¿Olvidaste tu contraseña?
        </Link>
      ) : null}
      {falla ? <AvisoError>{falla}</AvisoError> : null}
      <button
        type="submit"
        disabled={enviando}
        className={clasesBotonPrincipal}
      >
        <LogIn size={18} aria-hidden />
        {enviando ? "Ingresando…" : "Ingresar"}
      </button>
      {registro?.conCorreo ? (
        <p className="text-center text-sm text-slate-600">
          ¿No tenés usuario?{" "}
          <Link
            to={conVolver(`/${slug}/registrarme`, volver)}
            className="font-semibold text-teal-700 hover:text-teal-900"
          >
            Creá tu cuenta
          </Link>
        </p>
      ) : registro?.abierto && registro.googleClientId ? (
        <p className="text-center text-xs text-slate-500">
          ¿No tenés usuario? Entrá con Google y se crea solo.
        </p>
      ) : (
        <p className="text-center text-xs text-slate-500">
          ¿No tenés usuario? Pedíselo al local.
        </p>
      )}
      {!portada.requireLogin ? (
        <Link to={contexto.rutaCatalogo} className={clasesEnlace}>
          Ver el catálogo sin ingresar
        </Link>
      ) : null}
    </TarjetaCuenta>
  );
}
