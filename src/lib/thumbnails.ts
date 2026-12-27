export interface MediaMetadataResult {
  thumbnailBlob?: Blob;
  width?: number;
  height?: number;
  durationSec?: number;
}

/**
 * Generates a lightweight separate preview thumbnail AND extracts dimensions/duration
 * without EVER modifying or compressing the original upload File.
 */
export async function extractMediaPreview(file: File): Promise<MediaMetadataResult> {
  const mime = (file.type || '').toLowerCase();

  if (mime.startsWith('image/') && mime !== 'image/svg+xml') {
    return extractImagePreview(file);
  }
  if (mime.startsWith('video/')) {
    return extractVideoPreview(file);
  }
  return {};
}

function extractImagePreview(file: File): Promise<MediaMetadataResult> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => URL.revokeObjectURL(objectUrl);

    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      const maxDim = 480;
      const scale = Math.min(1, maxDim / Math.max(width || 1, height || 1));
      const tw = Math.max(1, Math.round(width * scale));
      const th = Math.max(1, Math.round(height * scale));
      try {
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve({ width, height });
          return;
        }
        ctx.drawImage(img, 0, 0, tw, th);
        canvas.toBlob(
          (blob) => {
            cleanup();
            resolve({ width, height, thumbnailBlob: blob || undefined });
          },
          'image/webp',
          0.78
        );
      } catch {
        cleanup();
        resolve({ width, height });
      }
    };
    img.onerror = () => {
      cleanup();
      resolve({});
    };
    img.src = objectUrl;
  });
}

function extractVideoPreview(file: File): Promise<MediaMetadataResult> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    let settled = false;

    const finish = (res: MediaMetadataResult) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      resolve(res);
    };

    const timer = window.setTimeout(() => finish({}), 5000);

    video.onloadedmetadata = () => {
      const width = video.videoWidth || undefined;
      const height = video.videoHeight || undefined;
      const durationSec = Number.isFinite(video.duration) ? video.duration : undefined;
      const targetTime = durationSec ? Math.min(1.0, durationSec * 0.2) : 0.1;

      video.onseeked = () => {
        window.clearTimeout(timer);
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 1, video.videoHeight || 1));
        const tw = Math.max(1, Math.round((video.videoWidth || 320) * scale));
        const th = Math.max(1, Math.round((video.videoHeight || 180) * scale));
        try {
          const canvas = document.createElement('canvas');
          canvas.width = tw;
          canvas.height = th;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish({ width, height, durationSec });
            return;
          }
          ctx.drawImage(video, 0, 0, tw, th);
          canvas.toBlob(
            (blob) => {
              finish({ width, height, durationSec, thumbnailBlob: blob || undefined });
            },
            'image/webp',
            0.78
          );
        } catch {
          finish({ width, height, durationSec });
        }
      };

      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timer);
        finish({ width, height, durationSec });
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish({});
    };

    video.src = objectUrl;
  });
}

export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
