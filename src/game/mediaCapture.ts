import { soundEngine } from './sound';

function formatTimestampForFilename(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

function getViewportCanvases(container: HTMLElement): HTMLCanvasElement[] {
  return Array.from(container.querySelectorAll('canvas')).filter(
    (c) => c.width > 0 && c.height > 0 && c.style.display !== 'none'
  );
}

/**
 * Captures a full-resolution PNG screenshot compositing the Three.js WebGL canvas
 * and the 2D HUD/damage-number overlay canvas together.
 */
export async function captureGameScreenshot(
  container: HTMLElement | null
): Promise<{ ok: boolean; filename?: string; error?: string }> {
  if (!container) {
    return { ok: false, error: 'Không tìm thấy khung hình game để chụp ảnh.' };
  }
  const canvases = getViewportCanvases(container);
  if (canvases.length === 0) {
    return { ok: false, error: 'Khung hình game chưa sẵn sàng.' };
  }

  const base = canvases[0];
  const outW = base.width;
  const outH = base.height;

  const composite = document.createElement('canvas');
  composite.width = outW;
  composite.height = outH;
  const ctx = composite.getContext('2d');
  if (!ctx) {
    return { ok: false, error: 'Trình duyệt không hỗ trợ xuất ảnh 2D.' };
  }

  ctx.fillStyle = '#0F1419';
  ctx.fillRect(0, 0, outW, outH);
  for (const c of canvases) {
    try {
      ctx.drawImage(c, 0, 0, outW, outH);
    } catch {
      // Ignore any tainted or detached canvas layer
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    composite.toBlob((b) => resolve(b), 'image/png');
  });

  if (!blob) {
    return { ok: false, error: 'Không thể tạo file ảnh chụp màn hình.' };
  }

  const filename = `dao-chien-truong-anh-${formatTimestampForFilename()}.png`;
  triggerBlobDownload(blob, filename);
  return { ok: true, filename };
}

function pickSupportedRecorderMime(): { mimeType: string; ext: 'webm' | 'mp4' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: Array<{ mimeType: string; ext: 'webm' | 'mp4' }> = [
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
  ];
  for (const item of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(item.mimeType)) {
      return item;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export interface VideoRecordStopResult {
  filename: string;
  byteSize: number;
  durationSec: number;
}

export class GameVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private compositeCanvas: HTMLCanvasElement | null = null;
  private compositeCtx: CanvasRenderingContext2D | null = null;
  private rafId = 0;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private ext: 'webm' | 'mp4' = 'webm';
  private mimeType = 'video/webm';
  private activeStream: MediaStream | null = null;
  private stopResolver: ((res: VideoRecordStopResult | null) => void) | null = null;

  public isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  public start(
    container: HTMLElement | null,
    onTick?: (elapsedSec: number) => void
  ): { ok: boolean; error?: string } {
    if (this.isRecording()) {
      return { ok: true };
    }
    if (!container) {
      return { ok: false, error: 'Không tìm thấy khung hình game để quay phim.' };
    }
    const canvases = getViewportCanvases(container);
    if (canvases.length === 0) {
      return { ok: false, error: 'Khung hình game chưa sẵn sàng để quay.' };
    }

    const picked = pickSupportedRecorderMime();
    if (!picked) {
      return { ok: false, error: 'Trình duyệt hiện tại không hỗ trợ quay video (MediaRecorder).' };
    }

    const base = canvases[0];
    // Cap recording resolution cleanly to 1280px max width to keep 30fps smooth on mobile & desktop
    const scale = base.width > 1280 ? 1280 / base.width : 1;
    const recW = Math.max(2, Math.round((base.width * scale) / 2) * 2);
    const recH = Math.max(2, Math.round((base.height * scale) / 2) * 2);

    const composite = document.createElement('canvas');
    composite.width = recW;
    composite.height = recH;
    const ctx = composite.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Không thể khởi tạo bộ ghép khung hình quay phim.' };
    }
    this.compositeCanvas = composite;
    this.compositeCtx = ctx;

    const drawCompositeFrame = () => {
      if (!this.compositeCtx || !this.compositeCanvas) return;
      const liveCanvases = getViewportCanvases(container);
      this.compositeCtx.fillStyle = '#0F1419';
      this.compositeCtx.fillRect(0, 0, recW, recH);
      for (const c of liveCanvases) {
        try {
          this.compositeCtx.drawImage(c, 0, 0, recW, recH);
        } catch {
          // ignore transient frame error
        }
      }
      if (this.startedAt > 0 && onTick) {
        onTick(Math.floor((Date.now() - this.startedAt) / 1000));
      }
      if (this.recorder && this.recorder.state === 'recording') {
        this.rafId = window.requestAnimationFrame(drawCompositeFrame);
      }
    };

    // Draw initial frame before starting MediaRecorder
    const initCanvases = getViewportCanvases(container);
    ctx.fillStyle = '#0F1419';
    ctx.fillRect(0, 0, recW, recH);
    for (const c of initCanvases) {
      try {
        ctx.drawImage(c, 0, 0, recW, recH);
      } catch {
        // ignore
      }
    }

    let videoStream: MediaStream;
    try {
      videoStream = composite.captureStream(30);
    } catch {
      return { ok: false, error: 'Trình duyệt không hỗ trợ captureStream trên canvas.' };
    }

    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    const audioTrack = soundEngine.getAudioStreamTrack();
    if (audioTrack) {
      tracks.push(audioTrack);
    }

    const combinedStream = new MediaStream(tracks);
    this.activeStream = combinedStream;
    this.chunks = [];
    this.ext = picked.ext;
    this.mimeType = picked.mimeType || 'video/webm';

    try {
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: 3_200_000,
      };
      if (picked.mimeType) {
        options.mimeType = picked.mimeType;
      }
      this.recorder = new MediaRecorder(combinedStream, options);
    } catch {
      try {
        this.recorder = new MediaRecorder(combinedStream);
      } catch {
        this.cleanupTracks();
        return { ok: false, error: 'Không thể khởi động trình ghi hình trên thiết bị này.' };
      }
    }

    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.recorder.onstop = () => {
      const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
      const blob = new Blob(this.chunks, {
        type: this.recorder?.mimeType || this.mimeType || 'video/webm',
      });
      this.chunks = [];
      this.cleanupTracks();
      this.recorder = null;

      let result: VideoRecordStopResult | null = null;
      if (blob.size > 0) {
        const filename = `dao-chien-truong-video-${formatTimestampForFilename()}.${this.ext}`;
        triggerBlobDownload(blob, filename);
        result = { filename, byteSize: blob.size, durationSec };
      }
      const resolver = this.stopResolver;
      this.stopResolver = null;
      resolver?.(result);
    };

    this.startedAt = Date.now();
    this.recorder.start(400);
    this.rafId = window.requestAnimationFrame(drawCompositeFrame);
    return { ok: true };
  }

  public stop(): Promise<VideoRecordStopResult | null> {
    if (!this.recorder || this.recorder.state === 'inactive') {
      this.cleanupTracks();
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      this.stopResolver = resolve;
      try {
        this.recorder?.stop();
      } catch {
        this.cleanupTracks();
        this.recorder = null;
        this.stopResolver = null;
        resolve(null);
      }
    });
  }

  public destroy(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.ondataavailable = null;
        this.recorder.onstop = null;
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanupTracks();
    this.recorder = null;
    this.chunks = [];
    this.stopResolver = null;
  }

  private cleanupTracks(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.activeStream) {
      for (const track of this.activeStream.getVideoTracks()) {
        track.stop();
      }
      this.activeStream = null;
    }
    this.compositeCanvas = null;
    this.compositeCtx = null;
  }
}
