import {
  type AnimationClip,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** A jet of a few boxes, flying along -Z: cheap, and never a download. */
export const buildJet = (): Group => {
  const jet = new Group();
  const metal = new MeshStandardMaterial({ color: 0x8a919b, roughness: 0.6 });
  const add = (geometry: BoxGeometry | CylinderGeometry) => {
    const mesh = new Mesh(geometry, metal);

    jet.add(mesh);

    return mesh;
  };

  add(new CylinderGeometry(0.8, 0.8, 10, 24)).rotation.x = Math.PI / 2;

  const nose = add(new ConeGeometry(0.8, 4, 24));

  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -7;
  add(new BoxGeometry(12, 0.18, 3.2)).position.z = 1;
  add(new BoxGeometry(5, 0.12, 1.4)).position.z = 4.4;
  add(new BoxGeometry(0.12, 2.2, 1.8)).position.set(0, 1.6, 4);

  return jet;
};

/** The docs' fighter: its scene, its clips, and its nodes by name. */
export const loadFighter = async (): Promise<{
  scene: Object3D;
  animations: AnimationClip[];
  node: (name: string) => Object3D;
}> => {
  const loader = new GLTFLoader();

  loader.setMeshoptDecoder(MeshoptDecoder);

  const { scene, animations } = await loader.loadAsync(
    `${import.meta.env.BASE_URL}fighter.glb`,
  );

  scene.traverse((node) => {
    if (node.userData.visible_default === false) node.visible = false;
  });

  return {
    scene,
    animations,
    node: (name) => {
      const found = scene.getObjectByName(name);

      if (!found) throw new Error(`The fighter has no node named ${name}`);

      return found;
    },
  };
};
