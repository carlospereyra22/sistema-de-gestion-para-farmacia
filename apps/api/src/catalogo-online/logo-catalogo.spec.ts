import {
  decodificarLogo,
  logoComoDataUrl,
  logoDeLaGestion,
  tipoDeImagen,
} from "./logo-catalogo";

const png = Buffer.alloc(40);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
png.writeUInt32BE(192, 16);
png.writeUInt32BE(192, 20);
const pngUrl = `data:image/png;base64,${png.toString("base64")}`;
const webp = Buffer.from("RIFF0000WEBPVP8 ");
const webpUrl = `data:image/webp;base64,${webp.toString("base64")}`;

describe("logo del catálogo (SISTEMA-189)", () => {
  it("guarda PNG y WebP tal cual, para no perder la transparencia", () => {
    expect(decodificarLogo(pngUrl).equals(png)).toBe(true);
    expect(decodificarLogo(webpUrl).equals(webp)).toBe(true);
    expect(logoComoDataUrl(png)).toBe(pngUrl);
    expect(logoComoDataUrl(webp)).toBe(webpUrl);
  });

  it("los logos de antes siguen siendo JPEG", () => {
    expect(tipoDeImagen(Buffer.from([0xff, 0xd8, 0xff]))).toBe("image/jpeg");
  });

  it("rechaza lo que no es una imagen y lo muy pesado", () => {
    expect(() => decodificarLogo("data:image/svg+xml;base64,AAAA")).toThrow();
    expect(() => decodificarLogo("data:image/png;base64,AAAA")).toThrow();
    const pesado = Buffer.concat([png, Buffer.alloc(61 * 1024)]);
    expect(() =>
      decodificarLogo(`data:image/png;base64,${pesado.toString("base64")}`),
    ).toThrow("muy pesado");
  });

  it("toma el logo de la gestión y, si no hay o está mal, ninguno", () => {
    expect(logoDeLaGestion({ logoImage: pngUrl })?.equals(png)).toBe(true);
    expect(
      logoDeLaGestion({ logoImage: "http://otro.sitio/x.png" }),
    ).toBeNull();
    expect(logoDeLaGestion(null)).toBeNull();
  });
});
