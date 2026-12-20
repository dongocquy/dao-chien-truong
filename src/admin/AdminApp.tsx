import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Box,
  CheckCircle2,
  Coins,
  Crosshair,
  Globe,
  History,
  KeyRound,
  Layers,
  LogOut,
  Menu,
  Minus,
  Mountain,
  Plus,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  cloneDefaultSystemConfig,
  computeDifficultyFromConfig,
  DungeonRewardRarity,
  DungeonThemeId,
  getDifficultyTierInfo,
  SystemConfig,
  SystemConfigEnvelope,
  WeaponKey,
} from '../../shared/systemConfig';
import { applySystemConfigEnvelope } from '../game/systemConfigStore';
import {
  AdminAuthStatus,
  changeAdminPassword,
  fetchAdminAudit,
  fetchAdminAuthStatus,
  fetchAdminConfig,
  loginAdmin,
  logoutAdmin,
  resetAdminConfig,
  restoreAdminAudit,
  saveAdminConfig,
  setupInitialAdminPassword,
} from './adminApi';
import { ModelStudioSection } from './ModelStudioSection';
import { TerrainTextureStudio } from './TerrainTextureStudio';

type SectionId =
  | 'difficulty'
  | 'combat'
  | 'economy'
  | 'world'
  | 'dungeons'
  | 'models3d'
  | 'textures'
  | 'weapons'
  | 'general'
  | 'audit';

interface NavItem {
  id: SectionId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'difficulty',
    label: 'Độ khó & Hệ số nền',
    description: 'Thang độ khó 0–100 và toàn bộ hệ số nền nhân vật, quái vật',
    icon: SlidersHorizontal,
  },
  {
    id: 'combat',
    label: 'Chiến đấu & Auto',
    description: 'Chu kỳ ném lựu đạn Auto, Quá tải, Không kích, hồi máu và đồng hành',
    icon: Swords,
  },
  {
    id: 'economy',
    label: 'Kinh tế & Rớt đồ',
    description: 'Hệ số XP, Scrap, giá vật phẩm, tỉ lệ rớt đồ và Nam châm hút toàn bản đồ',
    icon: Coins,
  },
  {
    id: 'world',
    label: 'Thế giới & Quái vật',
    description: 'Giới hạn cấp độ, mật độ quái, tỉ lệ Tinh anh và ngưỡng Boss địa danh',
    icon: Globe,
  },
  {
    id: 'dungeons',
    label: 'Bí Cảnh (Hang Động)',
    description: 'Tuỳ chỉnh hang động, số phòng, Boss, thưởng rương và tỉ lệ quái tuần tra ngoài trời',
    icon: Mountain,
  },
  {
    id: 'models3d',
    label: 'Kho Mô Hình 3D (Tripo)',
    description: 'Thay thế nhân vật, quái, Boss & cây đá bằng file .glb từ máy hoặc Tripo3D API',
    icon: Box,
  },
  {
    id: 'textures',
    label: 'Mặt Đất & Bề Mặt',
    description: 'Thay ảnh thảm cỏ, mặt băng, sa mạc, mặt nước, vách đá và sàn hang động',
    icon: Layers,
  },
  {
    id: 'weapons',
    label: 'Chỉ số vũ khí',
    description: 'Tuỳ chỉnh sát thương gốc, tốc bắn, tốc đạn, tầm bắn và giá mở khoá',
    icon: Crosshair,
  },
  {
    id: 'general',
    label: 'Vận hành & Bảo mật',
    description: 'Tiêu đề game, thông báo toàn máy chủ, bảo trì và đổi mật khẩu quản trị',
    icon: Settings,
  },
  {
    id: 'audit',
    label: 'Lịch sử thay đổi',
    description: 'Nhật ký phiên bản lưu trong Cloudflare D1 và khôi phục nhanh',
    icon: History,
  },
];

const WEAPON_META: Record<WeaponKey, { code: string; name: string }> = {
  R: { code: 'R', name: 'Súng Trường Liên Thanh' },
  S: { code: 'S', name: 'Đạn Chùm Spread' },
  M: { code: 'M', name: 'Súng Máy Hạng Nặng' },
  L: { code: 'L', name: 'Pháo Tia Laser' },
};

interface NumberFieldProps {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}) => (
  <label className="flex flex-col justify-between gap-1.5 py-2.5">
    <div>
      <div className="text-sm font-medium text-slate-100">{label}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-400">{hint}</div>}
    </div>
    <div className="flex items-center gap-2">
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
      />
      {unit && (
        <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">{unit}</span>
      )}
    </div>
  </label>
);

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

interface AdminAppProps {
  onNavigateGame: () => void;
}

