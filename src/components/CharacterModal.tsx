import React, { useState } from 'react';
import {
  Bot,
  Check,
  Crosshair,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  COMPANION_TIER_LABELS,
  companionDamageAtLevel,
  computeEffectiveGearStats,
  computeMaxGrenades,
  computeMaxMedkits,
  GEAR_SET_ORDER,
  GEAR_SETS,
  GEAR_SLOT_LABELS,
  GEAR_SLOTS,
  getDifficultyTier,
  getMaxLevel,
  getMaxPouchLevel,
  getWeaponConfig,
  PERK_ORDER,
  PERKS,
  pouchUpgradeCost,
  RARITY_CONFIG,
  upgradeCostForLevel,
  WEAPON_EVOLUTIONS,
  WEAPON_ORDER,
  weaponDamageAtLevel,
} from '../game/data';
import { AchievementId, GearSlot, HudSnapshot, PlayerAttributes, WeaponId } from '../game/types';

interface CharacterModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onUnlockWeapon: (id: WeaponId) => void;
  onUpgradeWeapon: (id: WeaponId, steps?: number) => void;
  onUpgradeGearSlot: (slot: GearSlot, steps?: number) => void;
  onUpgradeDrone: (steps?: number) => void;
  onUpgradeDog: (steps?: number) => void;
  onUpgradePouch: () => void;
  onSpendSkillPoint: (attr: keyof PlayerAttributes, steps?: number) => void;
  onClaimAchievement: (id: AchievementId) => void;
  onStartArena: () => void;
  onLeaveArena: () => void;
  onOpenPerkDraft: () => void;
}

type TabId = 'gear' | 'arsenal' | 'stats' | 'achievements';

function getAchievementProgressFromHud(hud: HudSnapshot, id: AchievementId): number {
  switch (id) {
    case 'kills_50':
    case 'kills_300':
      return hud.totalKills;
    case 'loot_100':
      return hud.totalLootCollected;
    case 'landmarks_6':
    case 'landmarks_all':
      return hud.discoveredLandmarks.length;
    case 'level_50':
    case 'level_100':
      return hud.level;
    case 'rim_all':
      return hud.defeatedRimBosses.length;
    case 'arena_wave_5':
      return hud.arena.bestWave;
  }
}

function computeMultiUpgradeCost(
  currentLv: number,
  steps: number,
  baseCost: number,
  capLv: number = getMaxLevel()
): { count: number; total: number } {
  const effectiveCap = Math.min(getMaxLevel(), capLv);
  let total = 0;
  let count = 0;
  for (let i = 0; i < steps; i++) {
    if (currentLv + i >= effectiveCap) break;
    total += upgradeCostForLevel(currentLv + i, baseCost);
    count += 1;
  }
  return { count, total };
}

