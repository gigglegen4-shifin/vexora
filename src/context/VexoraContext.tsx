import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ActivityLog,
  AiGeneration,
  AiMemoryItem,
  AiStatus,
  BackupRecord,
  ChatThread,
  Collection,
  Folder,
  MediaItem,
  MediaSource,
  NavRoute,
  NotificationItem,
  Prompt,
  ShareLink,
  StorageCapabilities,
  UploadTask,
  UserProfile,
  VEXORA_BRAND,
  detectMediaCategory,
} from '../types/vexora';
import {
  UploadTask as FirebaseUploadTask,
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  OperationType,
  auth,
  db,
  getAuthToken,
  googleProvider,
  handleFirestoreError,
  setVaultSessionToken,
  storage,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  buildFirebaseStoragePath,
  buildFirebaseThumbPath,
  checkFirebaseStorageAvailable,
  deleteFirebaseStoredObject,
  isFirebaseStorageKey,
  toFirebaseStorageKey,
} from '../lib/cloudStorage';
import { extractMediaPreview } from '../lib/thumbnails';
import { safeFetchJson } from '../lib/safeFetchJson';

const OWNER_VAULT_UID = 'owner-vault';

const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024; // 5 MiB chunks for resilient resumable uploads
const DEFAULT_QUOTA = 0; // 0 = no arbitrary app-level quota (bounded by real server volume capacity)

export interface ToastMessage {
  id: string;
  title: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

interface VexoraContextValue {
  user: User | null;
  profile: UserProfile | null;
  idToken: string | null;
  authMode: 'firebase' | 'passcode' | null;
  isAuthenticated: boolean;
  authReady: boolean;
  isAdmin: boolean;
  route: NavRoute;
  setRoute: (route: NavRoute) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  activeFolderId: string;
  setActiveFolderId: (id: string) => void;

  // Data collections
  mediaItems: MediaItem[];
  folders: Folder[];
  collections: Collection[];
  prompts: Prompt[];
  shareLinks: ShareLink[];
  backups: BackupRecord[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
  aiGenerations: AiGeneration[];
  chatThreads: ChatThread[];
  aiMemories: AiMemoryItem[];
  allUsersAdmin: UserProfile[];
  capabilities: StorageCapabilities | null;
  aiStatus: AiStatus | null;

  // Upload queue
  uploads: UploadTask[];
  enqueueUploads: (files: FileList | File[], folderId?: string, source?: MediaSource, aiPrompt?: string) => void;
  pauseUpload: (taskId: string) => void;
  resumeUpload: (taskId: string) => void;
  retryUpload: (taskId: string) => void;
  cancelUpload: (taskId: string) => void;
  clearCompletedUploads: () => void;

  // Auth actions
  signInWithGoogle: () => Promise<void>;
  signInWithPasscode: (passcode: string) => Promise<void>;
  setupOwnerPasscode: (passcode: string) => Promise<void>;
  signOut: () => Promise<void>;

  // CRUD helpers
  logActivity: (action: string, targetName: string, targetType: string, details?: string) => Promise<void>;
  addNotification: (title: string, message: string, type: NotificationItem['type'], severity?: NotificationItem['severity']) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  updateMediaItem: (id: string, patch: Partial<MediaItem>) => Promise<void>;
  trashMediaItem: (item: MediaItem) => Promise<void>;
  restoreMediaItem: (item: MediaItem) => Promise<void>;
  permanentlyDeleteMediaItem: (item: MediaItem) => Promise<void>;
  createFolder: (name: string, parentId: string, color?: string, icon?: string, description?: string) => Promise<string>;
  updateFolder: (id: string, patch: Partial<Folder>) => Promise<void>;
  deleteFolderPermanently: (id: string) => Promise<void>;
  createCollection: (name: string, description: string, visibility: 'private' | 'shared') => Promise<void>;
  updateCollection: (id: string, patch: Partial<Collection>) => Promise<void>;
  deleteCollectionPermanently: (id: string) => Promise<void>;
  createPrompt: (data: Omit<Prompt, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'usageCount'>) => Promise<void>;
  updatePrompt: (id: string, patch: Partial<Prompt>) => Promise<void>;
  deletePrompt: (id: string) => Promise<void>;
  recordShareLink: (data: Omit<ShareLink, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  revokeShareLinkRecord: (id: string) => Promise<void>;
  recordBackup: (data: Omit<BackupRecord, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  submitContactMessage: (data: { name: string; email: string; service: string; message: string }) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateProfileSettings: (patch: Partial<UserProfile>) => Promise<void>;
  adminUpdateUser: (uid: string, patch: Partial<UserProfile>) => Promise<void>;
  recordAiGeneration: (data: Omit<AiGeneration, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  saveChatThread: (thread: Omit<ChatThread, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<ChatThread | null>;
  updateChatThread: (id: string, patch: Partial<ChatThread>) => Promise<void>;
  deleteChatThread: (id: string) => Promise<void>;
  addAiMemory: (content: string, category?: string) => Promise<AiMemoryItem | null>;
  deleteAiMemory: (id: string) => Promise<void>;
  clearAiMemories: () => Promise<void>;
  getFileUrl: (storageKey: string, download?: boolean) => string;
  refreshCapabilities: () => Promise<void>;
  refreshAdminUsers: () => Promise<void>;
  toast: (title: string, type?: ToastMessage['type']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const VexoraContext = createContext<VexoraContextValue | null>(null);

export function VexoraProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'firebase' | 'passcode' | null>(null);
  const authModeRef = useRef<'firebase' | 'passcode' | null>(null);
  authModeRef.current = authMode;
  const [authReady, setAuthReady] = useState(false);
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [activeFolderId, setActiveFolderId] = useState('');

  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [shareLinks, setShareLinks] = useState<ShareLink[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [aiGenerations, setAiGenerations] = useState<AiGeneration[]>([]);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [aiMemories, setAiMemories] = useState<AiMemoryItem[]>([]);
  const [allUsersAdmin, setAllUsersAdmin] = useState<UserProfile[]>([]);
  const [capabilities, setCapabilities] = useState<StorageCapabilities | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const [uploads, setUploads] = useState<UploadTask[]>([]);
  const uploadControlRef = useRef<
    Map<
      string,
      { paused: boolean; cancelled: boolean; abort?: AbortController; fbTask?: FirebaseUploadTask }
    >
  >(new Map());
  const activeUploadWorkersRef = useRef(0);
  const uploadsRef = useRef<UploadTask[]>([]);
  uploadsRef.current = uploads;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toast = useCallback((title: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const isAuthenticated = Boolean(user) || authMode === 'passcode';
  const effectiveUid = user?.uid || (authMode === 'passcode' ? OWNER_VAULT_UID : '');

  const isAdmin = useMemo(() => {
    if (authMode === 'passcode') return true;
    if (!user) return false;
    return (
      profile?.role === 'admin' ||
      (user.email === VEXORA_BRAND.adminEmail && user.emailVerified)
    );
  }, [authMode, user, profile]);

  // Apply theme preference
  useEffect(() => {
    const pref = profile?.themePreference || 'dark';
    if (pref === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }, [profile?.themePreference]);

  const loadOwnerVaultState = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride || (await getAuthToken());
    const res = await fetch('/api/vault/state', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Unable to load owner vault workspace.');
    const data = (await res.json()) as {
      profile: UserProfile;
      mediaItems: MediaItem[];
      folders: Folder[];
      collections: Collection[];
      prompts: Prompt[];
      shareLinks: ShareLink[];
      backups: BackupRecord[];
      notifications: NotificationItem[];
      activityLogs: ActivityLog[];
      aiGenerations: AiGeneration[];
      chatThreads?: ChatThread[];
      aiMemories?: AiMemoryItem[];
    };
    setProfile(data.profile);
    setMediaItems(data.mediaItems || []);
    setFolders(data.folders || []);
    setCollections(data.collections || []);
    setPrompts(data.prompts || []);
    setShareLinks(data.shareLinks || []);
    setBackups(data.backups || []);
    setNotifications(data.notifications || []);
    setActivityLogs(data.activityLogs || []);
    setAiGenerations(data.aiGenerations || []);
    setChatThreads(data.chatThreads || []);
    setAiMemories(data.aiMemories || []);
    setAllUsersAdmin([data.profile]);
  }, []);

  // Startup connection check, persistent single-password session restore, & auth listener
  useEffect(() => {
    void testFirestoreConnection();
    let cancelled = false;

    const restoreSession = async () => {
      try {
        const res = await fetch('/api/auth/passcode/session', {
          credentials: 'include',
        });
        if (res.ok) {
          const data = (await res.json()) as {
            authenticated?: boolean;
            token?: string;
            profile?: UserProfile;
          };
          if (!cancelled && data.authenticated && data.token) {
            setVaultSessionToken(data.token);
            setIdToken(data.token);
            setAuthMode('passcode');
            if (data.profile) setProfile(data.profile);
            try {
              await loadOwnerVaultState(data.token);
            } catch {
              // Transient state load error should not throw unhandled rejection
            }
            if (!cancelled) setAuthReady(true);
            return;
          }
        }
      } catch {
        // Offline or unreachable server falls through to locked state
      }
      if (!cancelled) {
        setAuthReady(true);
      }
    };

    void restoreSession();

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        if (authModeRef.current === 'passcode') {
          setAuthReady(true);
          return;
        }
        setAuthMode(null);
        setProfile(null);
        setIdToken(null);
        setVaultSessionToken(null);
        setMediaItems([]);
        setFolders([]);
        setCollections([]);
        setPrompts([]);
        setShareLinks([]);
        setBackups([]);
        setNotifications([]);
        setActivityLogs([]);
        setAiGenerations([]);
        setChatThreads([]);
        setAiMemories([]);
        setAllUsersAdmin([]);
        return;
      }

      setVaultSessionToken(null);
      setAuthMode('firebase');
      try {
        const token = await nextUser.getIdToken();
        setIdToken(token);

        const profileRef = doc(db, 'userProfiles', nextUser.uid);
        const snap = await getDoc(profileRef);
        const role = nextUser.email === VEXORA_BRAND.adminEmail && nextUser.emailVerified ? 'admin' : 'user';
        if (!snap.exists()) {
          const newProfile: UserProfile = {
            uid: nextUser.uid,
            displayName: nextUser.displayName || nextUser.email?.split('@')[0] || 'Creator',
            email: nextUser.email || '',
            photoUrl: nextUser.photoURL || '',
            role,
            status: 'active',
            storageQuotaBytes: DEFAULT_QUOTA,
            storageUsedBytes: 0,
            bio: '',
            themePreference: 'dark',
            notifyUploads: true,
            notifyStorage: true,
            notifyAi: true,
            defaultSharePermission: 'view',
            trashRetentionDays: 30,
          };
          await setDoc(profileRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(newProfile);
        } else {
          setProfile(snap.data() as UserProfile);
        }
      } catch (err) {
        console.error('Failed to bootstrap user profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [loadOwnerVaultState]);

  // Keep ID token fresh periodically for <video src> / VaultImage URLs
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(async () => {
      try {
        const token = await user.getIdToken(true);
        setIdToken(token);
      } catch {
        // Ignore transient refresh errors
      }
    }, 40 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [user]);

  const refreshCapabilities = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [cap, ai] = await Promise.all([
        safeFetchJson<StorageCapabilities>('/api/storage/capabilities').catch(() => null),
        safeFetchJson<AiStatus>('/api/ai/status').catch(() => null),
      ]);
      if (cap) setCapabilities(cap);
      if (ai) setAiStatus(ai);
    } catch {
      // Ignore transient errors
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (authReady && isAuthenticated) {
      void refreshCapabilities();
    }
  }, [authReady, isAuthenticated, refreshCapabilities]);

  // Real-time bounded Firestore listeners scoped strictly to signed-in user
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const unsubs: Array<() => void> = [];

    const subscribeOwned = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxDocs = 200
    ) => {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxDocs));
      const u = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
          setter(rows);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, colName);
          } catch {
            // Logged structured context via handleFirestoreError
          }
        }
      );
      unsubs.push(u);
    };

    subscribeOwned<MediaItem>('mediaItems', setMediaItems, 300);
    subscribeOwned<Folder>('folders', setFolders, 150);
    subscribeOwned<Collection>('collections', setCollections, 100);
    subscribeOwned<Prompt>('prompts', setPrompts, 150);
    subscribeOwned<ShareLink>('shareLinks', setShareLinks, 100);
    subscribeOwned<BackupRecord>('backups', setBackups, 60);
    subscribeOwned<NotificationItem>('notifications', setNotifications, 100);
    subscribeOwned<ActivityLog>('activityLogs', setActivityLogs, 150);
    subscribeOwned<AiGeneration>('aiGenerations', setAiGenerations, 100);

    // Profile listener
    const pUnsub = onSnapshot(
      doc(db, 'userProfiles', uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `userProfiles/${uid}`);
        } catch {
          // logged
        }
      }
    );
    unsubs.push(pUnsub);

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, user]);

