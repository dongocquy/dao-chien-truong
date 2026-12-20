import * as THREE from 'three';
import {
  TERRAIN_SURFACE_CATALOG,
  TERRAIN_SURFACE_MAP,
  TerrainSurfaceId,
  TerrainTextureSlotConfig,
} from '../../shared/systemConfig';
import { getActiveSystemConfig } from './systemConfigStore';

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Draws a tileable/seamless 2D canvas pattern for any of the 16 game terrain surfaces.
 * Used both as rich default 3D PBR textures and as Admin preview thumbnails.
 */
export function drawProceduralSurfaceCanvas(
  surfaceId: TerrainSurfaceId,
  ctx: CanvasRenderingContext2D,
  s: number
): void {
  const wrapDraw = (x: number, y: number, fn: (ox: number, oy: number) => void) => {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        fn(x + dx * s, y + dy * s);
      }
    }
  };

  switch (surfaceId) {
    case 'grass': {
      ctx.fillStyle = '#3b6d3c';
      ctx.fillRect(0, 0, s, s);
      // Soft mossy patches
      for (let i = 0; i < 48; i++) {
        const px = seeded(i, 1) * s;
        const py = seeded(i, 2) * s;
        const r = 10 + seeded(i, 3) * 24;
        const col = i % 2 === 0 ? 'rgba(79, 134, 65, 0.28)' : 'rgba(34, 68, 36, 0.25)';
        ctx.fillStyle = col;
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      // Fine overlapping grass blades
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 520; i++) {
        const px = seeded(i, 11) * s;
        const py = seeded(i, 12) * s;
        const len = 5 + seeded(i, 13) * 8;
        const lean = (seeded(i, 14) - 0.5) * 5;
        ctx.strokeStyle =
          i % 4 === 0
            ? 'rgba(134, 194, 88, 0.45)'
            : i % 3 === 0
            ? 'rgba(92, 148, 72, 0.48)'
            : 'rgba(28, 60, 32, 0.42)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + lean, oy - len);
          ctx.stroke();
        });
      }
      break;
    }

    case 'sakura_grass': {
      ctx.fillStyle = '#567452';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i++) {
        const px = seeded(i, 21) * s;
        const py = seeded(i, 22) * s;
        const r = 12 + seeded(i, 23) * 22;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(116, 152, 98, 0.26)' : 'rgba(56, 86, 56, 0.24)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 360; i++) {
        const px = seeded(i, 24) * s;
        const py = seeded(i, 25) * s;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(138, 178, 112, 0.4)' : 'rgba(48, 76, 48, 0.35)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + 2, oy - 6);
          ctx.stroke();
        });
      }
      // Scattered fallen sakura petals
      for (let i = 0; i < 110; i++) {
        const px = seeded(i, 27) * s;
        const py = seeded(i, 28) * s;
        const ang = seeded(i, 29) * Math.PI * 2;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 226, 235, 0.82)' : 'rgba(249, 168, 212, 0.72)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.ellipse(0, 0, 3.2, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }
      break;
    }

    case 'snow': {
      ctx.fillStyle = '#d4e6f2';
      ctx.fillRect(0, 0, s, s);
      // Soft wind-blown snow drifts & ice patches
      for (let i = 0; i < 36; i++) {
        const px = seeded(i, 31) * s;
        const py = seeded(i, 32) * s;
        const rx = 24 + seeded(i, 33) * 34;
        const ry = 10 + seeded(i, 34) * 16;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(156, 198, 224, 0.32)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.ellipse(ox, oy, rx, ry, -0.25, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      // Subtle crystalline ice fissures
      ctx.strokeStyle = 'rgba(120, 178, 214, 0.42)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const px = seeded(i, 35) * s;
        const py = seeded(i, 36) * s;
        const dx1 = (seeded(i, 37) - 0.5) * 44;
        const dy1 = (seeded(i, 38) - 0.5) * 44;
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + dx1, oy + dy1);
          ctx.stroke();
        });
      }
      // Sparkling frost flecks
      for (let i = 0; i < 220; i++) {
        const px = seeded(i, 39) * s;
        const py = seeded(i, 40) * s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(186, 224, 245, 0.45)';
        ctx.fillRect(px, py, 2, 2);
      }
      break;
    }

    case 'sand': {
      ctx.fillStyle = '#cfa062';
      ctx.fillRect(0, 0, s, s);
      // Seamless sinusoidal wind-swept sand dune ripples
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 4) {
          const wave = Math.sin((y / s) * Math.PI * 10 + Math.sin((x / s) * Math.PI * 2) * 1.4);
          if (wave > 0.2) {
            ctx.fillStyle = `rgba(255, 232, 188, ${(wave - 0.2) * 0.22})`;
            ctx.fillRect(x, y, 4, 2);
          } else if (wave < -0.2) {
            ctx.fillStyle = `rgba(138, 92, 42, ${(-wave - 0.2) * 0.2})`;
            ctx.fillRect(x, y, 4, 2);
          }
        }
      }
      for (let i = 0; i < 450; i++) {
        const px = seeded(i, 41) * s;
        const py = seeded(i, 42) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,210,0.22)' : 'rgba(110,72,32,0.2)';
        ctx.fillRect(px, py, 2, 2);
      }
      break;
    }

    case 'canyon': {
      ctx.fillStyle = '#9e593a';
      ctx.fillRect(0, 0, s, s);
      // Terracotta sedimentary rock bands
      for (let y = 0; y < s; y += 6) {
        const tone = Math.sin((y / s) * Math.PI * 6);
        ctx.fillStyle = tone > 0 ? 'rgba(214, 134, 88, 0.16)' : 'rgba(92, 42, 24, 0.18)';
        ctx.fillRect(0, y, s, 6);
      }
      for (let i = 0; i < 380; i++) {
        const px = seeded(i, 51) * s;
        const py = seeded(i, 52) * s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(235,165,120,0.22)' : 'rgba(72,32,18,0.24)';
        ctx.fillRect(px, py, 3 + (i % 4), 2 + (i % 3));
      }
      break;
    }

    case 'volcanic': {
      ctx.fillStyle = '#2d2323';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 300; i++) {
        const px = seeded(i, 61) * s;
        const py = seeded(i, 62) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(78, 66, 64, 0.3)' : 'rgba(14, 10, 10, 0.35)';
        ctx.fillRect(px, py, 4 + (i % 7), 4 + (i % 6));
      }
      // Subtle glowing ember cracks
      for (let i = 0; i < 14; i++) {
        const px = seeded(i, 63) * s;
        const py = seeded(i, 64) * s;
        const dx = (seeded(i, 65) - 0.5) * 46;
        const dy = (seeded(i, 66) - 0.5) * 46;
        wrapDraw(px, py, (ox, oy) => {
          ctx.strokeStyle = 'rgba(234, 88, 12, 0.55)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + dx * 0.5, oy + dy * 0.3);
          ctx.lineTo(ox + dx, oy + dy);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(253, 186, 116, 0.75)';
          ctx.lineWidth = 1;
          ctx.stroke();
        });
      }
      break;
    }

    case 'dirt_road': {
      ctx.fillStyle = '#8f7250';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 550; i++) {
        const px = seeded(i, 71) * s;
        const py = seeded(i, 72) * s;
        ctx.fillStyle =
          i % 4 === 0
            ? 'rgba(204, 178, 140, 0.28)'
            : i % 2 === 0
            ? 'rgba(110, 84, 54, 0.25)'
            : 'rgba(66, 48, 30, 0.22)';
        ctx.fillRect(px, py, 2 + (i % 5), 2 + (i % 4));
      }
      break;
    }

    case 'bridge': {
      ctx.fillStyle = '#7e5530';
      ctx.fillRect(0, 0, s, s);
      const planks = 8;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(166, 118, 72, 0.26)' : 'rgba(84, 52, 24, 0.24)';
        ctx.fillRect(0, y, s, ph - 2);
        ctx.fillStyle = 'rgba(32, 18, 8, 0.65)';
        ctx.fillRect(0, y + ph - 2, s, 2);
        // Nail studs
        ctx.fillStyle = 'rgba(42, 46, 52, 0.8)';
        ctx.fillRect(10, y + ph * 0.5 - 2, 4, 4);
        ctx.fillRect(s - 14, y + ph * 0.5 - 2, 4, 4);
      }
      break;
    }

    case 'camp_floor': {
      ctx.fillStyle = '#4c5f4e';
      ctx.fillRect(0, 0, s, s);
      const step = s / 4;
      ctx.strokeStyle = 'rgba(22, 32, 24, 0.42)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= s; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }
      for (let y = 0; y <= s; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
      }
      for (let i = 0; i < 360; i++) {
        const px = seeded(i, 81) * s;
        const py = seeded(i, 82) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(px, py, 3, 3);
      }
      break;
    }

    case 'steel_floor': {
      ctx.fillStyle = '#475361';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#252c36';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
      ctx.strokeRect(1.5, s / 2, s - 3, 1.5);
      ctx.strokeRect(s / 2, 1.5, 1.5, s - 3);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
      for (let y = 16; y < s; y += 24) {
        for (let x = 16; x < s; x += 24) {
          ctx.fillRect(x - 4, y - 1, 8, 2);
          ctx.fillRect(x - 1, y - 4, 2, 8);
        }
      }
      break;
    }

    case 'water': {
      ctx.fillStyle = '#185985';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i++) {
        const px = seeded(i, 91) * s;
        const py = seeded(i, 92) * s;
        const rx = 18 + seeded(i, 93) * 28;
        const ry = 5 + seeded(i, 94) * 9;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 168, 224, 0.25)' : 'rgba(12, 58, 94, 0.28)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.ellipse(ox, oy, rx, ry, 0.18, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      // Crisp bright caustics ripples
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.34)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 24; i++) {
        const px = seeded(i, 95) * s;
        const py = seeded(i, 96) * s;
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(ox - 16, oy);
          ctx.quadraticCurveTo(ox, oy - 5, ox + 16, oy);
          ctx.stroke();
        });
      }
      break;
    }

    case 'cliff_rock': {
      ctx.fillStyle = '#5a554f';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(0, y, s, 8);
      }
      for (let i = 0; i < 420; i++) {
        const px = seeded(i, 101) * s;
        const py = seeded(i, 102) * s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.2)';
        ctx.fillRect(px, py, 6, 4);
      }
      break;
    }

    case 'cliff_ice': {
      ctx.fillStyle = '#7bb6d4';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 32; i++) {
        const px = seeded(i, 111) * s;
        const py = seeded(i, 112) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(224, 245, 255, 0.38)' : 'rgba(54, 116, 152, 0.3)';
        wrapDraw(px, py, (ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + 28, oy + 12);
          ctx.lineTo(ox + 10, oy + 36);
          ctx.closePath();
          ctx.fill();
        });
      }
      break;
    }

    case 'wall_military': {
      ctx.fillStyle = '#766b56';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const rh = s / rows;
      const bw = s / 4;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= 4; c++) {
          const x = c * bw + offset;
          const y = r * rh;
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(156, 140, 108, 0.45)' : 'rgba(110, 98, 76, 0.45)';
          ctx.fillRect(x + 2, y + 2, bw - 4, rh - 4);
          ctx.strokeStyle = 'rgba(38, 34, 26, 0.55)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 2, y + 2, bw - 4, rh - 4);
        }
      }
      break;
    }

    case 'cave_floor': {
      ctx.fillStyle = '#6c6862';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 600; i++) {
        const px = seeded(i, 121) * s;
        const py = seeded(i, 122) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(px, py, 5 + (i % 9), 4 + (i % 7));
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const sx = seeded(i, 123) * s;
        const sy = seeded(i, 124) * s;
        wrapDraw(sx, sy, (ox, oy) => {
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + 26, oy + 18);
          ctx.lineTo(ox + 48, oy + 6);
          ctx.stroke();
        });
      }
      break;
    }

    case 'bunker_floor': {
      ctx.fillStyle = '#4f5866';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#2b323d';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.strokeRect(2, s / 2, s - 4, 2);
      ctx.strokeRect(s / 2, 2, 2, s - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      for (let y = 16; y < s; y += 24) {
        for (let x = 16; x < s; x += 24) {
          ctx.fillRect(x - 4, y - 1, 8, 2);
          ctx.fillRect(x - 1, y - 4, 2, 8);
        }
      }
      ctx.fillStyle = 'rgba(245, 158, 11, 0.3)';
      ctx.fillRect(8, 8, 24, 5);
      ctx.fillRect(s - 32, s - 13, 24, 5);
      break;
    }
  }
}

