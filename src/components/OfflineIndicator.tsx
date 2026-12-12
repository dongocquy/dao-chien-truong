import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed top-2 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 border border-amber-500/70 bg-[#1A232D]/95 px-3 py-1 text-[11px] font-semibold text-amber-200 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span className="whitespace-nowrap">Chế độ Ngoại tuyến — Đang dùng dữ liệu đã lưu</span>
    </div>
  );
};
