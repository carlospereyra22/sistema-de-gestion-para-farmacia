import { execFileSync } from "node:child_process";
import { join } from "node:path";

describe("contratos compartidos", () => {
  // Jest y TypeScript resuelven "./archivo" sin extensión; Node no. Si algo de
  // `packages/contracts` deja de cargar así, la API publicada no arranca.
  it("la API compilada los puede cargar con Node", () => {
    const salida = execFileSync(
      process.execPath,
      [
        "-e",
        'process.stdout.write(require("@gestion/contracts").RUBROS.length + "")',
      ],
      { cwd: join(__dirname, ".."), encoding: "utf8" },
    );
    expect(Number(salida)).toBeGreaterThan(0);
  });
});