function createProceduralSurfaceTexture(
  surfaceId: TerrainSurfaceId,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  drawProceduralSurfaceCanvas(surfaceId, ctx, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

interface SurfaceEntry {
  material: THREE.MeshStandardMaterial;
  defaultTexture: THREE.CanvasTexture;
  customTexture: THREE.Texture | null;
  loadedUrl: string;
  tilesPerRepeat: number;
}

export class TerrainMaterialRegistry {
  private readonly maxAniso: number;
  private readonly loader = new THREE.TextureLoader();
  private readonly entries = new Map<TerrainSurfaceId, SurfaceEntry>();
  private disposed = false;

  constructor(maxAniso: number) {
    this.maxAniso = maxAniso;
    this.loader.setCrossOrigin('anonymous');

    for (const meta of TERRAIN_SURFACE_CATALOG) {
      const defaultTexture = createProceduralSurfaceTexture(meta.id, maxAniso);
      const material = new THREE.MeshStandardMaterial({
        map: defaultTexture,
        color: 0xffffff,
        roughness: meta.defaultRoughness,
        metalness: meta.defaultMetalness,
      });
      this.entries.set(meta.id, {
        material,
        defaultTexture,
        customTexture: null,
        loadedUrl: '',
        tilesPerRepeat: meta.defaultTileRepeat,
      });
    }

    this.syncFromConfig();
  }

  public getMaterial(surfaceId: TerrainSurfaceId): THREE.MeshStandardMaterial {
    return this.entries.get(surfaceId)!.material;
  }

  public getTilesPerRepeat(surfaceId: TerrainSurfaceId): number {
    return this.entries.get(surfaceId)?.tilesPerRepeat ?? TERRAIN_SURFACE_MAP[surfaceId].defaultTileRepeat;
  }

  /** Returns a compact signature of tileRepeat settings so chunks rebuild UVs when tiling changes */
  public getUvSignature(): string {
    const parts: string[] = [];
    for (const meta of TERRAIN_SURFACE_CATALOG) {
      const e = this.entries.get(meta.id);
      parts.push(`${meta.id}:${e?.tilesPerRepeat ?? meta.defaultTileRepeat}`);
    }
    return parts.join('|');
  }

  public syncFromConfig(): boolean {
    const cfg = getActiveSystemConfig();
    const slots = cfg.terrainTextures?.slots;
    let uvChanged = false;

    for (const meta of TERRAIN_SURFACE_CATALOG) {
      const entry = this.entries.get(meta.id)!;
      const slot: TerrainTextureSlotConfig | undefined = slots?.[meta.id];
      const useCustom = Boolean(slot && slot.enabled && slot.imageUrl);
      const nextRepeat = slot?.tileRepeat ?? meta.defaultTileRepeat;
      if (Math.abs(entry.tilesPerRepeat - nextRepeat) > 0.001) {
        entry.tilesPerRepeat = nextRepeat;
        uvChanged = true;
      }

      if (!useCustom) {
        if (entry.loadedUrl !== '') {
          entry.loadedUrl = '';
          entry.material.map = entry.defaultTexture;
          if (entry.customTexture) {
            entry.customTexture.dispose();
            entry.customTexture = null;
          }
          entry.material.needsUpdate = true;
        }
        entry.material.color.setHex(0xffffff);
        entry.material.roughness = slot?.roughness ?? meta.defaultRoughness;
        entry.material.metalness = slot?.metalness ?? meta.defaultMetalness;
        continue;
      }

      const targetUrl = slot!.imageUrl;
      entry.material.color.set(slot!.tintColor || '#ffffff');
      entry.material.roughness = slot!.roughness;
      entry.material.metalness = slot!.metalness;

      if (entry.loadedUrl !== targetUrl) {
        entry.loadedUrl = targetUrl;
        this.loader.load(
          targetUrl,
          (loadedTex) => {
            if (this.disposed || entry.loadedUrl !== targetUrl) {
              loadedTex.dispose();
              return;
            }
            loadedTex.colorSpace = THREE.SRGBColorSpace;
            loadedTex.wrapS = THREE.RepeatWrapping;
            loadedTex.wrapT = THREE.RepeatWrapping;
            loadedTex.anisotropy = this.maxAniso;
            loadedTex.needsUpdate = true;

            const old = entry.customTexture;
            entry.customTexture = loadedTex;
            entry.material.map = loadedTex;
            entry.material.needsUpdate = true;
            if (old) old.dispose();
          },
          undefined,
          () => {
            // Fallback gracefully to procedural default on load error
            if (!this.disposed && entry.loadedUrl === targetUrl) {
              entry.material.map = entry.defaultTexture;
              entry.material.needsUpdate = true;
            }
          }
        );
      }
    }

    return uvChanged;
  }

  public update(dt: number): void {
    const water = this.entries.get('water');
    if (water && water.material.map) {
      water.material.map.offset.x = (water.material.map.offset.x + dt * 0.045) % 1;
      water.material.map.offset.y = (water.material.map.offset.y + dt * 0.025) % 1;
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      entry.defaultTexture.dispose();
      entry.customTexture?.dispose();
      entry.material.dispose();
    }
    this.entries.clear();
  }
}
