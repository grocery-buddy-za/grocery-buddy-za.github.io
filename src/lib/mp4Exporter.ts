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

const AVC_CODEC_CANDIDATES = ['avc1.4d002a', 'avc1.420028', 'avc1.640028'];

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

  const bitrate = width * height >= 1080 * 1920 ? 6_500_000 : 4_800_000;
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

async function encodeWithWebCodecs(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  options: ExportMp4Options
): Promise<Blob | null> {
  const spec = CONTENT_VIDEO_SPECS[options.format];
  const config = await pickSupportedAvcConfig(spec.width, spec.height, spec.fps);
  if (!config) return null;

  const totalFrames = Math.round(spec.fps * spec.durationSec);
  const frameDurationUs = Math.round(1_000_000 / spec.fps);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: spec.width,
      height: spec.height,
    },
    fastStart: 'in-memory',
  });

  let encodeError: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        encodeError = err;
      }
    },
    error: (err) => {
      encodeError = err;
    },
  });

  try {
    encoder.configure(config);

    for (let i = 0; i < totalFrames; i += 1) {
      checkAborted(options.signal);
      if (encodeError) throw encodeError;

      const tSec = Math.min(spec.durationSec, i / spec.fps);
      renderContentVideoFrame(
        ctx,
        options.format,
        options.item,
        tSec,
        options.productImage,
        options.basket
      );

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      try {
        encoder.encode(frame, {keyFrame: i % spec.fps === 0});
      } finally {
        frame.close();
      }

      // Apply light backpressure on large queues
      if (encoder.encodeQueueSize > 8) {
        await new Promise((resolve) => setTimeout(resolve, 4));
      }

      if (i % 3 === 0 || i === totalFrames - 1) {
        options.onProgress?.(
          Math.min(92, Math.round(((i + 1) / totalFrames) * 90)),
          'Encoding H.264 frames…'
        );
      }
    }

    options.onProgress?.(95, 'Finalising MP4…');
    await encoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength < 1024) {
      return null;
    }
    return new Blob([buffer], {type: 'video/mp4'});
  } catch (err) {
    if ((err as {name?: string})?.name === 'AbortError') throw err;
    return null;
  } finally {
    try {
      if (encoder.state !== 'closed') {
        encoder.close();
      }
    } catch {
      // Ignore encoder teardown error
    }
  }
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.9): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not capture frame from canvas.'));
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch(reject);
      },
      'image/jpeg',
      quality
    );
  });
}

async function encodeViaServerFfmpeg(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  options: ExportMp4Options
): Promise<Blob> {
  const spec = CONTENT_VIDEO_SPECS[options.format];
  const totalFrames = Math.round(spec.fps * spec.durationSec);
  const frames: Uint8Array[] = [];

  for (let i = 0; i < totalFrames; i += 1) {
    checkAborted(options.signal);
    const tSec = Math.min(spec.durationSec, i / spec.fps);
    renderContentVideoFrame(
      ctx,
      options.format,
      options.item,
      tSec,
      options.productImage,
      options.basket
    );

    // Slightly lower JPEG quality on taller 1080×1920 frames to keep upload lean & fast
    const quality = spec.height >= 1920 ? 0.84 : 0.88;
    const jpeg = await canvasToJpegBytes(canvas, quality);
    frames.push(jpeg);

    if (i % 4 === 0 || i === totalFrames - 1) {
      options.onProgress?.(
        Math.min(72, Math.round(((i + 1) / totalFrames) * 70)),
        'Rendering video frames…'
      );
    }
  }

  checkAborted(options.signal);
  options.onProgress?.(78, 'Encoding H.264 MP4…');

  const binaryPayload = packJpegFramesBinary(frames);
  const res = await fetch(`/api/render-mp4?fps=${encodeURIComponent(String(spec.fps))}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
    },
    body: binaryPayload as unknown as BodyInit,
    signal: options.signal,
  });

  if (!res.ok) {
    let message = `MP4 encoder failed (${res.status}).`;
    try {
      const errJson = (await res.json()) as {error?: string};
      if (errJson?.error) message = errJson.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }

  options.onProgress?.(96, 'Saving MP4…');
  const blob = await res.blob();
  if (!blob || blob.size < 1024) {
    throw new Error('Server returned an empty MP4 file.');
  }
  return blob.type === 'video/mp4' ? blob : new Blob([blob], {type: 'video/mp4'});
}

/**
 * Exports a deterministic 5-second H.264 `.mp4` video for either Content Studio format.
 * Uses browser WebCodecs + mp4-muxer when H.264 encoding is supported, and transparently
 * falls back to the server ffmpeg endpoint so downloads succeed in every browser.
 */
export async function exportContentVideoMp4(options: ExportMp4Options): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('MP4 export requires a browser canvas environment.');
  }

  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const spec = CONTENT_VIDEO_SPECS[options.format];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialise 2D canvas for video export.');
  }

  options.onProgress?.(2, 'Preparing frames…');

  let effectiveOptions = options;
  if (options.format === 'basket-story' && options.basket?.readyPromise) {
    options.onProgress?.(4, 'Loading basket photos…');
    const resolvedImages = await options.basket.readyPromise.catch(
      () => options.basket?.images ?? new Map<string, HTMLImageElement | null>()
    );
    checkAborted(options.signal);
    effectiveOptions = {
      ...options,
      basket: {
        ...options.basket,
        images: resolvedImages,
      },
    };
  }

  const webCodecsBlob = await encodeWithWebCodecs(canvas, ctx, effectiveOptions);
  if (webCodecsBlob) {
    options.onProgress?.(100, 'Done');
    return webCodecsBlob;
  }

  const serverBlob = await encodeViaServerFfmpeg(canvas, ctx, effectiveOptions);
  options.onProgress?.(100, 'Done');
  return serverBlob;
}

export {packJpegFramesBinary, parseJpegFramesBinary} from './mp4Binary';
