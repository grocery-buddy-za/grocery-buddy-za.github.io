export const MAX_MP4_FRAMES = 480; // Up to 16s @ 30fps or 20s @ 24fps
export const MAX_SINGLE_FRAME_BYTES = 2 * 1024 * 1024; // 2 MB per JPEG frame
export const MAX_TOTAL_FRAMES_BYTES = 45 * 1024 * 1024; // 45 MB total stream

export function isJpegMagicBytes(frame: Uint8Array): boolean {
  return frame.length >= 4 && frame[0] === 0xff && frame[1] === 0xd8;
}

/**
 * Packs an ordered array of JPEG byte buffers into a single binary payload:
 * [uint32BE frameLength][frameBytes]...
 */
export function packJpegFramesBinary(frames: Uint8Array[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one JPEG frame is required.');
  }
  if (frames.length > MAX_MP4_FRAMES) {
    throw new Error(`Too many frames (${frames.length}). Maximum is ${MAX_MP4_FRAMES}.`);
  }

  let totalBytes = 0;
  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i];
    if (!isJpegMagicBytes(f)) {
      throw new Error(`Frame ${i} is not a valid JPEG buffer.`);
    }
    if (f.length > MAX_SINGLE_FRAME_BYTES) {
      throw new Error(`Frame ${i} exceeds maximum size limit.`);
    }
    totalBytes += 4 + f.length;
  }

  if (totalBytes > MAX_TOTAL_FRAMES_BYTES) {
    throw new Error('Total video frame payload exceeds upload limit.');
  }

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  let offset = 0;
  for (const frame of frames) {
    view.setUint32(offset, frame.byteLength, false);
    offset += 4;
    out.set(frame, offset);
    offset += frame.byteLength;
  }
  return out;
}

/**
 * Parses a [uint32BE frameLength][frameBytes]... payload back into individual
 * validated JPEG buffers.
 */
export function parseJpegFramesBinary(payload: Uint8Array): Uint8Array[] {
  if (!payload || payload.byteLength < 8) {
    throw new Error('Invalid or empty frame payload.');
  }
  if (payload.byteLength > MAX_TOTAL_FRAMES_BYTES) {
    throw new Error('Frame payload exceeds maximum allowed size.');
  }

  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const frames: Uint8Array[] = [];
  let offset = 0;

  while (offset < payload.byteLength) {
    if (offset + 4 > payload.byteLength) {
      throw new Error('Truncated frame header.');
    }
    const len = view.getUint32(offset, false);
    offset += 4;

    if (len < 4 || len > MAX_SINGLE_FRAME_BYTES) {
      throw new Error('Invalid frame byte length.');
    }
    if (offset + len > payload.byteLength) {
      throw new Error('Truncated frame payload.');
    }

    const slice = payload.subarray(offset, offset + len);
    if (!isJpegMagicBytes(slice)) {
      throw new Error('Invalid JPEG frame header.');
    }

    frames.push(slice);
    if (frames.length > MAX_MP4_FRAMES) {
      throw new Error(`Exceeded maximum frame count (${MAX_MP4_FRAMES}).`);
    }
    offset += len;
  }

  if (frames.length === 0) {
    throw new Error('No frames decoded from payload.');
  }
  return frames;
}