  // Keep user's storageUsedBytes synced with actual non-permanently-deleted files (debounced, avoids write loops)
  const computedUsedBytes = useMemo(
    () => mediaItems.reduce((sum, item) => sum + (Number(item.sizeBytes) || 0), 0),
    [mediaItems]
  );

  useEffect(() => {
    if (!isAuthenticated || !profile) return;
    if (profile.storageUsedBytes === computedUsedBytes) return;
    const t = window.setTimeout(async () => {
      try {
        if (authModeRef.current === 'passcode') {
          const token = await getAuthToken();
          await fetch('/api/vault/profile', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ storageUsedBytes: computedUsedBytes }),
          });
          setProfile((prev) => (prev ? { ...prev, storageUsedBytes: computedUsedBytes } : prev));
        } else if (user) {
          await updateDoc(doc(db, 'userProfiles', user.uid), {
            storageUsedBytes: computedUsedBytes,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore silent sync mismatch
      }
    }, 1500);
    return () => window.clearTimeout(t);
  }, [isAuthenticated, user, profile, computedUsedBytes]);

  const refreshAdminUsers = useCallback(async () => {
    if (!isAdmin) return;
    if (authModeRef.current === 'passcode') {
      if (profile) setAllUsersAdmin([profile]);
      return;
    }
    try {
      const snap = await getDocs(query(collection(db, 'userProfiles'), limit(100)));
      setAllUsersAdmin(snap.docs.map((d) => d.data() as UserProfile));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'userProfiles');
    }
  }, [isAdmin, profile]);

  useEffect(() => {
    if (isAdmin && route === 'admin') {
      void refreshAdminUsers();
    }
  }, [isAdmin, route, refreshAdminUsers]);

