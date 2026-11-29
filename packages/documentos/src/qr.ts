import QRCode from "qrcode";

/** Sólo se dibuja un QR que lleve a la verificación de comprobantes de ARCA. */
export function qrDeArcaValido(url: string): boolean {
  try {
    const leida = new URL(url);
    return (
      leida.origin === "https://www.arca.gob.ar" &&
      leida.pathname === "/fe/qr/" &&
      Boolean(leida.searchParams.get("p")) &&
      url.length <= 2000
    );
  } catch {
    return false;
  }
}

/** QR fiscal de ARCA en SVG (sin imágenes externas: anda sin internet). */
export function qrDeArcaSvg(url: string): string {
  if (!qrDeArcaValido(url)) throw new Error("QR fiscal inválido.");
  const matriz = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
  const lado = matriz.size + 8;
  const puntos: string[] = [];
  for (let y = 0; y < matriz.size; y++)
    for (let x = 0; x < matriz.size; x++)
      if (matriz.get(y, x))
        puntos.push(`<rect x="${x + 4}" y="${y + 4}" width="1" height="1"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR fiscal ARCA" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges"><rect width="${lado}" height="${lado}" fill="white"/><g fill="black">${puntos.join("")}</g></svg>`;
}
