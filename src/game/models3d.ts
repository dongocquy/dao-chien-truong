import * as THREE from 'three';
import { DungeonThemeId } from '../../shared/systemConfig';
import { DUNGEON_THEME_PALETTES } from './dungeon';
import { EnemyKind, WeaponId } from './types';
import { WorldProp } from './worldMap';

export interface CommandoRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  upperBody: THREE.Group;
  weaponPivot: THREE.Group;
  weapons: Record<WeaponId, THREE.Group>;
  minigunBarrel: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  shieldSphere: THREE.Mesh;
  volcanicRing: THREE.Mesh;
  overdriveRing: THREE.Mesh;
  helmetMat: THREE.MeshStandardMaterial;
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  bootsMat: THREE.MeshStandardMaterial;
}

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  turret?: THREE.Object3D;
  coreMesh?: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  flashMats: THREE.MeshStandardMaterial[];
  baseEmissive: number[];
  baseScale: number;
}

export interface CompanionDroneRig {
  root: THREE.Group;
  body: THREE.Group;
  rotors: THREE.Object3D[];
  muzzleFlash: THREE.Mesh;
  tierMat: THREE.MeshStandardMaterial;
}

export interface RobotDogRig {
  root: THREE.Group;
  body: THREE.Group;
  legs: THREE.Object3D[];
  turret: THREE.Group;
  muzzleFlash: THREE.Mesh;
  tierMat: THREE.MeshStandardMaterial;
}

export interface CavePortalRig {
  root: THREE.Group;
  vortex: THREE.Mesh;
  outerRing: THREE.Mesh;
  beacon: THREE.Mesh;
}

export interface ProceduralTextureSet {
  terrain: THREE.CanvasTexture;
  caveFloor: THREE.CanvasTexture;
  bunkerFloor: THREE.CanvasTexture;
  rockWall: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function createCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  const terrain = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#a8b0a0';
      ctx.fillRect(0, 0, s, s);
      // Subtle organic terrain grain & tactical turf micro-variation
      for (let i = 0; i < 900; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
        const px = Math.abs(x) * s;
        const py = Math.abs(y) * s;
        const bright = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
        ctx.fillStyle = bright;
        ctx.fillRect(px, py, 3 + (i % 5), 3 + ((i * 3) % 4));
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.045)';
      ctx.lineWidth = 1;
      for (let g = 0; g < s; g += 32) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(s, g);
        ctx.stroke();
      }
    },
    1,
    1,
    maxAniso
  );

  const caveFloor = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6c6862';
      ctx.fillRect(0, 0, s, s);
      // Fractured stone flagstones & mineral dust
      for (let i = 0; i < 650; i++) {
        const px = Math.abs((Math.sin(i * 19.13) * 19412.7) % 1) * s;
        const py = Math.abs((Math.sin(i * 41.71) * 19412.7) % 1) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(px, py, 5 + (i % 9), 4 + (i % 7));
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const sx = (i * 53) % s;
        const sy = (i * 97) % s;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 26, sy + 18);
        ctx.lineTo(sx + 48, sy + 6);
        ctx.stroke();
      }
    },
    10,
    14,
    maxAniso
  );

  const bunkerFloor = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#4f5866';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#2b323d';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.strokeRect(2, s / 2, s - 4, 2);
      ctx.strokeRect(s / 2, 2, 2, s - 4);
      // Diamond tread marks
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      for (let y = 16; y < s; y += 24) {
        for (let x = 16; x < s; x += 24) {
          ctx.fillRect(x - 4, y - 1, 8, 2);
          ctx.fillRect(x - 1, y - 4, 2, 8);
        }
      }
      // Subtle yellow hazard corner trim
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.fillRect(8, 8, 24, 5);
      ctx.fillRect(s - 32, s - 13, 24, 5);
    },
    10,
    14,
    maxAniso
  );

  const rockWall = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#5c5852';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 18) {
        ctx.fillStyle = y % 36 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(0, y, s, 9);
      }
      for (let i = 0; i < 400; i++) {
        const px = Math.abs((Math.sin(i * 33.7) * 9931.1) % 1) * s;
        const py = Math.abs((Math.sin(i * 71.3) * 9931.1) % 1) * s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.18)';
        ctx.fillRect(px, py, 6, 4);
      }
    },
    8,
    2,
    maxAniso
  );

  const contactShadow = createCanvasTexture(
    128,
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(0,0,0,0.52)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    1,
    1,
    1
  );
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return { terrain, caveFloor, bunkerFloor, rockWall, contactShadow };
}

