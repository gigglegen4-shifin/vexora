import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  FileSearch,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Save,
  Sparkles,
  Video,
  Wand2,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { safeFetchJson } from '../../lib/safeFetchJson';
import { formatTimestamp } from '../../types/vexora';
import { VexoraChatView } from '../ai/VexoraChatView';

type StudioTab = 'chat' | 'image' | 'video' | 'prompt' | 'analyze' | 'history';

const PROMPT_MODES = [
  { id: 'improve', label: 'Improve Prompt' },
  { id: 'expand', label: 'Expand Detail' },
  { id: 'cinematic', label: 'Cinematic Style' },
  { id: 'realistic', label: 'Photorealistic' },
  { id: 'animation', label: 'Animation Style' },
  { id: 'marketing', label: 'Marketing Hook' },
  { id: 'rewrite', label: 'Clean Rewrite' },
];

export function AiStudioPage() {
  const {
    aiStatus,
    aiGenerations,
    mediaItems,
    recordAiGeneration,
    createPrompt,
    enqueueUploads,
    toast,
  } = useVexora();

  const [tab, setTab] = useState<StudioTab>('chat');

  // Image generation state
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgModel, setImgModel] = useState('gemini-3.1-flash-lite-image');
  const [imgAspect, setImgAspect] = useState('1:1');
  const [imgSize, setImgSize] = useState('1K');
  const [imgResult, setImgResult] = useState<{ mimeType: string; dataBase64: string; prompt: string } | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState('');

  // Video generation state
  const [vidPrompt, setVidPrompt] = useState('');
  const [vidAspect, setVidAspect] = useState<'16:9' | '9:16'>('16:9');
  const [vidDuration, setVidDuration] = useState('6s');
  const [vidResult, setVidResult] = useState<{ mimeType: string; dataBase64: string; prompt: string } | null>(null);
  const [vidLoading, setVidLoading] = useState(false);
  const [vidError, setVidError] = useState('');

  // Prompt assistant state
  const [rawPrompt, setRawPrompt] = useState('');
  const [promptMode, setPromptMode] = useState('cinematic');
  const [promptOutput, setPromptOutput] = useState('');
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptError, setPromptError] = useState('');

  // File analyzer state
  const [selectedFileId, setSelectedFileId] = useState('');
  const [analyzeQuestion, setAnalyzeQuestion] = useState('Summarize the key points, visual details, and takeaways of this file.');
  const [analyzeOutput, setAnalyzeOutput] = useState('');
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');

  const analyzableFiles = mediaItems.filter(
    (m) =>
      !m.isTrashed &&
      (m.category === 'image' ||
        m.mimeType === 'application/pdf' ||
        m.mimeType.startsWith('text/') ||
        m.mimeType.includes('officedocument'))
  );

  const handleGenerateImage = async () => {
    const p = imgPrompt.trim();
    if (!p || imgLoading) return;
    setImgError('');
    setImgLoading(true);
    setImgResult(null);
    try {
      const json = await safeFetchJson<{ mimeType?: string; dataBase64?: string; model?: string }>(
        '/api/ai/image',
        {
          method: 'POST',
          body: { prompt: p, model: imgModel, aspectRatio: imgAspect, imageSize: imgSize },
        }
      );
      if (!json.dataBase64) throw new Error('No image data returned by the model.');
      setImgResult({ mimeType: json.mimeType || 'image/png', dataBase64: json.dataBase64, prompt: p });
      await recordAiGeneration({
        kind: 'image',
        model: json.model || imgModel,
        prompt: p,
        outputSummary: `Generated ${imgAspect} image`,
        status: 'completed',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image generation unavailable.';
      setImgError(msg);
      await recordAiGeneration({ kind: 'image', model: imgModel, prompt: p, status: 'failed', outputSummary: msg });
    } finally {
      setImgLoading(false);
    }
  };

  const handleGenerateVideo = async () => {
    const p = vidPrompt.trim();
    if (!p || vidLoading) return;
    setVidError('');
    setVidLoading(true);
    setVidResult(null);
    try {
      const json = await safeFetchJson<{ mimeType?: string; dataBase64?: string; model?: string }>(
        '/api/ai/video',
        {
          method: 'POST',
          body: { prompt: p, aspectRatio: vidAspect, duration: vidDuration },
        }
      );
      if (!json.dataBase64) throw new Error('No video data returned by the model.');
      setVidResult({ mimeType: json.mimeType || 'video/mp4', dataBase64: json.dataBase64, prompt: p });
      await recordAiGeneration({
        kind: 'video',
        model: json.model || 'gemini-omni-1.2-flash',
        prompt: p,
        outputSummary: `Generated ${vidAspect} ${vidDuration} video`,
        status: 'completed',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video generation unavailable.';
      setVidError(msg);
      await recordAiGeneration({ kind: 'video', model: 'gemini-omni-1.2-flash', prompt: p, status: 'failed', outputSummary: msg });
    } finally {
      setVidLoading(false);
    }
  };

  const handlePromptAssist = async () => {
    const p = rawPrompt.trim();
    if (!p || promptLoading) return;
    setPromptError('');
    setPromptLoading(true);
    try {
      const modeLabel = PROMPT_MODES.find((m) => m.id === promptMode)?.label || 'Improve Prompt';
      const json = await safeFetchJson<{ text?: string; model?: string }>('/api/ai/chat', {
        method: 'POST',
        body: {
          model: 'gemini-3.5-flash-lite',
          systemInstruction:
            'You are a master AI prompt engineer for image and video generation. Return one crisp, ready-to-use enhanced prompt without extra chatter.',
          prompt: `Task: ${modeLabel}.\nOriginal prompt: ${p}`,
        },
      });
      setPromptOutput(json.text || '');
      await recordAiGeneration({
        kind: 'prompt',
        model: json.model || 'gemini-3.5-flash-lite',
        prompt: p,
        outputSummary: json.text,
        status: 'completed',
      });
    } catch (err) {
      setPromptError(err instanceof Error ? err.message : 'Unable to optimize prompt.');
    } finally {
      setPromptLoading(false);
    }
  };

  const handleAnalyzeFile = async () => {
    const target = analyzableFiles.find((m) => m.id === selectedFileId);
    if (!target || analyzeLoading) return;
    setAnalyzeError('');
    setAnalyzeLoading(true);
    setAnalyzeOutput('');
    try {
      const fileId = target.storageKey.split('/').pop() || '';
      const json = await safeFetchJson<{ text?: string; model?: string }>('/api/ai/analyze', {
        method: 'POST',
        body: { fileId, question: analyzeQuestion },
      });
      setAnalyzeOutput(json.text || '');
      await recordAiGeneration({
        kind: 'analyze',
        model: json.model || 'gemini-3.5-flash-lite',
        prompt: `${target.name}: ${analyzeQuestion}`,
        outputSummary: json.text?.slice(0, 1000),
        status: 'completed',
      });
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzeLoading(false);
    }
  };

  const saveBase64ToVault = (dataBase64: string, mimeType: string, kind: 'image' | 'video', promptText: string) => {
    const binary = atob(dataBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ext = mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('mp4') ? 'mp4' : 'png';
    const file = new File([bytes], `vexora-ai-${kind}-${Date.now()}.${ext}`, { type: mimeType });
    enqueueUploads([file], '', kind === 'image' ? 'ai_image' : 'ai_video', promptText);
    toast(`Saving AI ${kind} to your cloud vault…`, 'success');
  };

  const tabs: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'chat', label: 'AI Chat', icon: MessageSquare },
    { id: 'image', label: 'AI Image', icon: ImageIcon },
    { id: 'video', label: 'AI Video', icon: Video },
    { id: 'prompt', label: 'Prompt Assistant', icon: Wand2 },
    { id: 'analyze', label: 'Analyze Files', icon: FileSearch },
    { id: 'history', label: 'History', icon: Sparkles },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">VEXORA AI Studio</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Generate ideas, prompts, images, videos, and document insights backed directly by live Gemini API routes.
          </p>
        </div>
        {aiStatus && !aiStatus.configured && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Configure GEMINI_API_KEY in Settings &gt; Secrets to enable live AI generation.</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#151515] border border-[#292929] w-fit">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                active ? 'bg-[#FFD000] text-[#080808]' : 'text-neutral-300 hover:text-white hover:bg-[#1E1E1E]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* AI CHAT */}
      {tab === 'chat' && <VexoraChatView />}

      {/* AI IMAGE */}
      {tab === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">Text-to-Image Generator</h2>
            <textarea
              rows={5}
              value={imgPrompt}
              onChange={(e) => setImgPrompt(e.target.value)}
              placeholder="Describe lighting, camera angle, subject, mood, and palette…"
              className="w-full rounded-xl bg-[#0D0D0D] border border-[#292929] p-3 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Model</label>
                <select value={imgModel} onChange={(e) => setImgModel(e.target.value)} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white">
                  <option value="gemini-3.1-flash-lite-image">Flash Lite Image</option>
                  <option value="gemini-nano-banana-3">Nano Banana 3 (HD)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Aspect Ratio</label>
                <select value={imgAspect} onChange={(e) => setImgAspect(e.target.value)} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white">
                  {['1:1', '16:9', '9:16', '4:3', '3:4', '4:5'].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
            {imgModel === 'gemini-nano-banana-3' && (
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Quality</label>
                <select value={imgSize} onChange={(e) => setImgSize(e.target.value)} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white">
                  <option value="1K">1K</option>
                  <option value="2K">2K</option>
                  <option value="4K">4K</option>
                </select>
              </div>
            )}
            {aiStatus?.freeTierOnly !== false ? (
              <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/35 rounded-lg p-3 leading-relaxed">
                <strong>Free Tier Only Mode:</strong> AI Image Generation മോഡലുകൾക്ക് Paid Billing ആവശ്യമാണ്. പണം ചെലവാകാതിരിക്കാൻ ഈ ഫീച്ചർ താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു. <strong>AI Chat, Prompt Assistant, File Analysis</strong> എന്നിവ സൗജന്യമായി ഉപയോഗിക്കാം!
              </div>
            ) : (
              <p className="text-[11px] text-neutral-500">
                Note: Image models require a billing-enabled Gemini API key in Settings &gt; Secrets.
              </p>
            )}
            {imgError && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{imgError}</p>}
            <button
              type="button"
              onClick={handleGenerateImage}
              disabled={aiStatus?.freeTierOnly !== false || imgLoading || !imgPrompt.trim()}
              className="w-full py-3 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {imgLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
              {aiStatus?.freeTierOnly !== false
                ? 'Disabled in Free Tier Mode'
                : imgLoading
                  ? 'Generating…'
                  : 'Generate Image'}
            </button>
          </div>
          <div className="lg:col-span-7 rounded-2xl border border-[#292929] bg-[#151515] p-6 flex flex-col items-center justify-center min-h-[380px]">
            {imgResult ? (
              <div className="w-full space-y-4">
                <img
                  src={`data:${imgResult.mimeType};base64,${imgResult.dataBase64}`}
                  alt={imgResult.prompt}
                  className="max-h-[420px] mx-auto rounded-xl border border-[#292929]"
                />
                <button
                  type="button"
                  onClick={() => saveBase64ToVault(imgResult.dataBase64, imgResult.mimeType, 'image', imgResult.prompt)}
                  className="w-full py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save to Image Library
                </button>
              </div>
            ) : (
              <p className="text-sm text-neutral-500 text-center">
                Generated images from your connected API will appear here ready to save to your cloud vault.
              </p>
            )}
          </div>
        </div>
      )}

      {/* AI VIDEO */}
      {tab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">Text-to-Video Generator</h2>
            <textarea
              rows={5}
              value={vidPrompt}
              onChange={(e) => setVidPrompt(e.target.value)}
              placeholder="Describe camera movement, subject action, environment, and lighting…"
              className="w-full rounded-xl bg-[#0D0D0D] border border-[#292929] p-3 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Aspect Ratio</label>
                <select value={vidAspect} onChange={(e) => setVidAspect(e.target.value as '16:9' | '9:16')} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white">
                  <option value="16:9">16:9 (Landscape)</option>
                  <option value="9:16">9:16 (Vertical Reel)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Duration</label>
                <select value={vidDuration} onChange={(e) => setVidDuration(e.target.value)} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white">
                  <option value="5s">5 seconds</option>
                  <option value="6s">6 seconds</option>
                  <option value="10s">10 seconds</option>
                </select>
              </div>
            </div>
            {aiStatus?.freeTierOnly !== false ? (
              <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/35 rounded-lg p-3 leading-relaxed">
                <strong>Free Tier Only Mode:</strong> AI Video Generation മോഡലിന് Paid Billing ആവശ്യമാണ്. പണം ചെലവാകാതിരിക്കാൻ ഈ ഫീച്ചർ താൽക്കാലികമായി നിർത്തിവെച്ചിരിക്കുന്നു. <strong>AI Chat, Prompt Assistant, File Analysis</strong> എന്നിവ സൗജന്യമായി ഉപയോഗിക്കാം!
              </div>
            ) : (
              <p className="text-[11px] text-neutral-500">
                Powered by gemini-omni-1.2-flash (v1beta). Requires a billing-enabled API key in Settings &gt; Secrets.
              </p>
            )}
            {vidError && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{vidError}</p>}
            <button
              type="button"
              onClick={handleGenerateVideo}
              disabled={aiStatus?.freeTierOnly !== false || vidLoading || !vidPrompt.trim()}
              className="w-full py-3 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {vidLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
              {aiStatus?.freeTierOnly !== false
                ? 'Disabled in Free Tier Mode'
                : vidLoading
                  ? 'Rendering Video…'
                  : 'Generate Video'}
            </button>
          </div>
          <div className="lg:col-span-7 rounded-2xl border border-[#292929] bg-[#151515] p-6 flex flex-col items-center justify-center min-h-[380px]">
            {vidResult ? (
              <div className="w-full space-y-4">
                <video
                  src={`data:${vidResult.mimeType};base64,${vidResult.dataBase64}`}
                  controls
                  className="max-h-[420px] w-full rounded-xl bg-black"
                />
                <button
                  type="button"
                  onClick={() => saveBase64ToVault(vidResult.dataBase64, vidResult.mimeType, 'video', vidResult.prompt)}
                  className="w-full py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save to Video Library
                </button>
              </div>
            ) : (
              <p className="text-sm text-neutral-500 text-center">
                Rendered video clips from your connected API will appear here ready to save to your cloud vault.
              </p>
            )}
          </div>
        </div>
      )}

      {/* PROMPT ASSISTANT */}
      {tab === 'prompt' && (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap gap-2">
            {PROMPT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPromptMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  promptMode === m.id
                    ? 'bg-[#FFD000] text-[#080808] border-[#FFD000] font-bold'
                    : 'bg-[#0D0D0D] text-neutral-300 border-[#292929]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <textarea
            rows={4}
            value={rawPrompt}
            onChange={(e) => setRawPrompt(e.target.value)}
            placeholder="Paste a rough idea (e.g. 'black sports car in rain with yellow lights')…"
            className="w-full rounded-xl bg-[#0D0D0D] border border-[#292929] p-3.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
          />
          {promptError && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{promptError}</p>}
          <button
            type="button"
            onClick={handlePromptAssist}
            disabled={promptLoading || !rawPrompt.trim()}
            className="px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {promptLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            Enhance Prompt
          </button>
          {promptOutput && (
            <div className="rounded-xl border border-[#FFD000]/30 bg-[#0F0F0F] p-4 space-y-3">
              <p className="text-sm text-neutral-100 whitespace-pre-wrap leading-relaxed">{promptOutput}</p>
              <button
                type="button"
                onClick={() =>
                  void createPrompt({
                    title: rawPrompt.slice(0, 60),
                    content: promptOutput,
                    category: 'Cinematic Prompts',
                    tags: [promptMode, 'ai-enhanced'],
                    isFavorite: false,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save to Prompt Library
              </button>
            </div>
          )}
        </div>
      )}

      {/* ANALYZE DOCS & FILES */}
      {tab === 'analyze' && (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4 max-w-4xl">
          <h2 className="font-display font-bold text-lg text-white">Analyze Vault Files with Gemini</h2>
          <p className="text-xs text-neutral-400">
            Select an image, PDF, Office document, or text file (up to 12 MB) from your cloud vault.
          </p>
          <select
            value={selectedFileId}
            onChange={(e) => setSelectedFileId(e.target.value)}
            className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white"
          >
            <option value="">Choose a file from your vault…</option>
            {analyzableFiles.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.extension?.toUpperCase() || f.category})
              </option>
            ))}
          </select>
          <textarea
            rows={2}
            value={analyzeQuestion}
            onChange={(e) => setAnalyzeQuestion(e.target.value)}
            className="w-full rounded-xl bg-[#0D0D0D] border border-[#292929] p-3 text-sm text-white focus:outline-none focus:border-[#FFD000]"
          />
          {analyzeError && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{analyzeError}</p>}
          <button
            type="button"
            onClick={handleAnalyzeFile}
            disabled={analyzeLoading || !selectedFileId}
            className="px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {analyzeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />}
            Run Analysis
          </button>
          {analyzeOutput && (
            <div className="rounded-xl border border-[#292929] bg-[#0D0D0D] p-4 text-sm text-neutral-100 whitespace-pre-wrap leading-relaxed">
              {analyzeOutput}
            </div>
          )}
        </div>
      )}

      {/* HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
          {aiGenerations.length === 0 ? (
            <p className="text-sm text-neutral-500 p-8 text-center">No AI generation records yet.</p>
          ) : (
            <div className="divide-y divide-[#222]">
              {aiGenerations.map((g) => (
                <div key={g.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs mb-1">
                      <span className="font-mono uppercase text-[#FFD000]">{g.kind}</span>
                      <span className="text-neutral-500">·</span>
                      <span className="text-neutral-400">{g.model}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] ${g.status === 'completed' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
                        {g.status}
                      </span>
                    </div>
                    <p className="text-sm text-white truncate">{g.prompt}</p>
                    {g.outputSummary && <p className="text-xs text-neutral-400 line-clamp-2 mt-0.5">{g.outputSummary}</p>}
                  </div>
                  <span className="text-[11px] font-mono text-neutral-500 shrink-0">{formatTimestamp(g.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
