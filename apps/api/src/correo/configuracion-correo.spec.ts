import { configuracionCorreo, remitente } from "./configuracion-correo";
import { googleClientId } from "../catalogo-online/google-portal";

describe("configuración del correo (SISTEMA-172)", () => {
  it("sin servidor o sin remitente no hay correo", () => {
    expect(configuracionCorreo({})).toBeNull();
    expect(configuracionCorreo({ SMTP_HOST: "smtp.gmail.com" })).toBeNull();
    expect(
      configuracionCorreo({ SMTP_HOST: "smtp.gmail.com", SMTP_FROM: "no" }),
    ).toBeNull();
  });

  it("por defecto usa el 465 con TLS, como Gmail", () => {
    expect(
      configuracionCorreo({
        SMTP_HOST: " smtp.gmail.com ",
        SMTP_FROM: "avisos@farmatec.com.ar",
        SMTP_USER: "avisos@farmatec.com.ar",
        SMTP_PASSWORD: "abcd efgh",
      }),
    ).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: "avisos@farmatec.com.ar",
      password: "abcd efgh",
      from: "avisos@farmatec.com.ar",
    });
  });

  it("el 587 va sin TLS de entrada salvo que se pida", () => {
    const base = { SMTP_HOST: "smtp.brevo.com", SMTP_FROM: "a@b.com" };
    expect(configuracionCorreo({ ...base, SMTP_PORT: "587" })).toMatchObject({
      port: 587,
      secure: false,
      user: null,
    });
    expect(
      configuracionCorreo({ ...base, SMTP_PORT: "587", SMTP_SECURE: "true" }),
    ).toMatchObject({ secure: true });
    expect(configuracionCorreo({ ...base, SMTP_PORT: "nada" })).toMatchObject({
      port: 465,
    });
  });

  it("el nombre del remitente no rompe el encabezado", () => {
    expect(remitente("Farmacia Sol", "a@b.com")).toBe(
      '"Farmacia Sol" <a@b.com>',
    );
    expect(remitente('Farma "X"\r\nBcc: otro@x.com', "a@b.com")).toBe(
      '"Farma X Bcc: otro@x.com" <a@b.com>',
    );
    expect(remitente("  ", "a@b.com")).toBe("a@b.com");
  });

  it("el ID de cliente de Google tiene que ser uno de Google", () => {
    expect(googleClientId({})).toBeNull();
    expect(googleClientId({ GOOGLE_CLIENT_ID: "cualquiera" })).toBeNull();
    expect(
      googleClientId({
        GOOGLE_CLIENT_ID: " 123-abc.apps.googleusercontent.com ",
      }),
    ).toBe("123-abc.apps.googleusercontent.com");
  });
});
