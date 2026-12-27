import { exposureEv100 } from "@aeronautic/core";
import {
  Gunfire,
  GunfireMuzzle,
  type GunfireHandle,
} from "@aeronautic/gunfire/react";
import { type FC, type RefObject, useEffect } from "react";
import { playOnce, useFlyingFighter } from "../shared/fighter";
import { useClips } from "../shared/model";
import type { GunSettings } from "./gun-controls";

/** The last of the daylight, in cd/m² on the smoke. */
const DUSK_LUMINANCE = 60;

type FiringFighterProps = {
  gunfire: RefObject<GunfireHandle | null>;
  settings: GunSettings;
};

/** The fighter with its gun out, firing from the model's own marker. */
export const FiringFighter: FC<FiringFighterProps> = ({
  gunfire,
  settings,
}) => {
  const { scene, animations } = useFlyingFighter();
  const actions = useClips(animations, scene);
  const exposure = exposureEv100(settings.ev100);

  useEffect(() => {
    const deploy = actions.get("ANIM_Gun_Deploy");

    if (deploy) playOnce(deploy);
  }, [actions]);

  return (
    <>
      <primitive object={scene} />
      <Gunfire
        ref={gunfire}
        tracerEvery={settings.tracerEvery}
        shutterSeconds={settings.shutterSeconds}
        smokeSquareMetersPerSecond={settings.smoke}
        timeScale={settings.timeScale}
        exposure={exposure}
        sunIntensity={DUSK_LUMINANCE * exposure}
        skyIntensity={DUSK_LUMINANCE * exposure}
      >
        <GunfireMuzzle target={scene.getObjectByName("FX_Gun_Muzzle_R")} />
      </Gunfire>
      {/* The same sky on the airframe: a luminance's light, over a half sphere */}
      <hemisphereLight
        args={["#a9bddf", "#2a2c36", Math.PI * DUSK_LUMINANCE * exposure]}
      />
    </>
  );
};