function addShadowDisc(parent: THREE.Object3D, shadowTex: THREE.Texture, radius: number): void {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  parent.add(disc);
}

// --- HERO COMMANDO 3D MODEL (12+ Composite Parts, 4 Distinct 3D Weapons) ---

export function buildCommandoModel(shadowTex: THREE.Texture): CommandoRig {
  const root = new THREE.Group();
  addShadowDisc(root, shadowTex, 0.85);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.45, metalness: 0.25 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.62, metalness: 0.12 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78, metalness: 0.05 });
  const bootsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdba67c, roughness: 0.68, metalness: 0.02 });
  const armorMetalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.28, metalness: 0.78 });
  const headbandMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    metalness: 0.05,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.8,
    roughness: 0.15,
    metalness: 0.85,
  });

  // Articulated Legs
  const makeLeg = (xOff: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.72, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.26), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    leg.add(thigh);
    const kneepad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.29), armorMetalMat);
    kneepad.position.set(0, -0.4, 0.02);
    leg.add(kneepad);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.34), bootsMat);
    boot.position.set(0, -0.57, 0.04);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };

  const leftLeg = makeLeg(-0.18);
  const rightLeg = makeLeg(0.18);
  bodyPivot.add(leftLeg, rightLeg);

  // Upper Body
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.72, 0);
  bodyPivot.add(upperBody);

  // Tactical Belt & Pouches
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.38), bootsMat);
  belt.position.y = 0.07;
  upperBody.add(belt);

  // Armored Vest / Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.36), jacketMat);
  torso.position.y = 0.44;
  torso.castShadow = true;
  upperBody.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.41), armorMetalMat);
  chestPlate.position.set(0, 0.46, 0.01);
  upperBody.add(chestPlate);

  // Tactical Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.22), bootsMat);
  pack.position.set(0, 0.46, -0.26);
  pack.castShadow = true;
  upperBody.add(pack);
  const packLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.06, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.5 })
  );
  packLight.position.set(0, 0.62, -0.37);
  upperBody.add(packLight);

  // Shoulder Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.24, 0.22, 0.36);
  const leftPauldron = new THREE.Mesh(pauldronGeo, armorMetalMat);
  leftPauldron.position.set(-0.42, 0.66, 0);
  const rightPauldron = new THREE.Mesh(pauldronGeo, armorMetalMat);
  rightPauldron.position.set(0.42, 0.66, 0);
  upperBody.add(leftPauldron, rightPauldron);

  // Head + Contra Red Headband + Helmet + Tactical Visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.86, 0);
  upperBody.add(headGroup);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), skinMat);
  face.position.y = 0.14;
  face.castShadow = true;
  headGroup.add(face);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.42), helmetMat);
  helmet.position.set(0, 0.26, -0.01);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const band = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.07, 0.43), headbandMat);
  band.position.set(0, 0.18, 0);
  headGroup.add(band);

  // Trailing Contra headband tails on back of helmet
  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.04), headbandMat);
  tail1.position.set(-0.07, 0.08, -0.24);
  tail1.rotation.x = 0.35;
  const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.04), headbandMat);
  tail2.position.set(0.06, 0.1, -0.23);
  tail2.rotation.x = 0.25;
  headGroup.add(tail1, tail2);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.08), visorMat);
  visor.position.set(0, 0.14, 0.18);
  headGroup.add(visor);

  // Arms + Weapon Mount (facing +Z in local space)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.32, 0.52, 0.16);
  upperBody.add(weaponPivot);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.46), jacketMat);
  rightArm.position.set(0.04, 0, 0.12);
  weaponPivot.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.48), jacketMat);
  leftArm.position.set(-0.46, -0.02, 0.22);
  leftArm.rotation.y = 0.48;
  weaponPivot.add(leftArm);

  // Build 4 Distinct Multi-Part 3D Firearms
  const gunDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.82 });
  const gunSteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.25, metalness: 0.88 });

  // R: M41 Assault Rifle
  const wR = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.72), gunDarkMat);
  rBody.position.set(0, 0, 0.36);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 8), gunSteelMat);
  rBarrel.rotation.x = Math.PI / 2;
  rBarrel.position.set(0, 0.02, 0.84);
  const rScope = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.28), gunSteelMat);
  rScope.position.set(0, 0.13, 0.34);
  const rStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.04, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.6 })
  );
  rStripe.position.set(0, 0.04, 0.48);
  wR.add(rBody, rBarrel, rScope, rStripe);

  // S: Heavy Spread Cannon
  const wS = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.68), gunDarkMat);
  sBody.position.set(0, 0, 0.34);
  const sMuzzle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.34), gunSteelMat);
  sMuzzle.position.set(0, 0.02, 0.74);
  const sCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xdc2626, emissiveIntensity: 1.0 })
  );
  sCore.position.set(0, 0.05, 0.44);
  wS.add(sBody, sMuzzle, sCore);

  // M: Rotary Minigun
  const wM = new THREE.Group();
  const mDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.38, 10), gunDarkMat);
  mDrum.rotation.x = Math.PI / 2;
  mDrum.position.set(0, -0.04, 0.32);
  const minigunBarrel = new THREE.Group();
  minigunBarrel.position.set(0, 0.02, 0.78);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), gunSteelMat);
    b.rotation.x = Math.PI / 2;
    b.position.set(Math.cos(ang) * 0.065, Math.sin(ang) * 0.065, 0);
    minigunBarrel.add(b);
  }
  const mCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.06, 10),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.7 })
  );
  mCollar.rotation.x = Math.PI / 2;
  mCollar.position.z = 0.22;
  minigunBarrel.add(mCollar);
  wM.add(mDrum, minigunBarrel);

  // L: Plasma Rail Laser
  const wL = new THREE.Group();
  const lChassis = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.76), gunDarkMat);
  lChassis.position.set(0, 0, 0.38);
  const lRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.82), gunSteelMat);
  lRailTop.position.set(0, 0.09, 0.74);
  const lRailBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.82), gunSteelMat);
  lRailBot.position.set(0, -0.07, 0.74);
  const lPlasma = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.07, 0.78),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 2.0 })
  );
  lPlasma.position.set(0, 0.01, 0.72);
  wL.add(lChassis, lRailTop, lRailBot, lPlasma);

  const weapons: Record<WeaponId, THREE.Group> = { R: wR, S: wS, M: wM, L: wL };
  wS.visible = false;
  wM.visible = false;
  wL.visible = false;
  weaponPivot.add(wR, wS, wM, wL);

  // Muzzle Flash Star
  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
  );
  muzzleFlash.position.set(0, 0.02, 1.24);
  muzzleFlash.visible = false;
  weaponPivot.add(muzzleFlash);

  // Arctic 4pc Energy Shield Bubble
  const shieldSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      wireframe: true,
      depthWrite: false,
    })
  );
  shieldSphere.position.y = 1.05;
  shieldSphere.visible = false;
  root.add(shieldSphere);

  // Volcanic 4pc Ground Aura Ring
  const volcanicRing = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 1.85, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  volcanicRing.rotation.x = -Math.PI / 2;
  volcanicRing.position.y = 0.06;
  volcanicRing.visible = false;
  root.add(volcanicRing);

  // Overdrive Golden Ring
  const overdriveRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.28, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  overdriveRing.rotation.x = -Math.PI / 2;
  overdriveRing.position.y = 0.08;
  overdriveRing.visible = false;
  root.add(overdriveRing);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    upperBody,
    weaponPivot,
    weapons,
    minigunBarrel,
    muzzleFlash,
    shieldSphere,
    volcanicRing,
    overdriveRing,
    helmetMat,
    jacketMat,
    pantsMat,
    bootsMat,
  };
}

