export type MediaCategory = 'image' | 'video' | 'document' | 'audio' | 'archive' | 'other';
export type MediaSource = 'upload' | 'ai_image' | 'ai_video' | 'tool_export';
export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended';

export type NavRoute =
  | 'dashboard'
  | 'images'
  | 'videos'
  | 'files'
  | 'prompts'
  | 'ai-studio'
  | 'tools'
  | 'favorites'
  | 'collections'
  | 'folders'
  | 'recent'
  | 'shared'
  | 'trash'
  | 'storage'
  | 'uploads'
  | 'backups'
  | 'notifications'
  | 'activity'
  | 'settings'
  | 'about'
  | 'contact'
  | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  status: UserStatus;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  bio?: string;
  themePreference?: 'dark' | 'light';
  notifyUploads?: boolean;
  notifyStorage?: boolean;
  notifyAi?: boolean;
  defaultSharePermission?: 'view' | 'download';
  trashRetentionDays?: number;
  aiLanguage?: string;
  aiStyle?: 'friendly' | 'casual' | 'formal' | 'professional' | 'creative';
  aiLength?: 'concise' | 'balanced' | 'detailed';
  aiCustomInstructions?: string;
  aiMemoryEnabled?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaItem {
  id: string;
  ownerId: string;
  name: string;
  originalName?: string;
  category: MediaCategory;
  mimeType: string;
  extension?: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider?: 'firebase_storage' | 'local_volume';
  downloadUrl?: string;
  hasThumbnail?: boolean;
  sha256?: string;
  folderId?: string;
  description?: string;
  tags?: string[];
  width?: number;
  height?: number;
  durationSec?: number;
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt?: unknown;
  lastOpenedAt?: unknown;
  watchProgressSec?: number;
  source: MediaSource;
  aiPrompt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Folder {
  id: string;
  ownerId: string;
  name: string;
  parentId: string;
  color: string;
  icon: string;
  description?: string;
  isFavorite: boolean;
  isTrashed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Collection {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  coverItemId?: string;
  visibility: 'private' | 'shared';
  itemIds: string[];
  promptIds: string[];
  isTrashed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Prompt {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  isFavorite: boolean;
  usageCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShareLink {
  id: string;
  ownerId: string;
  targetId: string;
  targetType: 'file' | 'folder' | 'collection';
  targetName: string;
  token: string;
  permission: 'view' | 'download';
  hasPassword: boolean;
  expiresAt?: string;
  revoked: boolean;
  downloadCount: number;
  createdAt?: unknown;
}

export interface BackupRecord {
  id: string;
  ownerId: string;
  backupId: string;
  label: string;
  status: 'completed' | 'failed';
  itemCount: number;
  sizeBytes: number;
  downloadPath?: string;
  errorMessage?: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  type: 'upload' | 'storage' | 'ai' | 'share' | 'backup' | 'security' | 'system';
  severity: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  createdAt?: unknown;
}

export interface ActivityLog {
  id: string;
  ownerId: string;
  action: string;
  targetName: string;
  targetType: string;
  details?: string;
  createdAt?: unknown;
}

export interface AiGeneration {
  id: string;
  ownerId: string;
  kind: 'chat' | 'image' | 'video' | 'prompt' | 'analyze';
  model: string;
  prompt: string;
  outputSummary?: string;
  savedMediaId?: string;
  status: 'completed' | 'failed';
  createdAt?: unknown;
}

export type UploadTaskStatus = 'waiting' | 'uploading' | 'paused' | 'completed' | 'failed';

export interface UploadTask {
  id: string;
  file: File;
  fileName: string;
  mimeType: string;
  extension: string;
  category: MediaCategory;
  totalBytes: number;
  uploadedBytes: number;
  progress: number;
  speedBps: number;
  etaSec: number;
  status: UploadTaskStatus;
  error?: string;
  folderId: string;
  uploadId?: string;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number[];
  resultMediaId?: string;
  sha256?: string;
  source?: MediaSource;
  aiPrompt?: string;
}

export interface StorageCapabilities {
  provider: string;
  storageMode?: 'firebase_storage' | 'local_volume_ephemeral';
  firebaseStorageReady?: boolean;
  quotaEnforced?: boolean;
  firebaseStorageBucket?: string;
  missingRequiredEnvVars?: string[];
  persistenceNotice?: string;
  optionalOverrides?: {
    storageDirConfigured: boolean;
    quotaConfigured: boolean;
    maxChunkConfigured: boolean;
    accessPasscodeEnvConfigured: boolean;
  };
  diskTotalBytes: number;
  diskFreeBytes: number;
  defaultQuotaBytes: number;
  maxChunkBytes: number;
  supportsResumable: boolean;
  supportsRangeStreaming: boolean;
  allowedCategories: Record<MediaCategory, string[]>;
}

export interface AiProviderInfo {
  id: string;
  name: string;
  connected: boolean;
  note: string;
  models: Array<{
    id: string;
    label: string;
    description: string;
    quotaNote?: string;
    freeTier?: boolean;
    available?: boolean;
    cooldownSeconds?: number;
  }>;
}

export interface AiStatus {
  configured: boolean;
  freeTierOnly?: boolean;
  models: {
    chat: string[];
    image: string[];
    video: string[];
    analyze: string;
  };
  providers?: AiProviderInfo[];
  features?: {
    streaming: boolean;
    webSearch: boolean;
    attachments: boolean;
    voiceBrowser: boolean;
  };
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'document' | 'audio' | 'video' | 'text';
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ChatSource {
  title: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
  toolMode?: string;
  attachments?: Array<Pick<ChatAttachment, 'id' | 'name' | 'mimeType' | 'sizeBytes' | 'kind'>>;
  sources?: ChatSource[];
  feedback?: 'like' | 'dislike';
  stopped?: boolean;
}

export interface ChatThread {
  id: string;
  ownerId: string;
  title: string;
  project?: string;
  isPinned: boolean;
  isArchived: boolean;
  model: string;
  messages: ChatMessage[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiMemoryItem {
  id: string;
  ownerId: string;
  content: string;
  category?: string;
  createdAt?: unknown;
}

export const AI_LANGUAGES = [
  { id: 'auto', label: 'Auto Detect (Recommended)', speechCode: 'en-US' },
  { id: 'ml', label: 'Malayalam (മലയാളം)', speechCode: 'ml-IN' },
  { id: 'manglish', label: 'Manglish (Malayalam in English)', speechCode: 'ml-IN' },
  { id: 'en', label: 'English', speechCode: 'en-US' },
  { id: 'hi', label: 'Hindi (हिन्दी)', speechCode: 'hi-IN' },
  { id: 'ar', label: 'Arabic (العربية)', speechCode: 'ar-SA' },
  { id: 'ta', label: 'Tamil (தமிழ்)', speechCode: 'ta-IN' },
  { id: 'te', label: 'Telugu (తెలుగు)', speechCode: 'te-IN' },
  { id: 'kn', label: 'Kannada (ಕನ್ನಡ)', speechCode: 'kn-IN' },
  { id: 'ur', label: 'Urdu (اردو)', speechCode: 'ur-PK' },
  { id: 'bn', label: 'Bengali (বাংলা)', speechCode: 'bn-IN' },
  { id: 'fr', label: 'French (Français)', speechCode: 'fr-FR' },
  { id: 'de', label: 'German (Deutsch)', speechCode: 'de-DE' },
  { id: 'es', label: 'Spanish (Español)', speechCode: 'es-ES' },
  { id: 'zh', label: 'Chinese (中文)', speechCode: 'zh-CN' },
  { id: 'ja', label: 'Japanese (日本語)', speechCode: 'ja-JP' },
  { id: 'ko', label: 'Korean (한국어)', speechCode: 'ko-KR' },
  { id: 'pt', label: 'Portuguese (Português)', speechCode: 'pt-BR' },
  { id: 'ru', label: 'Russian (Русский)', speechCode: 'ru-RU' },
  { id: 'it', label: 'Italian (Italiano)', speechCode: 'it-IT' },
] as const;

export const AI_STYLES = [
  { id: 'friendly', label: 'Friendly & Natural' },
  { id: 'casual', label: 'Casual & Warm' },
  { id: 'formal', label: 'Formal' },
  { id: 'professional', label: 'Professional' },
  { id: 'creative', label: 'Creative & Playful' },
] as const;

export const AI_TOOL_MODES = [
  { id: 'chat', label: 'General Chat', hint: 'Natural friendly multilingual companion' },
  { id: 'research', label: 'Deep Research', hint: 'Structured in-depth analysis & synthesis' },
  { id: 'coding', label: 'Coding Assistant', hint: 'Clean code, debugging & architecture' },
  { id: 'writing', label: 'Writing Assistant', hint: 'Emails, captions, scripts & copywriting' },
  { id: 'translate', label: 'Translator', hint: 'Natural translation preserving tone & slang' },
  { id: 'math', label: 'Math Assistant', hint: 'Step-by-step math with equations' },
  { id: 'data', label: 'Data & Sheets', hint: 'CSV, Excel & chart insights' },
  { id: 'marketing', label: 'Marketing Pro', hint: 'Reels, ads, hooks & hashtags' },
  { id: 'study', label: 'Study Buddy', hint: 'Simple explanations, quizzes & notes' },
  { id: 'creative', label: 'Prompt & Ideas', hint: 'AI image/video prompts & concepts' },
] as const;

export const VEXORA_BRAND = {
  name: 'VEXORA',
  fullName: 'VEXORA ULTIMATE',
  tagline: 'THINK. CREATE. GENERATE. STORE.',
  whatsapp: '+91 9747119990',
  whatsappUrl: 'https://wa.me/919747119990',
  instagram: '@_i.vexora',
  instagramUrl: 'https://www.instagram.com/_i.vexora/',
  email: 'mhdshifin615@gmail.com',
  emailUrl: 'mailto:mhdshifin615@gmail.com',
  adminEmail: 'gigglegen4@gmail.com',
} as const;

export const PROMPT_CATEGORIES = [
  'AI Image Prompts',
  'AI Video Prompts',
  'Cinematic Prompts',
  'Animation Prompts',
  'Marketing Prompts',
  'Character Prompts',
  'Photography Prompts',
  'Educational Prompts',
  'Custom Prompts',
] as const;

export function detectMediaCategory(fileName: string, mimeType: string): MediaCategory {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'tiff', 'tif', 'avif', 'heic'].includes(ext)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm', 'avi', 'mkv', 'm4v', 'flv', 'wmv'].includes(ext)
  ) {
    return 'video';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg', 'wma'].includes(ext)
  ) {
    return 'audio';
  }
  if (
    ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'rtf', 'json'].includes(ext) ||
    mime === 'application/pdf' ||
    mime.startsWith('text/') ||
    mime.includes('wordprocessingml') ||
    mime.includes('spreadsheetml') ||
    mime.includes('presentationml')
  ) {
    return 'document';
  }
  if (
    ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext) ||
    mime.includes('zip') ||
    mime.includes('compressed')
  ) {
    return 'archive';
  }
  return 'other';
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return 'Just now';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
