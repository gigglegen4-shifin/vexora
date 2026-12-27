import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Brain,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Music,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { getAuthToken } from '../../lib/firebase';
import { safeFetchJson } from '../../lib/safeFetchJson';
import {
  AI_LANGUAGES,
  AI_STYLES,
  AI_TOOL_MODES,
  ChatAttachment,
  ChatMessage,
  ChatSource,
  ChatThread,
  formatBytes,
} from '../../types/vexora';
import { MarkdownMessage } from './MarkdownMessage';

const MAX_ATTACHMENT_BYTES = 12 * 1024 * 1024;
const MAX_ATTACHMENTS = 6;

const STARTER_PROMPTS = [
  { label: 'eda sugam aano?', hint: 'Manglish friendly chat' },
  { label: 'oru ai video prompt thaa', hint: 'Malayalam / Manglish creative' },
  { label: 'നിങ്ങൾക്ക് മലയാളം അറിയാമോ?', hint: 'മലയാളം script' },
  { label: 'Explain artificial intelligence in simple words with a short table.', hint: 'Structured learning' },
  { label: 'Write a 30-second cinematic Instagram reel script for a luxury brand.', hint: 'Marketing & scripts' },
  { label: 'Compare React vs Next.js briefly for a SaaS dashboard.', hint: 'Coding & tech' },
];

type ThreadFilter = 'all' | 'pinned' | 'archived';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function detectAttachmentKind(mimeType: string, name: string): ChatAttachment['kind'] {
  const mime = mimeType.toLowerCase();
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac'].includes(ext)) {
    return 'audio';
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'avi', 'mkv'].includes(ext)) {
    return 'video';
  }
  if (
    mime.startsWith('text/') ||
    ['txt', 'md', 'csv', 'json', 'js', 'ts', 'tsx', 'jsx', 'py', 'html', 'css', 'xml', 'yaml', 'yml', 'sql'].includes(ext)
  ) {
    return 'text';
  }
  return 'document';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function detectSpeechLang(text: string, preferredId: string): string {
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar-SA';
  const match = AI_LANGUAGES.find((l) => l.id === preferredId);
  return match?.speechCode || 'en-US';
}

function AttachmentIcon({ kind }: { kind: ChatAttachment['kind'] }) {
  if (kind === 'image') return <ImageIcon className="w-3.5 h-3.5 text-[#FFD000]" />;
  if (kind === 'audio') return <Music className="w-3.5 h-3.5 text-emerald-400" />;
  if (kind === 'video') return <Video className="w-3.5 h-3.5 text-sky-400" />;
  return <FileText className="w-3.5 h-3.5 text-neutral-300" />;
}