// --- COMPANIONS: DRONE FALCON-D1 & ROBOT DOG K9-IRON ---

export function buildDroneModel(shadowTex: THREE.Texture): CompanionDroneRig {
  const root = new THREE.Group();
  addShadowDisc(root, shadowTex, 0.5);

  const body = new THREE.Group();
  root.add(body);

  const tierMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.7 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.0,
  });

  const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), tierMat);
  hull.scale.set(1.2, 0.65, 1.3);
  hull.castShadow = true;
  body.add(hull);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeMat);
  eye.position.set(0, 0, 0.34);
  body.add(eye);

  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6), darkMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, -0.18, 0.24);
  body.add(gun);

  const rotors: THREE.Object3D[] = [];
  const offsets: [number, number][] = [
    [-0.42, -0.32],
    [0.42, -0.32],
    [-0.42, 0.32],
    [0.42, 0.32],
  ];
  for (const [ox, oz] of offsets) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.06), darkMat);
    arm.position.set(ox * 0.5, 0.04, oz * 0.5);
    arm.rotation.y = Math.atan2(ox, oz);
    body.add(arm);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.02, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.6 })
    );
    blade.position.set(ox, 0.1, oz);
    body.add(blade);
    rotors.push(blade);
  }

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  muzzleFlash.position.set(0, -0.18, 0.52);
  muzzleFlash.visible = false;
  body.add(muzzleFlash);

  return { root, body, rotors, muzzleFlash, tierMat };
}

