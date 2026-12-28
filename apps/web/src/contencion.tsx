import { Component, type ReactNode } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";

import { Boton } from "./boton";
import { esDeOtraVersion } from "./lib/falla-de-pantalla";

type Props = {
  children: ReactNode;
  /** Al cambiar (otra sucursal, volver a la pantalla) se prueba de nuevo. */
  clave?: string;
  /** Si la pantalla está oculta, su falla no se muestra sobre otra. */
  oculta?: boolean;
};
type Estado = { causa: unknown; clave?: string; reintentos: number };

/**
 * Si algo de adentro falla al dibujarse, se ve un aviso en ese lugar y el resto
 * del sistema sigue andando (SISTEMA-216). Sin esto React saca todo y queda la
 * página en blanco.
 */
export class Contencion extends Component<Props, Estado> {
  override state: Estado = {
    causa: undefined,
    clave: this.props.clave,
    reintentos: 0,
  };

  static getDerivedStateFromError(causa: unknown): Partial<Estado> {
    return { causa: causa ?? new Error("Falla sin detalle") };
  }

  static getDerivedStateFromProps(
    { clave }: Props,
    estado: Estado,
  ): Partial<Estado> | null {
    return clave === estado.clave
      ? null
      : { causa: undefined, clave, reintentos: 0 };
  }

  /** Dibujar otra vez suele alcanzar; si ya se probó, se recarga la página. */
  private readonly reintentar = () => {
    if (this.state.reintentos || esDeOtraVersion(this.state.causa))
      window.location.reload();
    else this.setState({ causa: undefined, reintentos: 1 });
  };

  override render() {
    if (this.state.causa === undefined) return this.props.children;
    if (this.props.oculta) return null;
    return <AvisoDeFalla onReintentar={this.reintentar} />;
  }
}

export function AvisoDeFalla({ onReintentar }: { onReintentar: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <span className="grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-700">
        <TriangleAlert size={26} aria-hidden />
      </span>
      <p className="text-lg font-semibold text-slate-900">
        No se pudo mostrar esta pantalla
      </p>
      <Boton
        variante="primario"
        icono={<RefreshCw size={15} />}
        onClick={onReintentar}
      >
        Reintentar
      </Boton>
    </div>
  );
}
