-- Diseño de la etiqueta de códigos internos de cada empresa (SISTEMA-208).
-- Null = la etiqueta de siempre: nombre, barras y código.
ALTER TABLE "Organization" ADD COLUMN "labelTemplate" JSONB;