export function buildRobotDogModel(shadowTex: THREE.Texture): RobotDogRig {
  const root = new THREE.Group();
  addShadowDisc(root, shadowTex, 0.62);

  const body = new THREE.Group();
  root.add(body);

  const tierMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.75 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.92), tierMat);
  chassis.position.set(0, 0.54, 0);
  chassis.castShadow = true;
  body.add(chassis);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.36), darkMat);
  head.position.set(0, 0.72, 0.52);
  head.castShadow = true;
  body.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.06), visorMat);
  visor.position.set(0, 0.74, 0.7);
  body.add(visor);

  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), tierMat);
  earL.position.set(-0.12, 0.9, 0.48);
  const earR = earL.clone();
  earR.position.x = 0.12;
  body.add(earL, earR);

  const legs: THREE.Object3D[] = [];
  const legPos: [number, number][] = [
    [-0.22, 0.32],
    [0.22, 0.32],
    [-0.22, -0.32],
    [0.22, -0.32],
  ];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.48, lz);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.48, 0.15), darkMat);
    shin.position.y = -0.24;
    shin.castShadow = true;
    leg.add(shin);
    body.add(leg);
    legs.push(leg);
  }

  const turret = new THREE.Group();
  turret.position.set(0, 0.76, -0.05);
  const gunBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.14, 8), darkMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 6), tierMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, 0.28);
  turret.add(gunBase, barrel);
  body.add(turret);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  muzzleFlash.position.set(0, 0.04, 0.62);
  muzzleFlash.visible = false;
  turret.add(muzzleFlash);

  return { root, body, legs, turret, muzzleFlash, tierMat };
}

// --- ENEMIES & BOSSES (10 Distinct Composite 3D Archetypes) ---

