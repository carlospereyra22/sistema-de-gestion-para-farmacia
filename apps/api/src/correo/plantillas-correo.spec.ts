import {
  correoConfirmarRegistro,
  correoRecuperarContrasena,
  correoYaTenesCuenta,
  escaparHtml,
} from "./plantillas-correo";

describe("correos del catálogo (SISTEMA-172)", () => {
  it("confirmar el registro lleva el link en el texto y en el botón", () => {
    const correo = correoConfirmarRegistro({
      farmacia: "Farmacia Sol",
      nombre: "Ana",
      link: "https://catalogo.test/sol/confirmar?token=abc",
    });
    expect(correo.asunto).toBe("Confirmá tu correo para Farmacia Sol");
    expect(correo.texto).toContain(
      "https://catalogo.test/sol/confirmar?token=abc",
    );
    expect(correo.texto).toContain("Hola, Ana.");
    expect(correo.html).toContain(
      'href="https://catalogo.test/sol/confirmar?token=abc"',
    );
    expect(correo.html).toContain("Confirmar mi correo");
    // El botón va centrado en la tarjeta.
    expect(correo.html).toContain(
      '<p style="margin:24px 0;text-align:center"><a href=',
    );
  });

  it("escapa lo que escribió el cliente en el HTML", () => {
    const correo = correoConfirmarRegistro({
      farmacia: "Farmacia Sol",
      nombre: '<script>alert("x")</script>',
      link: "https://catalogo.test/sol/confirmar?token=a&b=1",
    });
    expect(correo.html).not.toContain("<script>");
    expect(correo.html).toContain("&lt;script&gt;");
    expect(correo.html).toContain("token=a&amp;b=1");
    expect(escaparHtml(`'"&<>`)).toBe("&#39;&quot;&amp;&lt;&gt;");
  });

  it("ya tenés cuenta ofrece ingresar y recuperar la contraseña", () => {
    const correo = correoYaTenesCuenta({
      farmacia: "Farmacia Sol",
      nombre: "Ana",
      linkIngresar: "https://catalogo.test/sol/ingresar",
      linkRecuperar: "https://catalogo.test/sol/olvide",
    });
    expect(correo.asunto).toBe("Ya tenés usuario en Farmacia Sol");
    expect(correo.texto).toContain("https://catalogo.test/sol/ingresar");
    expect(correo.texto).toContain("https://catalogo.test/sol/olvide");
  });

  it("recuperar avisa que vale una hora", () => {
    const correo = correoRecuperarContrasena({
      farmacia: "Farmacia Sol",
      nombre: "Ana",
      link: "https://catalogo.test/sol/restablecer?token=x",
    });
    expect(correo.texto).toContain("1 hora");
    expect(correo.html).toContain("Elegir contraseña");
  });
});
