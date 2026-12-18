import React, { useEffect, useRef, useState } from 'react';
import { Compass, Mountain, Navigation, Swords, X } from 'lucide-react';
import { BIOME_LABELS, EARTH_LANDMARKS, RARITY_CONFIG, WORLD_RADIUS_TILES } from '../game/data';
import { getActiveSystemConfig } from '../game/systemConfigStore';
import { HudSnapshot } from '../game/types';
import { EarthWorld } from '../game/worldMap';

interface WorldMapModalProps {
  hud: HudSnapshot;
  world: EarthWorld | null;
  onClose: () => void;
  onFastTravel: (landmarkId: string) => void;
  onEnterDungeon: (dungeonId: string) => boolean;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  world,
  onClose,
  onFastTravel,
  onEnterDungeon,
}) => {
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeTab, setActiveTab] = useState<'dungeons' | 'landmarks'>('dungeons');

  const dungeons = getActiveSystemConfig().dungeons.items;
  const sortedDungeons = [...dungeons].sort((a, b) => a.recommendedLevel - b.recommendedLevel);
  const sortedLandmarks = [...EARTH_LANDMARKS].sort(
    (a, b) => a.recommendedLevel - b.recommendedLevel
  );

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas || !world) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 420;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(world.worldAtlasCanvas, 0, 0, size, size);

    const span = WORLD_RADIUS_TILES * 2.08;
    const toPx = (tile: number) => (tile / span + 0.5) * size;
    const center = size / 2;

    // Radial level rings
    const rings = [
      { rTiles: 300, label: 'Lv.20' },
      { rTiles: 640, label: 'Lv.50' },
      { rTiles: 1060, label: 'Lv.80' },
      { rTiles: 1450, label: 'Rìa Lv.100' },
    ];
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ring of rings) {
      const rPx = (ring.rTiles / span) * size;
      ctx.strokeStyle =
        ring.rTiles >= 1400 ? 'rgba(239, 68, 68, 0.55)' : 'rgba(226, 232, 240, 0.25)';
      ctx.lineWidth = ring.rTiles >= 1400 ? 1.5 : 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(center, center, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ring.rTiles >= 1400 ? '#fca5a5' : 'rgba(226, 232, 240, 0.72)';
      ctx.fillText(ring.label, center, center - rPx + 11);
    }

    // Plot all 17 Earth Landmarks
    for (const lm of EARTH_LANDMARKS) {
      const lx = toPx(lm.tileX);
      const ly = toPx(lm.tileY);
      const unlocked = hud.discoveredLandmarks.includes(lm.id);
      const defeated = hud.defeatedRimBosses.includes(lm.id);

      ctx.fillStyle = '#0f1419';
      ctx.fillRect(lx - 5, ly - 5, 10, 10);
      ctx.fillStyle = lm.isRim
        ? defeated
          ? '#10B981'
          : '#EF4444'
        : unlocked
        ? '#38BDF8'
        : '#F59E0B';
      ctx.fillRect(lx - 3.5, ly - 3.5, 7, 7);
    }

    // Plot all Bí Cảnh cave entrances as vivid diamonds
    for (const dg of dungeons) {
      const dx = toPx(dg.portalTileX);
      const dy = toPx(dg.portalTileY);
      const cleared = hud.clearedDungeons.includes(dg.id);

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#0f1419';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = cleared ? '#34D399' : '#C084FC';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }

    // Plot Player current position
    const px = toPx(hud.playerTileX);
    const py = toPx(hud.playerTileY);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }, [
    world,
    dungeons,
    hud.playerTileX,
    hud.playerTileY,
    hud.discoveredLandmarks,
    hud.defeatedRimBosses,
    hud.clearedDungeons,
  ]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 safe-modal sm:p-4">
      <div className="flex max-h-[94%] w-full max-w-5xl flex-col border border-slate-700 bg-[#0F1419] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Compass className="h-5 w-5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg sm:text-2xl font-extrabold tracking-wide text-white uppercase">
                Bản Đồ Địa Cầu &amp; Bí Cảnh Hang Động
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                Bí Cảnh đã chinh phục:{' '}
                <span className="font-mono font-bold text-purple-300 tabular-nums">
                  {hud.clearedDungeons.length}/{dungeons.length}
                </span>{' '}
                · Địa danh:{' '}
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {hud.discoveredLandmarks.length}/{EARTH_LANDMARKS.length}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="grid flex-1 gap-3 sm:gap-4 overflow-y-auto p-3 sm:p-5 short-landscape:grid-cols-[220px_1fr] short-landscape:overflow-hidden short-landscape:p-3 md:grid-cols-[420px_1fr] md:overflow-hidden">
          {/* Left: Full Earth Atlas */}
          <div className="flex flex-col items-center justify-center">
            <div className="border border-slate-700 bg-[#0a1016] p-1">
              <canvas
                ref={mapCanvasRef}
                width={420}
                height={420}
                className="block h-[230px] w-[230px] sm:h-[320px] sm:w-[320px] short-landscape:h-[205px] short-landscape:w-[205px] md:h-[420px] md:w-[420px]"
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-400">
              <span className="text-red-400">● Bạn</span>
              <span className="text-purple-400">◆ Bí Cảnh</span>
              <span className="text-sky-400">■ Đã mở</span>
              <span className="text-amber-400">■ Chưa mở</span>
              <span className="text-rose-400">■ Rìa Lv.100</span>
            </div>
          </div>

          {/* Right: Tabbed Bí Cảnh & Landmark Fast Travel List */}
          <div className="flex min-h-[200px] short-landscape:min-h-0 flex-col overflow-hidden border border-slate-800 bg-[#141C24]">
            <div className="grid grid-cols-2 border-b border-slate-800 text-xs font-bold uppercase tracking-wider">
              <button
                type="button"
                onClick={() => setActiveTab('dungeons')}
                className={`flex items-center justify-center gap-1.5 border-r border-slate-800 px-3 py-2.5 cursor-pointer transition-colors ${
                  activeTab === 'dungeons'
                    ? 'bg-purple-950/55 text-purple-200 border-b-2 border-b-purple-400'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <Mountain className="h-3.5 w-3.5" />
                <span>Bí Cảnh ({dungeons.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('landmarks')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2.5 cursor-pointer transition-colors ${
                  activeTab === 'landmarks'
                    ? 'bg-sky-950/55 text-sky-200 border-b-2 border-b-sky-400'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Địa Danh ({EARTH_LANDMARKS.length})</span>
              </button>
            </div>

            {activeTab === 'dungeons' ? (
              <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
                {sortedDungeons.map((dg) => {
                  const cleared = hud.clearedDungeons.includes(dg.id);
                  const rarityMeta = RARITY_CONFIG[dg.guaranteedRarity];
                  const isInsideThis = hud.dungeon?.id === dg.id;
                  return (
                    <div
                      key={dg.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="truncate font-display text-base font-bold tracking-wide text-purple-200">
                            {dg.name}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                            Lv.{dg.recommendedLevel}
                          </span>
                          <span
                            className="font-mono text-[10px] font-bold"
                            style={{ color: rarityMeta.color }}
                          >
                            Rương {rarityMeta.label}
                          </span>
                          {cleared && (
                            <span className="font-mono text-[10px] font-bold text-emerald-400">
                              ĐÃ VƯỢT
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {dg.rooms} phòng + Boss · {dg.subtitle} ({dg.portalTileX},{' '}
                          {dg.portalTileY})
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isInsideThis}
                        onClick={() => {
                          if (onEnterDungeon(dg.id)) {
                            onClose();
                          }
                        }}
                        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          isInsideThis
                            ? 'border-slate-700 bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'border-purple-500/75 bg-purple-950/75 text-purple-100 hover:bg-purple-800/80'
                        }`}
                      >
                        <Swords className="h-3.5 w-3.5" />
                        {isInsideThis ? 'Đang ở trong' : 'Vào Bí Cảnh'}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
                {sortedLandmarks.map((lm) => {
                  const unlocked =
                    lm.id === 'lm_base' || hud.discoveredLandmarks.includes(lm.id);
                  const rimDefeated = hud.defeatedRimBosses.includes(lm.id);
                  const biomeInfo = BIOME_LABELS[lm.biome];
                  return (
                    <div
                      key={lm.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="truncate font-display text-base font-bold tracking-wide"
                            style={{ color: lm.isRim ? '#f87171' : biomeInfo.color }}
                          >
                            {lm.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            Lv.{lm.recommendedLevel}
                          </span>
                          {rimDefeated && (
                            <span className="font-mono text-[10px] font-bold text-emerald-400">
                              ĐÃ CHINH PHỤC
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {lm.region} · Toạ độ ({lm.tileX}, {lm.tileY})
                        </div>
                      </div>

                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            onFastTravel(lm.id);
                            onClose();
                          }}
                          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-sky-500/60 bg-sky-950/60 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/70 cursor-pointer"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Dịch chuyển
                        </button>
                      ) : (
                        <span className="shrink-0 font-mono text-[11px] text-slate-500">
                          Đi tới để mở
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