export function buildEnemyModel(
  kind: EnemyKind,
  isElite: boolean,
  shadowTex: THREE.Texture
): EnemyRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const flashMats: THREE.MeshStandardMaterial[] = [];
  const baseEmissive: number[] = [];
  const makeMat = (params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial(params);
    flashMats.push(m);
    baseEmissive.push(m.emissive.getHex());
    return m;
  };

  let leftLeg: THREE.Object3D | undefined;
  let rightLeg: THREE.Object3D | undefined;
  let turret: THREE.Object3D | undefined;
  let coreMesh: THREE.Mesh | undefined;
  let barHeight = 2.45;
  let baseScale = isElite ? 1.18 : 1.0;

  const eliteTrimHex = 0xfbbf24;

  if (kind === 'soldier' || kind === 'flamer' || kind === 'sniper') {
    const armorColor =
      kind === 'flamer' ? 0xc2410c : kind === 'sniper' ? 0x334155 : isElite ? 0x991b1b : 0x7f1d1d;
    const accentColor =
      kind === 'flamer' ? 0xf97316 : kind === 'sniper' ? 0x38bdf8 : isElite ? eliteTrimHex : 0xef4444;

    const armorMat = makeMat({ color: armorColor, roughness: 0.55, metalness: 0.25 });
    const darkMat = makeMat({ color: 0x1e293b, roughness: 0.72, metalness: 0.2 });
    const eyeMat = makeMat({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.5 });

    leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), darkMat);
    leftLeg.position.set(-0.18, 0.36, 0);
    leftLeg.castShadow = true;
    rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), darkMat);
    rightLeg.position.set(0.18, 0.36, 0);
    rightLeg.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.38), armorMat);
    torso.position.y = 1.05;
    torso.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), armorMat);
    head.position.y = 1.62;
    head.castShadow = true;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.08), eyeMat);
    visor.position.set(0, 1.64, 0.18);

    const gunLen = kind === 'sniper' ? 1.15 : 0.78;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, gunLen), darkMat);
    gun.position.set(0.36, 1.12, 0.34);

    body.add(leftLeg, rightLeg, torso, head, visor, gun);

    if (kind === 'flamer') {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 8), eyeMat);
      tank.position.set(0, 1.12, -0.32);
      body.add(tank);
    }
    addShadowDisc(root, shadowTex, 0.8);
  } else if (kind === 'turret') {
    const baseMat = makeMat({ color: 0x334155, roughness: 0.45, metalness: 0.75 });
    const headMat = makeMat({ color: isElite ? 0xb45309 : 0x64748b, roughness: 0.3, metalness: 0.8 });
    const glowMat = makeMat({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 });

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.62, 8), baseMat);
    pedestal.position.y = 0.31;
    pedestal.castShadow = true;
    body.add(pedestal);

    turret = new THREE.Group();
    turret.position.y = 0.92;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.86), headMat);
    head.castShadow = true;
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.96, 8), baseMat);
    b1.rotation.x = Math.PI / 2;
    b1.position.set(-0.2, 0.04, 0.64);
    const b2 = b1.clone();
    b2.position.x = 0.2;
    const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.1), glowMat);
    sensor.position.set(0, 0.14, 0.44);
    turret.add(head, b1, b2, sensor);
    body.add(turret);
    barHeight = 2.05;
    addShadowDisc(root, shadowTex, 1.0);
  } else if (kind === 'heavy_mech' || kind === 'frost_golem') {
    const isFrost = kind === 'frost_golem';
    const mainMat = makeMat({
      color: isFrost ? 0x38bdf8 : 0x475569,
      roughness: isFrost ? 0.22 : 0.38,
      metalness: isFrost ? 0.35 : 0.78,
    });
    const trimMat = makeMat({
      color: isFrost ? 0xe0f2fe : 0xdc2626,
      emissive: isFrost ? 0x0284c7 : 0x991b1b,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.5,
    });

    leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.44), mainMat);
    leftLeg.position.set(-0.42, 0.52, 0);
    leftLeg.castShadow = true;
    rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.44), mainMat);
    rightLeg.position.set(0.42, 0.52, 0);
    rightLeg.castShadow = true;

    const torso = new THREE.Mesh(
      isFrost ? new THREE.DodecahedronGeometry(0.84, 0) : new THREE.BoxGeometry(1.26, 1.05, 0.92),
      mainMat
    );
    torso.position.y = 1.56;
    torso.castShadow = true;

    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.62), trimMat);
    shoulderL.position.set(-0.82, 1.88, 0);
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 0.82;

    const cannonL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.15, 8), mainMat);
    cannonL.rotation.x = Math.PI / 2;
    cannonL.position.set(-0.84, 1.44, 0.54);
    const cannonR = cannonL.clone();
    cannonR.position.x = 0.84;

    coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), trimMat);
    coreMesh.position.set(0, 1.62, 0.48);

    body.add(leftLeg, rightLeg, torso, shoulderL, shoulderR, cannonL, cannonR, coreMesh);
    barHeight = 3.1;
    addShadowDisc(root, shadowTex, 1.35);
  } else if (kind === 'magma_tank') {
    const hullMat = makeMat({ color: 0x3f2e2b, roughness: 0.48, metalness: 0.72 });
    const lavaMat = makeMat({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.5 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.62, 1.88), hullMat);
    hull.position.y = 0.44;
    hull.castShadow = true;
    const treadL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 2.02), makeMat({ color: 0x18181b, roughness: 0.85 }));
    treadL.position.set(-0.76, 0.24, 0);
    const treadR = treadL.clone();
    treadR.position.x = 0.76;

    turret = new THREE.Group();
    turret.position.y = 0.92;
    const turHead = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 1.05), hullMat);
    turHead.castShadow = true;
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.48, 8), hullMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, 0.04, 0.92);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.32), lavaMat);
    vent.position.set(0, 0.28, -0.18);
    turret.add(turHead, cannon, vent);

    body.add(hull, treadL, treadR, turret);
    barHeight = 2.4;
    addShadowDisc(root, shadowTex, 1.45);
  } else if (kind === 'supply_drone') {
    const goldMat = makeMat({ color: 0xfbbf24, roughness: 0.22, metalness: 0.88 });
    const darkMat = makeMat({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 1.15), goldMat);
    hull.position.y = 1.4;
    hull.castShadow = true;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.42), darkMat);
    wingL.position.set(-0.76, 1.48, 0);
    const wingR = wingL.clone();
    wingR.position.x = 0.76;
    coreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      makeMat({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
    );
    coreMesh.position.set(0, 1.4, 0.64);
    body.add(hull, wingL, wingR, coreMesh);
    barHeight = 2.6;
    addShadowDisc(root, shadowTex, 0.95);
  } else {
    // zone_boss & rim_overlord (Colossal Multi-Part 3D Boss)
    const isRim = kind === 'rim_overlord';
    baseScale = isRim ? 1.42 : 1.24;
    const hullMat = makeMat({
      color: isRim ? 0x1f1428 : 0x3b1518,
      roughness: 0.28,
      metalness: 0.84,
    });
    const glowHex = isRim ? 0xc084fc : 0xef4444;
    const glowMat = makeMat({
      color: glowHex,
      emissive: glowHex,
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.5,
    });

    leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.28, 0.56), hullMat);
    leftLeg.position.set(-0.62, 0.64, 0);
    leftLeg.castShadow = true;
    rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.28, 0.56), hullMat);
    rightLeg.position.set(0.62, 0.64, 0);
    rightLeg.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.38, 1.18), hullMat);
    torso.position.y = 1.94;
    torso.castShadow = true;

    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.85, 6), glowMat);
    crown.position.set(0, 3.02, 0);

    const podL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 1.05), hullMat);
    podL.position.set(-1.22, 2.28, 0.08);
    const podR = podL.clone();
    podR.position.x = 1.22;

    const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.65, 8), hullMat);
    railL.rotation.x = Math.PI / 2;
    railL.position.set(-1.22, 1.82, 0.88);
    const railR = railL.clone();
    railR.position.x = 1.22;

    coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMat);
    coreMesh.position.set(0, 2.02, 0.66);

    body.add(leftLeg, rightLeg, torso, crown, podL, podR, railL, railR, coreMesh);
    barHeight = 3.85;
    addShadowDisc(root, shadowTex, 2.1);
  }

  // Elite golden halo ring on ground
  if (isElite && kind !== 'zone_boss' && kind !== 'rim_overlord') {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.06, 20),
      new THREE.MeshBasicMaterial({
        color: eliteTrimHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    root.add(halo);
  }

  // World-space floating HP bar (always faces camera in renderer)
  const barWidth = kind === 'zone_boss' || kind === 'rim_overlord' ? 2.4 : 1.25;
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barWidth, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBarBg.position.y = barHeight;

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(barWidth - 0.06, 0.1),
    new THREE.MeshBasicMaterial({
      color: kind === 'zone_boss' || kind === 'rim_overlord' ? 0xf59e0b : 0xef4444,
      side: THREE.DoubleSide,
    })
  );
  hpBarFill.position.z = 0.01;
  hpBarBg.add(hpBarFill);
  root.add(hpBarBg);

  body.scale.setScalar(baseScale);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    turret,
    coreMesh,
    hpBarBg,
    hpBarFill,
    flashMats,
    baseEmissive,
    baseScale,
  };
}

