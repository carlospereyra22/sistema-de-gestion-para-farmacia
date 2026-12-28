import { Component, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";

type Props = {
  children: ReactNode;
  /** Al cambiar (otra página) se prueba de nuevo. */
  clave?: string;
  /** Lo que se ve si falla, en vez del aviso (el mapa y el chat no son todo). */
  reemplazo?: ReactNode;
};
type Estado = { fallo: boolean; clave?: string };

/**
 * Si algo de adentro falla al dibujarse, o es una parte que cambió con la última
 * publicación, el resto del catálogo sigue andando (SISTEMA-216). Sin esto
 * React saca todo y al cliente le queda la página en blanco.
 */
export class Contencion extends Component<Props, Estado> {
  override state: Estado = { fallo: false, clave: this.props.clave };

  static getDerivedStateFromError(): Partial<Estado> {
    return { fallo: true };
  }

  static getDerivedStateFromProps(
    { clave }: Props,
    estado: Estado,
  ): Partial<Estado> | null {
    return clave === estado.clave ? null : { fallo: false, clave };
  }

  override render() {
    if (!this.state.fallo) return this.props.children;
    if (this.props.reemplazo !== undefined) return this.props.reemplazo;
    return (
      <div
        role="alert"
        className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p className="text-lg font-semibold text-slate-800">
          No se pudo mostrar esta página
        </p>
        <button
          type="button"
          // Recargar trae también la última versión; el carrito queda guardado.
          onClick={() => window.location.reload()}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <RefreshCw size={16} aria-hidden />
          Reintentar
        </button>
      </div>
    );
  }
}