export function VexoraChatView() {
  const {
    profile,
    aiStatus,
    chatThreads,
    aiMemories,
    saveChatThread,
    updateChatThread,
    deleteChatThread,
    addAiMemory,
    deleteAiMemory,
    clearAiMemories,
    updateProfileSettings,
    recordAiGeneration,
    toast,
  } = useVexora();

  // Providers & models from real server status
  const providerList = useMemo(() => {
    if (aiStatus?.providers && aiStatus.providers.length > 0) {
      return aiStatus.providers;
    }
    return [
      {
        id: 'google-gemini',
        name: 'Google Gemini',
        connected: Boolean(aiStatus?.configured),
        note: aiStatus?.configured ? 'Connected via server key' : 'Awaiting server key',
        models: (aiStatus?.models?.chat || ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen']).map((id) => ({
          id,
          label:
            id === 'gemini-3.5-flash-lite'
              ? 'Gemini 3.5 Flash Lite'
              : id === 'gemini-helium'
                ? 'Gemini Helium'
                : id === 'gemini-4-hydrogen'
                  ? 'Gemini 4 Hydrogen'
                  : id,
          description:
            id === 'gemini-3.5-flash-lite'
              ? 'Free Tier · Recommended'
              : id === 'gemini-helium'
                ? 'Free Tier · 20/day'
                : 'Free Tier · Backup',
          freeTier: true,
          available: true,
          cooldownSeconds: 0,
        })),
      },
    ];
  }, [aiStatus]);

  const selectableModelIds = useMemo(() => {
    const ids: string[] = [];
    for (const p of providerList) {
      if (p.connected) {
        for (const m of p.models) ids.push(m.id);
      }
    }
    return ids.length > 0 ? ids : ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'];
  }, [providerList]);

  // Layout drawers
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);

  // Thread state
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const [threadTitle, setThreadTitle] = useState('');
  const [threadProject, setThreadProject] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [isTemporary, setIsTemporary] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadSearch, setThreadSearch] = useState('');
  const [threadFilter, setThreadFilter] = useState<ThreadFilter>('all');
  const [projectFilter, setProjectFilter] = useState('');
  const [renamingId, setRenamingId] = useState('');
  const [renameDraft, setRenameDraft] = useState('');

  // Composer & AI options (defaults to Free Tier recommended model)
  const [chatModel, setChatModel] = useState('gemini-3.5-flash-lite');
  const [toolMode, setToolMode] = useState('chat');
  const [webSearch, setWebSearch] = useState(false);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState('');
  const [retryState, setRetryState] = useState<{
    prompt: string;
    history: ChatMessage[];
    atts: ChatAttachment[];
  } | null>(null);
  const [copiedId, setCopiedId] = useState('');

  // Edit user message
  const [editingMsgId, setEditingMsgId] = useState('');
  const [editingMsgText, setEditingMsgText] = useState('');

  // Share modal
  const [shareLoading, setShareLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareCopied, setShareCopied] = useState(false);

  // Voice STT / TTS
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState('');
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Personalization drawer draft
  const [prefLang, setPrefLang] = useState(profile?.aiLanguage || 'auto');
  const [prefStyle, setPrefStyle] = useState<string>(profile?.aiStyle || 'friendly');
  const [prefLength, setPrefLength] = useState<string>(profile?.aiLength || 'balanced');
  const [prefInstructions, setPrefInstructions] = useState(profile?.aiCustomInstructions || '');
  const [prefMemoryEnabled, setPrefMemoryEnabled] = useState(profile?.aiMemoryEnabled !== false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [newMemoryText, setNewMemoryText] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!selectableModelIds.includes(chatModel)) {
      setChatModel(selectableModelIds[0]);
    }
  }, [selectableModelIds, chatModel]);

  useEffect(() => {
    if (!profile) return;
    setPrefLang(profile.aiLanguage || 'auto');
    setPrefStyle(profile.aiStyle || 'friendly');
    setPrefLength(profile.aiLength || 'balanced');
    setPrefInstructions(profile.aiCustomInstructions || '');
    setPrefMemoryEnabled(profile.aiMemoryEnabled !== false);
  }, [profile]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const projects = useMemo(() => {
    const set = new Set<string>();
    for (const t of chatThreads) {
      if (t.project && t.project.trim()) set.add(t.project.trim());
    }
    return Array.from(set).sort();
  }, [chatThreads]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    return [...chatThreads]
      .filter((t) => {
        if (threadFilter === 'archived') return t.isArchived;
        if (threadFilter === 'pinned') return t.isPinned && !t.isArchived;
        return !t.isArchived;
      })
      .filter((t) => (!projectFilter ? true : (t.project || '').trim() === projectFilter))
      .filter((t) => {
        if (!q) return true;
        if (t.title.toLowerCase().includes(q)) return true;
        return t.messages?.some((m) => m.text.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        const ta = new Date(String(a.updatedAt || a.createdAt || 0)).getTime();
        const tb = new Date(String(b.updatedAt || b.createdAt || 0)).getTime();
        return tb - ta;
      });
  }, [chatThreads, threadFilter, projectFilter, threadSearch]);

  const persistMessages = async (
    nextMessages: ChatMessage[],
    overrideId?: string,
    overrideTitle?: string,
    overrideProject?: string
  ) => {
    if (isTemporary || nextMessages.length === 0) return overrideId || activeThreadId;
    const firstUser = nextMessages.find((m) => m.role === 'user');
    const finalTitle =
      overrideTitle ||
      threadTitle ||
      (firstUser ? firstUser.text.replace(/\s+/g, ' ').slice(0, 56) : 'New Chat');
    const currentThread = chatThreads.find((t) => t.id === (overrideId || activeThreadId));
    try {
      const saved = await saveChatThread({
        id: overrideId || activeThreadId || undefined,
        title: finalTitle,
        project: overrideProject !== undefined ? overrideProject : threadProject,
        isPinned: currentThread?.isPinned || false,
        isArchived: currentThread?.isArchived || false,
        model: chatModel,
        messages: nextMessages,
      });
      if (saved) {
        setActiveThreadId(saved.id);
        setThreadTitle(saved.title);
        return saved.id;
      }
    } catch {
      // Keep UI responsive even if vault sync fails transiently
    }
    return overrideId || activeThreadId;
  };

  const handleNewChat = (temp = false) => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveThreadId('');
    setThreadTitle('');
    setThreadProject(projectFilter || '');
    setMessages([]);
    setAttachments([]);
    setError('');
    setRetryState(null);
    setEditingMsgId('');
    setIsTemporary(temp);
    setMobileSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const handleSelectThread = (thread: ChatThread) => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveThreadId(thread.id);
    setThreadTitle(thread.title);
    setThreadProject(thread.project || '');
    setMessages(thread.messages || []);
    setIsTemporary(false);
    setError('');
    setRetryState(null);
    setEditingMsgId('');
    if (thread.model && selectableModelIds.includes(thread.model)) {
      setChatModel(thread.model);
    }
    setMobileSidebarOpen(false);
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: ChatAttachment[] = [];
    for (const file of Array.from(files)) {
      if (attachments.length + next.length >= MAX_ATTACHMENTS) {
        toast(`Maximum ${MAX_ATTACHMENTS} files per message.`, 'warning');
        break;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast(`${file.name} exceeds 12 MB chat attachment limit.`, 'warning');
        continue;
      }
      const mimeType = file.type || 'application/octet-stream';
      const kind = detectAttachmentKind(mimeType, file.name);
      try {
        if (kind === 'text') {
          const textContent = (await file.text()).slice(0, 60000);
          next.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType,
            sizeBytes: file.size,
            kind,
            textContent,
          });
        } else {
          const dataBase64 = await readFileAsBase64(file);
          next.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType,
            sizeBytes: file.size,
            kind,
            dataBase64,
            previewUrl: kind === 'image' ? URL.createObjectURL(file) : undefined,
          });
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : `Failed to attach ${file.name}`, 'error');
      }
    }
    if (next.length > 0) setAttachments((prev) => [...prev, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
  };

  const sendMessage = async (
    rawPrompt: string,
    baseHistory?: ChatMessage[],
    overrideAttachments?: ChatAttachment[]
  ) => {
    const prompt = rawPrompt.trim();
    const activeAttachments = overrideAttachments ?? attachments;
    if ((!prompt && activeAttachments.length === 0) || isStreaming) return;

    const historySource = baseHistory ?? messages;
    const effectivePrompt = prompt || 'Please analyze the attached file(s) and explain clearly.';

    setError('');
    setRetryState(null);
    setIsStreaming(true);

    const userMsg: ChatMessage = {
      id: `m_u_${Date.now()}`,
      role: 'user',
      text: effectivePrompt,
      timestamp: new Date().toISOString(),
      toolMode,
      attachments:
        activeAttachments.length > 0
          ? activeAttachments.map(({ id, name, mimeType, sizeBytes, kind }) => ({
              id,
              name,
              mimeType,
              sizeBytes,
              kind,
            }))
          : undefined,
    };
    const assistantId = `m_a_${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      timestamp: new Date().toISOString(),
      model: chatModel,
      toolMode,
    };

    const nextWithUser = [...historySource, userMsg];
    setMessages([...nextWithUser, placeholderAssistant]);
    setInput('');
    if (!overrideAttachments) setAttachments([]);

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulatedText = '';
    let resolvedModel = chatModel;
    let sources: ChatSource[] = [];
    let wasStopped = false;

    try {
      const token = await getAuthToken().catch(() => '');
      const res = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'VEXORA',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          prompt: effectivePrompt,
          model: chatModel,
          mode: toolMode,
          webSearch,
          history: historySource.map((m) => ({ role: m.role, text: m.text })),
          attachments: activeAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            kind: a.kind,
            dataBase64: a.dataBase64,
            textContent: a.textContent,
          })),
          preferences: {
            language: prefLang,
            style: prefStyle,
            length: prefLength,
            customInstructions: prefInstructions,
          },
          memories: prefMemoryEnabled ? aiMemories.map((m) => m.content) : [],
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream')) {
        if (contentType.includes('application/json')) {
          const errJson = (await res.json()) as { error?: string; message?: string };
          throw new Error(errJson.error || errJson.message || `Request failed (${res.status})`);
        }
        const rawText = await res.text();
        if (rawText.trim().startsWith('<')) {
          throw new Error('The AI service returned an unexpected page instead of a stream. Please try again.');
        }
        throw new Error(rawText.slice(0, 220) || `Request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('Streaming response body unavailable.');
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundaryIdx = buffer.indexOf('\n\n');
        while (boundaryIdx !== -1) {
          const frame = buffer.slice(0, boundaryIdx);
          buffer = buffer.slice(boundaryIdx + 2);
          boundaryIdx = buffer.indexOf('\n\n');

          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length === 0) continue;
          const payloadStr = dataLines.join('\n');
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(payloadStr) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'meta' && typeof payload.model === 'string') {
            resolvedModel = payload.model;
            if (typeof payload.fallbackFrom === 'string' && payload.fallbackFrom !== payload.model) {
              toast(
                `${payload.fallbackFrom} തിരക്കിലായതിനാൽ ${payload.model} (Free Tier) ലേക്ക് മാറ്റി.`,
                'info'
              );
            }
          } else if (eventName === 'delta' && typeof payload.text === 'string') {
            accumulatedText += payload.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: accumulatedText, model: resolvedModel } : m
              )
            );
          } else if (eventName === 'done') {
            if (typeof payload.model === 'string') resolvedModel = payload.model;
            if (Array.isArray(payload.sources)) {
              sources = payload.sources as ChatSource[];
            }
          } else if (eventName === 'error') {
            throw new Error(typeof payload.error === 'string' ? payload.error : 'AI stream error.');
          }
        }
      }

      if (!accumulatedText.trim()) {
        throw new Error('The AI model returned an empty response. Please try again.');
      }

      const finalAssistant: ChatMessage = {
        ...placeholderAssistant,
        text: accumulatedText,
        model: resolvedModel,
        ...(sources.length > 0 ? { sources } : {}),
      };
      const completedMessages = [...nextWithUser, finalAssistant];
      setMessages(completedMessages);
      await persistMessages(completedMessages);

      void recordAiGeneration({
        kind: 'chat',
        model: resolvedModel,
        prompt: effectivePrompt,
        outputSummary: accumulatedText.slice(0, 1000),
        status: 'completed',
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        wasStopped = true;
        if (accumulatedText.trim()) {
          const stoppedAssistant: ChatMessage = {
            ...placeholderAssistant,
            text: accumulatedText,
            model: resolvedModel,
            stopped: true,
          };
          const partial = [...nextWithUser, stoppedAssistant];
          setMessages(partial);
          await persistMessages(partial);
        } else {
          setMessages(historySource);
        }
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to reach VEXORA AI right now.';
        setError(msg);
        setRetryState({ prompt: effectivePrompt, history: historySource, atts: activeAttachments });
        setMessages(historySource);
        void recordAiGeneration({
          kind: 'chat',
          model: chatModel,
          prompt: effectivePrompt,
          status: 'failed',
          outputSummary: msg,
        });
      }
    } finally {
      if (!wasStopped) abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      toast('Clipboard permission blocked.', 'warning');
    }
  };

  const handleRegenerate = () => {
    if (isStreaming || messages.length < 2) return;
    const lastIdx = messages.length - 1;
    if (messages[lastIdx].role !== 'assistant') return;
    const lastUser = messages[lastIdx - 1];
    if (!lastUser || lastUser.role !== 'user') return;
    void sendMessage(lastUser.text, messages.slice(0, lastIdx - 1), []);
  };

  const handleContinue = () => {
    if (isStreaming || messages.length === 0) return;
    void sendMessage('Please continue from where you stopped, in the same language and tone.', messages, []);
  };

  const handleFeedback = async (msgId: string, fb: 'like' | 'dislike') => {
    const next = messages.map((m) =>
      m.id === msgId ? { ...m, feedback: m.feedback === fb ? undefined : fb } : m
    );
    setMessages(next);
    if (!isTemporary && activeThreadId) {
      await persistMessages(next);
    }
  };

  const handleEditSave = (idx: number) => {
    const cleaned = editingMsgText.trim();
    if (!cleaned) return;
    setEditingMsgId('');
    setEditingMsgText('');
    void sendMessage(cleaned, messages.slice(0, idx), []);
  };

  const handleVoiceToggle = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast('Voice input is not supported in this browser. Try Chrome or Edge.', 'warning');
      return;
    }
    const rec = new SpeechRec();
    const langEntry = AI_LANGUAGES.find((l) => l.id === prefLang);
    rec.lang = langEntry?.speechCode || 'en-US';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => {
      setIsListening(false);
      toast('Could not capture voice input. Check microphone permissions.', 'warning');
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleSpeakToggle = (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast('Read-aloud is not supported in this browser.', 'warning');
      return;
    }
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId('');
      return;
    }
    window.speechSynthesis.cancel();
    const plain = msg.text.replace(/```[\s\S]*?```/g, ' code block ').replace(/[#*_`>~]/g, '');
    const utter = new SpeechSynthesisUtterance(plain);
    utter.lang = detectSpeechLang(msg.text, prefLang);
    utter.onend = () => setSpeakingMsgId('');
    utter.onerror = () => setSpeakingMsgId('');
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const handleShareChat = async () => {
    if (messages.length === 0 || shareLoading) return;
    setShareLoading(true);
    setShareCopied(false);
    try {
      const res = await safeFetchJson<{ token: string }>('/api/ai/share-thread', {
        method: 'POST',
        body: {
          title: threadTitle || messages[0]?.text.slice(0, 60) || 'VEXORA AI Chat',
          messages: messages.map(({ role, text, timestamp, model }) => ({
            role,
            text,
            timestamp,
            model,
          })),
        },
      });
      const url = `${window.location.origin}/?chatShare=${encodeURIComponent(res.token)}`;
      setShareUrl(url);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to share chat.', 'error');
    } finally {
      setShareLoading(false);
    }
  };

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    try {
      await updateProfileSettings({
        aiLanguage: prefLang,
        aiStyle: prefStyle as 'friendly' | 'casual' | 'formal' | 'professional' | 'creative',
        aiLength: prefLength as 'concise' | 'balanced' | 'detailed',
        aiCustomInstructions: prefInstructions.trim().slice(0, 1200),
        aiMemoryEnabled: prefMemoryEnabled,
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryText.trim()) return;
    await addAiMemory(newMemoryText);
    setNewMemoryText('');
    toast('Memory saved', 'success');
  };

  const commitTitleRename = async () => {
    const cleaned = titleDraft.trim();
    setEditingTitle(false);
    if (!cleaned || !activeThreadId) return;
    setThreadTitle(cleaned);
    await updateChatThread(activeThreadId, { title: cleaned });
  };

  const commitSidebarRename = async (id: string) => {
    const cleaned = renameDraft.trim();
    setRenamingId('');
    if (!cleaned) return;
    await updateChatThread(id, { title: cleaned });
    if (id === activeThreadId) setThreadTitle(cleaned);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0C0C0C]">
      <div className="p-3 space-y-2 border-b border-[#222222]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleNewChat(false)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#FFD000] text-[#080808] text-xs font-bold hover:bg-[#FFE047] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
          <button
            type="button"
            onClick={() => handleNewChat(true)}
            title="Temporary Chat (not saved to history)"
            className={`px-2.5 py-2 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors ${
              isTemporary
                ? 'border-[#FFD000] bg-[#FFD000]/15 text-[#FFD000]'
                : 'border-[#292929] bg-[#141414] text-neutral-400 hover:text-white'
            }`}
          >
            Temp
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={threadSearch}
            onChange={(e) => setThreadSearch(e.target.value)}
            placeholder="Search chats..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#141414] border border-[#242424] text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FFD000]"
          />
        </div>

        <div className="flex items-center gap-1 text-[10px]">
          {(['all', 'pinned', 'archived'] as ThreadFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setThreadFilter(f)}
              className={`flex-1 py-1 rounded-md uppercase tracking-wider font-semibold cursor-pointer ${
                threadFilter === f
                  ? 'bg-[#222222] text-[#FFD000]'
                  : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {projects.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setProjectFilter('')}
              className={`px-2 py-0.5 rounded-md text-[10px] whitespace-nowrap cursor-pointer ${
                !projectFilter
                  ? 'bg-[#FFD000]/15 text-[#FFD000] border border-[#FFD000]/30'
                  : 'bg-[#161616] text-neutral-400 border border-[#242424]'
              }`}
            >
              All projects
            </button>
            {projects.map((proj) => (
              <button
                key={proj}
                type="button"
                onClick={() => setProjectFilter(proj)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] whitespace-nowrap cursor-pointer ${
                  projectFilter === proj
                    ? 'bg-[#FFD000]/15 text-[#FFD000] border border-[#FFD000]/30'
                    : 'bg-[#161616] text-neutral-400 border border-[#242424]'
                }`}
              >
                <FolderOpen className="w-2.5 h-2.5" />
                {proj}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredThreads.length === 0 ? (
          <p className="text-[11px] text-neutral-500 text-center px-3 py-8 leading-relaxed">
            {threadSearch
              ? 'No matching conversations.'
              : threadFilter === 'archived'
                ? 'No archived chats.'
                : 'Start chatting in Malayalam, Manglish, English, or any language — your threads stay saved here.'}
          </p>
        ) : (
          filteredThreads.map((t) => {
            const active = activeThreadId === t.id && !isTemporary;
            return (
              <div
                key={t.id}
                className={`group rounded-xl border transition-colors ${
                  active
                    ? 'bg-[#FFD000]/12 border-[#FFD000]/40'
                    : 'bg-transparent border-transparent hover:bg-[#151515] hover:border-[#252525]'
                }`}
              >
                {renamingId === t.id ? (
                  <div className="p-2 flex items-center gap-1">
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitSidebarRename(t.id);
                        if (e.key === 'Escape') setRenamingId('');
                      }}
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-[#080808] border border-[#FFD000] text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void commitSidebarRename(t.id)}
                      className="p-1 text-[#FFD000] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-1 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => handleSelectThread(t)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        {t.isPinned && <Pin className="w-3 h-3 text-[#FFD000] shrink-0" />}
                        <span className="text-xs font-medium text-neutral-100 truncate">
                          {t.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-neutral-500 mt-0.5 font-mono">
                        <span>{t.messages?.length || 0} msgs</span>
                        {t.project && <span className="truncate text-[#FFD000]/80">· {t.project}</span>}
                      </div>
                    </button>
                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0 pt-0.5">
                      <button
                        type="button"
                        title="Rename"
                        onClick={() => {
                          setRenamingId(t.id);
                          setRenameDraft(t.title);
                        }}
                        className="p-1 text-neutral-400 hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title={t.isPinned ? 'Unpin' : 'Pin'}
                        onClick={() => void updateChatThread(t.id, { isPinned: !t.isPinned })}
                        className="p-1 text-neutral-400 hover:text-[#FFD000] cursor-pointer"
                      >
                        {t.isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        title={t.isArchived ? 'Unarchive' : 'Archive'}
                        onClick={() => void updateChatThread(t.id, { isArchived: !t.isArchived })}
                        className="p-1 text-neutral-400 hover:text-sky-400 cursor-pointer"
                      >
                        <Archive className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => {
                          void deleteChatThread(t.id);
                          if (activeThreadId === t.id) handleNewChat(false);
                        }}
                        className="p-1 text-neutral-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="p-2.5 border-t border-[#222222] text-[10px] text-neutral-500 flex items-center justify-between">
        <span className="truncate">
          {aiMemories.length} memor{aiMemories.length === 1 ? 'y' : 'ies'} saved
        </span>
        <button
          type="button"
          onClick={() => setSettingsDrawerOpen(true)}
          className="text-[#FFD000] hover:underline cursor-pointer"
        >
          Personalize
        </button>
      </div>
    </div>
  );

  return (
    <div className="rounded-2xl border border-[#292929] bg-[#0F0F0F] flex h-[calc(100vh-12rem)] min-h-[640px] max-h-[860px] overflow-hidden relative">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside className="hidden md:flex w-64 shrink-0 border-r border-[#242424] flex-col">
          {renderSidebarContent()}
        </aside>
      )}

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div className="w-72 max-w-[82vw] h-full border-r border-[#292929] shadow-2xl">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-black/70"
            onClick={() => setMobileSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#111111]">
        {/* Top Toolbar */}
        <div className="px-3 sm:px-4 py-2.5 border-b border-[#242424] bg-[#0D0D0D] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) setMobileSidebarOpen(true);
                else setSidebarOpen((v) => !v);
              }}
              className="p-1.5 rounded-lg border border-[#262626] bg-[#141414] text-neutral-300 hover:text-[#FFD000] cursor-pointer"
              title="Toggle chat history"
            >
              <Menu className="w-4 h-4" />
            </button>

            {editingTitle ? (
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void commitTitleRename()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitTitleRename();
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
                className="px-2 py-1 rounded bg-[#080808] border border-[#FFD000] text-sm font-semibold text-white focus:outline-none min-w-[140px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!activeThreadId) return;
                  setTitleDraft(threadTitle);
                  setEditingTitle(true);
                }}
                className="flex items-center gap-1.5 min-w-0 text-left group cursor-pointer"
                title={activeThreadId ? 'Click to rename' : 'VEXORA AI'}
              >
                <span className="text-sm font-display font-bold text-white truncate">
                  {threadTitle || 'VEXORA AI'}
                </span>
                {activeThreadId && (
                  <Edit3 className="w-3 h-3 text-neutral-500 opacity-0 group-hover:opacity-100 shrink-0" />
                )}
              </button>
            )}

            {isTemporary && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-semibold uppercase tracking-wider shrink-0">
                Temporary
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Truthful Free Tier Model Selector */}
            <div className="flex items-center gap-1.5">
              <span
                className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold uppercase tracking-wider shrink-0"
                title="Only free-tier Gemini models are used. Paid billing is never required."
              >
                Free Tier
              </span>
              <select
                aria-label="Select AI model"
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value)}
                className="rounded-lg bg-[#161616] border border-[#2A2A2A] px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#FFD000] max-w-[190px] sm:max-w-[260px]"
              >
                {providerList.map((provider) => (
                  <optgroup
                    key={provider.id}
                    label={provider.connected ? provider.name : `${provider.name} (Disabled / Not configured)`}
                  >
                    {provider.models.map((m) => (
                      <option key={m.id} value={m.id} disabled={!provider.connected}>
                        {m.label}
                        {!provider.connected
                          ? ' — unavailable'
                          : m.cooldownSeconds && m.cooldownSeconds > 0
                            ? ` (Limit cooldown ~${m.cooldownSeconds > 60 ? `${Math.ceil(m.cooldownSeconds / 60)}m` : `${m.cooldownSeconds}s`})`
                            : m.id === 'gemini-3.5-flash-lite'
                              ? ' (Recommended)'
                              : m.id === 'gemini-helium'
                                ? ' (20/day)'
                                : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => void handleShareChat()}
                disabled={shareLoading}
                title="Create read-only share link"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#262626] bg-[#141414] text-xs text-neutral-300 hover:text-[#FFD000] hover:border-[#FFD000]/40 cursor-pointer"
              >
                {shareLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span className="hidden lg:inline">Share</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsDrawerOpen((v) => !v)}
              title="Language, Personality & Memory"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                settingsDrawerOpen
                  ? 'border-[#FFD000]/60 bg-[#FFD000]/15 text-[#FFD000]'
                  : 'border-[#262626] bg-[#141414] text-neutral-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Customize</span>
            </button>
          </div>
        </div>

        {/* Share URL Banner */}
        {shareUrl && (
          <div className="px-4 py-2 bg-[#FFD000]/10 border-b border-[#FFD000]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="w-3.5 h-3.5 text-[#FFD000] shrink-0" />
              <span className="text-neutral-200 truncate font-mono">{shareUrl}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(shareUrl);
                  setShareCopied(true);
                  window.setTimeout(() => setShareCopied(false), 1800);
                }}
                className="px-2.5 py-1 rounded-md bg-[#FFD000] text-[#080808] font-bold text-[11px] cursor-pointer"
              >
                {shareCopied ? 'Copied!' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={() => setShareUrl('')}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-8">
              <div className="w-14 h-14 rounded-2xl bg-[#FFD000]/12 border border-[#FFD000]/35 flex items-center justify-center text-[#FFD000] mb-4">
                <Sparkles className="w-7 h-7" />
              </div>
              <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#FFD000]">
                VEXORA AI – Think Smarter. Create Faster.
              </p>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-white mt-2">
                Your friend. Your creative partner. Your language.
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 mt-2 max-w-lg leading-relaxed">
                Chat naturally in Malayalam, Manglish, English, Hindi, Arabic, Tamil, or any language worldwide. Upload images, PDFs, audio, or spreadsheets, search the web live, and save every conversation automatically.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6 w-full text-left">
                {STARTER_PROMPTS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => void sendMessage(sp.label)}
                    className="group p-3.5 rounded-xl border border-[#262626] bg-[#161616] hover:border-[#FFD000]/50 hover:bg-[#1B1B1B] transition-colors flex items-start justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-medium text-white group-hover:text-[#FFD000] transition-colors">
                        {sp.label}
                      </div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">{sp.hint}</div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-neutral-600 group-hover:text-[#FFD000] shrink-0 mt-1" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((m, idx) => {
                const isLastAssistant = m.role === 'assistant' && idx === messages.length - 1;
                const isCurrentlyStreamingMsg = isStreaming && isLastAssistant;

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1.5 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    {m.role === 'user' ? (
                      editingMsgId === m.id ? (
                        <div className="w-full max-w-[88%] rounded-2xl border border-[#FFD000]/60 bg-[#181818] p-3 space-y-2">
                          <textarea
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            rows={3}
                            className="w-full bg-[#0D0D0D] border border-[#292929] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FFD000] resize-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId('')}
                              className="px-3 py-1 rounded-lg border border-[#292929] text-xs text-neutral-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditSave(idx)}
                              className="px-3 py-1 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer"
                            >
                              Save & Send
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 bg-[#FFD000] text-[#080808] text-sm font-medium whitespace-pre-wrap leading-relaxed">
                          {m.attachments && m.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {m.attachments.map((att) => (
                                <span
                                  key={att.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/15 text-[#080808] text-[11px] font-medium"
                                >
                                  <FileText className="w-3 h-3" />
                                  {att.name}
                                </span>
                              ))}
                            </div>
                          )}
                          {m.text}
                        </div>
                      )
                    ) : (
                      <div className="w-full rounded-2xl border border-[#262626] bg-[#161616] px-4 py-3.5">
                        {isCurrentlyStreamingMsg && !m.text ? (
                          <div className="flex items-center gap-2 text-xs text-neutral-400">
                            <Loader2 className="w-4 h-4 animate-spin text-[#FFD000]" />
                            Thinking...
                          </div>
                        ) : (
                          <MarkdownMessage
                            content={m.text}
                            isStreaming={isCurrentlyStreamingMsg}
                          />
                        )}

                        {m.stopped && (
                          <p className="text-[10px] font-mono text-amber-400 mt-2">
                            Generation stopped by user.
                          </p>
                        )}

                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-[#262626]">
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                              <Globe className="w-3 h-3 text-[#FFD000]" />
                              Sources
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {m.sources.map((src, sIdx) => (
                                <a
                                  key={`${src.url}_${sIdx}`}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E0E0E] border border-[#292929] text-[11px] text-neutral-200 hover:border-[#FFD000]/50 hover:text-[#FFD000] transition-colors"
                                >
                                  <span className="max-w-[180px] truncate">{src.title}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Message Action Row */}
                    <div className="flex flex-wrap items-center gap-2 px-1 text-[10px] text-neutral-500">
                      <span className="font-mono">{formatTimeShort(m.timestamp)}</span>
                      {m.role === 'user' && !isStreaming && editingMsgId !== m.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(m.id);
                            setEditingMsgText(m.text);
                          }}
                          className="inline-flex items-center gap-1 text-neutral-400 hover:text-[#FFD000] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                      )}
                      {m.role === 'assistant' && !isCurrentlyStreamingMsg && m.text && (
                        <>
                          {m.model && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-neutral-400">{m.model}</span>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopy(m.id, m.text)}
                            className="inline-flex items-center gap-1 text-neutral-400 hover:text-[#FFD000] cursor-pointer"
                          >
                            {copiedId === m.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSpeakToggle(m)}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              speakingMsgId === m.id
                                ? 'text-[#FFD000]'
                                : 'text-neutral-400 hover:text-[#FFD000]'
                            }`}
                            title="Read aloud"
                          >
                            {speakingMsgId === m.id ? (
                              <VolumeX className="w-3 h-3" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            {speakingMsgId === m.id ? 'Stop' : 'Listen'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFeedback(m.id, 'like')}
                            className={`p-0.5 cursor-pointer ${
                              m.feedback === 'like'
                                ? 'text-emerald-400'
                                : 'text-neutral-500 hover:text-emerald-400'
                            }`}
                            title="Good response"
                          >
                            <ThumbsUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFeedback(m.id, 'dislike')}
                            className={`p-0.5 cursor-pointer ${
                              m.feedback === 'dislike'
                                ? 'text-red-400'
                                : 'text-neutral-500 hover:text-red-400'
                            }`}
                            title="Needs improvement"
                          >
                            <ThumbsDown className="w-3 h-3" />
                          </button>
                          {isLastAssistant && (
                            <>
                              <button
                                type="button"
                                onClick={handleRegenerate}
                                className="inline-flex items-center gap-1 text-neutral-400 hover:text-[#FFD000] cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Regenerate
                              </button>
                              <button
                                type="button"
                                onClick={handleContinue}
                                className="inline-flex items-center gap-1 text-neutral-400 hover:text-[#FFD000] cursor-pointer"
                              >
                                Continue
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mx-4 sm:mx-6 mb-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-100 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-[#FFD000] shrink-0 mt-0.5" />
              <span className="break-words leading-relaxed">{error}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {chatModel !== 'gemini-3.5-flash-lite' && (
                <button
                  type="button"
                  onClick={() => {
                    setChatModel('gemini-3.5-flash-lite');
                    toast('Switched to Gemini 3.5 Flash Lite (Free Tier)', 'info');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold hover:bg-[#FFE047] cursor-pointer"
                >
                  Switch to Flash Lite
                </button>
              )}
              {retryState && (
                <button
                  type="button"
                  onClick={() =>
                    void sendMessage(retryState.prompt, retryState.history, retryState.atts)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-[#242424] bg-[#0D0D0D] px-3 sm:px-5 py-3">
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Quick Controls Row */}
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Assistant mode"
                value={toolMode}
                onChange={(e) => setToolMode(e.target.value)}
                className="rounded-lg bg-[#161616] border border-[#292929] px-2 py-1 text-[11px] text-neutral-200 focus:outline-none focus:border-[#FFD000]"
              >
                {AI_TOOL_MODES.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    {tm.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setWebSearch((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                  webSearch
                    ? 'border-[#FFD000] bg-[#FFD000]/15 text-[#FFD000]'
                    : 'border-[#292929] bg-[#161616] text-neutral-400 hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3" />
                Web Search
              </button>

              <span className="text-[10px] text-neutral-500 ml-auto hidden sm:inline">
                {AI_LANGUAGES.find((l) => l.id === prefLang)?.label || 'Auto Detect'}
              </span>
            </div>

            {/* Pending Attachments */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg bg-[#181818] border border-[#2C2C2C] text-[11px] text-neutral-200 max-w-[240px]"
                  >
                    {att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-5 h-5 rounded object-cover shrink-0"
                      />
                    ) : (
                      <AttachmentIcon kind={att.kind} />
                    )}
                    <span className="truncate">{att.name}</span>
                    <span className="text-[9px] text-neutral-500 font-mono shrink-0">
                      {formatBytes(att.sizeBytes, 0)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      className="text-neutral-500 hover:text-red-400 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Input Box */}
            <div className="rounded-2xl border border-[#2C2C2C] bg-[#151515] focus-within:border-[#FFD000]/70 transition-colors flex items-end gap-1.5 p-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.json,.js,.ts,.tsx,.py,.html,.css,.sql,.xml"
                onChange={(e) => void handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach images, PDFs, Office docs, audio, or video (max 12 MB each)"
                className="p-2 rounded-xl text-neutral-400 hover:text-[#FFD000] hover:bg-[#222222] transition-colors cursor-pointer shrink-0"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                  }
                }}
                rows={1}
                placeholder="Ask anything in Malayalam, Manglish, English, or any language..."
                className="flex-1 max-h-36 min-h-[38px] resize-none bg-transparent py-2 px-1.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none leading-relaxed"
              />

              <button
                type="button"
                onClick={handleVoiceToggle}
                title={isListening ? 'Stop listening' : 'Voice input'}
                className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                  isListening
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                    : 'text-neutral-400 hover:text-[#FFD000] hover:bg-[#222222]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  title="Stop generation"
                  className="p-2 rounded-xl bg-red-500 text-white hover:bg-red-400 transition-colors cursor-pointer shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendMessage(input)}
                  disabled={!input.trim() && attachments.length === 0}
                  title="Send message"
                  className="p-2 rounded-xl bg-[#FFD000] text-[#080808] hover:bg-[#FFE047] disabled:opacity-35 transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Personalization & Memory Drawer */}
      {settingsDrawerOpen && (
        <aside className="absolute right-0 top-0 bottom-0 w-80 max-w-[92vw] z-30 border-l border-[#292929] bg-[#0D0D0D] shadow-2xl flex flex-col">
          <div className="px-4 py-3 border-b border-[#242424] flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-white">
              <Brain className="w-4 h-4 text-[#FFD000]" />
              Personalization & Memory
            </div>
            <button
              type="button"
              onClick={() => setSettingsDrawerOpen(false)}
              className="p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
            {/* Project Tag for current thread */}
            {activeThreadId && (
              <div className="space-y-1.5">
                <label className="uppercase tracking-wider text-neutral-400 text-[10px] font-semibold">
                  Thread Project / Folder
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={threadProject}
                    onChange={(e) => setThreadProject(e.target.value)}
                    placeholder="e.g. Branding, Reels, Study"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#161616] border border-[#292929] text-white focus:outline-none focus:border-[#FFD000]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void updateChatThread(activeThreadId, { project: threadProject.trim() });
                      toast('Project updated', 'success');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#222222] text-[#FFD000] font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Preferences */}
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="uppercase tracking-wider text-neutral-400 text-[10px] font-semibold">
                  Preferred Language
                </label>
                <select
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#161616] border border-[#292929] text-white focus:outline-none focus:border-[#FFD000]"
                >
                  {AI_LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="uppercase tracking-wider text-neutral-400 text-[10px] font-semibold">
                  Personality Style
                </label>
                <select
                  value={prefStyle}
                  onChange={(e) => setPrefStyle(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#161616] border border-[#292929] text-white focus:outline-none focus:border-[#FFD000]"
                >
                  {AI_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="uppercase tracking-wider text-neutral-400 text-[10px] font-semibold">
                  Response Length
                </label>
                <select
                  value={prefLength}
                  onChange={(e) => setPrefLength(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#161616] border border-[#292929] text-white focus:outline-none focus:border-[#FFD000]"
                >
                  <option value="concise">Concise</option>
                  <option value="balanced">Balanced (Default)</option>
                  <option value="detailed">Detailed</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="uppercase tracking-wider text-neutral-400 text-[10px] font-semibold">
                  Custom Instructions
                </label>
                <textarea
                  value={prefInstructions}
                  onChange={(e) => setPrefInstructions(e.target.value)}
                  rows={3}
                  placeholder="Tell VEXORA AI how to help you best..."
                  className="w-full px-2.5 py-2 rounded-lg bg-[#161616] border border-[#292929] text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000]"
                />
              </div>

              <label className="flex items-center gap-2 text-neutral-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefMemoryEnabled}
                  onChange={(e) => setPrefMemoryEnabled(e.target.checked)}
                  className="accent-[#FFD000] w-3.5 h-3.5"
                />
                Use saved memories in chats
              </label>

              <button
                type="button"
                disabled={savingPrefs}
                onClick={() => void handleSavePrefs()}
                className="w-full py-2 rounded-lg bg-[#FFD000] text-[#080808] font-bold hover:bg-[#FFE047] disabled:opacity-50 cursor-pointer"
              >
                {savingPrefs ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>

            {/* Memories */}
            <div className="pt-4 border-t border-[#222222] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="uppercase tracking-wider text-neutral-400 text-[10px] font-semibold">
                  Saved Memories ({aiMemories.length})
                </span>
                {aiMemories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      void clearAiMemories();
                      toast('All memories cleared', 'info');
                    }}
                    className="text-[10px] text-red-400 hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <form onSubmit={(e) => void handleAddMemory(e)} className="flex gap-1.5">
                <input
                  type="text"
                  value={newMemoryText}
                  onChange={(e) => setNewMemoryText(e.target.value)}
                  placeholder="e.g. Call me boss, reply in Manglish..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#161616] border border-[#292929] text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg bg-[#222222] text-[#FFD000] font-semibold cursor-pointer"
                >
                  Add
                </button>
              </form>

              {aiMemories.length === 0 ? (
                <p className="text-[11px] text-neutral-500">
                  No memories yet. Add facts or style notes so VEXORA AI remembers them across chats.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {aiMemories.map((mem) => (
                    <li
                      key={mem.id}
                      className="flex items-start justify-between gap-2 p-2 rounded-lg bg-[#161616] border border-[#242424]"
                    >
                      <span className="text-neutral-200 leading-snug">{mem.content}</span>
                      <button
                        type="button"
                        onClick={() => void deleteAiMemory(mem.id)}
                        className="text-neutral-500 hover:text-red-400 cursor-pointer shrink-0"
                        title="Delete memory"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