// --- NPCs, CAVE PORTALS & BOSS TREASURE CHEST ---

export function buildNpcModel(accentHex: string, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addShadowDisc(g, shadowTex, 0.78);

  const accentColor = new THREE.Color(accentHex);
  const coatMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.58, metalness: 0.18 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b188, roughness: 0.65 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.28), darkMat);
  legs.position.y = 0.36;
  legs.castShadow = true;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.36), coatMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
  head.position.y = 1.62;
  head.castShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.44), coatMat);
  cap.position.set(0, 1.82, 0.04);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 0.96, 24),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.6,
    })
  );
  marker.position.y = 2.45;
  marker.name = 'npc_marker';

  g.add(legs, torso, head, cap, ring, marker);
  return g;
}

export function buildCavePortalModel(theme: DungeonThemeId, shadowTex: THREE.Texture): CavePortalRig {
  const palette = DUNGEON_THEME_PALETTES[theme] ?? DUNGEON_THEME_PALETTES.stone_cave;
  const root = new THREE.Group();
  addShadowDisc(root, shadowTex, 3.2);

  const rockMat = new THREE.MeshStandardMaterial({
    color: palette.wallColor,
    roughness: 0.88,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.accentColor,
    emissive: palette.accentColor,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.5,
  });

  // Dramatic rocky cave entrance archway (composite 9-part rock formation)
  const leftPillar = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 0), rockMat);
  leftPillar.scale.set(0.95, 2.25, 1.15);
  leftPillar.position.set(-2.25, 1.95, 0);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;

  const rightPillar = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 0), rockMat);
  rightPillar.scale.set(0.95, 2.25, 1.15);
  rightPillar.position.set(2.25, 1.95, 0);
  rightPillar.rotation.y = 1.2;
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;

  const lintel = new THREE.Mesh(new THREE.DodecahedronGeometry(2.05, 0), rockMat);
  lintel.scale.set(1.85, 0.72, 1.12);
  lintel.position.set(0, 4.35, 0);
  lintel.castShadow = true;

  const backDark = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 4.0, 0.8),
    new THREE.MeshBasicMaterial({ color: 0x05070b })
  );
  backDark.position.set(0, 2.0, -0.55);

  // Glowing portal crystals flanking cave mouth
  const cryL = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), trimMat);
  cryL.scale.set(0.65, 1.8, 0.65);
  cryL.position.set(-2.35, 0.9, 1.15);
  cryL.rotation.z = 0.25;
  const cryR = cryL.clone();
  cryR.position.x = 2.35;
  cryR.rotation.z = -0.25;

  // Swirling Energy Vortex inside the cave mouth
  const vortex = new THREE.Mesh(
    new THREE.CircleGeometry(1.85, 24),
    new THREE.MeshBasicMaterial({
      color: palette.accentColor,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  vortex.position.set(0, 2.05, 0.15);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.92, 0.11, 8, 28),
    trimMat
  );
  outerRing.position.set(0, 2.05, 0.18);

  // Tall skyward light beacon so players spot Cave Bí Cảnh from across the 3D world
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.55, 18, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: palette.accentColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.set(0, 9.2, 0);

  root.add(leftPillar, rightPillar, lintel, backDark, cryL, cryR, vortex, outerRing, beacon);
  return { root, vortex, outerRing, beacon };
}

