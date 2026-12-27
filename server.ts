import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';
import JSZip from 'jszip';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const PORT = Number(process.env.PORT || 3000);
const STORAGE_ROOT = path.resolve(process.cwd(), process.env.VEXORA_STORAGE_DIR || './storage_vault');
const OBJECTS_DIR = path.join(STORAGE_ROOT, 'objects');
const CHUNKS_DIR = path.join(STORAGE_ROOT, 'chunks');
const THUMBS_DIR = path.join(STORAGE_ROOT, 'thumbs');
const BACKUPS_DIR = path.join(STORAGE_ROOT, 'backups');
const SESSIONS_DIR = path.join(STORAGE_ROOT, 'sessions');
const SHARES_FILE = path.join(STORAGE_ROOT, 'shares_registry.json');
const OWNER_ACCESS_FILE = path.join(STORAGE_ROOT, 'owner_access.json');
const OWNER_WORKSPACE_FILE = path.join(STORAGE_ROOT, 'owner_workspace.json');
const OWNER_UID = 'owner-vault';
const OWNER_EMAIL = 'gigglegen4@gmail.com';
const SESSION_SECRET =
  process.env.VEXORA_SESSION_SECRET && process.env.VEXORA_SESSION_SECRET.trim()
    ? process.env.VEXORA_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');
const OWNER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const VAULT_COLLECTIONS = new Set([
  'mediaItems',
  'folders',
  'collections',
  'prompts',
  'shareLinks',
  'backups',
  'notifications',
  'activityLogs',
  'aiGenerations',
  'contactMessages',
  'chatThreads',
  'aiMemories',
]);

const rawDefaultQuota = process.env.VEXORA_DEFAULT_QUOTA_BYTES?.trim();
const parsedDefaultQuota =
  rawDefaultQuota !== undefined && rawDefaultQuota !== '' ? Number(rawDefaultQuota) : 0;
// 0 means no arbitrary application-level quota — uploads are bounded honestly by real disk space only.
const DEFAULT_QUOTA_BYTES =
  Number.isFinite(parsedDefaultQuota) && parsedDefaultQuota >= 0 ? Math.floor(parsedDefaultQuota) : 0;

const MIN_CHUNK_BYTES = 256 * 1024; // 256 KiB
const HARD_MAX_CHUNK_BYTES = 32 * 1024 * 1024; // 32 MiB (matches express.raw limit & Cloud Run HTTP/1 cap)
const rawMaxChunk = process.env.VEXORA_MAX_UPLOAD_CHUNK_BYTES?.trim();
const parsedMaxChunk =
  rawMaxChunk !== undefined && rawMaxChunk !== '' ? Number(rawMaxChunk) : 10 * 1024 * 1024;
const MAX_CHUNK_BYTES = Number.isFinite(parsedMaxChunk)
  ? Math.min(Math.max(Math.floor(parsedMaxChunk), MIN_CHUNK_BYTES), HARD_MAX_CHUNK_BYTES)
  : 10 * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'tiff', 'tif', 'avif', 'heic', 'ico',
  'mp4', 'mov', 'webm', 'avi', 'mkv', 'm4v', 'flv', 'wmv',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'rtf', 'json', 'xml',
  'mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg', 'wma',
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz',
  'psd', 'ai', 'fig', 'sketch', 'eps', 'blend',
]);

// Ensure storage directories exist
for (const dir of [STORAGE_ROOT, OBJECTS_DIR, CHUNKS_DIR, THUMBS_DIR, BACKUPS_DIR, SESSIONS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Initialize Firebase Admin for cryptographic verifyIdToken() only (zero IAM required)
if (!getApps().length) {
  initializeApp({ projectId: firebaseConfig.projectId });
}
const adminAuth = getAuth();

// Initialize Gemini clients (server-only)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error('GEMINI_API_KEY is not configured on the server.'), { statusCode: 503 });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getGeminiMediaBetaClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error('GEMINI_API_KEY is not configured on the server.'), { statusCode: 503 });
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { timeout: 300_000, headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Validation helpers (strict confinement & ID sanitization)
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function assertSafeId(value: string, label: string): string {
  if (!SAFE_ID_RE.test(value)) {
    throw Object.assign(new Error(`Invalid ${label}`), { statusCode: 400 });
  }
  return value;
}

function safeResolve(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(resolvedBase, ...segments);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) {
    throw Object.assign(new Error('Invalid storage path'), { statusCode: 403 });
  }
  return resolved;
}

function sanitizeFileName(name: string): string {
  return path.basename(name || 'file').replace(/[^\w.\-() ]+/g, '_').slice(0, 220) || 'file';
}

interface UploadSession {
  uploadId: string;
  fileId: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  extension: string;
  totalBytes: number;
  chunkSize: number;
  totalChunks: number;
  createdAt: string;
  updatedAt: string;
  status: 'active' | 'completed' | 'cancelled';
}

interface ShareRegistryEntry {
  token: string;
  ownerId: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  permission: 'view' | 'download';
  passwordHash?: string;
  expiresAt?: string;
  revoked: boolean;
  downloadCount: number;
  createdAt: string;
}

interface AuthedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
    isAdmin: boolean;
    authMode: 'firebase' | 'passcode';
  };
}

interface OwnerAccessRecord {
  passwordHash: string;
  claimedAt: string;
  updatedAt: string;
}

interface OwnerWorkspaceData {
  profile: Record<string, unknown>;
  mediaItems: Array<Record<string, unknown>>;
  folders: Array<Record<string, unknown>>;
  collections: Array<Record<string, unknown>>;
  prompts: Array<Record<string, unknown>>;
  shareLinks: Array<Record<string, unknown>>;
  backups: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
  activityLogs: Array<Record<string, unknown>>;
  aiGenerations: Array<Record<string, unknown>>;
  contactMessages: Array<Record<string, unknown>>;
  chatThreads: Array<Record<string, unknown>>;
  aiMemories: Array<Record<string, unknown>>;
}

