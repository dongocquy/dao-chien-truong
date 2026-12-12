import React, { useState } from 'react';
import {
  Bot,
  Crosshair,
  Shield,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  companionDamageAtLevel,
  computeEffectiveGearStats,
  computeMaxGrenades,
  computeMaxMedkits,
  GEAR_SLOT_LABELS,
  GEAR_SLOTS,
  MAX_LEVEL,
  MAX_POUCH_LEVEL,
  pouchUpgradeCost,
  RARITY_CONFIG,
  upgradeCostForLevel,
  WEAPON_ORDER,
  weaponDamageAtLevel,
  WEAPONS,
} from '../game/data';
import { GearSlot, HudSnapshot, PlayerAttributes, WeaponId } from '../game/types';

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
}

type TabId = 'gear' | 'arsenal' | 'stats';

function computeMultiUpgradeCost(currentLv: number, steps: number, baseCost: number): { count: number; total: number } {
  let total = 0;
  let count = 0;
  for (let i = 0; i < steps; i++) {
    if (currentLv + i >= MAX_LEVEL) break;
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
}) => {
  const [tab, setTab] = useState<TabId>('gear');

  const pouchCost = pouchUpgradeCost(hud.pouchLevel);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 safe-modal sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col border border-slate-700 bg-[#0F1419] text-slate-100 shadow-2xl">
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
        <div className="grid grid-cols-3 border-b border-slate-800 bg-[#141C24] text-[11px] sm:text-xs font-bold uppercase tracking-wider">
          <button
            type="button"
            onClick={() => setTab('gear')}
            className={`flex items-center justify-center gap-1.5 px-2 py-3 transition-colors cursor-pointer ${
              tab === 'gear'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="truncate">Quần Áo</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('arsenal')}
            className={`flex items-center justify-center gap-1.5 px-2 py-3 transition-colors cursor-pointer ${
              tab === 'arsenal'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="truncate">Súng &amp; Pet</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`flex items-center justify-center gap-1.5 px-2 py-3 transition-colors cursor-pointer ${
              tab === 'stats'
                ? 'border-b-2 border-amber-400 bg-[#0F1419] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="truncate">Chỉ Số {hud.skillPoints > 0 ? `(+${hud.skillPoints})` : ''}</span>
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

              <div className="grid gap-3 md:grid-cols-2">
                {GEAR_SLOTS.map((slot) => {
                  const item = hud.gear[slot];
                  const upgLv = hud.gearUpgradeLevels[slot] ?? 1;
                  const rConf = RARITY_CONFIG[item.rarity];
                  const eff = computeEffectiveGearStats(item, upgLv);
                  const cost1 = upgradeCostForLevel(upgLv, 28);
                  const multi10 = computeMultiUpgradeCost(upgLv, 10, 28);
                  const isMax = upgLv >= MAX_LEVEL;

                  return (
                    <div
                      key={slot}
                      className="flex flex-col justify-between border border-slate-800 bg-[#141C24] p-4"
                      style={{ borderColor: `${rConf.border}80` }}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              {GEAR_SLOT_LABELS[slot]}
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
                              Cường hoá {upgLv}/{MAX_LEVEL}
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
                            ĐÃ ĐẠT CẤP TỐI ĐA 100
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
                            <button
                              type="button"
                              disabled={hud.scrap < cost1}
                              onClick={() => onUpgradeGearSlot(slot, 10)}
                              className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                              title={`Nâng tối đa +${multi10.count} cấp (${multi10.total.toLocaleString()} Scrap)`}
                            >
                              +{multi10.count} Lv
                            </button>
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
                    Balo Chiến Thuật (Lv.{hud.pouchLevel}/{MAX_POUCH_LEVEL})
                  </div>
                  <div className="text-xs text-slate-400">
                    Sức chứa hiện tại: {computeMaxMedkits(hud.pouchLevel)} Túi Y Tế ·{' '}
                    {computeMaxGrenades(hud.pouchLevel)} Lựu Đạn (nâng cấp sẽ nạp đầy ngay).
                  </div>
                </div>
                {hud.pouchLevel < MAX_POUCH_LEVEL ? (
                  <button
                    type="button"
                    disabled={hud.scrap < pouchCost}
                    onClick={onUpgradePouch}
                    className="whitespace-nowrap border border-emerald-500/60 bg-emerald-950/50 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-40 cursor-pointer"
                  >
                    Nâng Balo ({pouchCost.toLocaleString()} Scrap)
                  </button>
                ) : (
                  <span className="font-mono text-xs font-bold text-emerald-400">TỐI ĐA</span>
                )}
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
                <div className="grid gap-3 md:grid-cols-2">
                  {/* Drone D1 */}
                  <div className="border border-sky-800/70 bg-[#141C24] p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-display text-lg font-extrabold text-sky-300">
                          DRONE FALCON-D1
                        </div>
                        <div className="text-xs text-slate-400">
                          Tự bắn ưu tiên gần chuột · Tự nhặt đồ khi hết quái
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                        Lv.{hud.droneLevel}/{MAX_LEVEL}
                      </span>
                    </div>
                    <div className="mt-2.5 font-mono text-xs text-slate-200 tabular-nums">
                      Sát thương: {companionDamageAtLevel('drone', hud.droneLevel).toLocaleString()} · Số tia:{' '}
                      {hud.droneLevel >= 80 ? 3 : hud.droneLevel >= 40 ? 2 : 1}
                    </div>
                    <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
                      {hud.droneLevel >= MAX_LEVEL ? (
                        <span className="font-mono text-xs font-bold text-amber-400">ĐÃ ĐẠT LV.100</span>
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
                          <button
                            type="button"
                            disabled={hud.scrap < upgradeCostForLevel(hud.droneLevel, 30)}
                            onClick={() => onUpgradeDrone(10)}
                            className="whitespace-nowrap border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                          >
                            +{Math.min(10, MAX_LEVEL - hud.droneLevel)} Lv
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Robot Dog K9 */}
                  <div className="border border-amber-800/70 bg-[#141C24] p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-display text-lg font-extrabold text-amber-300">
                          CHÓ ROBOT K9-IRON
                        </div>
                        <div className="text-xs text-slate-400">
                          Cận vệ cơ khí · Xả loạt đạn đôi/ba ưu tiên gần chuột
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                        Lv.{hud.dogLevel}/{MAX_LEVEL}
                      </span>
                    </div>
                    <div className="mt-2.5 font-mono text-xs text-slate-200 tabular-nums">
                      Sát thương: {companionDamageAtLevel('dog', hud.dogLevel).toLocaleString()} · Số tia:{' '}
                      {hud.dogLevel >= 60 ? 3 : 2}
                    </div>
                    <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
                      {hud.dogLevel >= MAX_LEVEL ? (
                        <span className="font-mono text-xs font-bold text-amber-400">ĐÃ ĐẠT LV.100</span>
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
                          <button
                            type="button"
                            disabled={hud.scrap < upgradeCostForLevel(hud.dogLevel, 30)}
                            onClick={() => onUpgradeDog(10)}
                            className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                          >
                            +{Math.min(10, MAX_LEVEL - hud.dogLevel)} Lv
                          </button>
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
                  Kho Vũ Khí Contra (Nâng Tới Lv.100)
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {WEAPON_ORDER.map((wId) => {
                    const def = WEAPONS[wId];
                    const unlocked = hud.unlockedWeapons.includes(wId);
                    const lv = hud.weaponLevels[wId] ?? 1;
                    const cost1 = upgradeCostForLevel(lv, 35);
                    const dmg = weaponDamageAtLevel(wId, lv);
                    const count = def.projectileCount(lv);

                    return (
                      <div key={wId} className="border border-slate-800 bg-[#141C24] p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className="font-display text-xl font-extrabold"
                                style={{ color: def.color }}
                              >
                                [{def.code}]
                              </span>
                              <span className="font-display text-lg font-bold text-white">
                                {def.name}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">{def.subtitle}</div>
                          </div>
                          {unlocked && (
                            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                              Lv.{lv}/{MAX_LEVEL}
                            </span>
                          )}
                        </div>

                        <p className="mt-2 text-xs text-slate-400">{def.description}</p>
                        <div className="mt-2 font-mono text-xs text-slate-200 tabular-nums">
                          Sát thương/viên: {dmg.toLocaleString()} · Số tia: {count}
                          {def.pierce ? ' · Xuyên giáp' : ''}
                        </div>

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
                          ) : lv >= MAX_LEVEL ? (
                            <span className="font-mono text-xs font-bold text-amber-400">ĐÃ ĐẠT LV.100</span>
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
                              <button
                                type="button"
                                disabled={hud.scrap < cost1}
                                onClick={() => onUpgradeWeapon(wId, 10)}
                                className="whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/60 disabled:opacity-40 cursor-pointer"
                              >
                                +{Math.min(10, MAX_LEVEL - lv)} Lv
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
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

              <div className="grid gap-3 md:grid-cols-2">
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
        </div>
      </div>
    </div>
  );
};
