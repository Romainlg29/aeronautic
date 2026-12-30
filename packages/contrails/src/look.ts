import { linearRgb } from "@aeronautic/core";
import type { Contrails } from "./Contrails";

/**
 * Hand the light to the shader.
 * @param effect Whose it is: the contrails, or the missiles' smoke
 * @internal
 */
export const writeLook = (effect: Pick<Contrails, "_look" | "uniforms">) => {
  const { _look: look, uniforms } = effect;

  uniforms.sun.value
    .fromArray(linearRgb(look.sunColor))
    .multiplyScalar(look.sunIntensity);
  uniforms.sky.value
    .fromArray(linearRgb(look.skyColor))
    .multiplyScalar(look.skyIntensity);
  uniforms.exposure.value = look.exposure;
  uniforms.anisotropy.value = Math.min(Math.max(look.anisotropy, -0.95), 0.95);
};
