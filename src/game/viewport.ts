export const LANDSCAPE_STAGE_RESIZE_EVENT = 'landscape-stage-resize';

export interface LogicalViewport {
  width: number;
  height: number;
  physicalWidth: number;
  physicalHeight: number;
  forcedLandscape: boolean;
  isCoarsePointer: boolean;
}

export function detectCoarsePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export function computeLogicalViewport(): LogicalViewport {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      physicalWidth: 1280,
      physicalHeight: 720,
      forcedLandscape: false,
      isCoarsePointer: false,
    };
  }
  const physicalWidth = window.innerWidth;
  const physicalHeight = window.innerHeight;
  const isCoarsePointer = detectCoarsePointer();
  // On touch phones/tablets held vertically, rotate the stage 90° CW so it always displays in landscape
  const forcedLandscape = isCoarsePointer && physicalHeight > physicalWidth && physicalWidth < 900;

  return {
    width: forcedLandscape ? physicalHeight : physicalWidth,
    height: forcedLandscape ? physicalWidth : physicalHeight,
    physicalWidth,
    physicalHeight,
    forcedLandscape,
    isCoarsePointer,
  };
}

export function isForcedLandscapeActive(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.forcedLandscape === 'true';
}

/**
 * Converts physical viewport client coordinates (clientX, clientY)
 * into local CSS pixel coordinates relative to an element's top-left corner,
 * automatically accounting for the 90° CW forced-landscape stage rotation.
 */
export function clientToLocal(
  el: HTMLElement,
  clientX: number,
  clientY: number
): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  if (isForcedLandscapeActive()) {
    return {
      x: clientY - rect.top,
      y: rect.right - clientX,
    };
  }
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}
