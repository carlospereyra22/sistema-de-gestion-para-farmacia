import { Injectable } from "@nestjs/common";
import {
  LISTAS,
  parseFeb,
  parseIoma,
  parseSiafar,
  type FilaLista,
  type Lista,
} from "./listas-precios";

const MIN_FILAS: Record<Lista, number> = {
  ioma: 4_000,
  siafar: 8_000,
  feb: 14_000,
};
const MAX_BYTES = 30 * 1024 * 1024;
const MAX_DIAS = 7;

@Injectable()
export class ListasPreciosService {
  /** Baja una lista completa: un solo pedido. */
  async leer(lista: Lista, ahora = new Date()): Promise<FilaLista[]> {
    const { nombre } = LISTAS[lista];
    const filas =
      lista === "ioma"
        ? await this.ioma()
        : lista === "feb"
          ? await this.feb()
          : await this.siafar(ahora);
    if (filas.length < MIN_FILAS[lista])
      throw new Error(
        `La lista de ${nombre} trajo sólo ${filas.length} precios.`,
      );
    return filas;
  }

  private async pedir(nombre: string, url: string) {
    const response = await fetch(url, {
      headers: { "User-Agent": "consulta-precios/1.0" },
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok)
      throw new Error(`${nombre} respondió ${response.status}.`);
    if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES)
      throw new Error(`La lista de ${nombre} es demasiado grande.`);
    return response;
  }

  private async ioma() {
    const { nombre, url } = LISTAS.ioma;
    const response = await this.pedir(nombre, `${url}Home/GetJsonList`);
    return parseIoma(await response.json());
  }

  private async feb() {
    const response = await this.pedir(
      LISTAS.feb.nombre,
      "https://feb.org.ar/includes/ajax/resultados-medicamentos.php",
    );
    return parseFeb(await response.text());
  }

  private async siafar(ahora: Date) {
    const { nombre, url } = LISTAS.siafar;
    const response = await this.pedir(nombre, url);
    // El nombre del archivo lleva la fecha: Precios261218.pdf.
    const fecha = /Precios(\d{2})(\d{2})(\d{2})\.pdf$/i.exec(
      new URL(response.url || url).pathname,
    );
    if (!fecha) throw new Error("SIAFAR cambió el nombre de su lista.");
    const dia = Date.UTC(
      2000 + Number(fecha[1]),
      Number(fecha[2]) - 1,
      Number(fecha[3]),
    );
    if (ahora.getTime() - dia > MAX_DIAS * 24 * 3600_000)
      throw new Error(
        `La lista de SIAFAR es del ${fecha[3]}/${fecha[2]}: está atrasada.`,
      );
    return parseSiafar(new Uint8Array(await response.arrayBuffer()));
  }
}
