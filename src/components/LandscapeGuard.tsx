import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  computeLogicalViewport,
  LANDSCAPE_STAGE_RESIZE_EVENT,
  LogicalViewport,
} from '../game/viewport';

export async function tryLockLandscape(requestFullscreen = false): Promise<void> {
  try {
    if (requestFullscreen && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape').catch(() => {});
    }
  } catch {
    // Gracefully ignore on browsers like iOS Safari that do not allow JS orientation lock
  }
}

interface LandscapeStageProps {
  children: React.ReactNode;
}

/**
 * Wraps the entire app in a stage that automatically rotates 90° clockwise
 * when a mobile device is held in portrait mode, displaying the full landscape
 * game immediately without blocking the user with a "Rotate Phone" prompt.
 */
export const LandscapeStage: React.FC<LandscapeStageProps> = ({ children }) => {
  const [vp, setVp] = useState<LogicalViewport>(() => computeLogicalViewport());

  useEffect(() => {
    const update = () => {
      setVp(computeLogicalViewport());
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.forcedLandscape = vp.forcedLandscape ? 'true' : 'false';
    window.dispatchEvent(new Event(LANDSCAPE_STAGE_RESIZE_EVENT));
    return () => {
      document.documentElement.dataset.forcedLandscape = 'false';
    };
  }, [vp.forcedLandscape, vp.width, vp.height]);

  if (vp.forcedLandscape) {
    return (
      <div
        data-forced-landscape="true"
        className="bg-[#0F1419]"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: `${vp.width}px`,
          height: `${vp.height}px`,
          transformOrigin: 'top left',
          transform: `translate3d(${vp.physicalWidth}px, 0, 0) rotate(90deg)`,
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      data-forced-landscape="false"
      className="fixed inset-0 overflow-hidden bg-[#0F1419]"
    >
      {children}
    </div>
  );
};
