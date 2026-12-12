import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { CharacterModal } from './components/CharacterModal';
import { CombatHud } from './components/CombatHud';
import { LandscapeGuard, tryLockLandscape } from './components/LandscapeGuard';
import { NpcModal } from './components/NpcModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import { clearSavedGame, createNewSaveState, loadSavedGame } from './game/data';
import { GameEngine } from './game/engine';
import { soundEngine } from './game/sound';
import {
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
  const [portraitBlocked, setPortraitBlocked] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const pushToast = useCallback((toast: ToastMessage) => {
    setToasts((prev) => [...prev.slice(-4), toast]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== toast.id));
    }, 3400);
  }, []);

  useEffect(() => {
    if (screen === 'TITLE_MENU') {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || engineRef.current) return;

    const engine = new GameEngine(canvas, sessionSave, {
      onHudUpdate: (snapshot) => setHud(snapshot),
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
    });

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
    const shouldPause = screen !== 'PLAYING' || activeModal !== 'NONE' || portraitBlocked;
    engine.setPaused(shouldPause);
  }, [screen, activeModal, portraitBlocked]);

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const handleStartNew = useCallback(() => {
    void tryLockLandscape(false);
    clearSavedGame();
    const fresh = createNewSaveState();
    setSessionSave(fresh);
    setSavedGame(fresh);
    setActiveModal('NONE');
    setScreen('PLAYING');
  }, []);

  const handleContinue = useCallback(() => {
    void tryLockLandscape(false);
    const loaded = loadSavedGame() ?? createNewSaveState();
    setSessionSave(loaded);
    setActiveModal('NONE');
    setScreen('PLAYING');
  }, []);

  const handleReturnToTitle = useCallback(() => {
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
      <>
        <LandscapeGuard onBlockingChange={setPortraitBlocked} />
        <OfflineIndicator />
        <TitleScreen
          savedGame={savedGame}
          muted={muted}
          onToggleMute={handleToggleMute}
          onContinue={handleContinue}
          onNewGame={handleStartNew}
        />
      </>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0F1419]">
      <LandscapeGuard onBlockingChange={setPortraitBlocked} />
      <OfflineIndicator />
      <canvas ref={canvasRef} className="block h-full w-full touch-none cursor-crosshair" />

      {hud && (
        <CombatHud
          hud={hud}
          world={engineRef.current?.world ?? null}
          toasts={toasts}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={() => setScreen('PAUSED')}
          onOpenCharacter={() => setActiveModal('CHARACTER')}
          onOpenWorldMap={() => setActiveModal('WORLD_MAP')}
          onSelectWeapon={(id: WeaponId) => engineRef.current?.switchWeapon(id)}
          onUseMedkit={() => engineRef.current?.useMedkit()}
          onThrowGrenade={() => engineRef.current?.throwGrenade()}
          onToggleAutoFire={() => engineRef.current?.toggleAutoFire()}
          onDodgeRoll={() => engineRef.current?.dodgeRoll()}
          onInteract={() => engineRef.current?.interact()}
          onJoystickMove={(dx, dy) => engineRef.current?.setVirtualJoystick(dx, dy)}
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
        />
      )}

      {hud && activeModal === 'WORLD_MAP' && (
        <WorldMapModal
          hud={hud}
          world={engineRef.current?.world ?? null}
          onClose={() => setActiveModal('NONE')}
          onFastTravel={(id) => engineRef.current?.fastTravel(id)}
        />
      )}

      {/* PAUSED OVERLAY */}
      {screen === 'PAUSED' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm border border-slate-700 bg-[#0F1419] p-5 sm:p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-wide text-white uppercase">
              Tạm Dừng
            </h2>
            <p className="mt-1 text-xs text-slate-400">Tiến trình của anh đã được tự động lưu.</p>
            <div className="mt-5 flex flex-col gap-2.5">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-red-600/80 bg-[#0F1419] p-5 sm:p-6 text-center shadow-2xl">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-amber-500 bg-[#0F1419] p-5 sm:p-6 text-center shadow-2xl">
            <Trophy className="mx-auto h-12 w-12 text-amber-400" />
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-black tracking-wide text-amber-400 uppercase">
              Chinh Phục Toàn Địa Cầu!
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Anh đã hạ gục cả 4 Chúa Tể Rìa Địa Cầu Lv.100 (Bắc Cực, Nam Cực, Mariana và Vành Đai Tận Thế)!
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
  );
}
