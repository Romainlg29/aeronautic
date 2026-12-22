import type { Contrails } from "./Contrails";
import { linearRgb } from "./linearRgb";

/**
 * Hand the light to the shader.
 * @param contrails Whose it is
 * @internal
 */
export const writeLook = (contrails: Contrails) => {
  const { _look: look, uniforms } = contrails;

  uniforms.sun.value
    .fromArray(linearRgb(look.sunColor))
    .multiplyScalar(look.sunIntensity);
  uniforms.sky.value
    .fromArray(linearRgb(look.skyColor))
    .multiplyScalar(look.skyIntensity);
  uniforms.exposure.value = look.exposure;
  uniforms.anisotropy.value = Math.min(Math.max(look.anisotropy, -0.95), 0.95);
};
