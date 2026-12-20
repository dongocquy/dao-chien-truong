import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { computeDifficultyFromConfig, SystemConfigEnvelope } from '../shared/systemConfig';
import { CharacterModal } from './components/CharacterModal';
import { CombatHud } from './components/CombatHud';
import { LandscapeStage, tryLockLandscape } from './components/LandscapeGuard';
import { NpcModal } from './components/NpcModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PerkDraftModal } from './components/PerkDraftModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import {
  clearSavedGame,
  createNewSaveState,
  loadSavedGame,
  loadStoredDifficulty,
} from './game/data';
import { GameEngine } from './game/engine';
import { captureGameScreenshot, GameVideoRecorder } from './game/mediaCapture';
import { soundEngine } from './game/sound';
import { GraphicsQualityMode } from './game/vfx3d';
import {
  fetchLatestSystemConfig,
  getActiveSystemConfigEnvelope,
  subscribeSystemConfig,
} from './game/systemConfigStore';
import {
  AchievementId,
  ActiveModal,
  GameScreen,
  GearSlot,
  HudSnapshot,
  PlayerAttributes,
  SavedGameState,
  ToastMessage,
  WeaponId,
} from './game/types';

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('TITLE_MENU');
  const [activeModal, setActiveModal] = useState<ActiveModal>('NONE');
  const [activeNpcId, setActiveNpcId] = useState<string>('commander');
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(() => loadSavedGame());
  const [sessionSave, setSessionSave] = useState<SavedGameState | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [muted, setMuted] = useState<boolean>(false);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQualityMode>(() => {
    try {
      return window.localStorage.getItem('ec_gfx_quality') === 'smooth' ? 'smooth' : 'high';
    } catch {
      return 'high';
    }
  });
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordSeconds, setRecordSeconds] = useState<number>(0);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [configEnvelope, setConfigEnvelope] = useState<SystemConfigEnvelope>(() =>
    getActiveSystemConfigEnvelope()
  );

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const recorderRef = useRef<GameVideoRecorder | null>(null);
  const lastAppliedDmRef = useRef(computeDifficultyFromConfig(getActiveSystemConfigEnvelope().config));

  const pushToast = useCallback((toast: ToastMessage) => {
    setToasts((prev) => [...prev.slice(-4), toast]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== toast.id));
    }, 3400);
  }, []);

  // Subscribe to live SystemConfig updates from D1 API
  useEffect(() => {
    const unsubscribe = subscribeSystemConfig((nextEnvelope) => {
      const prevDm = lastAppliedDmRef.current;
      const nextDm = computeDifficultyFromConfig(nextEnvelope.config);
      lastAppliedDmRef.current = nextDm;
      setConfigEnvelope(nextEnvelope);

      if (engineRef.current) {
        engineRef.current.syncWithSystemConfig(
          prevDm.monsterHpMult,
          prevDm.monsterDamageMult,
          prevDm.monsterSpeedMult
        );
      }
    });

    void fetchLatestSystemConfig();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchLatestSystemConfig();
      }
    };
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, []);

  // Poll /api/config based on server-configured interval (zero hardcoded poll interval)
  useEffect(() => {
    const intervalMs = Math.max(10, configEnvelope.config.general.configPollIntervalSec) * 1000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatestSystemConfig();
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [configEnvelope.config.general.configPollIntervalSec]);

  useEffect(() => {
    if (screen === 'TITLE_MENU') {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    const container = viewportRef.current;
    if (!container || engineRef.current) return;

    const engine = new GameEngine(
      container,
      sessionSave,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onToast: (toast) => pushToast(toast),
        onOpenNpc: (npcId) => {
          setActiveNpcId(npcId);
          setActiveModal('NPC_DIALOGUE');
        },
        onOpenCharacter: () => {
          setActiveModal((prev) => (prev === 'CHARACTER' ? 'NONE' : 'CHARACTER'));
        },
        onOpenWorldMap: () => {
          setActiveModal((prev) => (prev === 'WORLD_MAP' ? 'NONE' : 'WORLD_MAP'));
        },
        onOpenPerkDraft: () => {
          setActiveModal('PERK_DRAFT');
        },
        onPauseToggle: () => {
          setActiveModal((modal) => {
            if (modal !== 'NONE') return 'NONE';
            setScreen((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
            return 'NONE';
          });
        },
        onGameOver: () => {
          setActiveModal('NONE');
          setScreen('GAME_OVER');
        },
        onVictory: () => {
          setActiveModal('NONE');
          setScreen('VICTORY');
        },
      },
      graphicsQuality
    );

    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [screen === 'TITLE_MENU', sessionSave, pushToast]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const shouldPause = screen !== 'PLAYING' || activeModal !== 'NONE';
    engine.setPaused(shouldPause);
  }, [screen, activeModal]);

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const handleToggleGraphicsQuality = useCallback(() => {
    setGraphicsQuality((prev) => {
      const next: GraphicsQualityMode = prev === 'high' ? 'smooth' : 'high';
      try {
        window.localStorage.setItem('ec_gfx_quality', next);
      } catch {
        // ignore storage errors
      }
      engineRef.current?.setGraphicsQuality(next);
      pushToast({
        id: Date.now() + Math.floor(Math.random() * 1000),
        text:
          next === 'high'
            ? 'Đồ họa: CAO (Hiệu ứng Bloom phát quang & ánh sáng động).'
            : 'Đồ họa: MƯỢT (Ưu tiên tối đa tốc độ khung hình).',
        tone: 'info',
      });
      return next;
    });
  }, [pushToast]);

  const handleTakeScreenshot = useCallback(async () => {
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 140);
    const res = await captureGameScreenshot(viewportRef.current);
    pushToast({
      id: Date.now() + Math.floor(Math.random() * 1000),
      text: res.ok
        ? 'Đã chụp & tải xuống ảnh màn hình (.png).'
        : res.error || 'Không thể chụp ảnh màn hình.',
      tone: res.ok ? 'reward' : 'warning',
    });
  }, [pushToast]);

  const handleToggleRecord = useCallback(async () => {
    const existing = recorderRef.current;
    if (existing && existing.isRecording()) {
      setIsRecording(false);
      setRecordSeconds(0);
      const saved = await existing.stop();
      if (saved) {
        const sizeMb = (saved.byteSize / (1024 * 1024)).toFixed(2);
        pushToast({
          id: Date.now() + Math.floor(Math.random() * 1000),
          text: `Đã lưu video quay màn hình (${saved.durationSec}s · ${sizeMb} MB).`,
          tone: 'reward',
        });
      } else {
        pushToast({
          id: Date.now() + Math.floor(Math.random() * 1000),
          text: 'Đã dừng quay video.',
          tone: 'info',
        });
      }
      return;
    }

    const recorder = existing ?? new GameVideoRecorder();
    recorderRef.current = recorder;
    const started = recorder.start(viewportRef.current, (sec) => {
      setRecordSeconds(sec);
    });
    if (!started.ok) {
      pushToast({
        id: Date.now() + Math.floor(Math.random() * 1000),
        text: started.error || 'Không thể bắt đầu quay phim.',
        tone: 'warning',
      });
      return;
    }
    setRecordSeconds(0);
    setIsRecording(true);
    pushToast({
      id: Date.now() + Math.floor(Math.random() * 1000),
      text: 'Đang quay phim chiến trường (kèm âm thanh game)...',
      tone: 'info',
    });
  }, [pushToast]);

  useEffect(() => {
    return () => {
      recorderRef.current?.destroy();
      recorderRef.current = null;
    };
  }, []);

  const handleStartNew = useCallback(() => {
    if (configEnvelope.config.general.maintenanceMode) return;
    void tryLockLandscape(false);
    clearSavedGame();
    const fresh = createNewSaveState();
    fresh.difficulty = loadStoredDifficulty();
    setSessionSave(fresh);
    setSavedGame(fresh);
    setActiveModal('NONE');
    setScreen('PLAYING');
  }, [configEnvelope.config.general.maintenanceMode]);

  const handleContinue = useCallback(() => {
    if (configEnvelope.config.general.maintenanceMode) return;
    void tryLockLandscape(false);
    const loaded = loadSavedGame() ?? createNewSaveState();
    loaded.difficulty = loadStoredDifficulty();
    setSessionSave(loaded);
    setActiveModal('NONE');
    setScreen('PLAYING');
  }, [configEnvelope.config.general.maintenanceMode]);

  const handleReturnToTitle = useCallback(() => {
    if (recorderRef.current?.isRecording()) {
      void recorderRef.current.stop();
      setIsRecording(false);
      setRecordSeconds(0);
    }
    if (engineRef.current) {
      engineRef.current.saveNow();
      setSavedGame(engineRef.current.getSaveState());
    }
    setActiveModal('NONE');
    setScreen('TITLE_MENU');
  }, []);

  const handleRespawn = useCallback(() => {
    engineRef.current?.respawnAtBase();
    setScreen('PLAYING');
  }, []);

  if (screen === 'TITLE_MENU') {
    return (
      <LandscapeStage>
        <OfflineIndicator />
        <TitleScreen
          savedGame={savedGame}
          systemConfig={configEnvelope.config}
          muted={muted}
          onToggleMute={handleToggleMute}
          onContinue={handleContinue}
          onNewGame={handleStartNew}
        />
      </LandscapeStage>
    );
  }

  return (
    <LandscapeStage>
      <div className="relative h-full w-full overflow-hidden bg-[#0F1419]">
        <OfflineIndicator />
        <div
          ref={viewportRef}
          className="relative block h-full w-full touch-none cursor-crosshair select-none"
        />

        {shutterFlash && (
          <div className="pointer-events-none fixed inset-0 z-40 bg-white/75" />
        )}

        {hud && (
          <CombatHud
            hud={hud}
            world={engineRef.current?.world ?? null}
            toasts={toasts}
            muted={muted}
            graphicsQuality={graphicsQuality}
            isRecording={isRecording}
            recordSeconds={recordSeconds}
            onTakeScreenshot={() => {
              void handleTakeScreenshot();
            }}
            onToggleRecord={() => {
              void handleToggleRecord();
            }}
            onToggleGraphicsQuality={handleToggleGraphicsQuality}
            onToggleMute={handleToggleMute}
            onPause={() => setScreen('PAUSED')}
            onOpenCharacter={() => setActiveModal('CHARACTER')}
            onOpenWorldMap={() => setActiveModal('WORLD_MAP')}
            onOpenPerkDraft={() => engineRef.current?.openPendingPerkDraft()}
            onTriggerOverdrive={() => engineRef.current?.triggerOverdrive()}
            onLeaveArena={() => engineRef.current?.leaveEndlessArena()}
            onLeaveDungeon={() => engineRef.current?.leaveDungeon()}
            onSelectWeapon={(id: WeaponId) => engineRef.current?.switchWeapon(id)}
            onUseMedkit={() => engineRef.current?.useMedkit()}
            onThrowGrenade={() => engineRef.current?.throwGrenade()}
            onToggleAutoFire={() => engineRef.current?.toggleAutoFire()}
            onDodgeRoll={() => engineRef.current?.dodgeRoll()}
            onInteract={() => engineRef.current?.interact()}
            onJoystickMove={(dx, dy) => engineRef.current?.setVirtualJoystick(dx, dy)}
            onCameraLook={(dyaw, dpitch) => engineRef.current?.rotateCamera(dyaw, dpitch)}
            onManualFireChange={(down) => engineRef.current?.setManualFire(down)}
          />
        )}

        {hud && activeModal === 'CHARACTER' && (
          <CharacterModal
            hud={hud}
            onClose={() => setActiveModal('NONE')}
            onUnlockWeapon={(id) => engineRef.current?.unlockWeapon(id)}
            onUpgradeWeapon={(id, steps) => engineRef.current?.upgradeWeapon(id, steps)}
            onUpgradeGearSlot={(slot: GearSlot, steps) => engineRef.current?.upgradeGearSlot(slot, steps)}
            onUpgradeDrone={(steps) => engineRef.current?.upgradeDrone(steps)}
            onUpgradeDog={(steps) => engineRef.current?.upgradeDog(steps)}
            onUpgradePouch={() => engineRef.current?.upgradePouch()}
            onSpendSkillPoint={(attr: keyof PlayerAttributes, steps) =>
              engineRef.current?.spendSkillPoint(attr, steps)
            }
            onClaimAchievement={(id: AchievementId) => engineRef.current?.claimAchievement(id)}
            onStartArena={() => engineRef.current?.startEndlessArena()}
            onLeaveArena={() => engineRef.current?.leaveEndlessArena()}
            onOpenPerkDraft={() => engineRef.current?.openPendingPerkDraft()}
          />
        )}

        {hud && activeModal === 'NPC_DIALOGUE' && (
          <NpcModal
            npcId={activeNpcId}
            hud={hud}
            onClose={() => setActiveModal('NONE')}
            onOpenCharacter={() => setActiveModal('CHARACTER')}
            onOpenWorldMap={() => setActiveModal('WORLD_MAP')}
            onFullHeal={() => engineRef.current?.fullHealAtCamp()}
            onBuyMedkit={() => engineRef.current?.buyMedkit()}
            onBuyGrenade={() => engineRef.current?.buyGrenade()}
            onStartArena={() => engineRef.current?.startEndlessArena()}
            onLeaveArena={() => engineRef.current?.leaveEndlessArena()}
          />
        )}

        {hud && activeModal === 'WORLD_MAP' && (
          <WorldMapModal
            hud={hud}
            world={engineRef.current?.world ?? null}
            onClose={() => setActiveModal('NONE')}
            onFastTravel={(id) => engineRef.current?.fastTravel(id)}
            onEnterDungeon={(dungeonId) => {
              const ok = engineRef.current?.enterDungeon(dungeonId);
              if (ok) setActiveModal('NONE');
              return Boolean(ok);
            }}
          />
        )}

        {hud && activeModal === 'PERK_DRAFT' && hud.perkDraftChoices && hud.perkDraftChoices.length > 0 && (
          <PerkDraftModal
            choices={hud.perkDraftChoices}
            remainingDrafts={hud.pendingPerkDrafts}
            onChoose={(idx) => {
              const hasMore = engineRef.current?.choosePerkDraft(idx);
              if (!hasMore) {
                setActiveModal('NONE');
              }
            }}
            onDefer={() => setActiveModal('NONE')}
          />
        )}

        {/* PAUSED OVERLAY */}
        {screen === 'PAUSED' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 safe-modal sm:p-4">
            <div className="max-h-[94%] w-full max-w-sm overflow-y-auto border border-slate-700 bg-[#0F1419] p-4 sm:p-6 text-center shadow-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white uppercase">
                Tạm Dừng
              </h2>
              <p className="mt-1 text-xs text-slate-400">Tiến trình của anh đã được tự động lưu.</p>
              <div className="mt-3.5 sm:mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('PLAYING')}
                  className="flex items-center justify-center gap-2 border border-red-500 bg-red-600 px-4 py-3 font-display text-base font-bold text-white uppercase hover:bg-red-500 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Tiếp Tục Chiến Đấu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.fastTravel('lm_base');
                    setScreen('PLAYING');
                  }}
                  className="flex items-center justify-center gap-2 border border-sky-600/70 bg-sky-950/60 px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-900/70 cursor-pointer"
                >
                  <Home className="h-4 w-4" />
                  Về Căn Cứ Địa Cầu
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="flex items-center justify-center gap-2 border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
                  {muted ? 'Âm thanh: Đang Tắt' : 'Âm thanh: Đang Bật'}
                </button>
                <PWAInstallButton compact fullWidth />
                <button
                  type="button"
                  onClick={handleReturnToTitle}
                  className="border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  Về Màn Hình Chính
                </button>
              </div>
            </div>
          </div>
        )}

        {/* GAME OVER OVERLAY */}
        {screen === 'GAME_OVER' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 safe-modal sm:p-4">
            <div className="max-h-[94%] w-full max-w-md overflow-y-auto border border-red-600/80 bg-[#0F1419] p-4 sm:p-6 text-center shadow-2xl">
              <h2 className="font-display text-3xl sm:text-4xl font-black tracking-wide text-red-500 uppercase">
                Đặc Nhiệm Hy Sinh
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Vùng đất này quá nguy hiểm so với trang bị hiện tại! Hãy nâng cấp thêm Quần Áo Phòng Thủ, Súng, Drone &amp; Chó Robot rồi quay lại phục thù.
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleRespawn}
                  className="flex items-center justify-center gap-2 border border-emerald-500 bg-emerald-700 px-5 py-3 font-display text-lg font-extrabold text-white uppercase hover:bg-emerald-600 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Hồi Sinh Tại Căn Cứ (Giữ Nguyên Đồ)
                </button>
                <button
                  type="button"
                  onClick={handleReturnToTitle}
                  className="border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Về Màn Hình Chính
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VICTORY OVERLAY */}
        {screen === 'VICTORY' && hud && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 safe-modal sm:p-4">
            <div className="max-h-[94%] w-full max-w-md overflow-y-auto border border-amber-500 bg-[#0F1419] p-4 sm:p-6 text-center shadow-2xl">
              <Trophy className="mx-auto h-12 w-12 text-amber-400" />
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-black tracking-wide text-amber-400 uppercase">
                Chinh Phục Toàn Địa Cầu!
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Anh đã hạ gục cả 4 Chúa Tể Rìa Địa Cầu Lv.{hud.maxLevel} (Bắc Cực, Nam Cực, Mariana và Vành Đai Tận Thế)!
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 border border-slate-800 bg-[#141C24] p-3 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-slate-400">Cấp độ</div>
                  <div className="font-bold text-amber-300">Lv.{hud.level}</div>
                </div>
                <div>
                  <div className="text-slate-400">Lực chiến</div>
                  <div className="font-bold text-sky-300">{hud.combatPower.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-slate-400">Quái đã diệt</div>
                  <div className="font-bold text-white">{hud.totalKills.toLocaleString()}</div>
                </div>
              </div>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setScreen('PLAYING')}
                  className="border border-amber-500 bg-amber-600 px-5 py-3 font-display text-lg font-extrabold text-white uppercase hover:bg-amber-500 cursor-pointer"
                >
                  Tiếp Tục Khám Phá &amp; Cày Đồ
                </button>
                <button
                  type="button"
                  onClick={handleReturnToTitle}
                  className="border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Về Màn Hình Chính
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </LandscapeStage>
  );
}
