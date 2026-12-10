import {
  archivoDelChat,
  disposicionDeArchivo,
  nombreDeArchivo,
  PESO_MAXIMO_ARCHIVO,
  vistaPreviaDeArchivo,
} from "./catalogo-chat-archivos";

const PDF = Buffer.from("%PDF-1.7\n...");
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const XLSX = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);

describe("archivos del chat (DRO-39)", () => {
  it("el tipo sale de la extensión y se revisa con los bytes", () => {
    expect(archivoDelChat("Lista de precios.pdf", PDF)).toEqual({
      nombre: "Lista de precios.pdf",
      tipo: "application/pdf",
      tamano: PDF.length,
    });
    expect(archivoDelChat("foto.JPG", JPG).tipo).toBe("image/jpeg");
    expect(archivoDelChat("pedido.xlsx", XLSX).tipo).toContain("spreadsheet");
    expect(archivoDelChat("notas.txt", Buffer.from("hola")).tipo).toBe(
      "text/plain",
    );
    // Un ejecutable con otro nombre no pasa.
    expect(() => archivoDelChat("factura.pdf", Buffer.from("MZ\0\0"))).toThrow(
      /de verdad/,
    );
    expect(() => archivoDelChat("virus.exe", Buffer.from("MZ"))).toThrow(
      /no se puede mandar/,
    );
    expect(() => archivoDelChat("pagina.html", Buffer.from("<html>"))).toThrow(
      /no se puede mandar/,
    );
    expect(() => archivoDelChat("vacio.pdf", Buffer.alloc(0))).toThrow(/vacío/);
    expect(() =>
      archivoDelChat(
        "grande.pdf",
        Buffer.concat([PDF, Buffer.alloc(PESO_MAXIMO_ARCHIVO)]),
      ),
    ).toThrow(/10 MB/);
  });

  it("limpia el nombre: sin carpetas ni caracteres raros", () => {
    const ruta = ["C:", "Users", "ana", "remito 12.pdf"].join("\\");
    expect(nombreDeArchivo(ruta)).toBe("remito 12.pdf");
    expect(nombreDeArchivo('../a"b<c>.pdf')).toBe("abc.pdf");
    const largo = nombreDeArchivo(`${"a".repeat(300)}.xlsx`);
    expect(largo).toHaveLength(160);
    expect(largo.endsWith("….xlsx")).toBe(true);
    expect(() => nombreDeArchivo(".pdf")).toThrow();
  });

  it("vista previa y descarga", () => {
    expect(vistaPreviaDeArchivo("x.jpg", "image/jpeg")).toBe("📷 Foto");
    expect(vistaPreviaDeArchivo("Lista.pdf", "application/pdf")).toBe(
      "📎 Lista.pdf",
    );
    expect(disposicionDeArchivo("Año 2026.pdf", "application/pdf")).toBe(
      "attachment; filename=\"A_o 2026.pdf\"; filename*=UTF-8''A%C3%B1o%202026.pdf",
    );
    expect(disposicionDeArchivo("f.png", "image/png")).toMatch(/^inline/);
  });
});