  // Auth actions
  const signInWithGoogle = useCallback(async () => {
    try {
      setVaultSessionToken(null);
      await signInWithPopup(auth, googleProvider);
      toast('Signed in to VEXORA ULTIMATE', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      toast(msg, 'error');
      throw err;
    }
  }, [toast]);

  const signInWithPasscode = useCallback(async (passcode: string) => {
    const res = await fetch('/api/auth/passcode/login', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'VEXORA',
      },
      body: JSON.stringify({ passcode }),
    });
    const data = (await res.json().catch(() => ({}))) as { token?: string; profile?: UserProfile; error?: string };
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Incorrect password. Access denied.');
    }
    setVaultSessionToken(data.token);
    setIdToken(data.token);
    setAuthMode('passcode');
    if (data.profile) setProfile(data.profile);
    await loadOwnerVaultState(data.token);
    toast('VEXORA unlocked', 'success');
  }, [loadOwnerVaultState, toast]);

  const setupOwnerPasscode = useCallback(async (passcode: string) => {
    const res = await fetch('/api/auth/passcode/setup', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'VEXORA',
      },
      body: JSON.stringify({ passcode }),
    });
    const data = (await res.json().catch(() => ({}))) as { token?: string; profile?: UserProfile; error?: string };
    if (!res.ok || !data.token) {
      throw new Error(data.error || 'Could not configure access password.');
    }
    setVaultSessionToken(data.token);
    setIdToken(data.token);
    setAuthMode('passcode');
    if (data.profile) setProfile(data.profile);
    await loadOwnerVaultState(data.token);
    toast('Access password saved & VEXORA unlocked', 'success');
  }, [loadOwnerVaultState, toast]);

  const signOut = useCallback(async () => {
    await fetch('/api/auth/passcode/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'VEXORA' },
    }).catch(() => {});
    if (authModeRef.current === 'passcode') {
      setVaultSessionToken(null);
      setIdToken(null);
      setAuthMode(null);
      setProfile(null);
      setMediaItems([]);
      setFolders([]);
      setCollections([]);
      setPrompts([]);
      setShareLinks([]);
      setBackups([]);
      setNotifications([]);
      setActivityLogs([]);
      setAiGenerations([]);
      setChatThreads([]);
      setAiMemories([]);
      setAllUsersAdmin([]);
      setRoute('dashboard');
      toast('VEXORA locked', 'info');
      return;
    }
    await firebaseSignOut(auth);
    setRoute('dashboard');
    toast('Signed out successfully', 'info');
  }, [toast]);

  // Unified server-vault helper for passcode sessions
  const vaultApi = useCallback(async <T,>(method: string, path: string, body?: unknown): Promise<T> => {
    const token = await getAuthToken();
    const res = await fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errJson.error || `Request failed (${res.status})`);
    }
    return (await res.json()) as T;
  }, []);

  // Helpers
  const logActivity = useCallback(
    async (action: string, targetName: string, targetType: string, details = '') => {
      if (!effectiveUid) return;
      const payload = {
        ownerId: effectiveUid,
        action: action.slice(0, 80),
        targetName: targetName.slice(0, 240),
        targetType: targetType.slice(0, 40),
        details: details.slice(0, 400),
      };
      try {
        if (authModeRef.current === 'passcode') {
          const created = await vaultApi<ActivityLog>('POST', '/api/vault/activityLogs', payload);
          setActivityLogs((prev) => [created, ...prev]);
        } else {
          await addDoc(collection(db, 'activityLogs'), { ...payload, createdAt: serverTimestamp() });
        }
      } catch (err) {
        console.error('Activity log failed:', err);
      }
    },
    [effectiveUid, vaultApi]
  );

  const addNotification = useCallback(
    async (
      title: string,
      message: string,
      type: NotificationItem['type'],
      severity: NotificationItem['severity'] = 'info'
    ) => {
      if (!effectiveUid) return;
      const payload = {
        ownerId: effectiveUid,
        title: title.slice(0, 140),
        message: message.slice(0, 500),
        type,
        severity,
        isRead: false,
      };
      try {
        if (authModeRef.current === 'passcode') {
          const created = await vaultApi<NotificationItem>('POST', '/api/vault/notifications', payload);
          setNotifications((prev) => [created, ...prev]);
        } else {
          await addDoc(collection(db, 'notifications'), { ...payload, createdAt: serverTimestamp() });
        }
      } catch (err) {
        console.error('Notification insert failed:', err);
      }
    },
    [effectiveUid, vaultApi]
  );

  const deleteNotification = useCallback(
    async (id: string) => {
      if (authModeRef.current === 'passcode') {
        await vaultApi('DELETE', `/api/vault/notifications/${encodeURIComponent(id)}`);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      } else {
        await deleteDoc(doc(db, 'notifications', id));
      }
      toast('Notification removed', 'info');
    },
    [vaultApi, toast]
  );

  // Resumable chunked upload runner
  const processUploadTask = useCallback(
    async (taskId: string) => {
      const task = uploadsRef.current.find((t) => t.id === taskId);
      if (!task || !effectiveUid) return;

      const ctrl = uploadControlRef.current.get(taskId) || { paused: false, cancelled: false };
      uploadControlRef.current.set(taskId, ctrl);
      if (ctrl.paused || ctrl.cancelled) return;

      const updateTask = (patch: Partial<UploadTask>) => {
        setUploads((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
      };

      updateTask({ status: 'uploading', error: undefined });
      const startTime = Date.now();
      let sessionBytesTransferred = 0;

      try {
        // Primary scalable cloud path: Firebase Cloud Storage resumable upload
        // (automatically used for verified Google Sign-In users once bucket is activated)
        if (authModeRef.current === 'firebase') {
          const existingFbTask = ctrl.fbTask;
          const bucketReady =
            Boolean(existingFbTask) ||
            (capabilities?.firebaseStorageReady ?? (await checkFirebaseStorageAvailable()));

          if (bucketReady) {
            const fileId = task.uploadId?.startsWith('vx_')
              ? task.uploadId
              : `vx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
            const objectPath = buildFirebaseStoragePath(effectiveUid, fileId, task.fileName);
            const storageKey = toFirebaseStorageKey(objectPath);

            const fbTask =
              existingFbTask ||
              uploadBytesResumable(storageRef(storage, objectPath), task.file, {
                contentType: task.mimeType || 'application/octet-stream',
              });
            ctrl.fbTask = fbTask;
            updateTask({ uploadId: fileId });

            if (existingFbTask && existingFbTask.snapshot.state === 'paused') {
              existingFbTask.resume();
            }

            let fbStartBytes = fbTask.snapshot.bytesTransferred;
            const fbStartTime = Date.now();

            const fbDone = await new Promise<'completed' | 'paused' | 'cancelled'>((resolve, reject) => {
              const unsubscribe = fbTask.on(
                'state_changed',
                (snap) => {
                  const elapsedSec = Math.max(0.2, (Date.now() - fbStartTime) / 1000);
                  const moved = Math.max(0, snap.bytesTransferred - fbStartBytes);
                  const speedBps = moved / elapsedSec;
                  const remaining = Math.max(0, snap.totalBytes - snap.bytesTransferred);
                  const etaSec = speedBps > 0 ? remaining / speedBps : 0;
                  const progress =
                    snap.totalBytes === 0
                      ? 100
                      : Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
                  updateTask({
                    uploadedBytes: snap.bytesTransferred,
                    progress,
                    speedBps,
                    etaSec,
                    status: snap.state === 'paused' ? 'paused' : 'uploading',
                  });
                },
                (error) => {
                  unsubscribe();
                  const code = (error as { code?: string })?.code;
                  if (ctrl.cancelled || code === 'storage/canceled') {
                    resolve('cancelled');
                  } else if (ctrl.paused) {
                    resolve('paused');
                  } else {
                    reject(error);
                  }
                },
                () => {
                  unsubscribe();
                  resolve('completed');
                }
              );

              if (ctrl.paused) {
                fbTask.pause();
                unsubscribe();
                resolve('paused');
              } else if (ctrl.cancelled) {
                fbTask.cancel();
                unsubscribe();
                resolve('cancelled');
              }
            });

            if (fbDone === 'cancelled') {
              delete ctrl.fbTask;
              setUploads((prev) => prev.filter((t) => t.id !== taskId));
              return;
            }
            if (fbDone === 'paused') {
              updateTask({ status: 'paused', speedBps: 0, etaSec: 0 });
              return;
            }

            delete ctrl.fbTask;
            const downloadUrl = await getDownloadURL(fbTask.snapshot.ref);

            // Compute SHA-256 safely for files <= 128 MiB without blocking huge videos in memory
            let sha256 = '';
            if (task.file.size <= 128 * 1024 * 1024 && window.crypto?.subtle) {
              try {
                const buf = await task.file.arrayBuffer();
                const digest = await window.crypto.subtle.digest('SHA-256', buf);
                sha256 = Array.from(new Uint8Array(digest))
                  .map((b) => b.toString(16).padStart(2, '0'))
                  .join('');
              } catch {
                sha256 = '';
              }
            }

            // Separate preview thumbnail (original object is never modified)
            let meta: { width?: number; height?: number; durationSec?: number; hasThumbnail: boolean } = {
              hasThumbnail: false,
            };
            try {
              const preview = await extractMediaPreview(task.file);
              meta.width = preview.width;
              meta.height = preview.height;
              meta.durationSec = preview.durationSec;
              if (preview.thumbnailBlob) {
                const thumbPath = buildFirebaseThumbPath(effectiveUid, fileId);
                await uploadBytes(storageRef(storage, thumbPath), preview.thumbnailBlob, {
                  contentType: 'image/webp',
                });
                meta.hasThumbnail = true;
              }
            } catch {
              // Thumbnail failure never blocks original file save
            }

            const isDuplicate =
              Boolean(sha256) && mediaItems.some((m) => !m.isTrashed && m.sha256 && m.sha256 === sha256);

            const docPayload: Record<string, unknown> = {
              ownerId: effectiveUid,
              name: task.fileName.slice(0, 240),
              originalName: task.fileName.slice(0, 240),
              category: task.category,
              mimeType: task.mimeType || 'application/octet-stream',
              extension: task.extension,
              sizeBytes: task.totalBytes,
              storageKey,
              storageProvider: 'firebase_storage',
              downloadUrl,
              hasThumbnail: meta.hasThumbnail,
              sha256,
              folderId: task.folderId || '',
              description: '',
              tags: [],
              isFavorite: false,
              isTrashed: false,
              watchProgressSec: 0,
              source: task.source || 'upload',
              aiPrompt: (task.aiPrompt || '').slice(0, 2000),
            };
            if (meta.width) docPayload.width = meta.width;
            if (meta.height) docPayload.height = meta.height;
            if (meta.durationSec) docPayload.durationSec = Math.round(meta.durationSec * 10) / 10;

            const docRef = await addDoc(collection(db, 'mediaItems'), {
              ...docPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            updateTask({
              status: 'completed',
              progress: 100,
              uploadedBytes: task.totalBytes,
              speedBps: 0,
              etaSec: 0,
              resultMediaId: docRef.id,
              sha256,
            });

            await logActivity(
              'Uploaded',
              task.fileName,
              task.category,
              isDuplicate
                ? 'Duplicate checksum detected'
                : `${task.extension.toUpperCase()} stored in cloud`
            );
            if (profile?.notifyUploads !== false) {
              await addNotification(
                isDuplicate ? 'Duplicate file uploaded' : 'Upload completed',
                `${task.fileName} is safely stored in Firebase Cloud Storage${isDuplicate ? ' (matches an existing file checksum).' : '.'}`,
                'upload',
                isDuplicate ? 'warning' : 'success'
              );
            }
            toast(`Uploaded ${task.fileName}`, 'success');
            return;
          }
        }

        const token = await getAuthToken();

        let uploadId = task.uploadId;
        let chunkSize = task.chunkSize;
        let totalChunks = task.totalChunks;
        let uploadedChunks = new Set<number>(task.uploadedChunks);

        // Step 1: Initialize or resume existing upload session
        if (!uploadId) {
          const initRes = await fetch('/api/storage/upload/init', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              fileName: task.fileName,
              mimeType: task.mimeType,
              totalBytes: task.totalBytes,
              chunkSize: DEFAULT_CHUNK_SIZE,
            }),
          });
          if (!initRes.ok) {
            const errJson = (await initRes.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error || 'Could not start upload session.');
          }
          const initData = (await initRes.json()) as {
            uploadId: string;
            fileId: string;
            chunkSize: number;
            totalChunks: number;
            uploadedChunks: number[];
          };
          uploadId = initData.uploadId;
          chunkSize = initData.chunkSize;
          totalChunks = initData.totalChunks;
          uploadedChunks = new Set(initData.uploadedChunks);
          updateTask({ uploadId, chunkSize, totalChunks, uploadedChunks: initData.uploadedChunks });
        } else {
          const statusRes = await fetch(`/api/storage/upload/${encodeURIComponent(uploadId)}/status`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (statusRes.ok) {
            const statusData = (await statusRes.json()) as { uploadedChunks: number[] };
            uploadedChunks = new Set(statusData.uploadedChunks);
          }
        }

        // Step 2: Upload remaining chunks with automatic retry on transient failure
        for (let i = 0; i < totalChunks; i++) {
          const latestCtrl = uploadControlRef.current.get(taskId);
          if (latestCtrl?.cancelled) {
            await fetch(`/api/storage/upload/${encodeURIComponent(uploadId)}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            }).catch(() => {});
            setUploads((prev) => prev.filter((t) => t.id !== taskId));
            return;
          }
          if (latestCtrl?.paused) {
            updateTask({ status: 'paused', speedBps: 0, etaSec: 0 });
            return;
          }

          if (uploadedChunks.has(i)) continue;

          const start = i * chunkSize;
          const end = Math.min(start + chunkSize, task.totalBytes);
          const blob = task.file.slice(start, end);

          let chunkOk = false;
          let lastChunkErr = '';
          for (let attempt = 0; attempt < 3; attempt++) {
            const freshCtrl = uploadControlRef.current.get(taskId);
            if (freshCtrl?.paused || freshCtrl?.cancelled) break;

            const abortController = new AbortController();
            if (freshCtrl) freshCtrl.abort = abortController;

            try {
              const chunkToken = await getAuthToken();
              const chunkRes = await fetch(
                `/api/storage/upload/${encodeURIComponent(uploadId)}/chunk/${i}`,
                {
                  method: 'PUT',
                  headers: {
                    Authorization: `Bearer ${chunkToken}`,
                    'Content-Type': 'application/octet-stream',
                  },
                  body: blob,
                  signal: abortController.signal,
                }
              );
              if (chunkRes.ok) {
                chunkOk = true;
                uploadedChunks.add(i);
                sessionBytesTransferred += end - start;
                const uploadedBytes = Math.min(
                  task.totalBytes,
                  Array.from(uploadedChunks).reduce((acc, idx) => {
                    const s = idx * chunkSize;
                    return acc + (Math.min(s + chunkSize, task.totalBytes) - s);
                  }, 0)
                );
                const elapsedSec = Math.max(0.2, (Date.now() - startTime) / 1000);
                const speedBps = sessionBytesTransferred / elapsedSec;
                const remaining = Math.max(0, task.totalBytes - uploadedBytes);
                const etaSec = speedBps > 0 ? remaining / speedBps : 0;
                const progress = task.totalBytes === 0 ? 100 : Math.min(99, Math.round((uploadedBytes / task.totalBytes) * 100));

                updateTask({
                  uploadedChunks: Array.from(uploadedChunks),
                  uploadedBytes,
                  progress,
                  speedBps,
                  etaSec,
                });
                break;
              }
              const errJson = (await chunkRes.json().catch(() => ({}))) as { error?: string };
              lastChunkErr = errJson.error || `HTTP ${chunkRes.status}`;
            } catch (e) {
              if ((e as Error)?.name === 'AbortError') {
                break;
              }
              lastChunkErr = e instanceof Error ? e.message : 'Network interruption';
              await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
            }
          }

          const postCtrl = uploadControlRef.current.get(taskId);
          if (postCtrl?.cancelled) {
            await fetch(`/api/storage/upload/${encodeURIComponent(uploadId)}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            }).catch(() => {});
            setUploads((prev) => prev.filter((t) => t.id !== taskId));
            return;
          }
          if (postCtrl?.paused) {
            updateTask({ status: 'paused', speedBps: 0, etaSec: 0 });
            return;
          }
          if (!chunkOk) {
            throw new Error(lastChunkErr || `Chunk ${i + 1} failed after retries.`);
          }
        }

        // Step 3: Finalize upload (streams parts into original-quality file + SHA-256)
        const doneToken = await getAuthToken();
        const completeRes = await fetch(`/api/storage/upload/${encodeURIComponent(uploadId)}/complete`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${doneToken}` },
        });
        if (!completeRes.ok) {
          const errJson = (await completeRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || 'Failed to finalize uploaded file.');
        }
        const completed = (await completeRes.json()) as {
          fileId: string;
          storageKey: string;
          fileName: string;
          mimeType: string;
          extension: string;
          sizeBytes: number;
          sha256: string;
        };

        // Step 4: Non-destructive metadata extraction & separate thumbnail upload
        let meta: { width?: number; height?: number; durationSec?: number; hasThumbnail: boolean } = {
          hasThumbnail: false,
        };
        try {
          const preview = await extractMediaPreview(task.file);
          meta.width = preview.width;
          meta.height = preview.height;
          meta.durationSec = preview.durationSec;
          if (preview.thumbnailBlob) {
            const thumbRes = await fetch(`/api/storage/files/${encodeURIComponent(completed.fileId)}/thumbnail`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${doneToken}`,
                'Content-Type': 'image/webp',
              },
              body: preview.thumbnailBlob,
            });
            if (thumbRes.ok) meta.hasThumbnail = true;
          }
        } catch {
          // Thumbnail failure never blocks original file save
        }

        // Check duplicate SHA-256 against user's existing active library
        const isDuplicate = mediaItems.some((m) => !m.isTrashed && m.sha256 && m.sha256 === completed.sha256);

        // Step 5: Store metadata in Firestore or owner vault store
        const docPayload: Record<string, unknown> = {
          ownerId: effectiveUid,
          name: task.fileName.slice(0, 240),
          originalName: completed.fileName.slice(0, 240),
          category: task.category,
          mimeType: completed.mimeType,
          extension: completed.extension,
          sizeBytes: completed.sizeBytes,
          storageKey: completed.storageKey,
          storageProvider: 'local_volume',
          hasThumbnail: meta.hasThumbnail,
          sha256: completed.sha256,
          folderId: task.folderId || '',
          description: '',
          tags: [],
          isFavorite: false,
          isTrashed: false,
          watchProgressSec: 0,
          source: task.source || 'upload',
          aiPrompt: (task.aiPrompt || '').slice(0, 2000),
        };
        if (meta.width) docPayload.width = meta.width;
        if (meta.height) docPayload.height = meta.height;
        if (meta.durationSec) docPayload.durationSec = Math.round(meta.durationSec * 10) / 10;

        let resultMediaId = '';
        if (authModeRef.current === 'passcode') {
          const created = await vaultApi<MediaItem>('POST', '/api/vault/mediaItems', docPayload);
          resultMediaId = created.id;
          setMediaItems((prev) => [created, ...prev]);
        } else {
          const docRef = await addDoc(collection(db, 'mediaItems'), {
            ...docPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          resultMediaId = docRef.id;
        }

        updateTask({
          status: 'completed',
          progress: 100,
          uploadedBytes: task.totalBytes,
          speedBps: 0,
          etaSec: 0,
          resultMediaId,
          sha256: completed.sha256,
        });

        await logActivity('Uploaded', task.fileName, task.category, isDuplicate ? 'Duplicate checksum detected' : `${completed.extension.toUpperCase()} original preserved`);
        if (profile?.notifyUploads !== false) {
          await addNotification(
            isDuplicate ? 'Duplicate file uploaded' : 'Upload completed',
            `${task.fileName} is safely stored in your cloud vault${isDuplicate ? ' (matches an existing file checksum).' : '.'}`,
            'upload',
            isDuplicate ? 'warning' : 'success'
          );
        }
        toast(`Uploaded ${task.fileName}`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        updateTask({ status: 'failed', speedBps: 0, etaSec: 0, error: msg });
        await addNotification('Upload failed', `${task.fileName}: ${msg}`, 'upload', 'error');
        toast(`Failed: ${task.fileName}`, 'error');
      }
    },
    [effectiveUid, capabilities?.firebaseStorageReady, mediaItems, profile?.notifyUploads, vaultApi, logActivity, addNotification, toast]
  );

  // Concurrent queue pump (up to 2 simultaneous chunk streams)
  useEffect(() => {
    const pump = () => {
      if (activeUploadWorkersRef.current >= 2) return;
      const next = uploads.find((t) => t.status === 'waiting');
      if (!next) return;
      activeUploadWorkersRef.current += 1;
      void processUploadTask(next.id).finally(() => {
        activeUploadWorkersRef.current = Math.max(0, activeUploadWorkersRef.current - 1);
      });
    };
    pump();
  }, [uploads, processUploadTask]);

  const enqueueUploads = useCallback(
    (files: FileList | File[], folderId = '', source: MediaSource = 'upload', aiPrompt = '') => {
      if (!isAuthenticated) {
        toast('Please sign in to upload files.', 'warning');
        return;
      }
      const list = Array.from(files);
      if (!list.length) return;
      const quota = profile?.storageQuotaBytes ?? DEFAULT_QUOTA;
      const remaining = quota > 0 ? Math.max(0, quota - computedUsedBytes) : Infinity;

      const newTasks: UploadTask[] = [];
      for (const file of list) {
        if (profile?.status === 'suspended') {
          toast('Your account is currently suspended from uploading.', 'error');
          break;
        }
        if (quota > 0 && file.size > remaining && list.length === 1) {
          toast(`Not enough quota remaining for ${file.name}. Expand quota in Admin Panel or set 0 for disk-governed capacity.`, 'warning');
        }
        const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        uploadControlRef.current.set(id, { paused: false, cancelled: false });
        newTasks.push({
          id,
          file,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          extension: ext,
          category: detectMediaCategory(file.name, file.type || ''),
          totalBytes: file.size,
          uploadedBytes: 0,
          progress: 0,
          speedBps: 0,
          etaSec: 0,
          status: 'waiting',
          folderId: folderId || activeFolderId || '',
          chunkSize: DEFAULT_CHUNK_SIZE,
          totalChunks: Math.max(1, Math.ceil(file.size / DEFAULT_CHUNK_SIZE)),
          uploadedChunks: [],
          source,
          aiPrompt,
        });
      }

      if (newTasks.length) {
        setUploads((prev) => [...newTasks, ...prev]);
        toast(`Added ${newTasks.length} file${newTasks.length > 1 ? 's' : ''} to upload queue`, 'info');
      }
    },
    [isAuthenticated, profile, computedUsedBytes, activeFolderId, toast]
  );

  const pauseUpload = useCallback((taskId: string) => {
    const ctrl = uploadControlRef.current.get(taskId);
    if (ctrl) {
      ctrl.paused = true;
      ctrl.abort?.abort();
      ctrl.fbTask?.pause();
    }
    setUploads((prev) =>
      prev.map((t) => (t.id === taskId && (t.status === 'uploading' || t.status === 'waiting') ? { ...t, status: 'paused', speedBps: 0 } : t))
    );
  }, []);

  const resumeUpload = useCallback((taskId: string) => {
    const ctrl = uploadControlRef.current.get(taskId);
    if (ctrl) {
      ctrl.paused = false;
      ctrl.cancelled = false;
    }
    setUploads((prev) =>
      prev.map((t) => (t.id === taskId && (t.status === 'paused' || t.status === 'failed') ? { ...t, status: 'waiting', error: undefined } : t))
    );
  }, []);

  const retryUpload = useCallback((taskId: string) => {
    resumeUpload(taskId);
  }, [resumeUpload]);

  const cancelUpload = useCallback((taskId: string) => {
    const ctrl = uploadControlRef.current.get(taskId);
    if (ctrl) {
      ctrl.cancelled = true;
      ctrl.abort?.abort();
      ctrl.fbTask?.cancel();
    }
    const target = uploadsRef.current.find((t) => t.id === taskId);
    if (target?.status !== 'uploading') {
      setUploads((prev) => prev.filter((t) => t.id !== taskId));
    }
  }, []);

  const clearCompletedUploads = useCallback(() => {
    setUploads((prev) => prev.filter((t) => t.status !== 'completed'));
  }, []);

  // Global Ctrl+V paste image upload
  useEffect(() => {
    if (!isAuthenticated) return;
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            const name = f.name && f.name !== 'image.png' ? f.name : `pasted-${Date.now()}.${(f.type.split('/')[1] || 'png')}`;
            files.push(new File([f], name, { type: f.type || 'image/png' }));
          }
        }
      }
      if (files.length) {
        enqueueUploads(files);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isAuthenticated, enqueueUploads]);

  // CRUD methods (transparently routed between owner vault API and Firestore)
  const updateMediaItem = useCallback(async (id: string, patch: Partial<MediaItem>) => {
    try {
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<MediaItem>('PATCH', `/api/vault/mediaItems/${encodeURIComponent(id)}`, patch);
        setMediaItems((prev) => prev.map((m) => (m.id === id ? updated : m)));
        return;
      }
      await updateDoc(doc(db, 'mediaItems', id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (authModeRef.current === 'firebase') handleFirestoreError(err, OperationType.UPDATE, `mediaItems/${id}`);
      throw err;
    }
  }, [vaultApi]);

  const trashMediaItem = useCallback(
    async (item: MediaItem) => {
      await updateMediaItem(item.id, { isTrashed: true, trashedAt: new Date().toISOString() });
      await logActivity('Moved to Trash', item.name, item.category);
      toast(`Moved "${item.name}" to Trash`, 'info');
    },
    [updateMediaItem, logActivity, toast]
  );

  const restoreMediaItem = useCallback(
    async (item: MediaItem) => {
      await updateMediaItem(item.id, { isTrashed: false });
      await logActivity('Restored', item.name, item.category);
      toast(`Restored "${item.name}"`, 'success');
    },
    [updateMediaItem, logActivity, toast]
  );

  const permanentlyDeleteMediaItem = useCallback(
    async (item: MediaItem) => {
      try {
        if (isFirebaseStorageKey(item.storageKey)) {
          await deleteFirebaseStoredObject(item.storageKey, Boolean(item.hasThumbnail));
        } else {
          const token = await getAuthToken();
          const fileId = item.storageKey.split('/').pop() || '';
          const ownerId = item.storageKey.includes('/') ? item.storageKey.split('/')[0] : item.ownerId;
          if (fileId) {
            await fetch(`/api/storage/files/${encodeURIComponent(fileId)}?ownerId=${encodeURIComponent(ownerId)}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        }
        if (authModeRef.current === 'passcode') {
          await vaultApi('DELETE', `/api/vault/mediaItems/${encodeURIComponent(item.id)}`);
          setMediaItems((prev) => prev.filter((m) => m.id !== item.id));
        } else {
          await deleteDoc(doc(db, 'mediaItems', item.id));
        }
        await logActivity('Permanently Deleted', item.name, item.category);
        toast(`Deleted "${item.name}" permanently`, 'info');
      } catch (err) {
        if (authModeRef.current === 'firebase') handleFirestoreError(err, OperationType.DELETE, `mediaItems/${item.id}`);
        throw err;
      }
    },
    [vaultApi, logActivity, toast]
  );

  const createFolder = useCallback(
    async (name: string, parentId = '', color = '#FFD000', icon = 'folder', description = '') => {
      if (!effectiveUid) throw new Error('Sign in required');
      const payload = {
        ownerId: effectiveUid,
        name: name.trim().slice(0, 120),
        parentId,
        color,
        icon,
        description: description.slice(0, 500),
        isFavorite: false,
        isTrashed: false,
      };
      let newId = '';
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<Folder>('POST', '/api/vault/folders', payload);
        newId = created.id;
        setFolders((prev) => [created, ...prev]);
      } else {
        const ref = await addDoc(collection(db, 'folders'), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        newId = ref.id;
      }
      await logActivity('Created Folder', name, 'folder');
      toast(`Folder "${name}" created`, 'success');
      return newId;
    },
    [effectiveUid, vaultApi, logActivity, toast]
  );

  const updateFolder = useCallback(async (id: string, patch: Partial<Folder>) => {
    try {
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<Folder>('PATCH', `/api/vault/folders/${encodeURIComponent(id)}`, patch);
        setFolders((prev) => prev.map((f) => (f.id === id ? updated : f)));
        return;
      }
      await updateDoc(doc(db, 'folders', id), { ...patch, updatedAt: serverTimestamp() });
    } catch (err) {
      if (authModeRef.current === 'firebase') handleFirestoreError(err, OperationType.UPDATE, `folders/${id}`);
      throw err;
    }
  }, [vaultApi]);

  const deleteFolderPermanently = useCallback(
    async (id: string) => {
      if (authModeRef.current === 'passcode') {
        await vaultApi('DELETE', `/api/vault/folders/${encodeURIComponent(id)}`);
        setFolders((prev) => prev.filter((f) => f.id !== id));
      } else {
        await deleteDoc(doc(db, 'folders', id));
      }
      toast('Folder deleted permanently', 'info');
    },
    [vaultApi, toast]
  );

  const createCollection = useCallback(
    async (name: string, description: string, visibility: 'private' | 'shared') => {
      if (!effectiveUid) return;
      const payload = {
        ownerId: effectiveUid,
        name: name.trim().slice(0, 120),
        description: description.slice(0, 600),
        visibility,
        itemIds: [],
        promptIds: [],
        isTrashed: false,
      };
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<Collection>('POST', '/api/vault/collections', payload);
        setCollections((prev) => [created, ...prev]);
      } else {
        await addDoc(collection(db, 'collections'), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await logActivity('Created Collection', name, 'collection');
      toast(`Collection "${name}" created`, 'success');
    },
    [effectiveUid, vaultApi, logActivity, toast]
  );

  const updateCollection = useCallback(async (id: string, patch: Partial<Collection>) => {
    try {
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<Collection>('PATCH', `/api/vault/collections/${encodeURIComponent(id)}`, patch);
        setCollections((prev) => prev.map((c) => (c.id === id ? updated : c)));
        return;
      }
      await updateDoc(doc(db, 'collections', id), { ...patch, updatedAt: serverTimestamp() });
    } catch (err) {
      if (authModeRef.current === 'firebase') handleFirestoreError(err, OperationType.UPDATE, `collections/${id}`);
      throw err;
    }
  }, [vaultApi]);

  const deleteCollectionPermanently = useCallback(
    async (id: string) => {
      if (authModeRef.current === 'passcode') {
        await vaultApi('DELETE', `/api/vault/collections/${encodeURIComponent(id)}`);
        setCollections((prev) => prev.filter((c) => c.id !== id));
      } else {
        await deleteDoc(doc(db, 'collections', id));
      }
      toast('Collection deleted', 'info');
    },
    [vaultApi, toast]
  );

  const createPrompt = useCallback(
    async (data: Omit<Prompt, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'usageCount'>) => {
      if (!effectiveUid) return;
      const payload = {
        ownerId: effectiveUid,
        title: data.title.slice(0, 140),
        content: data.content.slice(0, 4000),
        category: data.category.slice(0, 60),
        tags: data.tags.slice(0, 20),
        isFavorite: Boolean(data.isFavorite),
        usageCount: 0,
      };
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<Prompt>('POST', '/api/vault/prompts', payload);
        setPrompts((prev) => [created, ...prev]);
      } else {
        await addDoc(collection(db, 'prompts'), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await logActivity('Saved Prompt', data.title, 'prompt');
      toast('Prompt saved to library', 'success');
    },
    [effectiveUid, vaultApi, logActivity, toast]
  );

  const updatePrompt = useCallback(async (id: string, patch: Partial<Prompt>) => {
    try {
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<Prompt>('PATCH', `/api/vault/prompts/${encodeURIComponent(id)}`, patch);
        setPrompts((prev) => prev.map((p) => (p.id === id ? updated : p)));
        return;
      }
      await updateDoc(doc(db, 'prompts', id), { ...patch, updatedAt: serverTimestamp() });
    } catch (err) {
      if (authModeRef.current === 'firebase') handleFirestoreError(err, OperationType.UPDATE, `prompts/${id}`);
      throw err;
    }
  }, [vaultApi]);

  const deletePrompt = useCallback(
    async (id: string) => {
      if (authModeRef.current === 'passcode') {
        await vaultApi('DELETE', `/api/vault/prompts/${encodeURIComponent(id)}`);
        setPrompts((prev) => prev.filter((p) => p.id !== id));
      } else {
        await deleteDoc(doc(db, 'prompts', id));
      }
      toast('Prompt deleted', 'info');
    },
    [vaultApi, toast]
  );

  const recordShareLink = useCallback(
    async (data: Omit<ShareLink, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!effectiveUid) return;
      const payload = { ...data, ownerId: effectiveUid };
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<ShareLink>('POST', '/api/vault/shareLinks', payload);
        setShareLinks((prev) => [created, ...prev]);
      } else {
        await addDoc(collection(db, 'shareLinks'), { ...payload, createdAt: serverTimestamp() });
      }
    },
    [effectiveUid, vaultApi]
  );

  const revokeShareLinkRecord = useCallback(
    async (id: string) => {
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<ShareLink>('PATCH', `/api/vault/shareLinks/${encodeURIComponent(id)}`, { revoked: true });
        setShareLinks((prev) => prev.map((s) => (s.id === id ? updated : s)));
      } else {
        await updateDoc(doc(db, 'shareLinks', id), { revoked: true });
      }
    },
    [vaultApi]
  );

  const recordBackup = useCallback(
    async (data: Omit<BackupRecord, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!effectiveUid) return;
      const payload = { ...data, ownerId: effectiveUid };
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<BackupRecord>('POST', '/api/vault/backups', payload);
        setBackups((prev) => [created, ...prev]);
      } else {
        await addDoc(collection(db, 'backups'), { ...payload, createdAt: serverTimestamp() });
      }
    },
    [effectiveUid, vaultApi]
  );

  const submitContactMessage = useCallback(
    async (data: { name: string; email: string; service: string; message: string }) => {
      const payload = {
        ownerId: effectiveUid || 'anonymous',
        name: data.name.trim().slice(0, 120),
        email: data.email.trim().slice(0, 160),
        subject: data.service.slice(0, 160),
        message: data.message.trim().slice(0, 2000),
      };
      if (authModeRef.current === 'passcode') {
        await vaultApi('POST', '/api/vault/contactMessages', payload);
      } else {
        await addDoc(collection(db, 'contactMessages'), { ...payload, createdAt: serverTimestamp() });
      }
    },
    [effectiveUid, vaultApi]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    if (authModeRef.current === 'passcode') {
      const updated = await vaultApi<NotificationItem>('PATCH', `/api/vault/notifications/${encodeURIComponent(id)}`, { isRead: true });
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } else {
      await updateDoc(doc(db, 'notifications', id), { isRead: true });
    }
  }, [vaultApi]);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (authModeRef.current === 'passcode') {
      await Promise.all(
        unread.map((n) => vaultApi('PATCH', `/api/vault/notifications/${encodeURIComponent(n.id)}`, { isRead: true }))
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } else {
      await Promise.all(unread.map((n) => updateDoc(doc(db, 'notifications', n.id), { isRead: true })));
    }
    toast('All notifications marked read', 'success');
  }, [notifications, vaultApi, toast]);

  const updateProfileSettings = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!effectiveUid) return;
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<UserProfile>('PATCH', '/api/vault/profile', patch);
        setProfile(updated);
        setAllUsersAdmin([updated]);
      } else if (user) {
        await updateDoc(doc(db, 'userProfiles', user.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      }
      toast('Settings saved', 'success');
    },
    [effectiveUid, user, vaultApi, toast]
  );

  const adminUpdateUser = useCallback(
    async (uid: string, patch: Partial<UserProfile>) => {
      if (!isAdmin) return;
      if (authModeRef.current === 'passcode') {
        const updated = await vaultApi<UserProfile>('PATCH', '/api/vault/profile', patch);
        setProfile(updated);
        setAllUsersAdmin([updated]);
        toast('Owner account updated', 'success');
        return;
      }
      await updateDoc(doc(db, 'userProfiles', uid), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      await refreshAdminUsers();
      toast('User account updated', 'success');
    },
    [isAdmin, vaultApi, refreshAdminUsers, toast]
  );

  const recordAiGeneration = useCallback(
    async (data: Omit<AiGeneration, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!effectiveUid) return '';
      const payload = {
        ownerId: effectiveUid,
        kind: data.kind,
        model: data.model.slice(0, 100),
        prompt: data.prompt.slice(0, 3000),
        outputSummary: (data.outputSummary || '').slice(0, 4000),
        status: data.status,
      };
      let id = '';
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<AiGeneration>('POST', '/api/vault/aiGenerations', payload);
        id = created.id;
        setAiGenerations((prev) => [created, ...prev]);
      } else {
        const ref = await addDoc(collection(db, 'aiGenerations'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        id = ref.id;
      }
      await logActivity('AI Generation', data.kind, 'ai', data.model);
      return id;
    },
    [effectiveUid, vaultApi, logActivity]
  );

  const saveChatThread = useCallback(
    async (thread: Omit<ChatThread, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<ChatThread | null> => {
      if (!effectiveUid) return null;
      const sanitizedMessages = (thread.messages || []).slice(-120).map((m) => ({
        id: m.id,
        role: m.role,
        text: m.text.slice(0, 24000),
        timestamp: m.timestamp,
        ...(m.model ? { model: m.model.slice(0, 80) } : {}),
        ...(m.toolMode ? { toolMode: m.toolMode.slice(0, 40) } : {}),
        ...(m.attachments && m.attachments.length > 0
          ? {
              attachments: m.attachments.map((a) => ({
                id: a.id,
                name: a.name.slice(0, 180),
                mimeType: a.mimeType.slice(0, 120),
                sizeBytes: a.sizeBytes,
                kind: a.kind,
              })),
            }
          : {}),
        ...(m.sources && m.sources.length > 0 ? { sources: m.sources.slice(0, 12) } : {}),
        ...(m.feedback ? { feedback: m.feedback } : {}),
        ...(m.stopped ? { stopped: true } : {}),
      }));
      const payload = {
        ownerId: effectiveUid,
        title: (thread.title || 'New Chat').trim().slice(0, 120) || 'New Chat',
        project: (thread.project || '').trim().slice(0, 60),
        isPinned: Boolean(thread.isPinned),
        isArchived: Boolean(thread.isArchived),
        model: (thread.model || 'gemini-3.5-flash-lite').slice(0, 80),
        messages: sanitizedMessages,
      };
      if (authModeRef.current === 'passcode') {
        if (thread.id && thread.id.startsWith('vx_')) {
          try {
            const updated = await vaultApi<ChatThread>('PATCH', `/api/vault/chatThreads/${thread.id}`, payload);
            setChatThreads((prev) => {
              const idx = prev.findIndex((t) => t.id === updated.id);
              if (idx === -1) return [updated, ...prev];
              const copy = [...prev];
              copy[idx] = updated;
              return copy;
            });
            return updated;
          } catch {
            // Fall back to creating a new thread if deleted server-side
          }
        }
        const created = await vaultApi<ChatThread>('POST', '/api/vault/chatThreads', payload);
        setChatThreads((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
        return created;
      }
      // Local in-memory fallback when in Firebase mode without custom chatThreads collection rules
      const localThread: ChatThread = {
        ...payload,
        id: thread.id || `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setChatThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === localThread.id);
        if (idx === -1) return [localThread, ...prev];
        const copy = [...prev];
        copy[idx] = localThread;
        return copy;
      });
      return localThread;
    },
    [effectiveUid, vaultApi]
  );

  const updateChatThread = useCallback(
    async (id: string, patch: Partial<ChatThread>) => {
      if (!effectiveUid || !id) return;
      if (authModeRef.current === 'passcode' && id.startsWith('vx_')) {
        const updated = await vaultApi<ChatThread>('PATCH', `/api/vault/chatThreads/${id}`, patch);
        setChatThreads((prev) => prev.map((t) => (t.id === id ? updated : t)));
        return;
      }
      setChatThreads((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t))
      );
    },
    [effectiveUid, vaultApi]
  );

  const deleteChatThread = useCallback(
    async (id: string) => {
      if (!effectiveUid || !id) return;
      if (authModeRef.current === 'passcode' && id.startsWith('vx_')) {
        await vaultApi('DELETE', `/api/vault/chatThreads/${id}`);
      }
      setChatThreads((prev) => prev.filter((t) => t.id !== id));
    },
    [effectiveUid, vaultApi]
  );

  const addAiMemory = useCallback(
    async (content: string, category = 'preference'): Promise<AiMemoryItem | null> => {
      const cleaned = content.trim().slice(0, 500);
      if (!effectiveUid || !cleaned) return null;
      const payload = { ownerId: effectiveUid, content: cleaned, category: category.slice(0, 40) };
      if (authModeRef.current === 'passcode') {
        const created = await vaultApi<AiMemoryItem>('POST', '/api/vault/aiMemories', payload);
        setAiMemories((prev) => [created, ...prev]);
        return created;
      }
      const localItem: AiMemoryItem = {
        ...payload,
        id: `mem_${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setAiMemories((prev) => [localItem, ...prev]);
      return localItem;
    },
    [effectiveUid, vaultApi]
  );

  const deleteAiMemory = useCallback(
    async (id: string) => {
      if (!effectiveUid || !id) return;
      if (authModeRef.current === 'passcode' && id.startsWith('vx_')) {
        await vaultApi('DELETE', `/api/vault/aiMemories/${id}`);
      }
      setAiMemories((prev) => prev.filter((m) => m.id !== id));
    },
    [effectiveUid, vaultApi]
  );

  const clearAiMemories = useCallback(async () => {
    if (!effectiveUid) return;
    const current = [...aiMemories];
    if (authModeRef.current === 'passcode') {
      for (const m of current) {
        if (m.id.startsWith('vx_')) {
          await vaultApi('DELETE', `/api/vault/aiMemories/${m.id}`).catch(() => {});
        }
      }
    }
    setAiMemories([]);
  }, [effectiveUid, aiMemories, vaultApi]);

  const getFileUrl = useCallback(
    (storageKey: string, download = false) => {
      if (isFirebaseStorageKey(storageKey)) {
        const matched = mediaItems.find((m) => m.storageKey === storageKey);
        return matched?.downloadUrl || '';
      }
      const fileId = storageKey.split('/').pop() || '';
      const ownerId = storageKey.includes('/') ? storageKey.split('/')[0] : '';
      const params = new URLSearchParams();
      if (idToken) params.set('token', idToken);
      if (ownerId) params.set('ownerId', ownerId);
      if (download) params.set('download', '1');
      return `/api/storage/files/${encodeURIComponent(fileId)}?${params.toString()}`;
    },
    [idToken, mediaItems]
  );

  const value: VexoraContextValue = {
    user,
    profile,
    idToken,
    authMode,
    isAuthenticated,
    authReady,
    isAdmin,
    route,
    setRoute,
    globalSearch,
    setGlobalSearch,
    activeFolderId,
    setActiveFolderId,
    mediaItems,
    folders,
    collections,
    prompts,
    shareLinks,
    backups,
    notifications,
    activityLogs,
    aiGenerations,
    chatThreads,
    aiMemories,
    allUsersAdmin,
    capabilities,
    aiStatus,
    uploads,
    enqueueUploads,
    pauseUpload,
    resumeUpload,
    retryUpload,
    cancelUpload,
    clearCompletedUploads,
    signInWithGoogle,
    signInWithPasscode,
    setupOwnerPasscode,
    signOut,
    logActivity,
    addNotification,
    deleteNotification,
    updateMediaItem,
    trashMediaItem,
    restoreMediaItem,
    permanentlyDeleteMediaItem,
    createFolder,
    updateFolder,
    deleteFolderPermanently,
    createCollection,
    updateCollection,
    deleteCollectionPermanently,
    createPrompt,
    updatePrompt,
    deletePrompt,
    recordShareLink,
    revokeShareLinkRecord,
    recordBackup,
    submitContactMessage,
    markNotificationRead,
    markAllNotificationsRead,
    updateProfileSettings,
    adminUpdateUser,
    recordAiGeneration,
    saveChatThread,
    updateChatThread,
    deleteChatThread,
    addAiMemory,
    deleteAiMemory,
    clearAiMemories,
    getFileUrl,
    refreshCapabilities,
    refreshAdminUsers,
    toast,
    toasts,
    dismissToast,
  };

  return <VexoraContext.Provider value={value}>{children}</VexoraContext.Provider>;
}

export function useVexora(): VexoraContextValue {
  const ctx = useContext(VexoraContext);
  if (!ctx) throw new Error('useVexora must be used inside VexoraProvider');
  return ctx;
}