export const AdminApp: React.FC<AdminAppProps> = ({ onNavigateGame }) => {
  // Keep admin bearer token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Login / First-run setup form
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [submittingAuth, setSubmittingAuth] = useState<boolean>(false);

  // Workspace state
  const [activeSection, setActiveSection] = useState<SectionId>('difficulty');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [envelope, setEnvelope] = useState<SystemConfigEnvelope | null>(null);
  const [draft, setDraft] = useState<SystemConfig>(() => cloneDefaultSystemConfig());
  const [changeNote, setChangeNote] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Change password state
  const [currentPwd, setCurrentPwd] = useState<string>('');
  const [newPwd, setNewPwd] = useState<string>('');
  const [confirmNewPwd, setConfirmNewPwd] = useState<string>('');
  const [changingPwd, setChangingPwd] = useState<boolean>(false);

  // Audit search filter
  const [auditQuery, setAuditQuery] = useState<string>('');

  const loadWorkspaceData = useCallback(async (authToken: string | null) => {
    setLoadingWorkspace(true);
    setFeedback(null);
    try {
      const [cfgEnv, logs] = await Promise.all([
        fetchAdminConfig(authToken),
        fetchAdminAudit(authToken, 50),
      ]);
      setEnvelope(cfgEnv);
      setDraft(cfgEnv.config);
      setAuditLogs(logs);
      applySystemConfigEnvelope(cfgEnv);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị.',
      });
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const refreshAuthStatus = useCallback(
    async (currentToken: string | null) => {
      setCheckingAuth(true);
      setAuthError(null);
      try {
        const status = await fetchAdminAuthStatus(currentToken);
        setAuthStatus(status);
        if (status.authenticated) {
          await loadWorkspaceData(currentToken);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ.');
      } finally {
        setCheckingAuth(false);
      }
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    void refreshAuthStatus(null);
  }, [refreshAuthStatus]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmittingAuth(true);
    try {
      if (authStatus?.needsSetup) {
        if (passwordInput.length < 8) {
          setAuthError('Mật khẩu quản trị cần ít nhất 8 ký tự.');
          return;
        }
        if (passwordInput !== confirmPasswordInput) {
          setAuthError('Xác nhận mật khẩu không khớp.');
          return;
        }
        const res = await setupInitialAdminPassword(passwordInput);
        setToken(res.token);
        setPasswordInput('');
        setConfirmPasswordInput('');
        setAuthStatus({
          hasEnvPassword: false,
          hasStoredPassword: true,
          needsSetup: false,
          authenticated: true,
          actor: res.actor,
        });
        await loadWorkspaceData(res.token);
      } else {
        const res = await loginAdmin(passwordInput);
        setToken(res.token);
        setPasswordInput('');
        setAuthStatus((prev) =>
          prev
            ? { ...prev, authenticated: true, actor: res.actor }
            : {
                hasEnvPassword: false,
                hasStoredPassword: true,
                needsSetup: false,
                authenticated: true,
                actor: res.actor,
              }
        );
        await loadWorkspaceData(res.token);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Xác thực thất bại.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const isAuthenticated = Boolean(authStatus?.authenticated);

  const handleLogout = async () => {
    if (isAuthenticated || token) {
      await logoutAdmin(token);
    }
    setToken(null);
    setEnvelope(null);
    setAuditLogs([]);
    setFeedback(null);
    await refreshAuthStatus(null);
  };

  const hasUnsavedChanges = useMemo(() => {
    if (!envelope) return false;
    return JSON.stringify(envelope.config) !== JSON.stringify(draft);
  }, [envelope, draft]);

  const handleSaveConfig = async () => {
    if (!isAuthenticated) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await saveAdminConfig(token, draft, changeNote.trim() || undefined);
      setEnvelope(updated);
      setDraft(updated.config);
      setChangeNote('');
      applySystemConfigEnvelope(updated);
      const logs = await fetchAdminAudit(token, 50);
      setAuditLogs(logs);
      setFeedback({
        kind: 'success',
        text: `Đã lưu phiên bản v${updated.version} vào cơ sở dữ liệu D1.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Lưu cấu hình thất bại.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (!isAuthenticated) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await resetAdminConfig(token);
      setEnvelope(updated);
      setDraft(updated.config);
      setChangeNote('');
      applySystemConfigEnvelope(updated);
      const logs = await fetchAdminAudit(token, 50);
      setAuditLogs(logs);
      setFeedback({
        kind: 'success',
        text: `Đã khôi phục toàn bộ thông số mặc định (phiên bản v${updated.version}).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể khôi phục mặc định.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreAudit = async (auditId: number) => {
    if (!isAuthenticated) return;
    setSaving(true);
    setFeedback(null);
    try {
      const restored = await restoreAdminAudit(token, auditId);
      setEnvelope(restored);
      setDraft(restored.config);
      applySystemConfigEnvelope(restored);
      const logs = await fetchAdminAudit(token, 50);
      setAuditLogs(logs);
      setFeedback({
        kind: 'success',
        text: `Đã khôi phục cấu hình thành phiên bản v${restored.version}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Khôi phục thất bại.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) return;
    if (newPwd.length < 8) {
      setFeedback({ kind: 'error', text: 'Mật khẩu mới cần tối thiểu 8 ký tự.' });
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setFeedback({ kind: 'error', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setChangingPwd(true);
    setFeedback(null);
    try {
      const res = await changeAdminPassword(token, currentPwd, newPwd);
      setToken(res.token);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      setFeedback({ kind: 'success', text: 'Đã cập nhật mật khẩu quản trị trong D1.' });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.',
      });
    } finally {
      setChangingPwd(false);
    }
  };

  const dm = useMemo(() => computeDifficultyFromConfig(draft), [draft]);
  const tier = useMemo(
    () => getDifficultyTierInfo(dm.level, dm.maxDifficulty),
    [dm.level, dm.maxDifficulty]
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (item) =>
        item.summary.toLowerCase().includes(q) ||
        item.actor.toLowerCase().includes(q) ||
        `v${item.version}`.includes(q)
    );
  }, [auditLogs, auditQuery]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  // --- AUTHENTICATION GATE ---
  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1117] px-4 text-slate-200">
        <div className="w-full max-w-md border border-slate-800 bg-[#111822] p-6">
          <div className="h-5 w-44 bg-slate-800" />
          <div className="mt-3 h-3 w-64 bg-slate-800/70" />
          <div className="mt-6 h-10 w-full bg-slate-800/60" />
          <div className="mt-3 h-10 w-full bg-slate-800/40" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const isSetup = Boolean(authStatus?.needsSetup);
    return (
      <div className="flex min-h-screen flex-col bg-[#0B1117] text-slate-100">
        <header className="flex items-center justify-between gap-8 border-b border-slate-800 bg-[#111822] px-6 py-4">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Red Falcon Admin
          </span>
          <button
            type="button"
            onClick={onNavigateGame}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại trò chơi
          </button>
        </header>

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
          <div className="border border-slate-800 bg-[#111822] p-6 sm:p-8">
            <div className="flex items-center gap-2.5 text-amber-400">
              <KeyRound className="h-5 w-5" />
              <h1 className="font-display text-2xl font-bold text-white">
                {isSetup ? 'Thiết lập mật khẩu quản trị' : 'Đăng nhập quản trị hệ thống'}
              </h1>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {isSetup
                ? 'Chưa có mật khẩu quản trị nào được thiết lập. Hãy tạo mật khẩu lần đầu (tối thiểu 8 ký tự) để lưu an toàn bằng hàm băm PBKDF2 trong cơ sở dữ liệu D1.'
                : authStatus?.hasEnvPassword
                ? 'Nhập mật khẩu quản trị đã cấu hình trong Secret máy chủ để điều chỉnh thông số hệ thống.'
                : 'Nhập mật khẩu quản trị để truy cập bảng cấu hình trò chơi và lịch sử D1.'}
            </p>

            {authError && (
              <div className="mt-4 flex items-start gap-2 border border-red-800/80 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-slate-300"
                >
                  {isSetup ? 'Mật khẩu quản trị mới' : 'Mật khẩu quản trị'}
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  required
                  minLength={isSetup ? 8 : 1}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="mt-1.5 w-full border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              {isSetup && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Xác nhận mật khẩu
                  </label>
                  <input
                    id="admin-password-confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Nhập lại mật khẩu..."
                    className="mt-1.5 w-full border border-slate-700 bg-[#0B1117] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full whitespace-nowrap border border-amber-500 bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
              >
                {submittingAuth
                  ? 'Đang xác thực...'
                  : isSetup
                  ? 'Tạo mật khẩu & Vào quản trị'
                  : 'Đăng nhập'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // --- AUTHENTICATED WORKSPACE ---
  return (
    <div className="flex min-h-screen bg-[#0B1117] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800 bg-[#111822] lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="font-display text-lg font-bold tracking-tight text-white">
            Red Falcon Admin
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
            {envelope ? `Phiên bản v${envelope.version} · Cloudflare D1` : 'Đang tải...'}
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-800 p-3">
          <button
            type="button"
            onClick={onNavigateGame}
            className="flex w-full items-center justify-center gap-2 whitespace-nowrap border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại trò chơi
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 whitespace-nowrap border border-slate-800 px-3 py-2 text-xs font-medium text-slate-400 hover:border-red-800 hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-slate-800 bg-[#111822]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
              <span className="font-display text-base font-bold text-white">
                Red Falcon Admin
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="border border-slate-700 p-1.5 text-slate-300"
                aria-label="Đóng menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-medium ${
                      active ? 'bg-slate-800 text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="space-y-2 border-t border-slate-800 p-3">
              <button
                type="button"
                onClick={onNavigateGame}
                className="flex w-full items-center justify-center gap-2 border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs font-medium text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quay lại trò chơi
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 border border-slate-800 px-3 py-2 text-xs font-medium text-slate-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb Left · Primary Action Right */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-800 bg-[#111822]/95 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="border border-slate-700 bg-slate-900 p-2 text-slate-200 lg:hidden"
              aria-label="Mở danh mục"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0 truncate text-sm text-slate-400">
              <span className="hidden sm:inline">Quản trị hệ thống</span>
              <span className="hidden sm:inline"> / </span>
              <span className="font-semibold text-white">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeSection !== 'audit' && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleResetDefault}
                  className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Mặc định
                </button>
                <button
                  type="button"
                  disabled={saving || !hasUnsavedChanges}
                  onClick={handleSaveConfig}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-amber-500 bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
                </button>
              </>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {/* Page Heading + Metadata Line */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white">{currentNav.label}</h1>
              <p className="mt-1 text-sm text-slate-400">{currentNav.description}</p>
            </div>
            {envelope && (
              <div className="font-mono text-xs text-slate-400 tabular-nums">
                <span>Phiên bản v{envelope.version}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span>Cập nhật {formatDateTime(envelope.updatedAt)}</span>
                {hasUnsavedChanges && (
                  <>
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="text-amber-300">Có thay đổi chưa lưu</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`flex items-center justify-between gap-3 border px-4 py-3 text-sm ${
                feedback.kind === 'success'
                  ? 'border-emerald-700/70 bg-emerald-950/40 text-emerald-200'
                  : 'border-red-700/70 bg-red-950/40 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.kind === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {/* Optional Change Note Bar when unsaved */}
          {hasUnsavedChanges && activeSection !== 'audit' && (
            <div className="flex flex-col gap-2 border border-amber-500/40 bg-[#111822] p-4 sm:flex-row sm:items-center">
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                maxLength={160}
                placeholder="Ghi chú thay đổi (tuỳ chọn, sẽ lưu vào nhật ký D1)..."
                className="flex-1 border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (envelope) setDraft(envelope.config);
                    setChangeNote('');
                  }}
                  className="whitespace-nowrap border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  Huỷ thay đổi
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveConfig}
                  className="whitespace-nowrap border border-amber-500 bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Áp dụng & Lưu'}
                </button>
              </div>
            </div>
          )}

          {loadingWorkspace ? (
            <div className="space-y-3 border border-slate-800 bg-[#111822] p-6">
              <div className="h-6 w-56 bg-slate-800" />
              <div className="h-10 w-full bg-slate-800/60" />
              <div className="h-10 w-full bg-slate-800/60" />
              <div className="h-10 w-full bg-slate-800/40" />
            </div>
          ) : (
            <>
              {/* SECTION 1: DIFFICULTY & BASELINE */}
              {activeSection === 'difficulty' && (
                <div className="space-y-6">
                  {/* Main Difficulty Control */}
                  <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-400">Độ khó toàn máy chủ</div>
                        <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-4xl font-bold" style={{ color: tier.color }}>
                            {dm.level}
                          </span>
                          <span className="text-base text-slate-500">/ {dm.maxDifficulty}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-medium text-slate-400">Phân hạng thử thách</div>
                        <div
                          className="mt-1 font-display text-xl font-bold"
                          style={{ color: tier.color }}
                        >
                          {tier.label}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <input
                        type="range"
                        min={0}
                        max={dm.maxDifficulty}
                        step={1}
                        value={dm.level}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            difficulty: { ...prev.difficulty, level: Number(e.target.value) },
                          }))
                        }
                        aria-label="Thanh trượt độ khó trò chơi"
                        className="h-2.5 w-full cursor-pointer appearance-none bg-slate-900 accent-amber-400"
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-5 gap-2">
                      {[-10, -1, 0, 1, 10].map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              difficulty: {
                                ...prev.difficulty,
                                level:
                                  step === 0
                                    ? 0
                                    : Math.max(
                                        0,
                                        Math.min(prev.difficulty.maxDifficulty, prev.difficulty.level + step)
                                      ),
                              },
                            }))
                          }
                          className="flex items-center justify-center gap-1 whitespace-nowrap border border-slate-700 bg-[#0B1117] px-2 py-2 font-mono text-xs font-semibold text-slate-200 hover:border-amber-400 cursor-pointer"
                        >
                          {step === 0 ? (
                            'Mức 0'
                          ) : step > 0 ? (
                            <>
                              <Plus className="h-3 w-3" />
                              {step}
                            </>
                          ) : (
                            <>
                              <Minus className="h-3 w-3" />
                              {Math.abs(step)}
                            </>
                          )}
                        </button>
                      ))}
                    </div>

                    {/* Live Calculated Impact Table */}
                    <div className="mt-6 grid gap-6 border-t border-slate-800 pt-5 md:grid-cols-2">
                      <div>
                        <div className="flex items-center justify-between text-sm font-semibold text-sky-300">
                          <span>Tăng mạnh nhân vật</span>
                          <span className="font-mono tabular-nums">
                            {dm.playerBoostPoints}/{dm.maxDifficulty} điểm
                          </span>
                        </div>
                        <dl className="mt-3 divide-y divide-slate-800/80 text-xs">
                          <div className="flex justify-between py-2">
                            <dt className="text-slate-400">Hiệu lực Thẻ, Bộ đồ, Chiến công</dt>
                            <dd className="font-mono font-semibold text-white tabular-nums">
                              {Math.round(dm.relativeBonusRatio * 100)}% (thực tế{' '}
                              {(dm.playerBonusRatio * 100).toFixed(1)}%)
                            </dd>
                          </div>
                          <div className="flex justify-between py-2">
                            <dt className="text-slate-400">Sức mạnh Súng, Drone, K9, Giáp</dt>
                            <dd className="font-mono font-semibold text-white tabular-nums">
                              {Math.round(dm.relativePowerRatio * 100)}% (thực tế{' '}
                              {dm.playerPowerMult.toFixed(2)}x)
                            </dd>
                          </div>
                          <div className="flex justify-between py-2">
                            <dt className="text-slate-400">Hệ số nhận XP &amp; Scrap</dt>
                            <dd className="font-mono font-semibold text-white tabular-nums">
                              {Math.round(dm.relativeResourceRatio * 100)}% (thực tế{' '}
                              {dm.resourceGainMult.toFixed(2)}x)
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-sm font-semibold text-red-400">
                          <span>Sức mạnh quái vật</span>
                          <span className="font-mono tabular-nums">
                            {dm.monsterPowerPoints}/{dm.maxDifficulty * 2} điểm
                          </span>
                        </div>
                        <dl className="mt-3 divide-y divide-slate-800/80 text-xs">
                          <div className="flex justify-between py-2">
                            <dt className="text-slate-400">Máu (HP) Quái &amp; Boss</dt>
                            <dd className="font-mono font-semibold text-white tabular-nums">
                              {dm.relativeMonsterMult.toFixed(2)}x (thực tế{' '}
                              {dm.monsterHpMult.toFixed(2)}x)
                            </dd>
                          </div>
                          <div className="flex justify-between py-2">
                            <dt className="text-slate-400">Sát thương Quái &amp; Boss</dt>
                            <dd className="font-mono font-semibold text-white tabular-nums">
                              {dm.relativeMonsterMult.toFixed(2)}x (thực tế{' '}
                              {dm.monsterDamageMult.toFixed(2)}x)
                            </dd>
                          </div>
                          <div className="flex justify-between py-2">
                            <dt className="text-slate-400">Tốc chạy / Tốc bắn quái</dt>
                            <dd className="font-mono font-semibold text-white tabular-nums">
                              {dm.monsterSpeedMult.toFixed(2)}x / {dm.monsterFireRateMult.toFixed(2)}x
                            </dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  </section>

                  {/* Baseline Multipliers */}
                  <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                    <h2 className="text-base font-semibold text-white">
                      Hệ số nền tại Mức 0 (Baseline — không hardcode)
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Toàn bộ đường cong độ khó sẽ nhân trực tiếp từ các hệ số nền này.
                    </p>
                    <div className="mt-4 grid gap-x-6 divide-y divide-slate-800/70 sm:grid-cols-2 sm:divide-y-0">
                      <NumberField
                        label="Thang độ khó tối đa"
                        hint="Mặc định 100 điểm"
                        value={draft.difficulty.maxDifficulty}
                        min={10}
                        max={200}
                        step={5}
                        unit="điểm"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: {
                              ...p.difficulty,
                              maxDifficulty: v,
                              level: Math.min(p.difficulty.level, v),
                            },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Hiệu lực Thẻ / Bộ đồ / Chỉ số"
                        hint="Hệ số gốc tại mức 0 (mặc định 0.21)"
                        value={draft.difficulty.baselinePlayerBonus}
                        min={0.05}
                        max={2.5}
                        step={0.01}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselinePlayerBonus: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Sức mạnh Súng / Giáp / Đồng hành"
                        hint="Hệ số gốc tại mức 0 (mặc định 0.404)"
                        value={draft.difficulty.baselinePlayerPower}
                        min={0.1}
                        max={2.5}
                        step={0.005}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselinePlayerPower: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Tỉ lệ nhận XP & Scrap"
                        hint="Hệ số gốc tại mức 0 (mặc định 0.378)"
                        value={draft.difficulty.baselineResourceGain}
                        min={0.1}
                        max={3.0}
                        step={0.005}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselineResourceGain: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Máu (HP) Quái vật"
                        hint="Hệ số gốc tại mức 0 (mặc định 2.21)"
                        value={draft.difficulty.baselineMonsterHp}
                        min={0.25}
                        max={8.0}
                        step={0.05}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselineMonsterHp: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Sát thương Quái vật"
                        hint="Hệ số gốc tại mức 0 (mặc định 2.21)"
                        value={draft.difficulty.baselineMonsterDamage}
                        min={0.25}
                        max={8.0}
                        step={0.05}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselineMonsterDamage: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Tốc độ di chuyển Quái"
                        hint="Mặc định 1.263"
                        value={draft.difficulty.baselineMonsterSpeed}
                        min={0.5}
                        max={2.5}
                        step={0.01}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselineMonsterSpeed: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Nền Tốc độ bắn Quái"
                        hint="Mặc định 1.319"
                        value={draft.difficulty.baselineMonsterFireRate}
                        min={0.5}
                        max={3.0}
                        step={0.01}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, baselineMonsterFireRate: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Bước tăng Tốc chạy mỗi +1 độ khó"
                        hint="Mặc định 0.0025 (+0.25%/điểm)"
                        value={draft.difficulty.monsterSpeedStepPerPoint}
                        min={0}
                        max={0.02}
                        step={0.0005}
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, monsterSpeedStepPerPoint: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Bước tăng Tốc bắn mỗi +1 độ khó"
                        hint="Mặc định 0.0030 (+0.30%/điểm)"
                        value={draft.difficulty.monsterFireRateStepPerPoint}
                        min={0}
                        max={0.02}
                        step={0.0005}
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            difficulty: { ...p.difficulty, monsterFireRateStepPerPoint: v },
                          }))
                        }
                      />
                    </div>
                  </section>
                </div>
              )}

              {/* SECTION 2: COMBAT & AUTO */}
              {activeSection === 'combat' && (
                <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                  <div className="grid gap-x-6 sm:grid-cols-2">
                    <NumberField
                      label="Chu kỳ ném Lựu đạn Auto gốc"
                      hint="Thời gian giữa mỗi lần tự ném lựu đạn khi bật Auto"
                      value={draft.combat.autoGrenadeBaseIntervalSec}
                      min={1.5}
                      max={20}
                      step={0.2}
                      unit="giây"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, autoGrenadeBaseIntervalSec: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Chu kỳ ném Lựu đạn Auto tối thiểu"
                      hint="Sàn thời gian nhanh nhất khi nâng cấp Balo cao"
                      value={draft.combat.autoGrenadeMinIntervalSec}
                      min={1.0}
                      max={15}
                      step={0.2}
                      unit="giây"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, autoGrenadeMinIntervalSec: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Giảm hồi chiêu Auto lựu mỗi cấp Balo"
                      hint="Mặc định 0.12 giây mỗi cấp"
                      value={draft.combat.autoGrenadePouchReductionSec}
                      min={0}
                      max={0.5}
                      step={0.02}
                      unit="giây"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, autoGrenadePouchReductionSec: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ hồi máu Túi Y Tế"
                      hint="Phần trăm HP tối đa hồi mỗi lần dùng (0.55 = 55%)"
                      value={draft.combat.medkitHealPct}
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, combat: { ...p.combat, medkitHealPct: v } }))
                      }
                    />
                    <NumberField
                      label="Thời lượng Quá Tải (Overdrive)"
                      hint="Mặc định 8 giây"
                      value={draft.combat.overdriveDurationSec}
                      min={3}
                      max={20}
                      step={0.5}
                      unit="giây"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, overdriveDurationSec: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Số quả tên lửa Không Kích"
                      hint="Mặc định 6 quả mỗi lần kích hoạt"
                      value={draft.combat.overdriveMissileCount}
                      min={1}
                      max={16}
                      step={1}
                      unit="quả"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, overdriveMissileCount: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Hệ số tốc độ nạp thanh Quá Tải"
                      hint="1.0 = chuẩn, >1 nạp nhanh hơn"
                      value={draft.combat.overdriveChargeMult}
                      min={0.2}
                      max={5.0}
                      step={0.1}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, overdriveChargeMult: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Hệ số sát thương Lựu đạn"
                      hint="Nhân trực tiếp vào sát thương nổ lựu đạn"
                      value={draft.combat.grenadeDamageMult}
                      min={0.25}
                      max={4.0}
                      step={0.05}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, combat: { ...p.combat, grenadeDamageMult: v } }))
                      }
                    />
                    <NumberField
                      label="Hệ số sát thương Không Kích"
                      hint="Nhân vào sát thương từng quả tên lửa quỹ đạo"
                      value={draft.combat.airstrikeDamageMult}
                      min={0.25}
                      max={4.0}
                      step={0.05}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, airstrikeDamageMult: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Hệ số sát thương Drone & Chó K9"
                      hint="Áp dụng cho cả bắn thường và kỹ năng đồng hành"
                      value={draft.combat.companionDamageMult}
                      min={0.25}
                      max={4.0}
                      step={0.05}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, companionDamageMult: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Trần giảm sát thương từ Giáp"
                      hint="Tối đa sát thương giáp có thể chặn (0.86 = 86%)"
                      value={draft.combat.maxDamageReductionCap}
                      min={0.3}
                      max={0.95}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          combat: { ...p.combat, maxDamageReductionCap: v },
                        }))
                      }
                    />
                  </div>
                </section>
              )}

              {/* SECTION 3: ECONOMY & DROPS */}
              {activeSection === 'economy' && (
                <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                  <div className="grid gap-x-6 sm:grid-cols-2">
                    <NumberField
                      label="Hệ số Kinh nghiệm (XP)"
                      hint="1.0 = chuẩn, 2.0 = sự kiện x2 XP"
                      value={draft.economy.xpGainMult}
                      min={0.1}
                      max={10.0}
                      step={0.1}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, xpGainMult: v } }))
                      }
                    />
                    <NumberField
                      label="Hệ số Scrap rơi từ quái"
                      hint="1.0 = chuẩn"
                      value={draft.economy.scrapGainMult}
                      min={0.1}
                      max={10.0}
                      step={0.1}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, scrapGainMult: v } }))
                      }
                    />
                    <NumberField
                      label="Hệ số chi phí Nâng cấp (Súng, Giáp, Drone, K9)"
                      hint=">1 đắt hơn, <1 rẻ hơn"
                      value={draft.economy.upgradeCostMult}
                      min={0.2}
                      max={5.0}
                      step={0.05}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, upgradeCostMult: v } }))
                      }
                    />
                    <NumberField
                      label="Giá mua Túi Y Tế tại Quân Y"
                      value={draft.economy.medkitCost}
                      min={5}
                      max={500}
                      step={5}
                      unit="Scrap"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, medkitCost: v } }))
                      }
                    />
                    <NumberField
                      label="Giá mua Lựu Đạn tại Quân Y"
                      value={draft.economy.grenadeCost}
                      min={5}
                      max={500}
                      step={5}
                      unit="Scrap"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, grenadeCost: v } }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ rớt Trang bị (quái thường)"
                      hint="0.36 = 36%"
                      value={draft.economy.gearDropChanceNormal}
                      min={0.05}
                      max={1.0}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          economy: { ...p.economy, gearDropChanceNormal: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ rớt Nam châm toàn bản đồ (quái thường)"
                      hint="0.15 = 15%"
                      value={draft.economy.magnetDropChanceNormal}
                      min={0}
                      max={1.0}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          economy: { ...p.economy, magnetDropChanceNormal: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ rớt Nam châm toàn bản đồ (Tinh anh)"
                      hint="0.38 = 38%"
                      value={draft.economy.magnetDropChanceElite}
                      min={0}
                      max={1.0}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          economy: { ...p.economy, magnetDropChanceElite: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ rớt Nam châm toàn bản đồ (Boss / Kho báu)"
                      hint="0.85 = 85%"
                      value={draft.economy.magnetDropChanceBoss}
                      min={0}
                      max={1.0}
                      step={0.05}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          economy: { ...p.economy, magnetDropChanceBoss: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Thời gian hút đồ khi nhặt Nam châm"
                      hint="Mặc định 2.8 giây"
                      value={draft.economy.magnetSweepDurationSec}
                      min={0.8}
                      max={10.0}
                      step={0.2}
                      unit="giây"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          economy: { ...p.economy, magnetSweepDurationSec: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ rớt Túi Y Tế (quái thường)"
                      value={draft.economy.medkitDropChance}
                      min={0}
                      max={1.0}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, medkitDropChance: v } }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ rớt Lựu đạn (quái thường)"
                      value={draft.economy.grenadeDropChance}
                      min={0}
                      max={1.0}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          economy: { ...p.economy, grenadeDropChance: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Scrap khởi đầu (Chơi mới)"
                      value={draft.economy.starterScrap}
                      min={0}
                      max={5000}
                      step={10}
                      unit="Scrap"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, starterScrap: v } }))
                      }
                    />
                    <NumberField
                      label="Túi Y Tế khởi đầu"
                      value={draft.economy.starterMedkits}
                      min={0}
                      max={20}
                      step={1}
                      unit="túi"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, starterMedkits: v } }))
                      }
                    />
                    <NumberField
                      label="Lựu đạn khởi đầu"
                      value={draft.economy.starterGrenades}
                      min={0}
                      max={20}
                      step={1}
                      unit="quả"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, economy: { ...p.economy, starterGrenades: v } }))
                      }
                    />
                  </div>
                </section>
              )}

              {/* SECTION 4: WORLD & SPAWNING */}
              {activeSection === 'world' && (
                <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                  <div className="grid gap-x-6 sm:grid-cols-2">
                    <NumberField
                      label="Cấp độ tối đa (Nhân vật, Súng, Giáp, Đồng hành)"
                      hint="Mặc định 100"
                      value={draft.world.maxLevel}
                      min={20}
                      max={200}
                      step={5}
                      unit="Lv"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, maxLevel: v } }))
                      }
                    />
                    <NumberField
                      label="Cấp Balo Chiến Thuật tối đa"
                      hint="Mặc định 20"
                      value={draft.world.maxPouchLevel}
                      min={5}
                      max={50}
                      step={1}
                      unit="Lv"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, maxPouchLevel: v } }))
                      }
                    />
                    <NumberField
                      label="Bán kính vùng an toàn Căn cứ"
                      hint="Quái không xuất hiện trong bán kính này quanh gốc (0,0)"
                      value={draft.world.safeBaseRadiusTiles}
                      min={10}
                      max={60}
                      step={1}
                      unit="ô"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, safeBaseRadiusTiles: v } }))
                      }
                    />
                    <NumberField
                      label="Số quái thường cơ bản quanh người chơi"
                      value={draft.world.baseMobCap}
                      min={4}
                      max={35}
                      step={1}
                      unit="quái"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, baseMobCap: v } }))
                      }
                    />
                    <NumberField
                      label="Giới hạn quái thường tối đa quanh người chơi"
                      value={draft.world.maxMobCap}
                      min={6}
                      max={45}
                      step={1}
                      unit="quái"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, maxMobCap: v } }))
                      }
                    />
                    <NumberField
                      label="Tỉ lệ xuất hiện Quái Tinh Anh (Elite)"
                      hint="0.14 = 14%"
                      value={draft.world.eliteSpawnChance}
                      min={0}
                      max={0.8}
                      step={0.02}
                      unit="tỉ lệ"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, eliteSpawnChance: v } }))
                      }
                    />
                    <NumberField
                      label="Hệ số Máu Quái Tinh Anh"
                      hint="Mặc định 2.4x"
                      value={draft.world.eliteHpMult}
                      min={1.0}
                      max={6.0}
                      step={0.1}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, eliteHpMult: v } }))
                      }
                    />
                    <NumberField
                      label="Hệ số Sát thương Quái Tinh Anh"
                      hint="Mặc định 1.35x"
                      value={draft.world.eliteDamageMult}
                      min={1.0}
                      max={4.0}
                      step={0.05}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, world: { ...p.world, eliteDamageMult: v } }))
                      }
                    />
                    <NumberField
                      label="Cấp địa danh tối thiểu để gọi Boss vùng"
                      hint="Mặc định Lv.30"
                      value={draft.world.bossSpawnMinLandmarkLevel}
                      min={1}
                      max={100}
                      step={5}
                      unit="Lv"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          world: { ...p.world, bossSpawnMinLandmarkLevel: v },
                        }))
                      }
                    />
                    <NumberField
                      label="Hệ số giá mở khoá Vũ khí"
                      hint="Nhân với giá mở khoá của từng súng"
                      value={draft.world.weaponUnlockCostMult}
                      min={0.2}
                      max={5.0}
                      step={0.1}
                      unit="x"
                      onChange={(v) =>
                        setDraft((p) => ({
                          ...p,
                          world: { ...p.world, weaponUnlockCostMult: v },
                        }))
                      }
                    />
                  </div>
                </section>
              )}

              {/* SECTION 5: WEAPONS TABLE */}
              {activeSection === 'weapons' && (
                <section className="overflow-x-auto border border-slate-800 bg-[#111822]">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#0E151D] text-xs font-semibold text-slate-400">
                        <th className="px-4 py-3">Vũ khí</th>
                        <th className="px-4 py-3 text-right">Sát thương gốc</th>
                        <th className="px-4 py-3 text-right">Nhịp bắn (s)</th>
                        <th className="px-4 py-3 text-right">Tốc độ đạn</th>
                        <th className="px-4 py-3 text-right">Tầm bắn (px)</th>
                        <th className="px-4 py-3 text-right">Giá mở khoá</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {(['R', 'S', 'M', 'L'] as WeaponKey[]).map((key) => {
                        const w = draft.weapons[key];
                        const meta = WEAPON_META[key];
                        const updateWeapon = (field: keyof typeof w, value: number) => {
                          if (!Number.isFinite(value)) return;
                          setDraft((prev) => ({
                            ...prev,
                            weapons: {
                              ...prev.weapons,
                              [key]: { ...prev.weapons[key], [field]: value },
                            },
                          }));
                        };
                        return (
                          <tr key={key} className="hover:bg-slate-800/30">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-white">
                                [{meta.code}] {meta.name}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={w.baseDamage}
                                onChange={(e) => updateWeapon('baseDamage', Number(e.target.value))}
                                className="w-24 border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-right font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={0.04}
                                max={2.0}
                                step={0.005}
                                value={w.fireInterval}
                                onChange={(e) => updateWeapon('fireInterval', Number(e.target.value))}
                                className="w-24 border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-right font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={180}
                                max={1600}
                                step={10}
                                value={w.bulletSpeed}
                                onChange={(e) => updateWeapon('bulletSpeed', Number(e.target.value))}
                                className="w-24 border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-right font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={160}
                                max={1200}
                                step={10}
                                value={w.range}
                                onChange={(e) => updateWeapon('range', Number(e.target.value))}
                                className="w-24 border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-right font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                max={50000}
                                step={10}
                                value={w.unlockCost}
                                onChange={(e) => updateWeapon('unlockCost', Number(e.target.value))}
                                className="w-24 border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-right font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              )}

              {/* SECTION 5C: 3D MODEL ASSET STUDIO (TRIPO & LOCAL GLB) */}
              {activeSection === 'models3d' && isAuthenticated && (
                <ModelStudioSection
                  token={token ?? ''}
                  draft={draft}
                  setDraft={setDraft}
                  onFeedback={setFeedback}
                  onEnvelopeSynced={setEnvelope}
                />
              )}

              {/* SECTION 5D: TERRAIN & SURFACE TEXTURE STUDIO */}
              {activeSection === 'textures' && isAuthenticated && (
                <TerrainTextureStudio
                  token={token ?? ''}
                  draft={draft}
                  setDraft={setDraft}
                  onFeedback={setFeedback}
                  onEnvelopeSynced={setEnvelope}
                />
              )}

              {/* SECTION 5B: DUNGEONS / BÍ CẢNH (HANG ĐỘNG) */}
              {activeSection === 'dungeons' && (
                <div className="space-y-6">
                  <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                    <h2 className="text-base font-semibold text-white">
                      Cân bằng Bí Cảnh &amp; Mật độ Quái Ngoài Trời
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Kiểm soát tỉ lệ quái tuần tra ngoài bản đồ mở (mặc định 0.22 = 22% gần cửa hang) và hệ số thưởng/Boss bên trong Bí Cảnh.
                    </p>
                    <div className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                      <NumberField
                        label="Mật độ tuần tra ngoài trời"
                        hint="0 = không có quái ngoài trời, 0.22 = chốt gác nhẹ quanh cửa hang"
                        value={draft.dungeons.overworldPatrolDensity}
                        min={0}
                        max={1}
                        step={0.05}
                        unit="hệ số"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            dungeons: { ...p.dungeons, overworldPatrolDensity: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Hệ số thưởng đồ Bí Cảnh"
                        hint="Nhân thêm XP, Scrap & may mắn rơi trang bị trong hang"
                        value={draft.dungeons.dungeonLootMult}
                        min={1}
                        max={6}
                        step={0.1}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            dungeons: { ...p.dungeons, dungeonLootMult: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Hệ số HP Boss Bí Cảnh"
                        hint="Nhân thêm máu cho Boss cuối mỗi hang động"
                        value={draft.dungeons.dungeonBossHpMult}
                        min={0.5}
                        max={5}
                        step={0.05}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            dungeons: { ...p.dungeons, dungeonBossHpMult: v },
                          }))
                        }
                      />
                      <NumberField
                        label="Hệ số sát thương Boss Bí Cảnh"
                        hint="Nhân thêm sát thương đòn đánh của Boss cuối hang"
                        value={draft.dungeons.dungeonBossDamageMult}
                        min={0.5}
                        max={4}
                        step={0.05}
                        unit="x"
                        onChange={(v) =>
                          setDraft((p) => ({
                            ...p,
                            dungeons: { ...p.dungeons, dungeonBossDamageMult: v },
                          }))
                        }
                      />
                    </div>
                  </section>

                  <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-white">
                          Danh sách Bí Cảnh (Hang Động) ({draft.dungeons.items.length})
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Mỗi Bí Cảnh xuất hiện dưới dạng cổng hang 3D phát sáng ngoài bản đồ và có thể vào trực tiếp từ Bản Đồ Địa Cầu.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={draft.dungeons.items.length >= 12}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            dungeons: {
                              ...p.dungeons,
                              items: [
                                ...p.dungeons.items,
                                {
                                  id: `dg_custom_${Date.now().toString(36)}`,
                                  name: `Hang Bí Ẩn #${p.dungeons.items.length + 1}`,
                                  subtitle: 'Bí Cảnh Tuỳ Chỉnh',
                                  theme: 'stone_cave',
                                  recommendedLevel: 25,
                                  rooms: 3,
                                  enemiesPerRoom: 6,
                                  difficultyBonus: 5,
                                  scrapBonusMult: 2.0,
                                  guaranteedRarity: 'epic',
                                  portalTileX: 30,
                                  portalTileY: 30,
                                },
                              ],
                            },
                          }))
                        }
                        className="flex items-center gap-1.5 whitespace-nowrap border border-amber-500/60 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Thêm Bí Cảnh
                      </button>
                    </div>

                    <div className="mt-4 space-y-4">
                      {draft.dungeons.items.map((dg, idx) => {
                        const updateItem = (patch: Partial<typeof dg>) => {
                          setDraft((p) => ({
                            ...p,
                            dungeons: {
                              ...p.dungeons,
                              items: p.dungeons.items.map((item, i) =>
                                i === idx ? { ...item, ...patch } : item
                              ),
                            },
                          }));
                        };
                        return (
                          <div
                            key={dg.id}
                            className="border border-slate-800 bg-[#0D131B] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                                <span className="font-mono text-xs text-amber-400">#{idx + 1}</span>
                                <span>{dg.name}</span>
                                <span className="font-mono text-xs text-slate-400">({dg.id})</span>
                              </div>
                              {draft.dungeons.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft((p) => ({
                                      ...p,
                                      dungeons: {
                                        ...p.dungeons,
                                        items: p.dungeons.items.filter((_, i) => i !== idx),
                                      },
                                    }))
                                  }
                                  className="flex items-center gap-1 whitespace-nowrap border border-red-500/40 bg-red-950/40 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/80 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Xoá
                                </button>
                              )}
                            </div>

                            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Tên Bí Cảnh</span>
                                <input
                                  type="text"
                                  maxLength={48}
                                  value={dg.name}
                                  onChange={(e) => updateItem({ name: e.target.value })}
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Mô tả ngắn</span>
                                <input
                                  type="text"
                                  maxLength={72}
                                  value={dg.subtitle}
                                  onChange={(e) => updateItem({ subtitle: e.target.value })}
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Chủ đề hang 3D</span>
                                <select
                                  value={dg.theme}
                                  onChange={(e) =>
                                    updateItem({ theme: e.target.value as DungeonThemeId })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                                >
                                  <option value="stone_cave">Hang Đá Hoang Sơ</option>
                                  <option value="crystal_cavern">Động Tinh Thể</option>
                                  <option value="crimson_bunker">Hầm Căn Cứ Red Falcon</option>
                                  <option value="frost_sanctum">Thánh Địa Băng Hà</option>
                                  <option value="magma_core">Hầm Lõi Nham Thạch</option>
                                </select>
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Đồ đảm bảo Rương Boss</span>
                                <select
                                  value={dg.guaranteedRarity}
                                  onChange={(e) =>
                                    updateItem({
                                      guaranteedRarity: e.target.value as DungeonRewardRarity,
                                    })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                                >
                                  <option value="rare">Hiếm (Rare)</option>
                                  <option value="epic">Sử Thi (Epic)</option>
                                  <option value="legendary">Huyền Thoại (Legendary)</option>
                                  <option value="mythic">Thần Thoại (Mythic)</option>
                                </select>
                              </label>

                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Cấp đề xuất</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={200}
                                  value={dg.recommendedLevel}
                                  onChange={(e) =>
                                    updateItem({ recommendedLevel: Number(e.target.value) })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Số phòng / đợt</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={8}
                                  value={dg.rooms}
                                  onChange={(e) => updateItem({ rooms: Number(e.target.value) })}
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Quái mỗi phòng</span>
                                <input
                                  type="number"
                                  min={2}
                                  max={18}
                                  value={dg.enemiesPerRoom}
                                  onChange={(e) =>
                                    updateItem({ enemiesPerRoom: Number(e.target.value) })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Cộng thêm độ khó (+ĐK)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={dg.difficultyBonus}
                                  onChange={(e) =>
                                    updateItem({ difficultyBonus: Number(e.target.value) })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Nhân thưởng Scrap</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={10}
                                  step={0.1}
                                  value={dg.scrapBonusMult}
                                  onChange={(e) =>
                                    updateItem({ scrapBonusMult: Number(e.target.value) })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Toạ độ cổng X (tile)</span>
                                <input
                                  type="number"
                                  min={-1400}
                                  max={1400}
                                  value={dg.portalTileX}
                                  onChange={(e) =>
                                    updateItem({ portalTileX: Number(e.target.value) })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-slate-400">Toạ độ cổng Y (tile)</span>
                                <input
                                  type="number"
                                  min={-1400}
                                  max={1400}
                                  value={dg.portalTileY}
                                  onChange={(e) =>
                                    updateItem({ portalTileY: Number(e.target.value) })
                                  }
                                  className="w-full border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 font-mono text-sm text-white tabular-nums focus:border-amber-400 focus:outline-none"
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}

              {/* SECTION 6: GENERAL, MAINTENANCE & SECURITY */}
              {activeSection === 'general' && (
                <div className="space-y-6">
                  <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                    <h2 className="text-base font-semibold text-white">
                      Thông tin trò chơi &amp; Đồng bộ máy khách
                    </h2>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <label className="space-y-1.5">
                        <span className="text-sm font-medium text-slate-200">Tên trò chơi chính</span>
                        <input
                          type="text"
                          maxLength={48}
                          value={draft.general.gameTitle}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              general: { ...p.general, gameTitle: e.target.value },
                            }))
                          }
                          className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1.5">
                        <span className="text-sm font-medium text-slate-200">Tiêu đề phụ</span>
                        <input
                          type="text"
                          maxLength={72}
                          value={draft.general.gameSubtitle}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              general: { ...p.general, gameSubtitle: e.target.value },
                            }))
                          }
                          className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                      <label className="space-y-1.5 sm:col-span-2">
                        <span className="text-sm font-medium text-slate-200">
                          Thông báo toàn máy chủ (để trống nếu không hiển thị)
                        </span>
                        <input
                          type="text"
                          maxLength={240}
                          value={draft.general.announcementText}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              general: { ...p.general, announcementText: e.target.value },
                            }))
                          }
                          placeholder="Ví dụ: Cuối tuần x2 XP và tăng tỉ lệ rớt Nam châm!"
                          className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1.5">
                        <span className="text-sm font-medium text-slate-200">Kiểu thông báo</span>
                        <select
                          value={draft.general.announcementTone}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              general: {
                                ...p.general,
                                announcementTone: e.target.value as 'info' | 'warning' | 'event',
                              },
                            }))
                          }
                          className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                        >
                          <option value="info">Thông tin</option>
                          <option value="event">Sự kiện</option>
                          <option value="warning">Cảnh báo</option>
                        </select>
                      </label>
                    </div>

                    <div className="mt-5 border-t border-slate-800 pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-white">Chế độ bảo trì máy chủ</div>
                          <div className="text-xs text-slate-400">
                            Khi bật, người chơi ở trang chính sẽ thấy thông báo bảo trì và tạm khoá nút vào trận.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              general: {
                                ...p.general,
                                maintenanceMode: !p.general.maintenanceMode,
                              },
                            }))
                          }
                          className={`whitespace-nowrap border px-4 py-2 text-xs font-semibold cursor-pointer ${
                            draft.general.maintenanceMode
                              ? 'border-red-500 bg-red-600 text-white'
                              : 'border-slate-700 bg-[#0B1117] text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {draft.general.maintenanceMode ? 'Đang bật bảo trì' : 'Đang hoạt động bình thường'}
                        </button>
                      </div>

                      <label className="mt-3 block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">Nội dung thông báo bảo trì</span>
                        <input
                          type="text"
                          maxLength={240}
                          value={draft.general.maintenanceMessage}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              general: { ...p.general, maintenanceMessage: e.target.value },
                            }))
                          }
                          className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                        />
                      </label>

                      <div className="mt-4 max-w-sm">
                        <NumberField
                          label="Chu kỳ Client tự kiểm tra cấu hình mới"
                          hint="Khoảng thời gian máy khách gọi /api/config để cập nhật tự động"
                          value={draft.general.configPollIntervalSec}
                          min={10}
                          max={300}
                          step={5}
                          unit="giây"
                          onChange={(v) =>
                            setDraft((p) => ({
                              ...p,
                              general: { ...p.general, configPollIntervalSec: v },
                            }))
                          }
                        />
                      </div>
                    </div>
                  </section>

                  {/* Password Security */}
                  <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
                    <h2 className="text-base font-semibold text-white">Bảo mật tài khoản quản trị</h2>
                    {authStatus?.hasEnvPassword ? (
                      <p className="mt-2 text-sm text-slate-400">
                        Mật khẩu quản trị hiện đang được cấu hình qua biến môi trường bí mật{' '}
                        <span className="font-mono text-slate-200">ADMIN_PASSWORD</span> trên máy chủ. Để đổi mật khẩu, hãy cập nhật lại Cloudflare Secret bằng lệnh{' '}
                        <span className="font-mono text-amber-300">
                          npx wrangler secret put ADMIN_PASSWORD
                        </span>
                        .
                      </p>
                    ) : (
                      <form onSubmit={handleChangePassword} className="mt-4 grid max-w-xl gap-3">
                        <label className="space-y-1">
                          <span className="text-xs font-medium text-slate-300">Mật khẩu hiện tại</span>
                          <input
                            type="password"
                            required
                            value={currentPwd}
                            onChange={(e) => setCurrentPwd(e.target.value)}
                            className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                          />
                        </label>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="space-y-1">
                            <span className="text-xs font-medium text-slate-300">Mật khẩu mới (≥ 8 ký tự)</span>
                            <input
                              type="password"
                              required
                              minLength={8}
                              value={newPwd}
                              onChange={(e) => setNewPwd(e.target.value)}
                              className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs font-medium text-slate-300">Xác nhận mật khẩu mới</span>
                            <input
                              type="password"
                              required
                              minLength={8}
                              value={confirmNewPwd}
                              onChange={(e) => setConfirmNewPwd(e.target.value)}
                              className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                            />
                          </label>
                        </div>
                        <div className="pt-1">
                          <button
                            type="submit"
                            disabled={changingPwd}
                            className="whitespace-nowrap border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                          >
                            {changingPwd ? 'Đang cập nhật...' : 'Đổi mật khẩu quản trị'}
                          </button>
                        </div>
                      </form>
                    )}
                  </section>
                </div>
              )}

              {/* SECTION 7: D1 AUDIT HISTORY */}
              {activeSection === 'audit' && (
                <section className="border border-slate-800 bg-[#111822]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4">
                    <input
                      type="search"
                      value={auditQuery}
                      onChange={(e) => setAuditQuery(e.target.value)}
                      placeholder="Tìm theo nội dung thay đổi hoặc phiên bản..."
                      className="w-full max-w-sm border border-slate-700 bg-[#0B1117] px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {filteredAuditLogs.length} bản ghi
                    </span>
                  </div>

                  {filteredAuditLogs.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-slate-400">
                      Chưa có bản ghi chỉnh sửa nào trong cơ sở dữ liệu D1. Khi anh lưu cấu hình, lịch sử phiên bản sẽ xuất hiện tại đây.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-800 bg-[#0E151D] text-xs font-semibold text-slate-400">
                            <th className="px-4 py-3">Phiên bản</th>
                            <th className="px-4 py-3">Thời gian</th>
                            <th className="px-4 py-3">Tóm tắt thay đổi</th>
                            <th className="px-4 py-3 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {filteredAuditLogs.map((entry) => (
                            <tr key={entry.id} className="hover:bg-slate-800/30">
                              <td className="px-4 py-3 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                                v{entry.version}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-400 tabular-nums">
                                {formatDateTime(entry.createdAt)}
                              </td>
                              <td className="px-4 py-3 text-slate-200">{entry.summary}</td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleRestoreAudit(entry.id)}
                                  className="whitespace-nowrap border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400 hover:text-amber-300 disabled:opacity-40 cursor-pointer"
                                >
                                  Khôi phục bản này
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default AdminApp;
