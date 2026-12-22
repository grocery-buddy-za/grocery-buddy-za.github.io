import {Download, Loader2, Pause, Play, RotateCcw, Share2, VolumeX, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {
  type DailyPackCardData,
} from '../../lib/dailyContentPack';
import {
  DAILY_VIDEO_HEIGHT,
  DAILY_VIDEO_WIDTH,
  computeDailyVideoTimeline,
  renderDailyPackVideoFrame,
  type DailyVideoImages,
} from '../../lib/dailyPackVideo';

interface DailyPackVideoModalProps {
  card: DailyPackCardData;
  images: DailyVideoImages;
  encodingProgress: {pct: number; stage: string} | null;
  busyAction: 'download' | 'share' | null;
  onClose: () => void;
  onDownloadMp4: () => void;
  onShareMp4: () => void;
}

export function DailyPackVideoModal({
  card,
  images,
  encodingProgress,
  busyAction,
  onClose,
  onDownloadMp4,
  onShareMp4,
}: DailyPackVideoModalProps) {
  const timeline = computeDailyVideoTimeline(card);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [currentSec, setCurrentSec] = useState(0);
  const [playing, setPlaying] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const currentSecRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Draw deterministic frame whenever currentSec changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== DAILY_VIDEO_WIDTH || canvas.height !== DAILY_VIDEO_HEIGHT) {
      canvas.width = DAILY_VIDEO_WIDTH;
      canvas.height = DAILY_VIDEO_HEIGHT;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderDailyPackVideoFrame(ctx, card, currentSec, images, timeline);
  }, [card, images, currentSec, timeline]);

  // Playback loop via requestAnimationFrame
  useEffect(() => {
    if (!playing) {
      lastTsRef.current = null;
      return;
    }
    let active = true;
    const tick = (ts: number) => {
      if (!active) return;
      if (lastTsRef.current === null) {
        lastTsRef.current = ts;
      } else {
        const dt = Math.min(0.1, (ts - lastTsRef.current) / 1000);
        lastTsRef.current = ts;
        let next = currentSecRef.current + dt;
        if (next >= timeline.totalDurationSec) {
          next = 0; // loop smoothly for preview
        }
        currentSecRef.current = next;
        setCurrentSec(next);
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
    };
  }, [playing, timeline.totalDurationSec]);

  const handleScrub = (val: number) => {
    currentSecRef.current = val;
    setCurrentSec(val);
  };

  const handleRestart = () => {
    currentSecRef.current = 0;
    setCurrentSec(0);
    setPlaying(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${card.title} video`}
      data-testid="daily-pack-video-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-md max-h-[94dvh] flex-col rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-paper)] p-3 sm:p-4 shadow-[6px_6px_0_0_var(--gb-slip-ink)] gap-3 overflow-y-auto">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold text-[var(--gb-slip-ink)]">
              {card.time} · {card.title}
            </h3>
            <p className="flex items-center gap-1.5 text-xs text-zinc-600">
              <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>1080×1920 silent MP4 · {timeline.totalDurationSec.toFixed(1)}s</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video preview"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-300 bg-white text-[var(--gb-slip-ink)] hover:bg-zinc-100 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mx-auto shrink-0 overflow-hidden rounded-xl border-2 border-[var(--gb-slip-ink)] bg-black">
          <canvas
            ref={canvasRef}
            data-testid="daily-pack-video-preview-canvas"
            className="block h-[48dvh] max-h-[460px] w-auto max-w-full aspect-[9/16]"
          />
        </div>

        {/* Playback controls + timeline scrubber */}
        <div className="shrink-0 space-y-2 rounded-xl border border-zinc-200 bg-white p-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause preview' : 'Play preview'}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] text-white hover:opacity-90 cursor-pointer"
            >
              {playing ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={handleRestart}
              aria-label="Restart preview"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-300 bg-[var(--gb-slip-paper)] text-[var(--gb-slip-ink)] hover:bg-zinc-100 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex-1 min-w-0">
              <input
                type="range"
                min={0}
                max={timeline.totalDurationSec}
                step={0.05}
                value={currentSec}
                onChange={(e) => handleScrub(Number(e.target.value))}
                aria-label="Video timeline position"
                className="w-full accent-[var(--gb-slip-ink)] cursor-pointer"
              />
              <div className="flex justify-between font-mono text-xs text-zinc-600 tabular-nums">
                <span>{currentSec.toFixed(1)}s</span>
                <span>{timeline.totalDurationSec.toFixed(1)}s</span>
              </div>
            </div>
          </div>
        </div>

        {encodingProgress && (
          <div className="space-y-1 rounded-xl border border-zinc-200 bg-white px-3 py-2">
            <div className="flex justify-between text-xs font-semibold text-zinc-700">
              <span>{encodingProgress.stage}</span>
              <span className="tabular-nums">{encodingProgress.pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
              <div
                className="h-full bg-[var(--gb-slip-ink)] transition-all duration-150"
                style={{width: `${Math.min(100, Math.max(2, encodingProgress.pct))}%`}}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onDownloadMp4}
            disabled={busyAction !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-3 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {busyAction === 'download' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>Download MP4</span>
          </button>
          <button
            type="button"
            onClick={onShareMp4}
            disabled={busyAction !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] px-3 text-xs font-extrabold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {busyAction === 'share' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
}
