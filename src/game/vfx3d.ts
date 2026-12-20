import * as THREE from 'three';

export type GraphicsQualityMode = 'high' | 'smooth';

// ============================================================================
// 1. PROCEDURAL SOFT VFX TEXTURES (Zero external assets, smooth radial falloff)
// ============================================================================

let _sharedMuzzleTex: THREE.CanvasTexture | null = null;
let _sharedGlowTex: THREE.CanvasTexture | null = null;
let _sharedSmokeTex: THREE.CanvasTexture | null = null;
let _sharedShockwaveTex: THREE.CanvasTexture | null = null;

export function getSoftGlowTexture(): THREE.CanvasTexture {
  if (_sharedGlowTex) return _sharedGlowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.38)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedGlowTex = tex;
  return tex;
}

export function getSmokePuffTexture(): THREE.CanvasTexture {
  if (_sharedSmokeTex) return _sharedSmokeTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft overlapping organic cloud lobes
  const lobes = [
    { x: 0.5, y: 0.5, r: 0.42, a: 0.45 },
    { x: 0.38, y: 0.44, r: 0.30, a: 0.32 },
    { x: 0.62, y: 0.46, r: 0.28, a: 0.30 },
    { x: 0.48, y: 0.60, r: 0.29, a: 0.28 },
    { x: 0.54, y: 0.36, r: 0.25, a: 0.25 },
  ];
  for (const l of lobes) {
    const gx = l.x * size;
    const gy = l.y * size;
    const gr = l.r * size;
    const g = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
    g.addColorStop(0, `rgba(255,255,255,${l.a})`);
    g.addColorStop(0.55, `rgba(235,240,245,${l.a * 0.55})`);
    g.addColorStop(1, 'rgba(220,228,236,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedSmokeTex = tex;
  return tex;
}

export function getShockwaveTexture(): THREE.CanvasTexture {
  if (_sharedShockwaveTex) return _sharedShockwaveTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  grad.addColorStop(0.68, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.79, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.88, 'rgba(255,255,255,0.38)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedShockwaveTex = tex;
  return tex;
}

export function getMuzzleStarTexture(): THREE.CanvasTexture {
  if (_sharedMuzzleTex) return _sharedMuzzleTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Hot inner core glow
  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.72);
  core.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  core.addColorStop(0.22, 'rgba(255,240,185,0.92)');
  core.addColorStop(0.5, 'rgba(255,165,45,0.38)');
  core.addColorStop(1.0, 'rgba(255,100,10,0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Sharp multi-ray firearm flash spikes
  ctx.save();
  ctx.translate(half, half);
  const rays = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (4 * Math.PI) / 3, (5 * Math.PI) / 3];
  for (let i = 0; i < rays.length; i++) {
    ctx.save();
    ctx.rotate(rays[i] + (i % 2 === 0 ? 0.08 : -0.06));
    const len = i % 2 === 0 ? half * 0.94 : half * 0.72;
    const width = i % 2 === 0 ? 8 : 6;
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0.0, 'rgba(255,255,240,0.95)');
    g.addColorStop(0.45, 'rgba(255,190,70,0.55)');
    g.addColorStop(1.0, 'rgba(255,120,20,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -width * 0.5);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, width * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedMuzzleTex = tex;
  return tex;
}

// ============================================================================
// 2. CUSTOM GLSL ENERGY RING & FRESNEL BEACON SHADERS
// ============================================================================

export interface EnergyRingOptions {
  color: number | string;
  opacity?: number;
  ringWidth?: number;
  ringRadius?: number;
  fillAlpha?: number;
  scanSpeed?: number;
  segments?: number;
  hdrBoost?: number;
}

/**
 * Soft glowing tactical ground ring shader with smooth Gaussian edges,
 * optional radial charge fill, and subtle rotating radar sweep.
 */
export function createEnergyRingMaterial(opts: EnergyRingOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(opts.color) },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: opts.opacity ?? 0.9 },
      uRingRadius: { value: opts.ringRadius ?? 0.84 },
      uRingWidth: { value: opts.ringWidth ?? 0.085 },
      uFillAlpha: { value: opts.fillAlpha ?? 0.16 },
      uScanSpeed: { value: opts.scanSpeed ?? 2.2 },
      uSegments: { value: opts.segments ?? 0 },
      uHdrBoost: { value: opts.hdrBoost ?? 1.65 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      uniform float uRingRadius;
      uniform float uRingWidth;
      uniform float uFillAlpha;
      uniform float uScanSpeed;
      uniform float uSegments;
      uniform float uHdrBoost;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);

        // Soft Gaussian outer ring (zero hard jagged edges)
        float ringDist = abs(r - uRingRadius);
        float mainRing = exp(-(ringDist * ringDist) / max(0.0005, uRingWidth * uRingWidth));

        // Optional segmented tactical dashes on outer accent ring
        float segMask = 1.0;
        if (uSegments > 0.5) {
          float s = 0.65 + 0.35 * sin(angle * uSegments + uTime * uScanSpeed);
          segMask = s;
        }

        // Subtle inner secondary echo ring
        float innerR = uRingRadius - 0.14;
        float innerDist = abs(r - innerR);
        float innerRing = exp(-(innerDist * innerDist) / 0.0022) * 0.35;

        // Rotating soft sweep highlight along ring
        float sweep = 0.72 + 0.28 * sin(angle * 2.0 - uTime * uScanSpeed * 1.4);

        // Soft radial interior fill + optional charge wave (for boss/grenade telegraphs)
        float insideMask = smoothstep(uRingRadius + 0.03, uRingRadius - 0.05, r);
        float fill = insideMask * uFillAlpha * (0.25 + 0.75 * smoothstep(0.0, uRingRadius, r));

        float chargeRing = 0.0;
        if (uProgress > 0.001) {
          float progR = clamp(uProgress, 0.0, 1.0) * uRingRadius;
          float cDist = abs(r - progR);
          chargeRing = exp(-(cDist * cDist) / 0.0038) * 0.95;
          float chargedArea = smoothstep(progR + 0.04, progR - 0.06, r) * 0.24 * uProgress;
          fill += chargedArea;
        }

        float pulse = 0.88 + 0.12 * sin(uTime * 4.5);
        float intensity = (mainRing * segMask * sweep + innerRing + chargeRing + fill) * pulse;
        float alpha = clamp(intensity * uOpacity, 0.0, 1.0);
        if (alpha < 0.01) discard;

        // Hot white core on brightest ring peak so HDR Bloom pops cleanly
        vec3 hotCol = mix(uColor, vec3(1.0, 0.98, 0.94), clamp(mainRing * 0.45 + chargeRing * 0.5, 0.0, 0.72));
        gl_FragColor = vec4(hotCol * uHdrBoost, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/**
 * Volumetric Fresnel light column shader for AirDrop beacons, Dungeon portals, and Chest beams.
 * Smoothly fades at grazing silhouette edges and vertically toward the sky (zero sharp cylinder edges).
 */
export function createFresnelBeaconMaterial(
  color: number | string,
  opacity = 0.55
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        // Soft center-weighted Fresnel so the cylinder edges dissolve smoothly into air
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        float edgeSoft = pow(clamp(ndotv, 0.0, 1.0), 1.65);

        // Smooth fade at bottom ground contact and long exponential fade upward
        float vFade = smoothstep(0.0, 0.08, vUv.y) * pow(1.0 - vUv.y, 1.55);

        // Rising subtle energy shimmer ribbons
        float wave = 0.75 + 0.25 * sin(vUv.y * 18.0 - uTime * 4.2 + vUv.x * 6.2831);
        float streak = 0.8 + 0.2 * sin(vUv.x * 18.85 + uTime * 1.8);

        float alpha = edgeSoft * vFade * wave * streak * uOpacity;
        if (alpha < 0.008) discard;

        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), edgeSoft * 0.38);
        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

// ============================================================================
// 3. TAPERED 3D GLOWING PROJECTILE SYSTEM (Outer Plasma Streak + White-Hot Core)
// ============================================================================

/**
 * Builds a crossed dual-plane tapered energy streak along the Z axis:
 * Head at +0.5 (bright tip), Tail tapering to a soft point at -0.5.
 */
function buildTaperedStreakGeometry(halfWidth: number, length: number): THREE.BufferGeometry {
  const halfLen = length * 0.5;
  const headZ = halfLen;
  const shoulderZ = halfLen * 0.55;
  const tailZ = -halfLen;

  // Build two orthogonal planes (XZ and YZ) with 3-section tapered silhouette
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const addBlade = (horizontal: boolean) => {
    const pushV = (lateral: number, z: number, u: number, v: number) => {
      if (horizontal) positions.push(lateral, 0, z);
      else positions.push(0, lateral, z);
      uvs.push(u, v);
    };

    // Row 0: Tip (+headZ)
    pushV(-halfWidth * 0.35, headZ, 0, 1.0);
    pushV(halfWidth * 0.35, headZ, 1, 1.0);
    // Row 1: Bright widest shoulder
    pushV(-halfWidth, shoulderZ, 0, 0.78);
    pushV(halfWidth, shoulderZ, 1, 0.78);
    // Row 2: Mid body taper
    pushV(-halfWidth * 0.62, -halfLen * 0.15, 0, 0.38);
    pushV(halfWidth * 0.62, -halfLen * 0.15, 1, 0.38);
    // Row 3: Razor tail (-tailZ)
    pushV(-halfWidth * 0.08, tailZ, 0, 0.0);
    pushV(halfWidth * 0.08, tailZ, 1, 0.0);

    for (let r = 0; r < 3; r++) {
      const a = vertOffset + r * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    vertOffset += 8;
  };

  addBlade(true);
  addBlade(false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface ProjectileVfxItem {
  x: number;
  y: number;
  z: number;
  angle: number;
  color: string;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

const _pPos = new THREE.Vector3();
const _pQuat = new THREE.Quaternion();
const _pScale = new THREE.Vector3();
const _pMat = new THREE.Matrix4();
const _pColor = new THREE.Color();
const _pUp = new THREE.Vector3(0, 1, 0);

export class ProjectileVfxSystem {
  public readonly group = new THREE.Group();
  private readonly outerMesh: THREE.InstancedMesh;
  private readonly coreMesh: THREE.InstancedMesh;
  private readonly outerGeo: THREE.BufferGeometry;
  private readonly coreGeo: THREE.BufferGeometry;
  private readonly outerMat: THREE.ShaderMaterial;
  private readonly coreMat: THREE.ShaderMaterial;
  private readonly maxCount: number;

  constructor(maxCount = 240) {
    this.maxCount = maxCount;
    this.outerGeo = buildTaperedStreakGeometry(0.18, 1.05);
    this.coreGeo = buildTaperedStreakGeometry(0.068, 0.72);

    // Outer plasma glow streak with longitudinal head-to-tail falloff & HDR bloom boost
    this.outerMat = new THREE.ShaderMaterial({
      uniforms: {
        uHdrBoost: { value: 1.75 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vColor;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0);
          #endif
          vec4 worldPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            worldPos = instanceMatrix * worldPos;
          #endif
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uHdrBoost;
        varying vec2 vUv;
        varying vec3 vColor;
        void main() {
          // Cross-section soft Gaussian falloff (0 at edges, 1 at center)
          float across = abs(vUv.x - 0.5) * 2.0;
          float widthMask = exp(-across * across * 3.4);

          // Longitudinal taper: blazing head at v=0.8..1.0, smooth trailing tail toward v=0.0
          float headFade = smoothstep(1.0, 0.86, vUv.y);
          float tailFade = pow(clamp(vUv.y, 0.0, 1.0), 1.35);
          float alpha = widthMask * headFade * tailFade;
          if (alpha < 0.015) discard;

          // Brighter incandescent tip
          float tipHot = smoothstep(0.55, 0.92, vUv.y) * widthMask;
          vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), tipHot * 0.58);
          gl_FragColor = vec4(col * uHdrBoost, alpha * 0.92);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    // Inner blazing white-hot core needle
    this.coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uHdrBoost: { value: 2.35 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vColor;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0);
          #endif
          vec4 worldPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            worldPos = instanceMatrix * worldPos;
          #endif
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uHdrBoost;
        varying vec2 vUv;
        varying vec3 vColor;
        void main() {
          float across = abs(vUv.x - 0.5) * 2.0;
          float widthMask = exp(-across * across * 4.5);
          float tailFade = pow(clamp(vUv.y, 0.0, 1.0), 1.15) * smoothstep(1.0, 0.84, vUv.y);
          float alpha = widthMask * tailFade;
          if (alpha < 0.02) discard;

          vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), 0.78);
          gl_FragColor = vec4(col * uHdrBoost, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    this.outerMesh = new THREE.InstancedMesh(this.outerGeo, this.outerMat, maxCount);
    this.coreMesh = new THREE.InstancedMesh(this.coreGeo, this.coreMat, maxCount);
    this.outerMesh.count = 0;
    this.coreMesh.count = 0;
    this.outerMesh.frustumCulled = false;
    this.coreMesh.frustumCulled = false;
    this.outerMesh.renderOrder = 10;
    this.coreMesh.renderOrder = 11;

    // Initialize instanceColor buffers so USE_INSTANCING_COLOR compiles immediately
    _pColor.setHex(0xffffff);
    for (let i = 0; i < maxCount; i++) {
      this.outerMesh.setColorAt(i, _pColor);
      this.coreMesh.setColorAt(i, _pColor);
    }

    this.group.add(this.outerMesh, this.coreMesh);
  }

  public setBloomActive(bloomActive: boolean): void {
    this.outerMat.uniforms.uHdrBoost.value = bloomActive ? 1.75 : 1.15;
    this.coreMat.uniforms.uHdrBoost.value = bloomActive ? 2.35 : 1.3;
  }

  public beginFrame(): void {
    this.outerMesh.count = 0;
    this.coreMesh.count = 0;
  }

  public push(
    wx: number,
    wy: number,
    wz: number,
    yawAngle: number,
    colorStr: string,
    widthScale: number,
    lengthScale: number
  ): void {
    const idx = this.outerMesh.count;
    if (idx >= this.maxCount) return;

    _pPos.set(wx, wy, wz);
    _pQuat.setFromAxisAngle(_pUp, yawAngle);
    _pScale.set(widthScale, widthScale, lengthScale);
    _pMat.compose(_pPos, _pQuat, _pScale);
    this.outerMesh.setMatrixAt(idx, _pMat);
    this.coreMesh.setMatrixAt(idx, _pMat);

    _pColor.set(colorStr);
    this.outerMesh.setColorAt(idx, _pColor);
    this.coreMesh.setColorAt(idx, _pColor);

    this.outerMesh.count = idx + 1;
    this.coreMesh.count = idx + 1;
  }

  public commit(): void {
    this.outerMesh.instanceMatrix.needsUpdate = true;
    this.coreMesh.instanceMatrix.needsUpdate = true;
    if (this.outerMesh.instanceColor) this.outerMesh.instanceColor.needsUpdate = true;
    if (this.coreMesh.instanceColor) this.coreMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    this.outerGeo.dispose();
    this.coreGeo.dispose();
    this.outerMat.dispose();
    this.coreMat.dispose();
  }
}

// ============================================================================
// 4. 3-LAYER SOFT PARTICLE VFX SYSTEM (Additive Sparks + Shockwaves + Soft Smoke)
// ============================================================================

function createInstancedBillboardMaterial(
  map: THREE.Texture,
  additive: boolean,
  hdrBoost: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uHdrBoost: { value: hdrBoost },
    },
    vertexShader: `
      attribute float aAlpha;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vUv = uv;
        vAlpha = aAlpha;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0);
        #endif
        vec4 worldPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          worldPos = instanceMatrix * worldPos;
        #endif
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uHdrBoost;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor * tex.rgb * uHdrBoost, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: !additive,
  });
}

function isSmokeColor(color: THREE.Color): boolean {
  // Detect desaturated gray/brown/dark smoke & dust colors vs vibrant glowing energy sparks
  const maxC = Math.max(color.r, color.g, color.b);
  const minC = Math.min(color.r, color.g, color.b);
  const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
  return sat < 0.24 && maxC < 0.85;
}

const _camQuat = new THREE.Quaternion();
const _ringQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

export class ParticleVfxSystem {
  public readonly group = new THREE.Group();

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly ringMesh: THREE.InstancedMesh;

  private readonly sparkAlpha: Float32Array;
  private readonly smokeAlpha: Float32Array;
  private readonly ringAlpha: Float32Array;

  private readonly sparkAlphaAttr: THREE.InstancedBufferAttribute;
  private readonly smokeAlphaAttr: THREE.InstancedBufferAttribute;
  private readonly ringAlphaAttr: THREE.InstancedBufferAttribute;

  private readonly sparkGeo: THREE.PlaneGeometry;
  private readonly smokeGeo: THREE.PlaneGeometry;
  private readonly ringGeo: THREE.PlaneGeometry;

  private readonly sparkMat: THREE.ShaderMaterial;
  private readonly smokeMat: THREE.ShaderMaterial;
  private readonly ringMat: THREE.ShaderMaterial;

  private readonly maxSparks = 220;
  private readonly maxSmoke = 96;
  private readonly maxRings = 48;

  constructor() {
    this.sparkGeo = new THREE.PlaneGeometry(1, 1);
    this.smokeGeo = new THREE.PlaneGeometry(1, 1);
    this.ringGeo = new THREE.PlaneGeometry(1, 1);

    this.sparkAlpha = new Float32Array(this.maxSparks);
    this.smokeAlpha = new Float32Array(this.maxSmoke);
    this.ringAlpha = new Float32Array(this.maxRings);

    this.sparkAlphaAttr = new THREE.InstancedBufferAttribute(this.sparkAlpha, 1);
    this.smokeAlphaAttr = new THREE.InstancedBufferAttribute(this.smokeAlpha, 1);
    this.ringAlphaAttr = new THREE.InstancedBufferAttribute(this.ringAlpha, 1);

    this.sparkGeo.setAttribute('aAlpha', this.sparkAlphaAttr);
    this.smokeGeo.setAttribute('aAlpha', this.smokeAlphaAttr);
    this.ringGeo.setAttribute('aAlpha', this.ringAlphaAttr);

    this.sparkMat = createInstancedBillboardMaterial(getSoftGlowTexture(), true, 1.7);
    this.smokeMat = createInstancedBillboardMaterial(getSmokePuffTexture(), false, 0.95);
    this.ringMat = createInstancedBillboardMaterial(getShockwaveTexture(), true, 1.8);
    this.ringMat.polygonOffset = true;
    this.ringMat.polygonOffsetFactor = -2;
    this.ringMat.polygonOffsetUnits = -2;

    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, this.maxSparks);
    this.smokeMesh = new THREE.InstancedMesh(this.smokeGeo, this.smokeMat, this.maxSmoke);
    this.ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, this.maxRings);

    this.sparkMesh.count = 0;
    this.smokeMesh.count = 0;
    this.ringMesh.count = 0;

    this.sparkMesh.frustumCulled = false;
    this.smokeMesh.frustumCulled = false;
    this.ringMesh.frustumCulled = false;

    this.smokeMesh.renderOrder = 8;
    this.ringMesh.renderOrder = 9;
    this.sparkMesh.renderOrder = 12;

    _pColor.setHex(0xffffff);
    for (let i = 0; i < this.maxSparks; i++) this.sparkMesh.setColorAt(i, _pColor);
    for (let i = 0; i < this.maxSmoke; i++) this.smokeMesh.setColorAt(i, _pColor);
    for (let i = 0; i < this.maxRings; i++) this.ringMesh.setColorAt(i, _pColor);

    this.group.add(this.smokeMesh, this.ringMesh, this.sparkMesh);
  }

  public setBloomActive(bloomActive: boolean): void {
    this.sparkMat.uniforms.uHdrBoost.value = bloomActive ? 1.7 : 1.15;
    this.ringMat.uniforms.uHdrBoost.value = bloomActive ? 1.8 : 1.2;
  }

  public update(
    particles: ReadonlyArray<{
      x: number;
      y: number;
      z: number;
      size: number;
      color: string;
      alpha: number;
      shape?: string;
    }>,
    worldTo3d: number,
    camera: THREE.Camera
  ): void {
    _camQuat.copy(camera.quaternion);
    let sparkCount = 0;
    let smokeCount = 0;
    let ringCount = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, Math.min(1, p.alpha));
      if (alpha <= 0.015) continue;

      const wx = p.x * worldTo3d;
      const wz = p.y * worldTo3d;
      const wy = Math.max(0.14, p.z * worldTo3d + 0.35);
      _pColor.set(p.color);

      if (p.shape === 'ring') {
        if (ringCount >= this.maxRings) continue;
        // Expanding glowing blast shockwave ring on the ground
        const diameter = Math.max(0.55, p.size * worldTo3d * 3.8 * (1.25 - alpha * 0.4));
        _pPos.set(wx, Math.max(0.11, p.z * worldTo3d + 0.11), wz);
        _pScale.set(diameter, diameter, 1);
        _pMat.compose(_pPos, _ringQuat, _pScale);
        this.ringMesh.setMatrixAt(ringCount, _pMat);
        this.ringMesh.setColorAt(ringCount, _pColor);
        this.ringAlpha[ringCount] = alpha * 0.9;
        ringCount += 1;
      } else if (isSmokeColor(_pColor)) {
        if (smokeCount >= this.maxSmoke) continue;
        const sz = Math.max(0.42, p.size * worldTo3d * 3.1 * (1.35 - alpha * 0.45));
        _pPos.set(wx, wy + (1 - alpha) * 0.55, wz);
        _pScale.set(sz, sz, 1);
        _pMat.compose(_pPos, _camQuat, _pScale);
        this.smokeMesh.setMatrixAt(smokeCount, _pMat);
        this.smokeMesh.setColorAt(smokeCount, _pColor);
        this.smokeAlpha[smokeCount] = alpha * 0.52;
        smokeCount += 1;
      } else {
        if (sparkCount >= this.maxSparks) continue;
        const baseSz = Math.max(0.24, p.size * worldTo3d * 2.55 * (0.45 + alpha * 0.55));
        _pPos.set(wx, wy, wz);
        if (p.shape === 'spark') {
          _pScale.set(baseSz * 1.45, baseSz * 0.72, 1);
        } else {
          _pScale.set(baseSz, baseSz, 1);
        }
        _pMat.compose(_pPos, _camQuat, _pScale);
        this.sparkMesh.setMatrixAt(sparkCount, _pMat);
        this.sparkMesh.setColorAt(sparkCount, _pColor);
        this.sparkAlpha[sparkCount] = alpha * 0.95;
        sparkCount += 1;
      }
    }

    this.sparkMesh.count = sparkCount;
    this.smokeMesh.count = smokeCount;
    this.ringMesh.count = ringCount;

    if (sparkCount > 0) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
      this.sparkAlphaAttr.needsUpdate = true;
    }
    if (smokeCount > 0) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
      this.smokeAlphaAttr.needsUpdate = true;
    }
    if (ringCount > 0) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
      this.ringAlphaAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.sparkGeo.dispose();
    this.smokeGeo.dispose();
    this.ringGeo.dispose();
    this.sparkMat.dispose();
    this.smokeMat.dispose();
    this.ringMat.dispose();
  }
}

// ============================================================================
// 5. VOLUMETRIC ELECTRIC LIGHTNING RIBBON POOL (Replaces 1px THREE.Line)
// ============================================================================

const LIGHTNING_SEGMENTS = 7;
const _lP0 = new THREE.Vector3();
const _lP1 = new THREE.Vector3();
const _lDir = new THREE.Vector3();
const _lSide = new THREE.Vector3();
const _lToCam = new THREE.Vector3();
const _lPts: THREE.Vector3[] = Array.from(
  { length: LIGHTNING_SEGMENTS + 1 },
  () => new THREE.Vector3()
);

export class LightningRibbonPool {
  public readonly group = new THREE.Group();
  private readonly ribbons: {
    mesh: THREE.Mesh;
    posAttr: THREE.BufferAttribute;
    mat: THREE.ShaderMaterial;
  }[] = [];

  constructor(poolSize = 16) {
    for (let i = 0; i < poolSize; i++) {
      const vertCount = (LIGHTNING_SEGMENTS + 1) * 2;
      const positions = new Float32Array(vertCount * 3);
      const uvs = new Float32Array(vertCount * 2);
      const indices: number[] = [];

      for (let s = 0; s <= LIGHTNING_SEGMENTS; s++) {
        const v = s / LIGHTNING_SEGMENTS;
        uvs[s * 4 + 0] = 0;
        uvs[s * 4 + 1] = v;
        uvs[s * 4 + 2] = 1;
        uvs[s * 4 + 3] = v;
        if (s < LIGHTNING_SEGMENTS) {
          const a = s * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, c, b, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(0x38bdf8) },
          uAlpha: { value: 1.0 },
          uHdrBoost: { value: 2.2 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uAlpha;
          uniform float uHdrBoost;
          varying vec2 vUv;
          void main() {
            float d = abs(vUv.x - 0.5) * 2.0;
            float core = exp(-d * d * 14.0);
            float halo = exp(-d * d * 2.6);
            float endFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
            float a = halo * endFade * uAlpha;
            if (a < 0.015) discard;
            vec3 col = mix(uColor, vec3(1.0, 0.99, 1.0), core * 0.92);
            gl_FragColor = vec4(col * uHdrBoost, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 13;
      this.group.add(mesh);
      this.ribbons.push({ mesh, posAttr, mat });
    }
  }

  public setBloomActive(bloomActive: boolean): void {
    const boost = bloomActive ? 2.2 : 1.35;
    for (const r of this.ribbons) {
      r.mat.uniforms.uHdrBoost.value = boost;
    }
  }

  public update(
    arcs: ReadonlyArray<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      alpha: number;
    }>,
    worldTo3d: number,
    cameraPos: THREE.Vector3
  ): void {
    for (let i = 0; i < this.ribbons.length; i++) {
      const r = this.ribbons[i];
      const arc = arcs[i];
      if (!arc || arc.alpha <= 0.02) {
        r.mesh.visible = false;
        continue;
      }

      r.mesh.visible = true;
      _lP0.set(arc.x1 * worldTo3d, 1.18, arc.y1 * worldTo3d);
      _lP1.set(arc.x2 * worldTo3d, 1.18, arc.y2 * worldTo3d);

      // Compute jagged polyline segments
      for (let s = 0; s <= LIGHTNING_SEGMENTS; s++) {
        const t = s / LIGHTNING_SEGMENTS;
        _lPts[s].lerpVectors(_lP0, _lP1, t);
        if (s > 0 && s < LIGHTNING_SEGMENTS) {
          const jitter = Math.sin(t * Math.PI) * 0.42;
          _lPts[s].x += (Math.random() - 0.5) * jitter;
          _lPts[s].y += (Math.random() - 0.5) * jitter * 0.7;
          _lPts[s].z += (Math.random() - 0.5) * jitter;
        }
      }

      const halfWidth = 0.24;
      for (let s = 0; s <= LIGHTNING_SEGMENTS; s++) {
        const cur = _lPts[s];
        const prev = _lPts[Math.max(0, s - 1)];
        const next = _lPts[Math.min(LIGHTNING_SEGMENTS, s + 1)];
        _lDir.subVectors(next, prev).normalize();
        _lToCam.subVectors(cameraPos, cur).normalize();
        _lSide.crossVectors(_lDir, _lToCam);
        if (_lSide.lengthSq() < 0.0001) _lSide.set(0, 1, 0);
        else _lSide.normalize();

        const w = halfWidth * (0.7 + 0.3 * Math.sin((s / LIGHTNING_SEGMENTS) * Math.PI));
        r.posAttr.setXYZ(s * 2, cur.x - _lSide.x * w, cur.y - _lSide.y * w, cur.z - _lSide.z * w);
        r.posAttr.setXYZ(
          s * 2 + 1,
          cur.x + _lSide.x * w,
          cur.y + _lSide.y * w,
          cur.z + _lSide.z * w
        );
      }

      r.posAttr.needsUpdate = true;
      r.mat.uniforms.uColor.value.set(arc.color);
      r.mat.uniforms.uAlpha.value = Math.min(1, arc.alpha * 1.15);
    }
  }

  public dispose(): void {
    for (const r of this.ribbons) {
      r.mesh.geometry.dispose();
      r.mat.dispose();
    }
  }
}

// ============================================================================
// 6. DYNAMIC POOLED COMBAT POINT LIGHTS (Real PBR Bounce on Tripo 3D Models!)
// ============================================================================

interface LightSlot {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  peakIntensity: number;
}

export class CombatLightPool {
  private readonly slots: LightSlot[] = [];
  private enabled = true;

  constructor(scene: THREE.Scene, count = 4) {
    // Keep PointLights permanently mounted at intensity 0 (zero shader recompiles!)
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffaa44, 0, 11, 2);
      light.position.set(0, -100, 0);
      scene.add(light);
      this.slots.push({ light, life: 0, maxLife: 0.25, peakIntensity: 0 });
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (const s of this.slots) {
        s.life = 0;
        s.light.intensity = 0;
      }
    }
  }

  /** Trigger or refresh a temporary dynamic light flash (explosion, laser, muzzle bounce) */
  public pulse(
    wx: number,
    wy: number,
    wz: number,
    color: number | string,
    intensity: number,
    distance: number,
    duration = 0.22
  ): void {
    if (!this.enabled) return;

    // Prefer an idle slot, otherwise reuse the dimmest expiring slot
    let chosen = this.slots[0];
    for (const s of this.slots) {
      if (s.life <= 0) {
        chosen = s;
        break;
      }
      if (s.light.intensity < chosen.light.intensity) {
        chosen = s;
      }
    }
    chosen.light.position.set(wx, wy, wz);
    chosen.light.color.set(color);
    chosen.light.distance = distance;
    chosen.light.intensity = intensity;
    chosen.peakIntensity = intensity;
    chosen.life = duration;
    chosen.maxLife = Math.max(0.05, duration);
  }

  public update(dt: number): void {
    for (const s of this.slots) {
      if (s.life > 0) {
        s.life = Math.max(0, s.life - dt);
        const ratio = s.life / s.maxLife;
        s.light.intensity = s.peakIntensity * ratio * ratio;
      } else if (s.light.intensity !== 0) {
        s.light.intensity = 0;
      }
    }
  }

  public dispose(scene: THREE.Scene): void {
    for (const s of this.slots) {
      scene.remove(s.light);
    }
  }
}