export const CharacterModal: React.FC<CharacterModalProps> = ({
  hud,
  onClose,
  onUnlockWeapon,
  onUpgradeWeapon,
  onUpgradeGearSlot,
  onUpgradeDrone,
  onUpgradeDog,
  onUpgradePouch,
  onSpendSkillPoint,
  onClaimAchievement,
  onStartArena,
  onLeaveArena,
  onOpenPerkDraft,
}) => {
  const [tab, setTab] = useState<TabId>('gear');

  const pouchCost = pouchUpgradeCost(hud.pouchLevel);
  const droneTierMeta = COMPANION_TIER_LABELS[hud.companions.droneTier] ?? COMPANION_TIER_LABELS[1];
  const dogTierMeta = COMPANION_TIER_LABELS[hud.companions.dogTier] ?? COMPANION_TIER_LABELS[1];
  const activePerks = PERK_ORDER.filter((pid) => (hud.perks[pid] ?? 0) > 0);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 safe-modal sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[94%] w-full max-w-4xl flex-col border border-slate-700 bg-[#0F1419] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg sm:text-2xl font-extrabold tracking-wide text-white uppercase">
              Xưởng Trang Bị Lv.100
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Lv.{hud.level}/{hud.maxLevel} · LC{' '}
              <span className="font-mono font-bold text-sky-300 tabular-nums">
                {hud.combatPower.toLocaleString()}
              </span>{' '}
              · Thủ{' '}
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {hud.totalDef.toLocaleString()}
              </span>{' '}
              (-{hud.damageReductionPct}%)
              {hud.difficulty > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{ color: getDifficultyTier(hud.difficulty).color }}
                  >
                    ĐK {hud.difficulty}/100
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-1 font-mono text-xs sm:text-sm font-bold text-amber-300 tabular-nums">
              <Wrench className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
              {hud.scrap.toLocaleString()}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="grid grid-cols-4 border-b border-slate-800 bg-[#141C24] text-[10px] sm:text-xs font-bold uppercase tracking-wider">
          <button
            type="button"
            onClick={() => setTab('gear')}
            className={`flex items-center justify-center gap-1 px-1.5 py-2.5 sm:py-3 transition-colors cursor-pointer ${
              tab === 'gear'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Quần Áo</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('arsenal')}
            className={`flex items-center justify-center gap-1 px-1.5 py-2.5 sm:py-3 transition-colors cursor-pointer ${
              tab === 'arsenal'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Súng &amp; Pet</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`flex items-center justify-center gap-1 px-1.5 py-2.5 sm:py-3 transition-colors cursor-pointer ${
              tab === 'stats'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Chỉ Số{hud.skillPoints > 0 ? ` (+${hud.skillPoints})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('achievements')}
            className={`flex items-center justify-center gap-1 px-1.5 py-2.5 sm:py-3 transition-colors cursor-pointer ${
              tab === 'achievements'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Chiến Công{hud.claimableAchievements.length > 0 ? ` (+${hud.claimableAchievements.length})` : ''}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
          {tab === 'gear' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-800 bg-[#141C24] px-4 py-2.5 text-xs text-slate-300">
                <span>
                  Hệ thống tự động nhặt đồ, tự mặc quần áo mạnh hơn và tách đồ yếu thành Scrap. Cấp cường hoá (+Lv) được giữ nguyên khi thay đồ mới!
                </span>
                <span className="font-mono text-emerald-400 tabular-nums">
                  Đã nhặt: {hud.totalLootCollected.toLocaleString()} vật phẩm
                </span>
              </div>

              <div className="grid gap-3 short-landscape:grid-cols-2 md:grid-cols-2">
                {GEAR_SLOTS.map((slot) => {
                  const item = hud.gear[slot];
                  const upgLv = hud.gearUpgradeLevels[slot] ?? 1;
                  const rConf = RARITY_CONFIG[item.rarity];
                  const setDef = GEAR_SETS[item.setId ?? 'jungle'];
                  const eff = computeEffectiveGearStats(item, upgLv, hud.difficulty);
                  const cost1 = upgradeCostForLevel(upgLv, 28);
                  const maxLv = getMaxLevel();
                  const capLv = Math.min(maxLv, hud.level);
                  const multi10 = computeMultiUpgradeCost(upgLv, 10, 28, capLv);
                  const isMax = upgLv >= maxLv;
                  const isLevelCapped = !isMax && upgLv >= capLv;

                  return (
                    <div
                      key={slot}
                      className="flex flex-col justify-between border border-slate-800 bg-[#141C24] p-4"
                      style={{ borderColor: `${rConf.border}80` }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              <span>{GEAR_SLOT_LABELS[slot]}</span>
                              <span style={{ color: setDef.color }}>· {setDef.name}</span>
                            </div>
                            <div
                              className="font-display text-lg font-extrabold tracking-wide"
                              style={{ color: rConf.color }}
                            >
                              {item.name}
                            </div>
                          </div>
                          <div className="text-right font-mono text-xs tabular-nums">
                            <div style={{ color: rConf.color }} className="font-bold">
                              {rConf.label} · Lv.{item.itemLevel}
                            </div>
                            <div className="text-amber-300">
                              Cường hoá {upgLv}/{maxLv}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-slate-200">
                          <span className="text-emerald-400">+{eff.def.toLocaleString()} Thủ</span>
                          <span className="text-rose-400">+{eff.hp.toLocaleString()} HP</span>
                          {eff.speed > 0 && <span className="text-sky-400">+{eff.speed}% Tốc chạy</span>}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center gap-2 border-t border-slate-800 pt-3">
                        {isMax ? (
                          <span className="font-mono text-xs font-bold text-amber-400">
                            ĐÃ ĐẠT CẤP TỐI ĐA {maxLv}
                          </span>
                        ) : isLevelCapped ? (
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            Cần nhân vật đạt Lv.{upgLv + 1} để nâng tiếp
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={hud.scrap < cost1}
                              onClick={() => onUpgradeGearSlot(slot, 1)}
                              className="flex-1 whitespace-nowrap border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                            >
                              +1 Lv ({cost1.toLocaleString()})
                            </button>
                            {multi10.count > 1 && (
                              <button
                                type="button"
                                disabled={hud.scrap < cost1}
                                onClick={() => onUpgradeGearSlot(slot, multi10.count)}
                                className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                                title={`Nâng tối đa +${multi10.count} cấp (${multi10.total.toLocaleString()} Scrap)`}
                              >
                                +{multi10.count} Lv
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tactical Pouch Upgrade */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#141C24] p-4">
                <div>
                  <div className="font-display text-base font-bold uppercase text-white">
                    Balo Chiến Thuật (Lv.{hud.pouchLevel}/{getMaxPouchLevel()})
                  </div>
                  <div className="text-xs text-slate-400">
                    Sức chứa hiện tại: {computeMaxMedkits(hud.pouchLevel)} Túi Y Tế ·{' '}
                    {computeMaxGrenades(hud.pouchLevel)} Lựu Đạn (nâng cấp sẽ nạp đầy ngay).
                  </div>
                </div>
                {hud.pouchLevel >= getMaxPouchLevel() ? (
                  <span className="font-mono text-xs font-bold text-emerald-400">TỐI ĐA</span>
                ) : hud.pouchLevel >= hud.level ? (
                  <span className="font-mono text-xs font-semibold text-slate-400">
                    Cần nhân vật Lv.{hud.pouchLevel + 1}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={hud.scrap < pouchCost}
                    onClick={onUpgradePouch}
                    className="whitespace-nowrap border border-emerald-500/60 bg-emerald-950/50 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-40 cursor-pointer"
                  >
                    Nâng Balo ({pouchCost.toLocaleString()} Scrap)
                  </button>
                )}
              </div>

              {/* Biome Gear Set Bonuses */}
              <div className="border border-slate-800 bg-[#141C24] p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="font-display text-base font-bold uppercase text-amber-300">
                    Hiệu Ứng Bộ Trang Bị Địa Cầu (2 &amp; 4 Món)
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Đánh quái theo vùng để săn đủ bộ
                  </span>
                </div>
                <div className="grid gap-2 short-landscape:grid-cols-2 md:grid-cols-2">
                  {GEAR_SET_ORDER.map((setId) => {
                    const def = GEAR_SETS[setId];
                    const count = hud.activeSetCounts[setId] ?? 0;
                    return (
                      <div
                        key={setId}
                        className={`border p-2.5 text-xs ${
                          count >= 2
                            ? 'border-emerald-500/50 bg-[#0F1419]'
                            : 'border-slate-800/90 bg-[#0F1419]/60 opacity-80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold" style={{ color: def.color }}>
                            {def.name}
                          </span>
                          <span className="font-mono text-[11px] font-bold tabular-nums text-slate-300">
                            {count}/4 · {def.regionHint}
                          </span>
                        </div>
                        <div className={`mt-1 text-[11px] ${count >= 2 ? 'text-emerald-300' : 'text-slate-500'}`}>
                          [2 món] {def.bonus2Label}
                        </div>
                        <div className={`text-[11px] ${count >= 4 ? 'text-amber-300' : 'text-slate-500'}`}>
                          [4 món] {def.bonus4Label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'arsenal' && (
            <div className="space-y-5">
              {/* Companions: Drone & Robot Dog */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-2 font-display text-lg font-bold uppercase text-sky-300">
                  <Bot className="h-4 w-4" />
                  Đồng Hành Tự Động (Nâng Tới Lv.100)
                </h3>
                <div className="grid gap-3 short-landscape:grid-cols-2 md:grid-cols-2">
                  {/* Drone D1 */}
                  <div className="border border-sky-800/70 bg-[#141C24] p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-lg font-extrabold text-sky-300">
                            DRONE FALCON-D1
                          </span>
                          <span
                            className="font-mono text-[10px] font-bold uppercase"
                            style={{ color: droneTierMeta.color }}
                          >
                            {droneTierMeta.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          Tự bắn ưu tiên gần chuột · Tự nhặt đồ khi hết quái
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                        Lv.{hud.droneLevel}/{getMaxLevel()}
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-xs text-slate-200 tabular-nums">
                      Sát thương: {companionDamageAtLevel('drone', hud.droneLevel, hud.difficulty).toLocaleString()} · Số tia:{' '}
                      {hud.droneLevel >= 80 ? 3 : hud.droneLevel >= 40 ? 2 : 1}
                    </div>
                    <div className="mt-1.5 space-y-0.5 text-[11px]">
                      <div className={hud.droneLevel >= 25 ? 'text-sky-300' : 'text-slate-500'}>
                        [Lv.25] Quét Laser Quỹ Đạo (xoá đạn địch quanh đặc nhiệm)
                      </div>
                      <div className={hud.droneLevel >= 50 ? 'text-emerald-300' : 'text-slate-500'}>
                        [Lv.50] Khiên Photon Aegis (tạo giáp năng lượng mỗi 14s)
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
                      {hud.droneLevel >= getMaxLevel() ? (
                        <span className="font-mono text-xs font-bold text-amber-400">
                          ĐÃ ĐẠT LV.{getMaxLevel()}
                        </span>
                      ) : hud.droneLevel >= hud.level ? (
                        <span className="font-mono text-xs font-semibold text-slate-400">
                          Cần nhân vật đạt Lv.{hud.droneLevel + 1} để nâng tiếp
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={hud.scrap < upgradeCostForLevel(hud.droneLevel, 30)}
                            onClick={() => onUpgradeDrone(1)}
                            className="flex-1 whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                          >
                            +1 Lv ({upgradeCostForLevel(hud.droneLevel, 30).toLocaleString()})
                          </button>
                          {Math.min(10, Math.min(getMaxLevel(), hud.level) - hud.droneLevel) > 1 && (
                            <button
                              type="button"
                              disabled={hud.scrap < upgradeCostForLevel(hud.droneLevel, 30)}
                              onClick={() => onUpgradeDrone(10)}
                              className="whitespace-nowrap border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                            >
                              +{Math.min(10, Math.min(getMaxLevel(), hud.level) - hud.droneLevel)} Lv
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Robot Dog K9 */}
                  <div className="border border-amber-800/70 bg-[#141C24] p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-lg font-extrabold text-amber-300">
                            CHÓ ROBOT K9-IRON
                          </span>
                          <span
                            className="font-mono text-[10px] font-bold uppercase"
                            style={{ color: dogTierMeta.color }}
                          >
                            {dogTierMeta.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          Cận vệ cơ khí · Xả loạt đạn đôi/ba ưu tiên gần chuột
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                        Lv.{hud.dogLevel}/{getMaxLevel()}
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-xs text-slate-200 tabular-nums">
                      Sát thương: {companionDamageAtLevel('dog', hud.dogLevel, hud.difficulty).toLocaleString()} · Số tia:{' '}
                      {hud.dogLevel >= 60 ? 3 : 2}
                    </div>
                    <div className="mt-1.5 space-y-0.5 text-[11px]">
                      <div className={hud.dogLevel >= 25 ? 'text-amber-300' : 'text-slate-500'}>
                        [Lv.25] Cú Vồ Điện Từ (lao thẳng gây choáng 1.8s)
                      </div>
                      <div className={hud.dogLevel >= 50 ? 'text-rose-300' : 'text-slate-500'}>
                        [Lv.50] Tiếng Hú Săn Mồi (đánh dấu quái nhận +30% sát thương)
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
                      {hud.dogLevel >= getMaxLevel() ? (
                        <span className="font-mono text-xs font-bold text-amber-400">
                          ĐÃ ĐẠT LV.{getMaxLevel()}
                        </span>
                      ) : hud.dogLevel >= hud.level ? (
                        <span className="font-mono text-xs font-semibold text-slate-400">
                          Cần nhân vật đạt Lv.{hud.dogLevel + 1} để nâng tiếp
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={hud.scrap < upgradeCostForLevel(hud.dogLevel, 30)}
                            onClick={() => onUpgradeDog(1)}
                            className="flex-1 whitespace-nowrap border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                          >
                            +1 Lv ({upgradeCostForLevel(hud.dogLevel, 30).toLocaleString()})
                          </button>
                          {Math.min(10, Math.min(getMaxLevel(), hud.level) - hud.dogLevel) > 1 && (
                            <button
                              type="button"
                              disabled={hud.scrap < upgradeCostForLevel(hud.dogLevel, 30)}
                              onClick={() => onUpgradeDog(10)}
                              className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                            >
                              +{Math.min(10, Math.min(getMaxLevel(), hud.level) - hud.dogLevel)} Lv
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Contra Weapons */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-2 font-display text-lg font-bold uppercase text-amber-300">
                  <Sparkles className="h-4 w-4" />
                  Kho Vũ Khí Contra &amp; Siêu Vũ Khí Tiến Hoá
                </h3>
                <div className="grid gap-3 short-landscape:grid-cols-2 md:grid-cols-2">
                  {WEAPON_ORDER.map((wId) => {
                    const def = getWeaponConfig(wId);
                    const evo = WEAPON_EVOLUTIONS[wId];
                    const unlocked = hud.unlockedWeapons.includes(wId);
                    const evolved = hud.evolvedWeapons.includes(wId);
                    const lv = hud.weaponLevels[wId] ?? 1;
                    const maxLv = getMaxLevel();
                    const cost1 = upgradeCostForLevel(lv, 35);
                    const dmg = weaponDamageAtLevel(wId, lv, hud.difficulty);
                    const count = def.projectileCount(lv);
                    const reqPerkName = PERKS[evo.requiredPerk].name;

                    return (
                      <div
                        key={wId}
                        className={`border p-4 ${
                          evolved
                            ? 'border-amber-400/75 bg-gradient-to-b from-amber-950/30 to-[#141C24]'
                            : 'border-slate-800 bg-[#141C24]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className="font-display text-xl font-extrabold"
                                style={{ color: def.color }}
                              >
                                [{def.code}{evolved ? '★' : ''}]
                              </span>
                              <span className="font-display text-lg font-bold text-white">
                                {evolved ? evo.evolvedName : def.name}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {evolved ? `Siêu vũ khí tiến hoá · ${def.subtitle}` : def.subtitle}
                            </div>
                          </div>
                          {unlocked && (
                            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                              Lv.{lv}/{maxLv}
                            </span>
                          )}
                        </div>

                        <p className="mt-2 text-xs text-slate-400">
                          {evolved ? evo.description : def.description}
                        </p>
                        <div className="mt-2 font-mono text-xs text-slate-200 tabular-nums">
                          Sát thương/viên: {dmg.toLocaleString()} · Số tia: {count}
                          {def.pierce ? ' · Xuyên giáp' : ''}
                        </div>
                        {!evolved && unlocked && (
                          <div className="mt-1 text-[11px] text-amber-300/80">
                            Tiến hoá thành {evo.evolvedName}: Cần Súng Lv.{evo.requiredWeaponLevel} + Thẻ {reqPerkName} Lv.{evo.requiredPerkLevel}
                          </div>
                        )}

                        <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
                          {!unlocked ? (
                            <button
                              type="button"
                              disabled={hud.scrap < def.unlockCost}
                              onClick={() => onUnlockWeapon(wId)}
                              className="flex-1 whitespace-nowrap border border-emerald-500/60 bg-emerald-950/50 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-40 cursor-pointer"
                            >
                              Mở Khoá ({def.unlockCost.toLocaleString()} Scrap)
                            </button>
                          ) : lv >= maxLv ? (
                            <span className="font-mono text-xs font-bold text-amber-400">
                              ĐÃ ĐẠT LV.{maxLv}
                            </span>
                          ) : lv >= hud.level ? (
                            <span className="font-mono text-xs font-semibold text-slate-400">
                              Cần nhân vật đạt Lv.{lv + 1} để nâng tiếp
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={hud.scrap < cost1}
                                onClick={() => onUpgradeWeapon(wId, 1)}
                                className="flex-1 whitespace-nowrap border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                              >
                                +1 Lv ({cost1.toLocaleString()})
                              </button>
                              {Math.min(10, Math.min(maxLv, hud.level) - lv) > 1 && (
                                <button
                                  type="button"
                                  disabled={hud.scrap < cost1}
                                  onClick={() => onUpgradeWeapon(wId, 10)}
                                  className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                                >
                                  +{Math.min(10, Math.min(maxLv, hud.level) - lv)} Lv
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Roguelite Perks */}
              <div className="border border-slate-800 bg-[#141C24] p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="font-display text-base font-bold uppercase text-sky-300">
                    Thẻ Kỹ Năng Đã Chọn ({activePerks.length}/{PERK_ORDER.length})
                  </div>
                  {hud.pendingPerkDrafts > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPerkDraft();
                      }}
                      className="whitespace-nowrap border border-amber-400 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/35 cursor-pointer"
                    >
                      Chọn Thẻ Ngay (+{hud.pendingPerkDrafts})
                    </button>
                  )}
                </div>
                {activePerks.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Lên cấp (Lv.2 và mỗi 3 cấp), hạ Boss vùng, chiếm Hòm Tiếp Tế hoặc vượt 3 đợt Đấu Trường để chọn Thẻ Kỹ Năng!
                  </p>
                ) : (
                  <div className="grid gap-2 short-landscape:grid-cols-2 sm:grid-cols-2">
                    {activePerks.map((pid) => {
                      const def = PERKS[pid];
                      const lv = hud.perks[pid] ?? 0;
                      return (
                        <div key={pid} className="border border-slate-800 bg-[#0F1419] px-3 py-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold" style={{ color: def.accentColor }}>
                              {def.name}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                              Lv.{lv}/{def.maxLevel}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{def.detailAtLevel(lv)}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'stats' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border border-slate-800 bg-[#141C24] px-4 py-3 text-sm">
                <span className="text-slate-300">Điểm kỹ năng chưa cộng:</span>
                <span className="font-mono text-lg font-extrabold text-amber-300 tabular-nums">
                  {hud.skillPoints} điểm
                </span>
              </div>

              <div className="grid gap-3 short-landscape:grid-cols-2 md:grid-cols-2">
                {(
                  [
                    { key: 'vitality', label: 'Sinh Lực & Giáp', desc: 'Tăng HP tối đa và Phòng Thủ cơ bản theo cấp.' },
                    { key: 'firepower', label: 'Hoả Lực', desc: '+5.5% sát thương súng & +3% sát thương Drone/K9 mỗi điểm.' },
                    { key: 'agility', label: 'Cơ Động', desc: 'Tăng tốc chạy, thể lực và tốc độ chạy của Chó Robot.' },
                    { key: 'crit', label: 'Chí Mạng', desc: '+2.5% tỉ lệ bạo kích 185% sát thương.' },
                  ] as const
                ).map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-3 border border-slate-800 bg-[#141C24] p-4"
                  >
                    <div>
                      <div className="font-display text-base font-bold text-white">
                        {row.label}{' '}
                        <span className="font-mono text-amber-300 tabular-nums">
                          ({hud.attributes[row.key]})
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">{row.desc}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={hud.skillPoints <= 0}
                        onClick={() => onSpendSkillPoint(row.key, 1)}
                        className="whitespace-nowrap border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 font-mono text-xs font-bold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={hud.skillPoints < 2}
                        onClick={() => onSpendSkillPoint(row.key, 10)}
                        className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 font-mono text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                      >
                        +10
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 border border-slate-800 bg-[#141C24] p-4 font-mono text-xs tabular-nums sm:grid-cols-4">
                <div>
                  <div className="text-slate-400">Quái đã diệt</div>
                  <div className="mt-1 text-base font-bold text-white">{hud.totalKills.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-slate-400">Đồ đã nhặt</div>
                  <div className="mt-1 text-base font-bold text-amber-300">{hud.totalLootCollected.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-slate-400">Xa căn cứ nhất</div>
                  <div className="mt-1 text-base font-bold text-sky-300">{hud.maxDistanceTiles}m</div>
                </div>
                <div>
                  <div className="text-slate-400">Boss Rìa Lv.100</div>
                  <div className="mt-1 text-base font-bold text-red-400">{hud.defeatedRimBosses.length}/4</div>
                </div>
              </div>
            </div>
          )}

          {tab === 'achievements' && (
            <div className="space-y-4">
              {/* Endless Wave Survival Arena Launcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/60 bg-gradient-to-r from-amber-950/40 via-[#141C24] to-[#141C24] p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-display text-lg font-extrabold uppercase text-amber-300">
                    <Swords className="h-4 w-4 shrink-0" />
                    Đấu Trường Sinh Tồn Vô Tận
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Chống chọi các đợt quái &amp; Boss tăng cấp liên tục. Thưởng Scrap lớn mỗi đợt và tặng Thẻ Kỹ Năng sau mỗi 3 đợt! Kỷ lục:{' '}
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      Đợt {hud.arena.bestWave}
                    </span>
                    .
                  </p>
                </div>
                {hud.arena.active ? (
                  <button
                    type="button"
                    onClick={() => {
                      onLeaveArena();
                      onClose();
                    }}
                    className="whitespace-nowrap border border-red-500 bg-red-950/70 px-4 py-2 text-xs font-extrabold text-red-200 uppercase hover:bg-red-900 cursor-pointer"
                  >
                    Rời Đấu Trường (Đợt {hud.arena.wave})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onStartArena();
                      onClose();
                    }}
                    className="whitespace-nowrap border border-amber-400 bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 uppercase hover:bg-amber-400 cursor-pointer"
                  >
                    Vào Đấu Trường Ngay
                  </button>
                )}
              </div>

              {/* Achievements Handbook */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-display text-base font-bold uppercase text-white">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    Sổ Tay Chiến Công (Buff Vĩnh Viễn)
                  </h3>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    Đã nhận: {hud.claimedAchievements.length}/{ACHIEVEMENTS.length}
                  </span>
                </div>

                <div className="grid gap-2.5 short-landscape:grid-cols-2 md:grid-cols-2">
                  {ACHIEVEMENTS.map((ach) => {
                    const progress = getAchievementProgressFromHud(hud, ach.id);
                    const pct = Math.min(100, Math.round((progress / Math.max(1, ach.target)) * 100));
                    const claimed = hud.claimedAchievements.includes(ach.id);
                    const claimable = !claimed && progress >= ach.target;

                    return (
                      <div
                        key={ach.id}
                        className={`flex flex-col justify-between border p-3.5 ${
                          claimable
                            ? 'border-amber-400 bg-amber-950/25'
                            : claimed
                            ? 'border-emerald-700/60 bg-[#141C24]/70'
                            : 'border-slate-800 bg-[#141C24]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-display text-base font-bold text-white">
                                {ach.name}
                              </div>
                              <div className="text-[11px] text-slate-400">{ach.description}</div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                              {Math.min(progress, ach.target).toLocaleString()}/{ach.target.toLocaleString()}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden bg-slate-900">
                            <div
                              className={`h-full transition-all ${
                                claimed ? 'bg-emerald-500' : claimable ? 'bg-amber-400' : 'bg-sky-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                          <span className="text-[11px] font-bold text-emerald-300">{ach.rewardLabel}</span>
                          {claimed ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-400">
                              <Check className="h-3.5 w-3.5" />
                              Đã nhận
                            </span>
                          ) : claimable ? (
                            <button
                              type="button"
                              onClick={() => onClaimAchievement(ach.id)}
                              className="whitespace-nowrap border border-amber-400 bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 uppercase hover:bg-amber-300 cursor-pointer"
                            >
                              Nhận thưởng
                            </button>
                          ) : (
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums">{pct}%</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
