import * as THREE from 'three';
import { getMuzzleStarTexture, getSoftGlowTexture } from './vfx3d';

/**
 * Muzzle flash for a skinned GLB hero whose gun is skinned to the right hand.
 * The muzzle is located from the mesh itself: of all right-hand vertices in bind pose,
 * the most forward (+Z) ones are the barrel tip and the rearmost ones the stock.
 */
export interface MuzzleFlash {
  /** Call every frame; strength 0 hides the flash, 1 is the moment of the shot */
  update: (strength: number) => void;
  /** Call before the animation mixer updates: undoes last frame's aim rotation */
  restorePose: () => void;
  /** Call after the mixer: turns the torso so the barrel points along `direction` (world, unit) */
  aimAlong: (direction: THREE.Vector3) => void;
  /** World position of the barrel tip */
  getMuzzlePosition: (target: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

export function attachMuzzleFlash(model: THREE.Object3D): MuzzleFlash | null {
  let mesh: THREE.SkinnedMesh | null = null;
  model.traverse((o) => {
    if (!mesh && (o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
  });
  if (!mesh) return null;
  const skinned = mesh as THREE.SkinnedMesh;
  const bones = skinned.skeleton.bones;
  const handIndex = bones.findIndex((b) => /RightHand$/i.test(b.name));
  if (handIndex < 0) return null;

  const position = skinned.geometry.getAttribute('position');
  const skinIndex = skinned.geometry.getAttribute('skinIndex');
  const skinWeight = skinned.geometry.getAttribute('skinWeight');
  const muzzle = new THREE.Vector3(0, 0, -Infinity);
  const stock = new THREE.Vector3(0, 0, Infinity);
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    let weight = 0;
    for (let k = 0; k < 4; k++) {
      if (skinIndex.getComponent(i, k) === handIndex) weight += skinWeight.getComponent(i, k);
    }
    if (weight < 0.99) continue;
    v.fromBufferAttribute(position, i).applyMatrix4(skinned.bindMatrix);
    if (v.z > muzzle.z) muzzle.copy(v);
    if (v.z < stock.z) stock.copy(v);
  }
  if (!Number.isFinite(muzzle.z)) return null;

  // Convert from bind space into the hand bone's local space so the flash follows the gun
  const hand = bones[handIndex];
  const toHand = skinned.skeleton.boneInverses[handIndex];
  const tip = muzzle.applyMatrix4(toHand);
  const barrel = tip.clone().sub(stock.applyMatrix4(toHand)).normalize();

  model.updateWorldMatrix(true, true);
  const worldScale = hand.getWorldScale(new THREE.Vector3()).x || 1;

  const anchor = new THREE.Group();
  anchor.position.copy(tip);
  anchor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), barrel);
  anchor.scale.setScalar(1 / worldScale);

  const starTex = getMuzzleStarTexture();
  const glowTex = getSoftGlowTexture();

  const streakMaterial = new THREE.MeshBasicMaterial({
    map: starTex,
    color: new THREE.Color(1.9, 1.32, 0.55), // HDR boost for selective bloom
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const coreMaterial = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: new THREE.Color(2.4, 2.25, 1.8), // Blazing incandescent core
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  // Crossed axial flash blades along +Z + front radial star burst
  const bladeHGeo = new THREE.PlaneGeometry(0.46, 0.28);
  bladeHGeo.rotateY(Math.PI / 2);
  bladeHGeo.translate(0, 0, 0.22);

  const bladeVGeo = new THREE.PlaneGeometry(0.46, 0.28);
  bladeVGeo.rotateY(Math.PI / 2);
  bladeVGeo.rotateZ(Math.PI / 2);
  bladeVGeo.translate(0, 0, 0.22);

  const frontBurstGeo = new THREE.PlaneGeometry(0.36, 0.36);
  frontBurstGeo.translate(0, 0, 0.06);

  const coreGlowGeo = new THREE.PlaneGeometry(0.24, 0.24);
  coreGlowGeo.translate(0, 0, 0.08);

  const flame = new THREE.Group();
  flame.add(
    new THREE.Mesh(bladeHGeo, streakMaterial),
    new THREE.Mesh(bladeVGeo, streakMaterial),
    new THREE.Mesh(frontBurstGeo, streakMaterial),
    new THREE.Mesh(coreGlowGeo, coreMaterial)
  );
  flame.visible = false;
  // The light stays in the scene and only changes intensity: toggling it would recompile shaders
  const light = new THREE.PointLight(0xffa94d, 0, 7.5, 2);
  anchor.add(flame, light);
  hand.add(anchor);

  // Torso bones share the correction; the neck takes it back so the head keeps its animated look
  const findBone = (name: string) => bones.find((b) => new RegExp(`${name}$`, 'i').test(b.name));
  const spine = ['Spine', 'Spine1', 'Spine2'].map(findBone).filter((b): b is THREE.Bone => !!b);
  const neck = findBone('Neck');
  const posed = neck ? [...spine, neck] : spine;
  const saved = posed.map(() => new THREE.Quaternion());
  let isPosed = false;

  const barrelWorld = new THREE.Vector3();
  const correction = new THREE.Quaternion();
  const step = new THREE.Quaternion();
  const parentWorld = new THREE.Quaternion();
  const identity = new THREE.Quaternion();

  // Apply a world-space rotation to a bone
  const rotateInWorld = (bone: THREE.Object3D, rotation: THREE.Quaternion) => {
    bone.parent!.getWorldQuaternion(parentWorld);
    const local = parentWorld.clone().invert().multiply(rotation).multiply(parentWorld);
    bone.quaternion.premultiply(local);
  };

  return {
    restorePose() {
      if (!isPosed) return;
      posed.forEach((b, i) => b.quaternion.copy(saved[i]));
      isPosed = false;
    },
    aimAlong(direction: THREE.Vector3) {
      if (!spine.length) return;
      posed.forEach((b, i) => saved[i].copy(b.quaternion));
      isPosed = true;
      anchor.getWorldQuaternion(parentWorld);
      barrelWorld.set(0, 0, 1).applyQuaternion(parentWorld);
      correction.setFromUnitVectors(barrelWorld, direction);
      step.slerpQuaternions(identity, correction, 1 / spine.length);
      for (const bone of spine) rotateInWorld(bone, step);
      if (neck) rotateInWorld(neck, correction.invert());
    },
    getMuzzlePosition(target: THREE.Vector3) {
      return anchor.getWorldPosition(target);
    },
    update(strength: number) {
      flame.visible = strength > 0.02;
      light.intensity = strength * 5.2;
      if (strength > 0.02) {
        flame.rotation.z = Math.random() * Math.PI * 2;
        const s = (0.72 + Math.random() * 0.45) * (0.65 + strength * 0.45);
        flame.scale.setScalar(s);
        streakMaterial.opacity = Math.min(1, strength * 1.15);
        coreMaterial.opacity = Math.min(1, strength * 1.2);
      }
    },
    dispose() {
      hand.remove(anchor);
      bladeHGeo.dispose();
      bladeVGeo.dispose();
      frontBurstGeo.dispose();
      coreGlowGeo.dispose();
      streakMaterial.dispose();
      coreMaterial.dispose();
    },
  };
}