export function buildTreasureChestModel(accentHex: string, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addShadowDisc(g, shadowTex, 1.1);

  const accent = new THREE.Color(accentHex);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.55, metalness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.88,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 2.0,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.64, 0.92), bodyMat);
  base.position.y = 0.32;
  base.castShadow = true;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.34, 0.98), goldMat);
  lid.position.y = 0.82;
  lid.castShadow = true;
  const seam = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.96), glowMat);
  seam.position.y = 0.65;
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.14), goldMat);
  clasp.position.set(0, 0.65, 0.48);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.48, 8.5, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.y = 4.4;

  g.add(base, lid, seam, clasp, beacon);
  return g;
}

// --- WORLD PROPS (Composite 3–8 Part Stylized Low-Poly 3D Props) ---

export function buildWorldPropModel(
  kind: WorldProp['kind'],
  seed: number,
  shadowTex: THREE.Texture
): THREE.Group {
  const g = new THREE.Group();
  const s = 0.88 + ((seed * 17.3) % 28) / 100; // +-14% natural variation

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9, metalness: 0.02 });

  switch (kind) {
    case 'oak':
    case 'sakura': {
      const leafColor = kind === 'sakura' ? 0xf9a8d4 : 0x2f6b36;
      const leafHi = kind === 'sakura' ? 0xfbcfe8 : 0x458a43;
      const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.82 });
      const leafMat2 = new THREE.MeshStandardMaterial({ color: leafHi, roughness: 0.78 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.9, 6), trunkMat);
      trunk.position.y = 0.95;
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), leafMat);
      c1.position.set(0, 2.5, 0);
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), leafMat2);
      c2.position.set(0.65, 2.25, 0.35);
      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 0), leafMat);
      c3.position.set(-0.55, 2.15, -0.35);
      g.add(trunk, c1, c2, c3);
      addShadowDisc(g, shadowTex, 1.45);
      break;
    }
    case 'pine':
    case 'snow_pine': {
      const foliageColor = kind === 'snow_pine' ? 0x3b606e : 0x1f5233;
      const fMat = new THREE.MeshStandardMaterial({ color: foliageColor, roughness: 0.85 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6), trunkMat);
      trunk.position.y = 0.7;
      trunk.castShadow = true;
      const t1 = new THREE.Mesh(new THREE.ConeGeometry(1.28, 1.7, 7), fMat);
      t1.position.y = 1.95;
      t1.castShadow = true;
      const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.45, 7), fMat);
      t2.position.y = 2.95;
      t2.castShadow = true;
      const t3 = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 1.1, 7),
        kind === 'snow_pine' ? new THREE.MeshStandardMaterial({ color: 0xe2eef5, roughness: 0.65 }) : fMat
      );
      t3.position.y = 3.8;
      g.add(trunk, t1, t2, t3);
      addShadowDisc(g, shadowTex, 1.2);
      break;
    }
    case 'palm': {
      const frondMat = new THREE.MeshStandardMaterial({ color: 0x3d823b, roughness: 0.75 });
      const trunk1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.5, 6), trunkMat);
      trunk1.position.set(0, 0.75, 0);
      trunk1.rotation.z = 0.1;
      const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 1.5, 6), trunkMat);
      trunk2.position.set(-0.18, 2.15, 0);
      trunk2.rotation.z = 0.22;
      g.add(trunk1, trunk2);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 1.55), frondMat);
        frond.position.set(-0.34 + Math.sin(a) * 0.65, 2.88, Math.cos(a) * 0.65);
        frond.rotation.y = a;
        frond.rotation.x = 0.35;
        g.add(frond);
      }
      addShadowDisc(g, shadowTex, 1.25);
      break;
    }
    case 'rock_moss':
    case 'rock_desert':
    case 'rock_ice':
    case 'rock_volcanic': {
      const rockColor =
        kind === 'rock_desert'
          ? 0xa46c43
          : kind === 'rock_ice'
          ? 0x7db3cf
          : kind === 'rock_volcanic'
          ? 0x352c2b
          : 0x5c665d;
      const rMat = new THREE.MeshStandardMaterial({
        color: rockColor,
        roughness: kind === 'rock_ice' ? 0.3 : 0.88,
        metalness: kind === 'rock_ice' ? 0.25 : 0.06,
      });
      const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), rMat);
      r1.scale.set(1.2, 0.78, 1.0);
      r1.position.y = 0.52;
      r1.castShadow = true;
      r1.receiveShadow = true;
      const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), rMat);
      r2.position.set(0.58, 0.34, 0.32);
      r2.castShadow = true;
      g.add(r1, r2);
      addShadowDisc(g, shadowTex, 1.1);
      break;
    }
    case 'cactus': {
      const cMat = new THREE.MeshStandardMaterial({ color: 0x3f7a44, roughness: 0.78 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.8, 7), cMat);
      stem.position.y = 0.9;
      stem.castShadow = true;
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.75, 6), cMat);
      armL.position.set(-0.34, 1.15, 0);
      armL.rotation.z = 0.45;
      const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.65, 6), cMat);
      armR.position.set(0.32, 0.95, 0);
      armR.rotation.z = -0.45;
      g.add(stem, armL, armR);
      break;
    }
    case 'tent_cmd':
    case 'tent_forge':
    case 'tent_med': {
      const roofHex = kind === 'tent_cmd' ? 0x991b1b : kind === 'tent_forge' ? 0xb45309 : 0x047857;
      const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.68, metalness: 0.12 });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.65, 2.2), wallMat);
      body.position.y = 0.82;
      body.castShadow = true;
      body.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.05, 4), roofMat);
      roof.position.y = 2.15;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.22, 0.1),
        new THREE.MeshStandardMaterial({ color: roofHex, emissive: roofHex, emissiveIntensity: 1.3 })
      );
      sign.position.set(0, 1.48, 1.14);
      g.add(body, roof, sign);
      addShadowDisc(g, shadowTex, 2.1);
      return g; // Fixed scale for base tents
    }
    case 'campfire': {
      const logMat = new THREE.MeshStandardMaterial({ color: 0x452c1a, roughness: 0.92 });
      for (let i = 0; i < 4; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.95, 6), logMat);
        log.rotation.z = Math.PI / 2;
        log.rotation.y = (i / 4) * Math.PI;
        log.position.y = 0.12;
        g.add(log);
      }
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.85, 6),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      flame.position.y = 0.5;
      flame.name = 'campfire_flame';
      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.55, 6),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      inner.position.y = 0.42;
      g.add(flame, inner);
      return g;
    }
    case 'lava_vent': {
      const vMat = new THREE.MeshStandardMaterial({ color: 0x2b201e, roughness: 0.88 });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.1, 7), vMat);
      cone.position.y = 0.55;
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(0.38, 10),
        new THREE.MeshBasicMaterial({ color: 0xff5a1f })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 1.08;
      g.add(cone, pool);
      break;
    }
    case 'steel_pylon':
    case 'lamp':
    case 'ruin_pillar':
    case 'wreck': {
      const m = new THREE.MeshStandardMaterial({
        color: kind === 'ruin_pillar' ? 0xb59c78 : 0x475569,
        roughness: kind === 'ruin_pillar' ? 0.85 : 0.35,
        metalness: kind === 'ruin_pillar' ? 0.05 : 0.72,
      });
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.4, 0.68), m);
      col.position.y = 1.2;
      col.castShadow = true;
      g.add(col);
      if (kind === 'lamp' || kind === 'steel_pylon') {
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.25, 0.45),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.8 })
        );
        glow.position.y = 2.48;
        g.add(glow);
      }
      break;
    }
    case 'bush':
    case 'flower_patch':
    case 'stump':
    default: {
      const bColor = kind === 'flower_patch' ? 0xf472b6 : kind === 'stump' ? 0x61432d : 0x2f6b36;
      const bMat = new THREE.MeshStandardMaterial({ color: bColor, roughness: 0.86 });
      const mesh = new THREE.Mesh(
        kind === 'stump' ? new THREE.CylinderGeometry(0.34, 0.42, 0.45, 7) : new THREE.DodecahedronGeometry(0.55, 0),
        bMat
      );
      mesh.position.y = kind === 'stump' ? 0.22 : 0.32;
      mesh.scale.set(1.2, 0.72, 1.1);
      g.add(mesh);
      break;
    }
  }

  g.scale.setScalar(s);
  g.rotation.y = (seed * 2.39) % (Math.PI * 2);
  return g;
}
