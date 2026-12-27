import { deleteObject, getDownloadURL, ref } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { storage } from './firebase';

export const FIREBASE_STORAGE_PREFIX = 'fb:';

export function isFirebaseStorageKey(storageKey: string): boolean {
  return storageKey.startsWith(FIREBASE_STORAGE_PREFIX);
}

/**
 * Storage key format for Firebase Cloud Storage:
 *   fb:{uid}/{fileId}/{safeFileName}
 */
export function buildFirebaseStoragePath(uid: string, fileId: string, fileName: string): string {
  const safeName = fileName.replace(/[^\w.\-() ]+/g, '_').slice(0, 180) || 'file';
  return `users/${uid}/files/${fileId}/${safeName}`;
}

export function buildFirebaseThumbPath(uid: string, fileId: string): string {
  return `users/${uid}/thumbs/${fileId}.webp`;
}

export function toFirebaseStorageKey(objectPath: string): string {
  return `${FIREBASE_STORAGE_PREFIX}${objectPath}`;
}

export function fromFirebaseStorageKey(storageKey: string): string {
  return storageKey.slice(FIREBASE_STORAGE_PREFIX.length);
}

export function getFirebaseThumbPathFromKey(storageKey: string): string | null {
  if (!isFirebaseStorageKey(storageKey)) return null;
  const parts = fromFirebaseStorageKey(storageKey).split('/');
  // users/{uid}/files/{fileId}/{fileName}
  if (parts.length < 4 || parts[0] !== 'users' || parts[2] !== 'files') return null;
  return buildFirebaseThumbPath(parts[1], parts[3]);
}

let cachedBucketStatus: { available: boolean; checkedAt: number } | null = null;
const PROBE_CACHE_MS = 60_000;

/**
 * Non-destructive check verifying whether the configured Firebase Storage bucket
 * has been provisioned and responds (404 means Storage is not activated yet).
 */
export async function checkFirebaseStorageAvailable(force = false): Promise<boolean> {
  const bucket = firebaseConfig.storageBucket;
  if (!bucket) return false;
  if (!force && cachedBucketStatus && Date.now() - cachedBucketStatus.checkedAt < PROBE_CACHE_MS) {
    return cachedBucketStatus.available;
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o`, {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    // 200 (public list) or 401/403 (bucket exists & protected by rules) both confirm it is provisioned.
    // 404 means the bucket does not exist yet in Firebase Console.
    const available = res.status !== 404 && res.status !== 0 && res.status < 500;
    cachedBucketStatus = { available, checkedAt: Date.now() };
    return available;
  } catch {
    cachedBucketStatus = { available: false, checkedAt: Date.now() };
    return false;
  }
}

export async function getFirebaseFileUrl(storageKey: string, useThumb = false): Promise<string> {
  const objectPath = useThumb
    ? getFirebaseThumbPathFromKey(storageKey) || fromFirebaseStorageKey(storageKey)
    : fromFirebaseStorageKey(storageKey);
  return getDownloadURL(ref(storage, objectPath));
}

export async function deleteFirebaseStoredObject(storageKey: string, hasThumbnail = false): Promise<void> {
  const objectPath = fromFirebaseStorageKey(storageKey);
  await deleteObject(ref(storage, objectPath)).catch((err: unknown) => {
    const code = (err as { code?: string })?.code;
    if (code !== 'storage/object-not-found') throw err;
  });
  if (hasThumbnail) {
    const thumbPath = getFirebaseThumbPathFromKey(storageKey);
    if (thumbPath) {
      await deleteObject(ref(storage, thumbPath)).catch(() => {});
    }
  }
}
