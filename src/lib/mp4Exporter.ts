import {ArrayBufferTarget, Muxer} from 'mp4-muxer';
import type {ContentSpecialItem} from './contentPost';
import {
  type BasketStoryContext,
  CONTENT_VIDEO_SPECS,
  renderContentVideoFrame,
  type ContentVideoFormat,
} from './contentVideo';
import {packJpegFramesBinary} from './mp4Binary';

export interface ExportMp4Options {
  format: ContentVideoFormat;
  item: ContentSpecialItem;
  productImage?: HTMLImageElement | null;
  basket?: BasketStoryContext;
  onProgress?: (pct: number, stage: string) => void;
  signal?: AbortSignal;
}

export interface CustomMp4ExportOptions {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  renderFrame: (ctx: CanvasRenderingContext2D, tSec: number) => void;
  onProgress?: (pct: number, stage: string) => void;
  signal?: AbortSignal;
}

// Prefer H.264 Main/Baseline Level 4.0 first for widest Android & iPhone playback/upload support
const AVC_CODEC_CANDIDATES = ['avc1.4d0028', 'avc1.420028', 'avc1.4d002a', 'avc1.640028'];

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('MP4 export cancelled.', 'AbortError');
  }
}

async function pickSupportedAvcConfig(
  width: number,
  height: number,
  fps: number
): Promise<VideoEncoderConfig | null> {
  if (
    typeof window === 'undefined' ||
    typeof VideoEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof VideoEncoder.isConfigSupported !== 'function'
  ) {
    return null;
  }

  const bitrate = width * height >= 1080 * 1920 ? 5_500_000 : 4_200_000;
  for (const codec of AVC_CODEC_CANDIDATES) {
    for (const hardwareAcceleration of ['no-preference', 'prefer-software'] as const) {
      try {
        const candidate: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration,
          latencyMode: 'quality',
        };
        const res = await VideoEncoder.isConfigSupported(candidate);
        if (res.supported) {
          return res.config || candidate;
        }
      } catch {
        // Try next codec candidate
      }
    }
  }
  return null;
}

async function encodeCustomWithWebCodecs(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  options: CustomMp4ExportOptions
): Promise<Blob | null> {
  const {width, height, fps, durationSec, renderFrame, onProgress, signal} = options;
  const config = await pickSupportedAvcConfig(width, height, fps);
  if (!config) return null;

  const totalFrames = Math.max(1, Math.round(fps * durationSec));
  const frameDurationUs = Math.round(1_000_000 / fps);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        encodeError = err instanceof Error ? err : new Error('Failed to mux video chunk');
      }
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    encoder.configure(config);

    for (let i = 0; i < totalFrames; i += 1) {
      checkAborted(signal);
      if (encodeError) throw encodeError;

      const tSec = Math.min(durationSec, i / fps);
      renderFrame(ctx, tSec);

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      try {
        encoder.encode(frame, {keyFrame: i % fps === 0});
      } finally {
        frame.close();
      }

      if (encoder.encodeQueueSize > 8) {
        await new Promise((resolve) => setTimeout(resolve, 4));
      }

      if (i % 4 === 0 || i === totalFrames - 1) {
        onProgress?.(
          Math.min(92, Math.round(((i + 1) / totalFrames) * 90)),
          'Encoding H.264 frames…'
        );
      }
    }

    onProgress?.(95, 'Finalising MP4…');
    await encoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength < 1024) return null;
    return new Blob([buffer], {type: 'video/mp4'});
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return null;
  } finally {
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      // ignore close errors
    }
  }
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.85): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Could not capture video frame from canvas.'));
          return;
        }
        try {
          const arr = new Uint8Array(await blob.arrayBuffer());
          resolve(arr);
        } catch (err) {
          reject(err);
        }
      },
      'image/jpeg',
      quality
    );
  });
}

async function encodeCustomViaServerFfmpeg(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  options: CustomMp4ExportOptions
): Promise<Blob> {
  const {height, fps, durationSec, renderFrame, onProgress, signal} = options;
  const totalFrames = Math.max(1, Math.round(fps * durationSec));
  const frames: Uint8Array[] = [];

  // Keep longer 1080×1920 JPEG streams compact so server fallback stays under 45 MB
  const quality =
    height >= 1920 && totalFrames > 220
      ? 0.72
      : height >= 1920
        ? 0.82
        : 0.88;

  for (let i = 0; i < totalFrames; i += 1) {
    checkAborted(signal);
    const tSec = Math.min(durationSec, i / fps);
    renderFrame(ctx, tSec);

    const jpeg = await canvasToJpegBytes(canvas, quality);
    frames.push(jpeg);

    if (i % 6 === 0 || i === totalFrames - 1) {
      onProgress?.(
        Math.min(72, Math.round(((i + 1) / totalFrames) * 70)),
        'Rendering video frames…'
      );
    }
  }

  checkAborted(signal);
  onProgress?.(78, 'Encoding H.264 MP4…');

  const binaryPayload = packJpegFramesBinary(frames);
  const res = await fetch(`/api/render-mp4?fps=${encodeURIComponent(String(fps))}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
    },
    body: binaryPayload as unknown as BodyInit,
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = `MP4 encoder returned HTTP ${res.status}.`;
    try {
      const parsed = JSON.parse(errText) as {error?: string};
      if (parsed?.error) msg = parsed.error;
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }

  onProgress?.(96, 'Saving MP4…');
  const blob = await res.blob();
  if (!blob || blob.size < 1024) {
    throw new Error('Server returned an empty MP4 file.');
  }
  return blob;
}

/**
 * Exports any deterministic canvas animation as a silent H.264 `.mp4` (`yuv420p` + fastStart).
 * Uses browser WebCodecs + mp4-muxer when supported, falling back to `/api/render-mp4`.
 */
export async function exportCustomFramesMp4(options: CustomMp4ExportOptions): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('MP4 export requires a browser canvas environment.');
  }
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  options.onProgress?.(2, 'Preparing frames…');

  const webCodecsBlob = await encodeCustomWithWebCodecs(canvas, ctx, options);
  if (webCodecsBlob) {
    options.onProgress?.(100, 'Done');
    return webCodecsBlob;
  }

  const serverBlob = await encodeCustomViaServerFfmpeg(canvas, ctx, options);
  options.onProgress?.(100, 'Done');
  return serverBlob;
}

/**
 * Exports a deterministic H.264 `.mp4` video for any Content Studio format.
 * Shares the same WebCodecs + server ffmpeg pipeline as `exportCustomFramesMp4`.
 */
export async function exportContentVideoMp4(options: ExportMp4Options): Promise<Blob> {
  const spec = CONTENT_VIDEO_SPECS[options.format];
  let effectiveBasket = options.basket;
  if (options.format === 'basket-story' && options.basket?.readyPromise) {
    options.onProgress?.(4, 'Loading basket photos…');
    const resolvedImages = await options.basket.readyPromise.catch(
      () => options.basket?.images ?? new Map<string, HTMLImageElement | null>()
    );
    checkAborted(options.signal);
    effectiveBasket = {
      ...options.basket,
      images: resolvedImages,
    };
  }

  return exportCustomFramesMp4({
    width: spec.width,
    height: spec.height,
    fps: spec.fps,
    durationSec: spec.durationSec,
    onProgress: options.onProgress,
    signal: options.signal,
    renderFrame: (ctx, tSec) => {
      renderContentVideoFrame(
        ctx,
        options.format,
        options.item,
        tSec,
        options.productImage,
        effectiveBasket
      );
    },
  });
}

export {packJpegFramesBinary, parseJpegFramesBinary} from './mp4Binary';
