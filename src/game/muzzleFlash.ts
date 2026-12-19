import * as THREE from 'three';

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

  const material = new THREE.MeshBasicMaterial({
    color: 0xffb020,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMaterial = material.clone();
  coreMaterial.color.set(0xfff3b0);
  const flameGeometry = new THREE.ConeGeometry(0.09, 0.42, 7, 1, true);
  flameGeometry.rotateX(Math.PI / 2); // point along +Z
  flameGeometry.translate(0, 0, 0.21);
  const coreGeometry = new THREE.OctahedronGeometry(0.09, 0);

  const flame = new THREE.Group();
  flame.add(new THREE.Mesh(flameGeometry, material), new THREE.Mesh(coreGeometry, coreMaterial));
  flame.visible = false;
  // The light stays in the scene and only changes intensity: toggling it would recompile shaders
  const light = new THREE.PointLight(0xffa640, 0, 5, 2);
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
      flame.visible = strength > 0;
      light.intensity = strength * 6;
      if (strength > 0) {
        flame.rotation.z = Math.random() * Math.PI * 2;
        flame.scale.setScalar(0.75 + Math.random() * 0.5);
      }
    },
    dispose() {
      hand.remove(anchor);
      flameGeometry.dispose();
      coreGeometry.dispose();
      material.dispose();
      coreMaterial.dispose();
    },
  };
}