function getEnvPasscode(): string {
  const val = process.env.VEXORA_ACCESS_PASSCODE;
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function readOwnerAccess(): Promise<OwnerAccessRecord | null> {
  try {
    const raw = await fsp.readFile(OWNER_ACCESS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as OwnerAccessRecord;
    return parsed && typeof parsed.passwordHash === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

async function writeOwnerAccess(record: OwnerAccessRecord): Promise<void> {
  const tmp = `${OWNER_ACCESS_FILE}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(record, null, 2), 'utf-8');
  await fsp.rename(tmp, OWNER_ACCESS_FILE);
}

function defaultOwnerProfile(): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    uid: OWNER_UID,
    displayName: 'VEXORA Owner',
    email: OWNER_EMAIL,
    photoUrl: '',
    role: 'admin',
    status: 'active',
    storageQuotaBytes: DEFAULT_QUOTA_BYTES,
    storageUsedBytes: 0,
    bio: '',
    themePreference: 'dark',
    notifyUploads: true,
    notifyStorage: true,
    notifyAi: true,
    defaultSharePermission: 'view',
    trashRetentionDays: 30,
    aiLanguage: 'auto',
    aiStyle: 'friendly',
    aiLength: 'balanced',
    aiCustomInstructions: '',
    aiMemoryEnabled: true,
    createdAt: now,
    updatedAt: now,
  };
}

function emptyWorkspaceData(): OwnerWorkspaceData {
  return {
    profile: defaultOwnerProfile(),
    mediaItems: [],
    folders: [],
    collections: [],
    prompts: [],
    shareLinks: [],
    backups: [],
    notifications: [],
    activityLogs: [],
    aiGenerations: [],
    contactMessages: [],
    chatThreads: [],
    aiMemories: [],
  };
}

async function readOwnerWorkspace(): Promise<OwnerWorkspaceData> {
  try {
    const raw = await fsp.readFile(OWNER_WORKSPACE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<OwnerWorkspaceData>;
    const base = emptyWorkspaceData();
    return {
      profile: { ...base.profile, ...(parsed.profile || {}) },
      mediaItems: Array.isArray(parsed.mediaItems) ? parsed.mediaItems : [],
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      prompts: Array.isArray(parsed.prompts) ? parsed.prompts : [],
      shareLinks: Array.isArray(parsed.shareLinks) ? parsed.shareLinks : [],
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
      aiGenerations: Array.isArray(parsed.aiGenerations) ? parsed.aiGenerations : [],
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
      chatThreads: Array.isArray(parsed.chatThreads) ? parsed.chatThreads : [],
      aiMemories: Array.isArray(parsed.aiMemories) ? parsed.aiMemories : [],
    };
  } catch {
    return emptyWorkspaceData();
  }
}

async function writeOwnerWorkspace(data: OwnerWorkspaceData): Promise<void> {
  const tmp = `${OWNER_WORKSPACE_FILE}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8');
  await fsp.rename(tmp, OWNER_WORKSPACE_FILE);
}

function createOwnerSessionToken(): string {
  const payload = {
    uid: OWNER_UID,
    email: OWNER_EMAIL,
    role: 'admin',
    mode: 'passcode',
    exp: Date.now() + OWNER_SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `vxo.${payloadB64}.${sig}`;
}

function verifyOwnerSessionToken(token: string): boolean {
  if (!token.startsWith('vxo.')) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const a = Buffer.from(sigB64, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      uid?: string;
      mode?: string;
      exp?: number;
    };
    return payload.uid === OWNER_UID && payload.mode === 'passcode' && typeof payload.exp === 'number' && payload.exp > Date.now();
  } catch {
    return false;
  }
}

const SESSION_COOKIE_NAME = 'vxo_session';

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setOwnerSessionCookie(res: Response, token: string): void {
  const maxAgeSec = Math.floor(OWNER_SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`
  );
}

function clearOwnerSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

function isTrustedCookieMutation(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host;
    const expectedHost = host.split(',')[0].trim();
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

const passcodeAttempts = new Map<string, { count: number; resetAt: number }>();

function checkPasscodeRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = passcodeAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    passcodeAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

function resetPasscodeRateLimit(ip: string): void {
  passcodeAttempts.delete(ip);
}

async function readSharesRegistry(): Promise<Record<string, ShareRegistryEntry>> {
  try {
    const raw = await fsp.readFile(SHARES_FILE, 'utf-8');
    return JSON.parse(raw) as Record<string, ShareRegistryEntry>;
  } catch {
    return {};
  }
}

async function writeSharesRegistry(data: Record<string, ShareRegistryEntry>): Promise<void> {
  const tmp = `${SHARES_FILE}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8');
  await fsp.rename(tmp, SHARES_FILE);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// Extract bearer token from header, query param (for <video src> / download links), or HttpOnly session cookie
async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token = '';
    let fromCookie = false;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (typeof req.query.token === 'string' && req.query.token.length > 0) {
      token = req.query.token.trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[SESSION_COOKIE_NAME]) {
        token = cookies[SESSION_COOKIE_NAME];
        fromCookie = true;
      }
    }
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (fromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      if (!isTrustedCookieMutation(req)) {
        res.status(403).json({ error: 'Cross-site request blocked.' });
        return;
      }
    }
    if (token.startsWith('vxo.')) {
      if (!verifyOwnerSessionToken(token)) {
        res.status(401).json({ error: 'Invalid or expired owner session token.' });
        return;
      }
      req.user = {
        uid: OWNER_UID,
        email: OWNER_EMAIL,
        emailVerified: true,
        isAdmin: true,
        authMode: 'passcode',
      };
      next();
      return;
    }
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
      isAdmin: decoded.email === OWNER_EMAIL && decoded.email_verified === true,
      authMode: 'firebase',
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

async function getSession(uid: string, uploadId: string): Promise<UploadSession | null> {
  try {
    const filePath = safeResolve(SESSIONS_DIR, assertSafeId(uid, 'uid'), `${assertSafeId(uploadId, 'uploadId')}.json`);
    const raw = await fsp.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as UploadSession;
  } catch {
    return null;
  }
}

async function saveSession(session: UploadSession): Promise<void> {
  const userDir = safeResolve(SESSIONS_DIR, assertSafeId(session.ownerId, 'uid'));
  await fsp.mkdir(userDir, { recursive: true });
  const filePath = safeResolve(userDir, `${assertSafeId(session.uploadId, 'uploadId')}.json`);
  await fsp.writeFile(filePath, JSON.stringify(session, null, 2), 'utf-8');
}

async function listUploadedChunks(uid: string, uploadId: string): Promise<number[]> {
  try {
    const dir = safeResolve(CHUNKS_DIR, assertSafeId(uid, 'uid'), assertSafeId(uploadId, 'uploadId'));
    const entries = await fsp.readdir(dir);
    return entries
      .map((name) => {
        const m = /^part_(\d+)$/.exec(name);
        return m ? Number(m[1]) : -1;
      })
      .filter((n) => n >= 0)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

async function findUserObjectMeta(uid: string, fileId: string): Promise<{ dataPath: string; metaPath: string; meta: Record<string, unknown> } | null> {
  const safeUid = assertSafeId(uid, 'uid');
  const safeFileId = assertSafeId(fileId, 'fileId');
  const userDir = safeResolve(OBJECTS_DIR, safeUid);
  const dataPath = safeResolve(userDir, `${safeFileId}.bin`);
  const metaPath = safeResolve(userDir, `${safeFileId}.json`);
  try {
    const raw = await fsp.readFile(metaPath, 'utf-8');
    return { dataPath, metaPath, meta: JSON.parse(raw) as Record<string, unknown> };
  } catch {
    return null;
  }
}

async function getDiskStats(): Promise<{ totalBytes: number; freeBytes: number }> {
  try {
    const stat = await fsp.statfs(STORAGE_ROOT);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    return { totalBytes, freeBytes };
  } catch {
    return { totalBytes: DEFAULT_QUOTA_BYTES, freeBytes: DEFAULT_QUOTA_BYTES };
  }
}

const FREE_TIER_ONLY = process.env.VEXORA_FREE_TIER_ONLY !== 'false';

const FREE_TIER_CHAT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
] as const;

type FreeTierModelId = (typeof FREE_TIER_CHAT_MODELS)[number];

const DEFAULT_FREE_TIER_MODEL: FreeTierModelId = 'gemini-3.5-flash-lite';

const PAID_ONLY_MODELS = new Set([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-nano-banana-3',
  'gemini-3.1-flash-lite-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-4',
  'lyria-3.5',
  'lyria-3-clip-preview',
]);

const FREE_TIER_MODEL_INFO: Record<FreeTierModelId, { label: string; description: string; quotaNote: string }> = {
  'gemini-3.5-flash-lite': {
    label: 'Gemini 3.5 Flash Lite',
    description: 'Free Tier · Recommended (Fast & highest quota)',
    quotaNote: 'Best for everyday chat, Malayalam, Manglish & English.',
  },
  'gemini-helium': {
    label: 'Gemini Helium',
    description: 'Free Tier · Creative (Limited: 20 req/day)',
    quotaNote: 'Use for special creative tasks; daily quota resets automatically.',
  },
  'gemini-4-hydrogen': {
    label: 'Gemini 4 Hydrogen',
    description: 'Free Tier · Backup alternative',
    quotaNote: 'Optional free-tier backup when other models are busy.',
  },
};

// In-memory cooldown tracker to avoid hammering rate-limited or daily-exhausted Free Tier models
const modelCooldownUntil = new Map<string, number>();

function getModelCooldownSec(modelId: string): number {
  const until = modelCooldownUntil.get(modelId) || 0;
  const rem = Math.ceil((until - Date.now()) / 1000);
  return rem > 0 ? rem : 0;
}

function getErrStatus(err: unknown): number {
  return (
    (err as { status?: number; statusCode?: number })?.status ||
    (err as { status?: number; statusCode?: number })?.statusCode ||
    0
  );
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = getErrStatus(err);
  return status === 429 || /RESOURCE_EXHAUSTED|Rate limit|quota exceeded/i.test(msg);
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /per day|daily|limit:\s*20|quota.*exceeded.*day/i.test(msg);
}

function isTransientDemandError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = getErrStatus(err);
  return (
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    /high demand|overloaded|temporarily unavailable|try again later/i.test(msg)
  );
}

function parseRetryDelayMs(err: unknown, fallbackMs: number): number {
  const msg = err instanceof Error ? err.message : String(err);
  const hms = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    const hrs = Number(hms[1] || 0);
    const mins = Number(hms[2] || 0);
    const secs = Number(hms[3] || 0);
    const totalMs = Math.round((hrs * 3600 + mins * 60 + secs) * 1000);
    if (totalMs > 0) return Math.min(totalMs, 6 * 3600 * 1000);
  }
  return fallbackMs;
}

function markModelCooldown(modelId: string, err: unknown): void {
  if (isDailyQuotaError(err)) {
    const ms = parseRetryDelayMs(err, 30 * 60 * 1000);
    modelCooldownUntil.set(modelId, Date.now() + ms);
  } else if (isRateLimitError(err)) {
    const ms = Math.min(parseRetryDelayMs(err, 60 * 1000), 5 * 60 * 1000);
    modelCooldownUntil.set(modelId, Date.now() + ms);
  } else if (isTransientDemandError(err)) {
    modelCooldownUntil.set(modelId, Date.now() + 45 * 1000);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getOrderedFreeTierModels(requested: string): FreeTierModelId[] {
  const primary: FreeTierModelId = (FREE_TIER_CHAT_MODELS as readonly string[]).includes(requested)
    ? (requested as FreeTierModelId)
    : DEFAULT_FREE_TIER_MODEL;
  const candidates: FreeTierModelId[] = [
    primary,
    ...FREE_TIER_CHAT_MODELS.filter((m) => m !== primary),
  ];
  const ready = candidates.filter((m) => getModelCooldownSec(m) === 0);
  const cooling = candidates.filter((m) => getModelCooldownSec(m) > 0);
  // Skip known daily-exhausted models first so we don't waste API requests
  return ready.length > 0 ? ready : cooling.slice(0, 1);
}

async function runWithFreeTierRetry<T>(
  requestedModel: string,
  operation: (modelId: FreeTierModelId) => Promise<T>,
  options?: { isCancelled?: () => boolean; maxRetriesPerModel?: number; onFallback?: (from: string, to: string) => void }
): Promise<{ result: T; usedModel: FreeTierModelId; fallbackFrom?: string }> {
  const candidates = getOrderedFreeTierModels(requestedModel);
  const maxRetries = options?.maxRetriesPerModel ?? 2;
  let lastError: unknown;

  for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
    const modelId = candidates[mIdx];
    if (options?.isCancelled?.()) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (mIdx > 0 && options?.onFallback) {
      options.onFallback(requestedModel, modelId);
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await operation(modelId);
        // Clear stale cooldown on success
        modelCooldownUntil.delete(modelId);
        return {
          result,
          usedModel: modelId,
          ...(modelId !== requestedModel ? { fallbackFrom: requestedModel } : {}),
        };
      } catch (err) {
        lastError = err;
        if (options?.isCancelled?.()) throw err;

        const rateLimited = isRateLimitError(err);
        const dailyExhausted = isDailyQuotaError(err);
        const transient = isTransientDemandError(err);

        if (dailyExhausted) {
          markModelCooldown(modelId, err);
          // Do not waste retries on a daily-exhausted model — move directly to next Free Tier model
          break;
        }
        if ((rateLimited || transient) && attempt < maxRetries) {
          const backoffMs = Math.min(1200 * Math.pow(2, attempt) + Math.floor(Math.random() * 400), 5000);
          await sleep(backoffMs);
          continue;
        }
        if (rateLimited || transient) {
          markModelCooldown(modelId, err);
          break;
        }
        // Non-retryable error (e.g., invalid input or bad API key)
        throw err;
      }
    }
  }

  throw lastError || new Error('All Free Tier Gemini models are currently busy.');
}

function formatGeminiError(err: unknown): { status: number; message: string; code: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const statusCode = getErrStatus(err) || 500;
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      code: 'API_NOT_CONFIGURED',
      message:
        'സെർവറിൽ Gemini API Key ചേർത്തിട്ടില്ല. ദയവായി Settings > Secrets-ൽ സൗജന്യ GEMINI_API_KEY ചേർക്കൂ. (GEMINI_API_KEY is not configured on the server.)',
    };
  }
  if (statusCode === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'സെർവറിലെ Gemini API Key-യ്ക്ക് ഈ മോഡൽ ഉപയോഗിക്കാൻ അനുമതിയില്ല. Settings > Secrets-ൽ Free Tier GEMINI_API_KEY പരിശോധിക്കൂ. (Invalid key or permission denied.)',
    };
  }
  if (isDailyQuotaError(err)) {
    return {
      status: 429,
      code: 'DAILY_QUOTA_EXCEEDED',
      message:
        'ക്ഷമിക്കണം, ഈ മോഡലിന്റെ ഇന്നത്തെ സൗജന്യ പരിധി (Free Tier Daily Quota) കഴിഞ്ഞു. ദയവായി കുറച്ച് സമയം കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ, അല്ലെങ്കിൽ "Gemini 3.5 Flash Lite" തിരഞ്ഞെടുക്കൂ.',
    };
  }
  if (statusCode === 429 || msg.includes('RESOURCE_EXHAUSTED') || /rate limit|quota/i.test(msg)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'ക്ഷമിക്കണം, സൗജന്യ AI പരിധി (Free Tier Rate Limit) ഇപ്പോൾ താൽക്കാലികമായി നിറഞ്ഞു. ദയവായി 30–60 സെക്കൻഡ് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.',
    };
  }
  if (isTransientDemandError(err)) {
    return {
      status: 503,
      code: 'MODEL_BUSY',
      message:
        'തിരഞ്ഞെടുത്ത സൗജന്യ Gemini മോഡലിൽ ഇപ്പോൾ തിരക്ക് കൂടുതലാണ്. ദയവായി അൽപ്പം കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ, അല്ലെങ്കിൽ മറ്റൊരു Free Tier മോഡൽ മാറ്റൂ.',
    };
  }
  return { status: statusCode >= 400 && statusCode < 600 ? statusCode : 500, code: 'AI_ERROR', message: msg };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Raw binary parser for chunk uploads & thumbnails (must run before express.json)
  app.use('/api/storage/upload', express.raw({ type: 'application/octet-stream', limit: '32mb' }));
  app.use('/api/storage/files/:fileId/thumbnail', express.raw({ type: 'image/*', limit: '5mb' }));
  app.use(express.json({ limit: '20mb' }));

  // Owner Passcode Authentication (no Google Sign-In required)
  app.get('/api/auth/passcode/status', async (_req, res) => {
    const envConfigured = Boolean(getEnvPasscode());
    const saved = await readOwnerAccess();
    res.json({
      envConfigured,
      claimed: Boolean(saved),
      needsSetup: !envConfigured && !saved,
    });
  });

  app.get('/api/auth/passcode/session', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const bearer = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const cookies = parseCookies(req.headers.cookie);
      const token = bearer || cookies[SESSION_COOKIE_NAME] || '';
      if (!token || !verifyOwnerSessionToken(token)) {
        res.json({ authenticated: false });
        return;
      }
      const workspace = await readOwnerWorkspace();
      res.json({
        authenticated: true,
        token,
        profile: workspace.profile,
      });
    } catch {
      res.json({ authenticated: false });
    }
  });

  app.post('/api/auth/passcode/setup', async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (!checkPasscodeRateLimit(ip)) {
        res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
        return;
      }
      if (getEnvPasscode()) {
        res.status(409).json({ error: 'Owner passcode is managed by server environment configuration.' });
        return;
      }
      const existing = await readOwnerAccess();
      if (existing) {
        res.status(409).json({ error: 'Access password has already been configured. Please enter it to unlock.' });
        return;
      }
      const { passcode } = req.body as { passcode?: string };
      if (typeof passcode !== 'string' || passcode.trim().length < 4 || passcode.trim().length > 128) {
        res.status(400).json({ error: 'Password must be between 4 and 128 characters.' });
        return;
      }
      const now = new Date().toISOString();
      await writeOwnerAccess({
        passwordHash: hashPassword(passcode.trim()),
        claimedAt: now,
        updatedAt: now,
      });
      resetPasscodeRateLimit(ip);
      const token = createOwnerSessionToken();
      setOwnerSessionCookie(res, token);
      const workspace = await readOwnerWorkspace();
      res.json({
        token,
        profile: workspace.profile,
      });
    } catch {
      res.status(500).json({ error: 'Could not save access password.' });
    }
  });

  app.post('/api/auth/passcode/login', async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (!checkPasscodeRateLimit(ip)) {
        res.status(429).json({ error: 'Too many failed attempts. Please wait 5 minutes and try again.' });
        return;
      }
      const { passcode } = req.body as { passcode?: string };
      if (typeof passcode !== 'string' || !passcode.trim()) {
        res.status(400).json({ error: 'Please enter the access password.' });
        return;
      }
      const candidate = passcode.trim();
      const envPass = getEnvPasscode();
      let valid = false;

      if (envPass) {
        // Configured process.env passcode always overrides any claimed hash
        valid = timingSafeCompareStrings(candidate, envPass);
      } else {
        const saved = await readOwnerAccess();
        if (!saved) {
          res.status(409).json({ error: 'Access password is not set up yet. Complete first-run setup first.' });
          return;
        }
        valid = verifyPassword(candidate, saved.passwordHash);
      }

      if (!valid) {
        res.status(401).json({ error: 'Incorrect password. Access denied.' });
        return;
      }

      resetPasscodeRateLimit(ip);
      const token = createOwnerSessionToken();
      setOwnerSessionCookie(res, token);
      const workspace = await readOwnerWorkspace();
      res.json({
        token,
        profile: workspace.profile,
      });
    } catch {
      res.status(500).json({ error: 'Password verification failed.' });
    }
  });

  app.post('/api/auth/passcode/logout', (req, res) => {
    if (!isTrustedCookieMutation(req) && req.headers.origin) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    clearOwnerSessionCookie(res);
    res.json({ ok: true });
  });

  app.post('/api/auth/passcode/change', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (req.user?.authMode !== 'passcode' || !req.user.isAdmin) {
        res.status(403).json({ error: 'Only passcode-authenticated owner sessions can change the passcode.' });
        return;
      }
      if (getEnvPasscode()) {
        res.status(409).json({ error: 'Passcode is controlled by VEXORA_ACCESS_PASSCODE in Settings > Secrets.' });
        return;
      }
      const { currentPasscode, newPasscode } = req.body as { currentPasscode?: string; newPasscode?: string };
      const saved = await readOwnerAccess();
      if (!saved || typeof currentPasscode !== 'string' || !verifyPassword(currentPasscode.trim(), saved.passwordHash)) {
        res.status(401).json({ error: 'Current passcode is incorrect.' });
        return;
      }
      if (typeof newPasscode !== 'string' || newPasscode.trim().length < 4 || newPasscode.trim().length > 128) {
        res.status(400).json({ error: 'New passcode must be between 4 and 128 characters.' });
        return;
      }
      await writeOwnerAccess({
        ...saved,
        passwordHash: hashPassword(newPasscode.trim()),
        updatedAt: new Date().toISOString(),
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to update passcode.' });
    }
  });

  // Persistent Server-Side Owner Vault Workspace CRUD (used strictly in passcode mode)
  const requireOwnerVault = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || req.user.authMode !== 'passcode' || req.user.uid !== OWNER_UID || !req.user.isAdmin) {
      res.status(403).json({ error: 'Owner vault access required.' });
      return;
    }
    next();
  };

  app.get('/api/vault/state', requireAuth, requireOwnerVault, async (_req, res) => {
    const data = await readOwnerWorkspace();
    res.json(data);
  });

  app.patch('/api/vault/profile', requireAuth, requireOwnerVault, async (req, res) => {
    try {
      const allowed = [
        'displayName', 'photoUrl', 'bio', 'themePreference',
        'notifyUploads', 'notifyStorage', 'notifyAi',
        'defaultSharePermission', 'trashRetentionDays',
        'storageUsedBytes', 'storageQuotaBytes',
        'aiLanguage', 'aiStyle', 'aiLength', 'aiCustomInstructions', 'aiMemoryEnabled',
      ];
      const body = req.body as Record<string, unknown>;
      const workspace = await readOwnerWorkspace();
      for (const key of allowed) {
        if (key in body && body[key] !== undefined) {
          workspace.profile[key] = body[key];
        }
      }
      workspace.profile.updatedAt = new Date().toISOString();
      await writeOwnerWorkspace(workspace);
      res.json(workspace.profile);
    } catch {
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  app.post('/api/vault/:col', requireAuth, requireOwnerVault, async (req, res) => {
    try {
      const col = String(req.params.col);
      if (!VAULT_COLLECTIONS.has(col)) {
        res.status(400).json({ error: 'Invalid collection.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      const workspace = await readOwnerWorkspace();
      const id = `vx_${crypto.randomBytes(8).toString('hex')}`;
      const now = new Date().toISOString();
      const record: Record<string, unknown> = {
        ...body,
        id,
        ownerId: OWNER_UID,
        createdAt: now,
        updatedAt: now,
      };
      const arr = workspace[col as keyof Omit<OwnerWorkspaceData, 'profile'>];
      arr.unshift(record);
      await writeOwnerWorkspace(workspace);
      res.json(record);
    } catch {
      res.status(500).json({ error: 'Failed to create vault record.' });
    }
  });

  app.patch('/api/vault/:col/:id', requireAuth, requireOwnerVault, async (req, res) => {
    try {
      const col = String(req.params.col);
      if (!VAULT_COLLECTIONS.has(col)) {
        res.status(400).json({ error: 'Invalid collection.' });
        return;
      }
      const id = assertSafeId(String(req.params.id), 'recordId');
      const body = req.body as Record<string, unknown>;
      const workspace = await readOwnerWorkspace();
      const arr = workspace[col as keyof Omit<OwnerWorkspaceData, 'profile'>];
      const idx = arr.findIndex((item) => item.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      const { id: _ignoreId, ownerId: _ignoreOwner, createdAt: _ignoreCreated, ...safePatch } = body;
      arr[idx] = {
        ...arr[idx],
        ...safePatch,
        updatedAt: new Date().toISOString(),
      };
      await writeOwnerWorkspace(workspace);
      res.json(arr[idx]);
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to update vault record.' });
    }
  });

  app.delete('/api/vault/:col/:id', requireAuth, requireOwnerVault, async (req, res) => {
    try {
      const col = String(req.params.col);
      if (!VAULT_COLLECTIONS.has(col)) {
        res.status(400).json({ error: 'Invalid collection.' });
        return;
      }
      const id = assertSafeId(String(req.params.id), 'recordId');
      const workspace = await readOwnerWorkspace();
      const arr = workspace[col as keyof Omit<OwnerWorkspaceData, 'profile'>];
      const next = arr.filter((item) => item.id !== id);
      workspace[col as keyof Omit<OwnerWorkspaceData, 'profile'>] = next;
      await writeOwnerWorkspace(workspace);
      res.json({ ok: true });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to delete vault record.' });
    }
  });

  // Admin Global Overview: lists physical vault files across ALL users, share links (redacted), and owner workspace items
  app.get('/api/admin/overview', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (!req.user?.isAdmin) {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      const vaultFiles: Array<Record<string, unknown>> = [];
      let userDirs: string[] = [];
      try {
        userDirs = await fsp.readdir(OBJECTS_DIR);
      } catch {
        userDirs = [];
      }

      for (const dirName of userDirs) {
        if (!SAFE_ID_RE.test(dirName)) continue;
        const userDir = safeResolve(OBJECTS_DIR, dirName);
        let entries: string[] = [];
        try {
          entries = await fsp.readdir(userDir);
        } catch {
          continue;
        }
        for (const file of entries) {
          if (!file.endsWith('.json')) continue;
          const filePath = safeResolve(userDir, file);
          try {
            const raw = await fsp.readFile(filePath, 'utf-8');
            const meta = JSON.parse(raw) as Record<string, unknown>;
            const fileId = String(meta.fileId || file.replace(/\.json$/, ''));
            vaultFiles.push({
              fileId,
              ownerId: dirName,
              storageKey: `${dirName}/${fileId}`,
              fileName: String(meta.fileName || fileId),
              mimeType: String(meta.mimeType || 'application/octet-stream'),
              extension: String(meta.extension || ''),
              sizeBytes: Number(meta.sizeBytes || 0),
              sha256: String(meta.sha256 || ''),
              hasThumbnail: Boolean(meta.hasThumbnail),
              completedAt: String(meta.completedAt || ''),
            });
          } catch {
            // Skip unreadable metadata entry
          }
        }
      }

      vaultFiles.sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));

      const sharesRaw = await readSharesRegistry();
      const shares = Object.values(sharesRaw)
        .map((s) => ({
          token: s.token,
          ownerId: s.ownerId,
          fileId: s.fileId,
          fileName: s.fileName,
          mimeType: s.mimeType,
          sizeBytes: s.sizeBytes,
          permission: s.permission,
          hasPassword: Boolean(s.passwordHash),
          expiresAt: s.expiresAt || null,
          revoked: s.revoked,
          downloadCount: s.downloadCount,
          createdAt: s.createdAt,
        }))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

      const ownerWorkspace = await readOwnerWorkspace();
      const disk = await getDiskStats();

      res.json({
        disk,
        vaultFiles,
        shares,
        ownerWorkspace: {
          profile: ownerWorkspace.profile,
          mediaItems: ownerWorkspace.mediaItems,
          folders: ownerWorkspace.folders,
          collections: ownerWorkspace.collections,
          prompts: ownerWorkspace.prompts,
          activityLogs: ownerWorkspace.activityLogs,
          aiGenerations: ownerWorkspace.aiGenerations,
          contactMessages: ownerWorkspace.contactMessages,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  // Cached probe checking whether Firebase Cloud Storage bucket is provisioned (404 = not enabled yet)
  let bucketProbeCache: { ready: boolean; checkedAt: number } | null = null;
  async function isFirebaseBucketReady(): Promise<boolean> {
    const bucket = firebaseConfig.storageBucket;
    if (!bucket) return false;
    if (bucketProbeCache && Date.now() - bucketProbeCache.checkedAt < 60_000) {
      return bucketProbeCache.ready;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const probe = await fetch(
        `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o`,
        { method: 'GET', signal: controller.signal }
      );
      clearTimeout(timer);
      const ready = probe.status !== 404 && probe.status < 500;
      bucketProbeCache = { ready, checkedAt: Date.now() };
      return ready;
    } catch {
      bucketProbeCache = { ready: false, checkedAt: Date.now() };
      return false;
    }
  }

  // Health & capabilities
  app.get('/api/storage/capabilities', requireAuth, async (req: AuthedRequest, res) => {
    const disk = await getDiskStats();
    const firebaseReady = await isFirebaseBucketReady();
    const useCloudPrimary = firebaseReady && req.user?.authMode === 'firebase';
    res.json({
      provider: useCloudPrimary
        ? 'Firebase Cloud Storage (resumable object storage)'
        : 'Local Server Volume (temporary fallback — enable Cloud Storage for multi-server permanence)',
      storageMode: useCloudPrimary ? 'firebase_storage' : 'local_volume_ephemeral',
      firebaseStorageReady: firebaseReady,
      quotaEnforced: DEFAULT_QUOTA_BYTES > 0,
      firebaseStorageBucket: firebaseConfig.storageBucket || '',
      missingRequiredEnvVars: [],
      persistenceNotice: useCloudPrimary
        ? 'Files uploaded via Google Sign-In are stored directly in Firebase Cloud Storage at original quality.'
        : firebaseReady
          ? 'Firebase Cloud Storage is active for Google Sign-In users. Passcode sessions use the server volume fallback because Storage rules verify Firebase Auth tokens.'
          : 'Cloud Storage bucket is not activated yet in Firebase Console. Uploads currently use the server volume fallback with resumable chunks. Do not rely on ephemeral container disk for permanent archives.',
      optionalOverrides: {
        storageDirConfigured: Boolean(process.env.VEXORA_STORAGE_DIR?.trim()),
        quotaConfigured: Boolean(rawDefaultQuota),
        maxChunkConfigured: Boolean(rawMaxChunk),
        accessPasscodeEnvConfigured: Boolean(getEnvPasscode()),
      },
      diskTotalBytes: disk.totalBytes,
      diskFreeBytes: disk.freeBytes,
      defaultQuotaBytes: DEFAULT_QUOTA_BYTES,
      maxChunkBytes: MAX_CHUNK_BYTES,
      supportsResumable: true,
      supportsRangeStreaming: true,
      allowedCategories: {
        image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'tiff', 'avif', 'heic'],
        video: ['mp4', 'mov', 'webm', 'avi', 'mkv', 'm4v'],
        document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'rtf'],
        audio: ['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg'],
        archive: ['zip', 'rar', '7z', 'tar', 'gz'],
        other: ['psd', 'ai', 'fig', 'sketch', 'eps', 'blend'],
      },
    });
  });

  // 1. Initialize resumable chunked upload session
  app.post('/api/storage/upload/init', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { fileName, mimeType, totalBytes, chunkSize } = req.body as {
        fileName?: string;
        mimeType?: string;
        totalBytes?: number;
        chunkSize?: number;
      };
      if (!fileName || typeof fileName !== 'string') {
        res.status(400).json({ error: 'fileName is required.' });
        return;
      }
      if (typeof totalBytes !== 'number' || !Number.isFinite(totalBytes) || totalBytes < 0) {
        res.status(400).json({ error: 'Valid totalBytes is required.' });
        return;
      }

      const cleanName = sanitizeFileName(fileName);
      const ext = (cleanName.split('.').pop() || '').toLowerCase();
      if (ext && !ALLOWED_EXTENSIONS.has(ext) && !(mimeType || '').startsWith('image/') && !(mimeType || '').startsWith('video/') && !(mimeType || '').startsWith('audio/')) {
        // Still allow common safe octet/text extensions, block executable binaries for safety
        if (['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'scr', 'vbs', 'ps1'].includes(ext)) {
          res.status(400).json({ error: `Executable file type .${ext} is blocked for security.` });
          return;
        }
      }

      const disk = await getDiskStats();
      if (totalBytes > 0 && disk.freeBytes > 0 && totalBytes > disk.freeBytes) {
        res.status(507).json({ error: 'Insufficient storage capacity available on the server volume.' });
        return;
      }

      const safeChunkSize = Math.min(Math.max(Number(chunkSize) || 5 * 1024 * 1024, 256 * 1024), MAX_CHUNK_BYTES);
      const totalChunks = Math.max(1, Math.ceil(totalBytes / safeChunkSize));
      const uploadId = `up_${crypto.randomBytes(12).toString('hex')}`;
      const fileId = `vx_${crypto.randomBytes(12).toString('hex')}`;

      const session: UploadSession = {
        uploadId,
        fileId,
        ownerId: uid,
        fileName: cleanName,
        mimeType: typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim().slice(0, 160) : 'application/octet-stream',
        extension: ext.slice(0, 24),
        totalBytes,
        chunkSize: safeChunkSize,
        totalChunks,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'active',
      };

      const chunkDir = safeResolve(CHUNKS_DIR, assertSafeId(uid, 'uid'), assertSafeId(uploadId, 'uploadId'));
      await fsp.mkdir(chunkDir, { recursive: true });
      await saveSession(session);

      res.json({
        uploadId,
        fileId,
        chunkSize: safeChunkSize,
        totalChunks,
        uploadedChunks: [],
      });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to initialize upload.' });
    }
  });

  // 2. Check upload session status (for resume)
  app.get('/api/storage/upload/:uploadId/status', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const session = await getSession(req.user!.uid, String(req.params.uploadId));
      if (!session) {
        res.status(404).json({ error: 'Upload session not found.' });
        return;
      }
      const uploadedChunks = await listUploadedChunks(req.user!.uid, session.uploadId);
      res.json({
        uploadId: session.uploadId,
        fileId: session.fileId,
        status: session.status,
        chunkSize: session.chunkSize,
        totalChunks: session.totalChunks,
        uploadedChunks,
      });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to fetch upload status.' });
    }
  });

  // 3. Upload a single binary chunk
  app.put('/api/storage/upload/:uploadId/chunk/:chunkIndex', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const uploadId = assertSafeId(String(req.params.uploadId), 'uploadId');
      const chunkIndex = Number(req.params.chunkIndex);
      const session = await getSession(uid, uploadId);
      if (!session || session.status !== 'active') {
        res.status(404).json({ error: 'Active upload session not found.' });
        return;
      }
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
        res.status(400).json({ error: 'Invalid chunk index.' });
        return;
      }
      const chunkBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (chunkBuffer.length > MAX_CHUNK_BYTES + 1024) {
        res.status(413).json({ error: 'Chunk exceeds maximum allowed chunk size.' });
        return;
      }

      const chunkDir = safeResolve(CHUNKS_DIR, assertSafeId(uid, 'uid'), uploadId);
      await fsp.mkdir(chunkDir, { recursive: true });
      const tmpPath = safeResolve(chunkDir, `part_${chunkIndex}.tmp`);
      const finalPath = safeResolve(chunkDir, `part_${chunkIndex}`);
      await fsp.writeFile(tmpPath, chunkBuffer);
      await fsp.rename(tmpPath, finalPath);

      session.updatedAt = new Date().toISOString();
      await saveSession(session);

      res.json({ ok: true, chunkIndex, bytesReceived: chunkBuffer.length });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Chunk upload failed.' });
    }
  });

  // 4. Complete & stream-assemble chunks into original-quality object + compute SHA-256
  app.post('/api/storage/upload/:uploadId/complete', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const uploadId = assertSafeId(String(req.params.uploadId), 'uploadId');
      const session = await getSession(uid, uploadId);
      if (!session || session.status !== 'active') {
        res.status(404).json({ error: 'Active upload session not found.' });
        return;
      }

      const uploadedChunks = await listUploadedChunks(uid, uploadId);
      if (uploadedChunks.length < session.totalChunks) {
        res.status(409).json({
          error: `Upload incomplete (${uploadedChunks.length}/${session.totalChunks} chunks uploaded).`,
          uploadedChunks,
        });
        return;
      }

      const userObjectsDir = safeResolve(OBJECTS_DIR, assertSafeId(uid, 'uid'));
      await fsp.mkdir(userObjectsDir, { recursive: true });
      const finalDataPath = safeResolve(userObjectsDir, `${session.fileId}.bin`);
      const finalMetaPath = safeResolve(userObjectsDir, `${session.fileId}.json`);
      const chunkDir = safeResolve(CHUNKS_DIR, assertSafeId(uid, 'uid'), uploadId);

      // Stream-assemble parts sequentially (keeps RAM usage low even for multi-GB files)
      const hash = crypto.createHash('sha256');
      let assembledBytes = 0;
      const writeStream = fs.createWriteStream(finalDataPath);

      try {
        for (let i = 0; i < session.totalChunks; i++) {
          const partPath = safeResolve(chunkDir, `part_${i}`);
          await new Promise<void>((resolve, reject) => {
            const readStream = fs.createReadStream(partPath);
            readStream.on('data', (chunk) => {
              const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
              hash.update(buf);
              assembledBytes += buf.length;
            });
            readStream.on('error', reject);
            readStream.on('end', () => resolve());
            readStream.pipe(writeStream, { end: false });
          });
        }
        await new Promise<void>((resolve, reject) => {
          writeStream.on('error', reject);
          writeStream.end(() => resolve());
        });
      } catch (assembleErr) {
        writeStream.destroy();
        await fsp.rm(finalDataPath, { force: true });
        throw assembleErr;
      }

      const sha256 = hash.digest('hex');
      const completedAt = new Date().toISOString();

      await fsp.writeFile(
        finalMetaPath,
        JSON.stringify(
          {
            fileId: session.fileId,
            ownerId: uid,
            fileName: session.fileName,
            mimeType: session.mimeType,
            extension: session.extension,
            sizeBytes: assembledBytes,
            sha256,
            hasThumbnail: false,
            completedAt,
          },
          null,
          2
        ),
        'utf-8'
      );

      session.status = 'completed';
      session.updatedAt = completedAt;
      await saveSession(session);
      await fsp.rm(chunkDir, { recursive: true, force: true });

      res.json({
        fileId: session.fileId,
        storageKey: `${uid}/${session.fileId}`,
        fileName: session.fileName,
        mimeType: session.mimeType,
        extension: session.extension,
        sizeBytes: assembledBytes,
        sha256,
        completedAt,
      });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to finalize upload.' });
    }
  });

  // 5. Cancel & clean up upload session
  app.delete('/api/storage/upload/:uploadId', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const uploadId = assertSafeId(String(req.params.uploadId), 'uploadId');
      const session = await getSession(uid, uploadId);
      if (session) {
        session.status = 'cancelled';
        session.updatedAt = new Date().toISOString();
        await saveSession(session);
      }
      const chunkDir = safeResolve(CHUNKS_DIR, assertSafeId(uid, 'uid'), uploadId);
      await fsp.rm(chunkDir, { recursive: true, force: true });
      res.json({ ok: true });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to cancel upload.' });
    }
  });

  // 6. Save separate thumbnail preview (never modifies original file!)
  app.post('/api/storage/files/:fileId/thumbnail', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const fileId = assertSafeId(String(req.params.fileId), 'fileId');
      const found = await findUserObjectMeta(uid, fileId);
      if (!found) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!buf.length) {
        res.status(400).json({ error: 'Empty thumbnail payload.' });
        return;
      }
      const userThumbDir = safeResolve(THUMBS_DIR, assertSafeId(uid, 'uid'));
      await fsp.mkdir(userThumbDir, { recursive: true });
      const thumbPath = safeResolve(userThumbDir, `${fileId}.webp`);
      await fsp.writeFile(thumbPath, buf);
      found.meta.hasThumbnail = true;
      await fsp.writeFile(found.metaPath, JSON.stringify(found.meta, null, 2), 'utf-8');
      res.json({ ok: true });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Thumbnail upload failed.' });
    }
  });

  // 7. Serve separate thumbnail preview
  app.get('/api/storage/files/:fileId/thumbnail', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const targetUid = req.user!.isAdmin && typeof req.query.ownerId === 'string'
        ? assertSafeId(req.query.ownerId, 'ownerId')
        : req.user!.uid;
      const fileId = assertSafeId(String(req.params.fileId), 'fileId');
      const thumbPath = safeResolve(THUMBS_DIR, assertSafeId(targetUid, 'uid'), `${fileId}.webp`);
      try {
        await fsp.access(thumbPath);
      } catch {
        res.status(404).json({ error: 'Thumbnail not found.' });
        return;
      }
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      fs.createReadStream(thumbPath).pipe(res);
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to read thumbnail.' });
    }
  });

  // 8. Stream original-quality file (supports HTTP Range requests for video seeking!)
  app.get('/api/storage/files/:fileId', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const targetUid = req.user!.isAdmin && typeof req.query.ownerId === 'string'
        ? assertSafeId(req.query.ownerId, 'ownerId')
        : req.user!.uid;
      const fileId = assertSafeId(String(req.params.fileId), 'fileId');
      const found = await findUserObjectMeta(targetUid, fileId);
      if (!found) {
        res.status(404).json({ error: 'File not found in cloud vault.' });
        return;
      }
      const stat = await fsp.stat(found.dataPath);
      const totalSize = stat.size;
      const mimeType = String(found.meta.mimeType || 'application/octet-stream');
      const fileName = sanitizeFileName(String(found.meta.fileName || fileId));
      const isDownload = req.query.download === '1';

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Accept-Ranges', 'bytes');
      if (isDownload || mimeType === 'image/svg+xml' || mimeType === 'text/html') {
        // Serve SVGs and HTML as safe attachment when downloading or force nosniff
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      }

      const range = req.headers.range;
      if (range && !isDownload) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
        if (Number.isNaN(start) || start >= totalSize || end >= totalSize || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
          return;
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', end - start + 1);
        fs.createReadStream(found.dataPath, { start, end }).pipe(res);
      } else {
        res.setHeader('Content-Length', totalSize);
        fs.createReadStream(found.dataPath).pipe(res);
      }
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to stream file.' });
    }
  });

  // 9. Permanently delete physical file & thumbnail
  app.delete('/api/storage/files/:fileId', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const targetUid = req.user!.isAdmin && typeof req.query.ownerId === 'string'
        ? assertSafeId(req.query.ownerId, 'ownerId')
        : req.user!.uid;
      const fileId = assertSafeId(String(req.params.fileId), 'fileId');
      const userObjDir = safeResolve(OBJECTS_DIR, assertSafeId(targetUid, 'uid'));
      const userThumbDir = safeResolve(THUMBS_DIR, assertSafeId(targetUid, 'uid'));
      await fsp.rm(safeResolve(userObjDir, `${fileId}.bin`), { force: true });
      await fsp.rm(safeResolve(userObjDir, `${fileId}.json`), { force: true });
      await fsp.rm(safeResolve(userThumbDir, `${fileId}.webp`), { force: true });
      res.json({ ok: true });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to delete file.' });
    }
  });

  // 10. Create secure share token (with optional scrypt password & expiration)
  app.post('/api/storage/share-token', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { fileId, fileName, mimeType, sizeBytes, permission, password, expiresAt } = req.body as {
        fileId?: string;
        fileName?: string;
        mimeType?: string;
        sizeBytes?: number;
        permission?: 'view' | 'download';
        password?: string;
        expiresAt?: string;
      };
      if (!fileId) {
        res.status(400).json({ error: 'fileId is required.' });
        return;
      }
      const safeFileId = assertSafeId(fileId, 'fileId');
      const found = await findUserObjectMeta(uid, safeFileId);
      if (!found) {
        res.status(404).json({ error: 'File not found in your vault.' });
        return;
      }
      const token = crypto.randomBytes(20).toString('base64url');
      const registry = await readSharesRegistry();
      registry[token] = {
        token,
        ownerId: uid,
        fileId: safeFileId,
        fileName: sanitizeFileName(fileName || String(found.meta.fileName || safeFileId)),
        mimeType: mimeType || String(found.meta.mimeType || 'application/octet-stream'),
        sizeBytes: Number(sizeBytes || found.meta.sizeBytes || 0),
        permission: permission === 'download' ? 'download' : 'view',
        passwordHash: password && password.trim() ? hashPassword(password.trim()) : undefined,
        expiresAt: expiresAt || undefined,
        revoked: false,
        downloadCount: 0,
        createdAt: new Date().toISOString(),
      };
      await writeSharesRegistry(registry);
      res.json({ token, hasPassword: Boolean(password && password.trim()) });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to create share link.' });
    }
  });

  app.post('/api/storage/share-token/:token/revoke', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const token = String(req.params.token);
      const registry = await readSharesRegistry();
      const entry = registry[token];
      if (!entry || (entry.ownerId !== req.user!.uid && !req.user!.isAdmin)) {
        res.status(404).json({ error: 'Share link not found.' });
        return;
      }
      entry.revoked = true;
      await writeSharesRegistry(registry);
      res.json({ ok: true });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to revoke share link.' });
    }
  });

  // Public share endpoint (checks expiry, revoked state, and scrypt password)
  app.get('/api/share/:token', async (req, res) => {
    const token = String(req.params.token);
    const registry = await readSharesRegistry();
    const entry = registry[token];
    if (!entry || entry.revoked) {
      res.status(404).json({ error: 'Share link is invalid or has been revoked.' });
      return;
    }
    if (entry.expiresAt && new Date(entry.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'This share link has expired.' });
      return;
    }
    res.json({
      fileName: entry.fileName,
      mimeType: entry.mimeType,
      sizeBytes: entry.sizeBytes,
      permission: entry.permission,
      hasPassword: Boolean(entry.passwordHash),
      expiresAt: entry.expiresAt || null,
    });
  });

  app.post('/api/share/:token/download', async (req, res) => {
    const token = String(req.params.token);
    const { password } = req.body as { password?: string };
    const registry = await readSharesRegistry();
    const entry = registry[token];
    if (!entry || entry.revoked) {
      res.status(404).json({ error: 'Share link is invalid or has been revoked.' });
      return;
    }
    if (entry.expiresAt && new Date(entry.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'This share link has expired.' });
      return;
    }
    if (entry.passwordHash) {
      if (!password || !verifyPassword(password, entry.passwordHash)) {
        res.status(403).json({ error: 'Incorrect password.' });
        return;
      }
    }
    const found = await findUserObjectMeta(entry.ownerId, entry.fileId);
    if (!found) {
      res.status(404).json({ error: 'File no longer exists.' });
      return;
    }
    entry.downloadCount += 1;
    await writeSharesRegistry(registry);

    res.setHeader('Content-Type', entry.mimeType);
    if (entry.permission === 'download') {
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFileName(entry.fileName)}"`);
    }
    fs.createReadStream(found.dataPath).pipe(res);
  });

  // 11. Real Backup ZIP Archive creation & download
  app.post('/api/storage/backup/create', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { label, manifest, includeSmallFiles } = req.body as {
        label?: string;
        manifest?: Record<string, unknown>;
        includeSmallFiles?: boolean;
      };
      const backupId = `bk_${crypto.randomBytes(10).toString('hex')}`;
      const zip = new JSZip();
      zip.file(
        'vexora_manifest.json',
        JSON.stringify(
          {
            platform: 'VEXORA ULTIMATE',
            backupId,
            ownerId: uid,
            createdAt: new Date().toISOString(),
            label: label || 'Manual Workspace Backup',
            data: manifest || {},
          },
          null,
          2
        )
      );

      let includedCount = 0;
      if (includeSmallFiles && manifest && Array.isArray(manifest.mediaItems)) {
        const filesFolder = zip.folder('files');
        let totalIncludedBytes = 0;
        const maxBundleBytes = 50 * 1024 * 1024; // 50 MB zip safeguard for fast archive download
        for (const item of manifest.mediaItems as Array<{ storageKey?: string; name?: string; sizeBytes?: number }>) {
          if (!item.storageKey || !item.sizeBytes || item.sizeBytes > 10 * 1024 * 1024) continue;
          if (totalIncludedBytes + item.sizeBytes > maxBundleBytes) break;
          const fileId = item.storageKey.split('/').pop() || '';
          if (!SAFE_ID_RE.test(fileId)) continue;
          const found = await findUserObjectMeta(uid, fileId);
          if (found && filesFolder) {
            const buf = await fsp.readFile(found.dataPath);
            filesFolder.file(sanitizeFileName(item.name || fileId), buf);
            totalIncludedBytes += buf.length;
            includedCount += 1;
          }
        }
      }

      const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const userBackupDir = safeResolve(BACKUPS_DIR, assertSafeId(uid, 'uid'));
      await fsp.mkdir(userBackupDir, { recursive: true });
      const zipPath = safeResolve(userBackupDir, `${backupId}.zip`);
      await fsp.writeFile(zipPath, zipBuffer);

      res.json({
        backupId,
        label: label || 'Manual Workspace Backup',
        sizeBytes: zipBuffer.length,
        includedFileCount: includedCount,
        downloadPath: `/api/storage/backup/${backupId}/download`,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Backup archive creation failed.' });
    }
  });

  app.get('/api/storage/backup/:backupId/download', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const backupId = assertSafeId(String(req.params.backupId), 'backupId');
      const zipPath = safeResolve(BACKUPS_DIR, assertSafeId(uid, 'uid'), `${backupId}.zip`);
      try {
        await fsp.access(zipPath);
      } catch {
        res.status(404).json({ error: 'Backup archive not found.' });
        return;
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="vexora-backup-${backupId}.zip"`);
      fs.createReadStream(zipPath).pipe(res);
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      res.status(e.statusCode || 500).json({ error: e.message || 'Failed to download backup archive.' });
    }
  });

  // 12. Real AI Studio Endpoints (Gemini SDK Free Tier on server only)
  const SUPPORTED_CHAT_MODELS = FREE_TIER_CHAT_MODELS;
  const CHAT_SHARES_FILE = path.join(STORAGE_ROOT, 'chat_shares.json');

  const LANGUAGE_NAMES: Record<string, string> = {
    ml: 'Malayalam (മലയാളം)',
    manglish: 'Manglish (Malayalam written naturally in English letters, friendly Kerala style)',
    en: 'English',
    hi: 'Hindi (हिन्दी)',
    ar: 'Arabic (العربية)',
    ta: 'Tamil (தமிழ்)',
    te: 'Telugu (తెలుగు)',
    kn: 'Kannada (ಕನ್ನಡ)',
    ur: 'Urdu (اردو)',
    bn: 'Bengali (বাংলা)',
    fr: 'French',
    de: 'German',
    es: 'Spanish',
    zh: 'Chinese',
    ja: 'Japanese',
    ko: 'Korean',
    pt: 'Portuguese',
    ru: 'Russian',
    it: 'Italian',
  };

  const TOOL_MODE_INSTRUCTIONS: Record<string, string> = {
    research: 'Act as a deep research analyst: organize findings with clear headings, key comparisons, markdown tables where helpful, and concrete takeaways.',
    coding: 'Act as a senior software engineer: provide clean, working, well-commented code blocks with language tags, brief explanations, and edge-case notes.',
    writing: 'Act as a world-class writer and copywriter: craft engaging, polished copy matching the user\'s tone and audience.',
    translate: 'Act as a fluent native-level translator: translate naturally preserving slang, warmth, cultural nuance, and intent rather than rigid literal wording.',
    math: 'Act as a clear math tutor: show step-by-step derivations using LaTeX math ($...$ inline and $$...$$ display) and verify the final answer.',
    data: 'Act as a data & spreadsheet analyst: extract metrics, trends, anomalies, formulas, and concise markdown summary tables from any provided data.',
    marketing: 'Act as a sharp digital marketing strategist: craft scroll-stopping hooks, Instagram reel scripts, ad copy, captions, and relevant hashtags.',
    study: 'Act as a supportive study buddy: explain complex concepts simply with intuitive analogies, bullet summaries, and quick memory tips.',
    creative: 'Act as an elite AI creative director: produce detailed, vivid, copy-paste-ready AI image and video prompts (lighting, camera, lens, mood, motion).',
  };

  function buildVexoraSystemPrompt(opts: {
    systemInstruction?: string;
    toolMode?: string;
    preferences?: {
      language?: string;
      style?: string;
      length?: string;
      customInstructions?: string;
      memoryEnabled?: boolean;
    };
    memories?: string[];
  }): string {
    if (typeof opts.systemInstruction === 'string' && opts.systemInstruction.trim()) {
      return opts.systemInstruction.trim().slice(0, 4000);
    }
    const lang = opts.preferences?.language || 'auto';
    const style = opts.preferences?.style || 'friendly';
    const length = opts.preferences?.length || 'balanced';
    const custom = (opts.preferences?.customInstructions || '').trim().slice(0, 1500);
    const toolNote = opts.toolMode && TOOL_MODE_INSTRUCTIONS[opts.toolMode]
      ? `\nActive Tool Mode: ${TOOL_MODE_INSTRUCTIONS[opts.toolMode]}`
      : '';

    const langRule =
      lang === 'auto'
        ? 'LANGUAGE (CRITICAL): Automatically detect the user\'s language in EVERY message and mirror it naturally. If they write in Malayalam script (മലയാളം), reply in natural Malayalam. If they write in Manglish (Malayalam in English letters, e.g. "eda sugam aano?", "oru ai video prompt thaa", "machane"), reply in warm natural Manglish (or natural Malayalam-English mix matching their vibe). If they write in English, Arabic, Hindi, Tamil, Telugu, Kannada, or any other language, reply in that exact language. If they switch languages mid-chat, immediately follow the new language.'
        : `LANGUAGE: Always reply in ${LANGUAGE_NAMES[lang] || lang}, unless the user explicitly asks for a translation or different language.`;

    const styleRule =
      style === 'formal'
        ? 'Tone: Respectful, polished, and formal. Avoid slang and keep emojis minimal.'
        : style === 'professional'
          ? 'Tone: Sharp, clear, structured, and professional yet approachable.'
          : style === 'casual'
            ? 'Tone: Warm, relaxed, friendly, and conversational like a smart friend chatting casually. Use emojis naturally without overdoing them.'
            : style === 'creative'
              ? 'Tone: Imaginative, playful, energetic, and inspiring while remaining accurate and helpful.'
              : 'Tone: Friendly, kind, warm, intelligent, supportive, and natural — like a genuinely helpful human companion (and lightly funny when the moment fits). Match casual energy when the user is casual, avoid robotic or stiff phrasing, and use emojis naturally without overdoing them.';

    const lengthRule =
      length === 'concise'
        ? 'Length: Keep responses concise and punchy unless the user asks for depth.'
        : length === 'detailed'
          ? 'Length: Give thorough, well-structured answers with practical examples.'
          : 'Length: Adapt response length naturally to the question — brief for quick greetings/chats, rich and structured for deep questions.';

    const memBlock =
      opts.preferences?.memoryEnabled !== false && Array.isArray(opts.memories) && opts.memories.length > 0
        ? `\nSaved User Preferences & Context (use subtly when relevant; never recite back awkwardly or expose secrets):\n${opts.memories
            .slice(0, 15)
            .map((m) => `- ${String(m).slice(0, 300)}`)
            .join('\n')}`
        : '';

    const customBlock = custom ? `\nUser Custom Instructions:\n${custom}` : '';

    return [
      'You are VEXORA AI — the friendly, brilliant, multilingual creative partner and conversational assistant inside VEXORA ULTIMATE.',
      langRule,
      styleRule,
      lengthRule,
      'Understanding: Effortlessly handle spelling mistakes, short messages, slang (including Kerala slang like "eda", "machane", "adipoli", "scene", "pwoli"), and mixed-language sentences.',
      'Formatting: Use clean Markdown (headings, bullet lists, tables, fenced code blocks with language tags, and LaTeX math when useful) only when it makes the reply easier to read; keep casual replies natural and breezy.',
      toolNote,
      customBlock,
      memBlock,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  type MultimodalPart =
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'audio'; mime_type: string; data: string }
    | { type: 'video'; mime_type: string; data: string };

  function buildAttachmentParts(attachments: unknown): MultimodalPart[] {
    if (!Array.isArray(attachments)) return [];
    const parts: MultimodalPart[] = [];
    for (const att of attachments.slice(0, 6)) {
      if (!att || typeof att !== 'object') continue;
      const a = att as { name?: string; mimeType?: string; kind?: string; dataBase64?: string; textContent?: string };
      const name = sanitizeFileName(a.name || 'attachment');
      const mime = typeof a.mimeType === 'string' && a.mimeType.trim() ? a.mimeType.trim() : 'application/octet-stream';
      if (typeof a.textContent === 'string' && a.textContent.trim()) {
        parts.push({
          type: 'text',
          text: `[Attached file: ${name}]\n${a.textContent.slice(0, 60000)}`,
        });
      } else if (typeof a.dataBase64 === 'string' && a.dataBase64.length > 0) {
        if (mime.startsWith('image/')) {
          parts.push({ type: 'image', mime_type: mime, data: a.dataBase64 });
        } else if (mime.startsWith('audio/')) {
          parts.push({ type: 'audio', mime_type: mime, data: a.dataBase64 });
        } else if (mime.startsWith('video/')) {
          parts.push({ type: 'video', mime_type: mime, data: a.dataBase64 });
        } else {
          parts.push({ type: 'document', mime_type: mime, data: a.dataBase64 });
        }
      }
    }
    return parts;
  }

  function extractWebSources(steps: unknown): Array<{ title: string; url: string }> {
    const out: Array<{ title: string; url: string }> = [];
    const seen = new Set<string>();
    if (!Array.isArray(steps)) return out;
    for (const step of steps) {
      if (!step || typeof step !== 'object') continue;
      const s = step as { content?: unknown[] };
      if (!Array.isArray(s.content)) continue;
      for (const c of s.content) {
        if (!c || typeof c !== 'object') continue;
        const annotations = (c as { annotations?: unknown[] }).annotations;
        if (!Array.isArray(annotations)) continue;
        for (const ann of annotations) {
          if (!ann || typeof ann !== 'object') continue;
          const a = ann as { type?: string; url?: string; title?: string; source?: string };
          if (a.type === 'url_citation' && typeof a.url === 'string' && /^https?:\/\//i.test(a.url)) {
            if (!seen.has(a.url)) {
              seen.add(a.url);
              out.push({ title: a.title || a.source || a.url, url: a.url });
            }
          }
        }
      }
    }
    return out.slice(0, 8);
  }

  app.get('/api/ai/status', requireAuth, (_req, res) => {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
    const openAiConfigured = Boolean(process.env.OPENAI_API_KEY);
    res.json({
      configured: geminiConfigured,
      freeTierOnly: FREE_TIER_ONLY,
      models: {
        chat: [...SUPPORTED_CHAT_MODELS],
        image: FREE_TIER_ONLY ? [] : ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3'],
        video: FREE_TIER_ONLY ? [] : ['gemini-omni-1.2-flash'],
        analyze: DEFAULT_FREE_TIER_MODEL,
      },
      providers: [
        {
          id: 'gemini',
          name: 'Google Gemini (Free Tier)',
          connected: geminiConfigured,
          note: geminiConfigured
            ? FREE_TIER_ONLY
              ? 'Free Tier Only mode active — paid models are blocked to avoid billing.'
              : 'Live server connection active.'
            : 'Set GEMINI_API_KEY in Settings > Secrets to connect.',
          models: SUPPORTED_CHAT_MODELS.map((id) => {
            const cooldownSeconds = getModelCooldownSec(id);
            return {
              id,
              label: FREE_TIER_MODEL_INFO[id].label,
              description: FREE_TIER_MODEL_INFO[id].description,
              quotaNote: FREE_TIER_MODEL_INFO[id].quotaNote,
              freeTier: true,
              available: cooldownSeconds === 0,
              cooldownSeconds,
            };
          }),
        },
        {
          id: 'openai',
          name: 'OpenAI GPT',
          connected: !FREE_TIER_ONLY && openAiConfigured,
          note: FREE_TIER_ONLY
            ? 'Disabled in Gemini Free Tier Only mode.'
            : openAiConfigured
              ? 'API key detected on server.'
              : 'Not configured (server secret OPENAI_API_KEY is not set).',
          models: [],
        },
      ],
      features: {
        streaming: true,
        webSearch: geminiConfigured,
        attachments: true,
        voiceBrowser: true,
      },
    });
  });

  // Real SSE Streaming Chat Endpoint (supports history, multilingual personality, web search, attachments, stop generation)
  app.post('/api/ai/chat/stream', requireAuth, async (req, res) => {
    const {
      prompt,
      model,
      systemInstruction,
      history,
      attachments,
      webSearch,
      toolMode,
      mode,
      preferences,
      memories,
    } = req.body as {
      prompt?: string;
      model?: string;
      systemInstruction?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      attachments?: unknown[];
      webSearch?: boolean;
      toolMode?: string;
      mode?: string;
      preferences?: {
        language?: string;
        style?: string;
        length?: string;
        customInstructions?: string;
        memoryEnabled?: boolean;
      };
      memories?: string[];
    };

    const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
    if ((!prompt || typeof prompt !== 'string' || !prompt.trim()) && !hasAttachments) {
      res.status(400).json({ error: 'Please enter a message or attach a file.' });
      return;
    }

    const requestedRaw = String(model || '').trim();
    if (requestedRaw && PAID_ONLY_MODELS.has(requestedRaw)) {
      res.status(403).json({
        code: 'PAID_MODEL_BLOCKED',
        error:
          'ഈ മോഡൽ Paid Billing ആവശ്യമുള്ളതാണ്. VEXORA ഇപ്പോൾ Free Tier Only മോഡിലാണ് — ദയവായി Gemini 3.5 Flash Lite അല്ലെങ്കിൽ Gemini Helium തിരഞ്ഞെടുക്കൂ.',
      });
      return;
    }

    const chosenModel: FreeTierModelId = (SUPPORTED_CHAT_MODELS as readonly string[]).includes(requestedRaw)
      ? (requestedRaw as FreeTierModelId)
      : DEFAULT_FREE_TIER_MODEL;

    // Set SSE headers before starting stream
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const writeEvent = (event: string, data: unknown) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const ai = getGeminiClient();
      const inputBlocks: Array<{ type: 'user_input' | 'model_output'; content: MultimodalPart[] }> = [];
      // Keep context compact (last 10 turns) to conserve Free Tier token quota
      if (Array.isArray(history)) {
        for (const msg of history.slice(-10)) {
          if (!msg || typeof msg.text !== 'string' || !msg.text.trim()) continue;
          inputBlocks.push({
            type: msg.role === 'assistant' ? 'model_output' : 'user_input',
            content: [{ type: 'text', text: msg.text.slice(0, 4000) }],
          });
        }
      }

      const attachmentParts = buildAttachmentParts(attachments);
      const userContent: MultimodalPart[] = [
        ...attachmentParts,
        {
          type: 'text',
          text: (prompt || 'Please analyze the attached file(s) clearly and helpfully.').trim().slice(0, 12000),
        },
      ];
      inputBlocks.push({
        type: 'user_input',
        content: userContent,
      });

      const sysPrompt = buildVexoraSystemPrompt({
        systemInstruction,
        toolMode: toolMode || mode,
        preferences,
        memories,
      });

      writeEvent('meta', { model: chosenModel });

      let fullText = '';
      let sources: Array<{ title: string; url: string }> = [];
      let fallbackFrom: string | undefined;

      const { usedModel } = await runWithFreeTierRetry(
        chosenModel,
        async (activeModel) => {
          const stream = await ai.interactions.create({
            model: activeModel,
            input:
              inputBlocks.length > 1 || attachmentParts.length > 0
                ? inputBlocks
                : userContent[0].type === 'text'
                  ? userContent[0].text
                  : inputBlocks,
            system_instruction: sysPrompt,
            ...(webSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
            stream: true,
            store: false,
          });

          let attemptText = '';
          let attemptSources: Array<{ title: string; url: string }> = [];
          for await (const event of stream) {
            if (clientClosed) break;
            if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
              if (!attemptText && activeModel !== chosenModel) {
                writeEvent('meta', { model: activeModel, fallbackFrom: chosenModel });
              }
              attemptText += event.delta.text;
              fullText += event.delta.text;
              writeEvent('delta', { text: event.delta.text });
            } else if (event.event_type === 'interaction.completed') {
              const maybeSteps = (event as { interaction?: { steps?: unknown } }).interaction?.steps;
              const found = extractWebSources(maybeSteps);
              if (found.length) attemptSources = found;
            }
          }
          sources = attemptSources;
          return attemptText;
        },
        {
          isCancelled: () => clientClosed,
          maxRetriesPerModel: 2,
          onFallback: (from, to) => {
            fallbackFrom = from;
            writeEvent('meta', { model: to, fallbackFrom: from });
          },
        }
      );

      if (!clientClosed) {
        if (!fullText.trim()) {
          writeEvent('error', {
            error: 'സൗജന്യ AI മോഡലിൽ നിന്നും മറുപടി ലഭിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കൂ.',
            code: 'EMPTY_RESPONSE',
          });
        } else {
          writeEvent('done', {
            model: usedModel,
            ...(fallbackFrom ? { fallbackFrom } : {}),
            sources,
          });
        }
      }
    } catch (err) {
      if (!clientClosed) {
        const formatted = formatGeminiError(err);
        writeEvent('error', { error: formatted.message, code: formatted.code });
      }
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/ai/chat', requireAuth, async (req, res) => {
    try {
      const { prompt, model, systemInstruction, history, attachments, webSearch, toolMode, mode, preferences, memories } =
        req.body as {
          prompt?: string;
          model?: string;
          systemInstruction?: string;
          history?: Array<{ role: 'user' | 'assistant'; text: string }>;
          attachments?: unknown[];
          webSearch?: boolean;
          toolMode?: string;
          mode?: string;
          preferences?: {
            language?: string;
            style?: string;
            length?: string;
            customInstructions?: string;
            memoryEnabled?: boolean;
          };
          memories?: string[];
        };
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt text is required.' });
        return;
      }
      const requestedRaw = String(model || '').trim();
      if (requestedRaw && PAID_ONLY_MODELS.has(requestedRaw)) {
        res.status(403).json({
          code: 'PAID_MODEL_BLOCKED',
          error:
            'ഈ മോഡൽ Paid Billing ആവശ്യമുള്ളതാണ്. VEXORA ഇപ്പോൾ Free Tier Only മോഡിലാണ് — ദയവായി Gemini 3.5 Flash Lite തിരഞ്ഞെടുക്കൂ.',
        });
        return;
      }
      const chosenModel: FreeTierModelId = (SUPPORTED_CHAT_MODELS as readonly string[]).includes(requestedRaw)
        ? (requestedRaw as FreeTierModelId)
        : DEFAULT_FREE_TIER_MODEL;
      const ai = getGeminiClient();

      const inputBlocks: Array<{ type: 'user_input' | 'model_output'; content: MultimodalPart[] }> = [];
      if (Array.isArray(history)) {
        for (const msg of history.slice(-10)) {
          if (!msg || typeof msg.text !== 'string' || !msg.text.trim()) continue;
          inputBlocks.push({
            type: msg.role === 'assistant' ? 'model_output' : 'user_input',
            content: [{ type: 'text', text: msg.text.slice(0, 4000) }],
          });
        }
      }
      const attachmentParts = buildAttachmentParts(attachments);
      inputBlocks.push({
        type: 'user_input',
        content: [...attachmentParts, { type: 'text', text: prompt.trim().slice(0, 12000) }],
      });

      const { result: interaction, usedModel, fallbackFrom } = await runWithFreeTierRetry(
        chosenModel,
        (activeModel) =>
          ai.interactions.create({
            model: activeModel,
            input:
              inputBlocks.length > 1 || attachmentParts.length > 0
                ? inputBlocks
                : prompt.trim().slice(0, 12000),
            system_instruction: buildVexoraSystemPrompt({
              systemInstruction,
              toolMode: toolMode || mode,
              preferences,
              memories,
            }),
            ...(webSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
            store: false,
          }),
        { maxRetriesPerModel: 2 }
      );

      const text = (interaction.output_text || '').trim();
      if (!text) {
        res.status(502).json({
          error: 'സൗജന്യ AI മോഡലിൽ നിന്നും മറുപടി ലഭിച്ചില്ല. ദയവായി വീണ്ടും ശ്രമിക്കൂ.',
        });
        return;
      }

      res.json({
        model: usedModel,
        ...(fallbackFrom ? { fallbackFrom } : {}),
        text,
        sources: extractWebSources(interaction.steps),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // Read-only conversation share links
  app.post('/api/ai/share-thread', requireAuth, async (req, res) => {
    try {
      const { title, messages } = req.body as {
        title?: string;
        messages?: Array<{ role: 'user' | 'assistant'; text: string; timestamp?: string; model?: string }>;
      };
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Nothing to share yet.' });
        return;
      }
      const shareToken = `vxc_${crypto.randomBytes(12).toString('hex')}`;
      let store: Record<string, unknown> = {};
      try {
        store = JSON.parse(await fsp.readFile(CHAT_SHARES_FILE, 'utf-8')) as Record<string, unknown>;
      } catch {
        store = {};
      }
      store[shareToken] = {
        token: shareToken,
        title: String(title || 'Shared VEXORA AI Conversation').slice(0, 160),
        createdAt: new Date().toISOString(),
        messages: messages.slice(0, 100).map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: String(m.text || '').slice(0, 20000),
          timestamp: m.timestamp || new Date().toISOString(),
          model: typeof m.model === 'string' ? m.model.slice(0, 64) : undefined,
        })),
      };
      const tmp = `${CHAT_SHARES_FILE}.${crypto.randomUUID()}.tmp`;
      await fsp.writeFile(tmp, JSON.stringify(store, null, 2), 'utf-8');
      await fsp.rename(tmp, CHAT_SHARES_FILE);
      res.json({ token: shareToken });
    } catch {
      res.status(500).json({ error: 'Failed to create conversation share link.' });
    }
  });

  app.get('/api/public/chat-share/:token', async (req, res) => {
    try {
      const token = assertSafeId(String(req.params.token), 'token');
      const raw = await fsp.readFile(CHAT_SHARES_FILE, 'utf-8');
      const store = JSON.parse(raw) as Record<string, unknown>;
      const entry = store[token];
      if (!entry) {
        res.status(404).json({ error: 'Shared conversation not found.' });
        return;
      }
      res.json(entry);
    } catch {
      res.status(404).json({ error: 'Shared conversation not found.' });
    }
  });

  app.post('/api/ai/analyze', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const { fileId, question } = req.body as { fileId?: string; question?: string };
      if (!fileId) {
        res.status(400).json({ error: 'fileId is required.' });
        return;
      }
      const found = await findUserObjectMeta(uid, assertSafeId(fileId, 'fileId'));
      if (!found) {
        res.status(404).json({ error: 'File not found in your vault.' });
        return;
      }
      const stat = await fsp.stat(found.dataPath);
      if (stat.size > 12 * 1024 * 1024) {
        res.status(413).json({ error: 'File exceeds 12 MB inline analysis limit. Please select a smaller document or image.' });
        return;
      }
      const buf = await fsp.readFile(found.dataPath);
      const mimeType = String(found.meta.mimeType || 'application/octet-stream');
      const ai = getGeminiClient();

      type AnalyzeContentBlock =
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'text'; text: string };
      let contentBlock: AnalyzeContentBlock;
      if (mimeType.startsWith('image/')) {
        contentBlock = { type: 'image', mime_type: mimeType, data: buf.toString('base64') };
      } else if (mimeType === 'application/pdf' || mimeType.includes('officedocument')) {
        contentBlock = { type: 'document', mime_type: mimeType, data: buf.toString('base64') };
      } else if (mimeType.startsWith('text/') || mimeType === 'application/json') {
        contentBlock = { type: 'text', text: buf.toString('utf-8').slice(0, 60000) };
      } else {
        res.status(400).json({ error: `Inline analysis supports images, PDF, Office docs, and text files (received ${mimeType}).` });
        return;
      }

      const { result: interaction, usedModel } = await runWithFreeTierRetry(
        DEFAULT_FREE_TIER_MODEL,
        (activeModel) =>
          ai.interactions.create({
            model: activeModel,
            input: [
              contentBlock,
              {
                type: 'text',
                text: question?.trim() || 'Summarize the key points, visual/structural details, and actionable takeaways of this file.',
              },
            ],
            store: false,
          }),
        { maxRetriesPerModel: 2 }
      );

      res.json({
        model: usedModel,
        text: interaction.output_text ?? 'No analysis returned.',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.post('/api/ai/image', requireAuth, async (req, res) => {
    try {
      if (FREE_TIER_ONLY) {
        res.status(403).json({
          code: 'PAID_MODEL_BLOCKED',
          error:
            'AI Image Generation മോഡലുകൾക്ക് Paid Billing ആവശ്യമാണ്. VEXORA ഇപ്പോൾ Free Tier Only മോഡിലാണ് — പണം ചെലവാകാതിരിക്കാൻ ഈ ഫീച്ചർ താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു. AI Chat, Prompt Assistant, File Analysis എന്നിവ സൗജന്യമായി ഉപയോഗിക്കാം!',
        });
        return;
      }
      const { prompt, aspectRatio, model, imageSize } = req.body as {
        prompt?: string;
        aspectRatio?: string;
        model?: string;
        imageSize?: string;
      };
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }
      const chosenModel = model === 'gemini-nano-banana-3' ? 'gemini-nano-banana-3' : 'gemini-3.1-flash-lite-image';
      const ai = getGeminiClient();
      const responseFormat: Record<string, string> = {
        type: 'image',
        aspect_ratio: aspectRatio || '1:1',
      };
      if (chosenModel === 'gemini-nano-banana-3' && ['1K', '2K', '4K'].includes(String(imageSize))) {
        responseFormat.image_size = String(imageSize);
      }

      const interaction = await ai.interactions.create({
        model: chosenModel,
        input: prompt.trim().slice(0, 4000),
        response_format: responseFormat as { type: 'image'; aspect_ratio?: string },
        store: false,
      });

      const img = interaction.output_image;
      if (!img?.data) {
        res.status(502).json({ error: 'No image output was returned by the model.' });
        return;
      }
      res.json({
        model: chosenModel,
        mimeType: img.mime_type || 'image/png',
        dataBase64: img.data,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.post('/api/ai/video', requireAuth, async (req, res) => {
    try {
      if (FREE_TIER_ONLY) {
        res.status(403).json({
          code: 'PAID_MODEL_BLOCKED',
          error:
            'AI Video Generation മോഡലിന് Paid Billing ആവശ്യമാണ്. VEXORA ഇപ്പോൾ Free Tier Only മോഡിലാണ് — പണം ചെലവാകാതിരിക്കാൻ ഈ ഫീച്ചർ താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു. AI Chat, Prompt Assistant, File Analysis എന്നിവ സൗജന്യമായി ഉപയോഗിക്കാം!',
        });
        return;
      }
      const { prompt, aspectRatio, duration } = req.body as {
        prompt?: string;
        aspectRatio?: '16:9' | '9:16';
        duration?: string;
      };
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }
      const mediaBetaAi = getGeminiMediaBetaClient();
      const interaction = await mediaBetaAi.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: prompt.trim().slice(0, 4000),
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio === '9:16' ? '9:16' : '16:9',
            duration: duration || '6s',
            resolution: '720p',
          },
        },
        { timeout: 300_000 }
      );

      const videoPart = interaction.output_video;
      let videoBase64 = '';
      if (videoPart?.data) {
        videoBase64 = videoPart.data;
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (parsedUri.protocol !== 'https:' || parsedUri.hostname !== 'generativelanguage.googleapis.com') {
          res.status(502).json({ error: 'Unexpected video output host.' });
          return;
        }
        const upstream = await fetch(parsedUri, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
        });
        if (!upstream.ok) {
          res.status(502).json({ error: `Video download failed: HTTP ${upstream.status}` });
          return;
        }
        videoBase64 = Buffer.from(await upstream.arrayBuffer()).toString('base64');
      } else {
        res.status(502).json({ error: 'No video output returned by the model.' });
        return;
      }

      res.json({
        model: 'gemini-omni-1.2-flash',
        mimeType: videoPart?.mime_type || 'video/mp4',
        dataBase64: videoBase64,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // Guarantee all unmatched /api/* routes return JSON instead of SPA HTML
  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.path}` });
  });

  // Guarantee Express body-parser and API middleware errors return JSON instead of HTML
  app.use((err: { status?: number; statusCode?: number; type?: string; message?: string }, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    const status = err.status || err.statusCode || 500;
    const message =
      err.type === 'entity.parse.failed'
        ? 'Invalid JSON request body.'
        : err.type === 'entity.too.large'
          ? 'Request payload is too large.'
          : err.message || 'Internal server error.';
    res.status(status).json({ error: message });
  });

  // Mount Vite middleware in dev or serve built SPA in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VEXORA ULTIMATE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VEXORA ULTIMATE server:', err);
  process.exit(1);
});
