import { useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  Download,
  FileSearch,
  Image as ImageIcon,
  Save,
  Video,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { computeFileSha256 } from '../../lib/thumbnails';
import { formatBytes, formatDuration } from '../../types/vexora';

type ToolTab = 'image' | 'video' | 'file';

export function ToolsPage() {
  const { enqueueUploads, toast } = useVexora();
  const [tab, setTab] = useState<ToolTab>('image');

  // Image tool state
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgFormat, setImgFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [imgQuality, setImgQuality] = useState(0.8);
  const [imgWidth, setImgWidth] = useState(0);
  const [imgHeight, setImgHeight] = useState(0);
  const [imgOrigDim, setImgOrigDim] = useState({ w: 0, h: 0 });
  const [imgResultBlob, setImgResultBlob] = useState<Blob | null>(null);
  const [imgResultUrl, setImgResultUrl] = useState('');

  // Video tool state
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [vidUrl, setVidUrl] = useState('');
  const [vidMeta, setVidMeta] = useState<{ w: number; h: number; dur: number } | null>(null);
  const [capturedFrameUrl, setCapturedFrameUrl] = useState('');
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // File / ZIP tool state
  const [hashFile, setHashFile] = useState<File | null>(null);
  const [fileHash, setFileHash] = useState('');
  const [zipFiles, setZipFiles] = useState<File[]>([]);
  const [zipEntries, setZipEntries] = useState<Array<{ name: string; size: number; isDir: boolean }>>([]);
  const [activeZip, setActiveZip] = useState<JSZip | null>(null);

  const handleLoadImage = (file: File) => {
    setImgFile(file);
    setImgResultBlob(null);
    setImgResultUrl('');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgOrigDim({ w: img.naturalWidth, h: img.naturalHeight });
      setImgWidth(img.naturalWidth);
      setImgHeight(img.naturalHeight);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleProcessImage = () => {
    if (!imgFile) return;
    const url = URL.createObjectURL(imgFile);
    const img = new Image();
    img.onload = () => {
      const targetW = Math.max(1, imgWidth || img.naturalWidth);
      const targetH = Math.max(1, imgHeight || img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) return;
          setImgResultBlob(blob);
          setImgResultUrl(URL.createObjectURL(blob));
          toast('Image processed successfully', 'success');
        },
        imgFormat,
        imgQuality
      );
    };
    img.src = url;
  };

  const saveProcessedImage = () => {
    if (!imgResultBlob || !imgFile) return;
    const ext = imgFormat.split('/')[1] === 'jpeg' ? 'jpg' : imgFormat.split('/')[1];
    const base = imgFile.name.replace(/\.[^.]+$/, '');
    const f = new File([imgResultBlob], `${base}-vexora.${ext}`, { type: imgFormat });
    enqueueUploads([f], '', 'tool_export');
  };

  const handleLoadVideo = (file: File) => {
    setVidFile(file);
    setCapturedFrameUrl('');
    setCapturedBlob(null);
    if (vidUrl) URL.revokeObjectURL(vidUrl);
    setVidUrl(URL.createObjectURL(file));
  };

  const handleExtractFrame = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      setCapturedBlob(blob);
      setCapturedFrameUrl(URL.createObjectURL(blob));
      toast('Frame extracted at current timestamp', 'success');
    }, 'image/png');
  };

  const handleHashFile = async (file: File) => {
    setHashFile(file);
    setFileHash('Calculating…');
    const digest = await computeFileSha256(file);
    setFileHash(digest);
  };

  const handleCreateZip = async () => {
    if (!zipFiles.length) return;
    const zip = new JSZip();
    for (const f of zipFiles) {
      zip.file(f.name, await f.arrayBuffer());
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vexora-archive-${Date.now()}.zip`;
    a.click();
    toast(`Created ZIP (${formatBytes(blob.size)})`, 'success');
  };

  const handleInspectZip = async (file: File) => {
    const zip = await JSZip.loadAsync(file);
    setActiveZip(zip);
    const entries: Array<{ name: string; size: number; isDir: boolean }> = [];
    zip.forEach((relativePath, entry) => {
      entries.push({
        name: relativePath,
        size: (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize || 0,
        isDir: entry.dir,
      });
    });
    setZipEntries(entries);
    toast(`Inspected ${entries.length} archive entries`, 'success');
  };

  const handleExtractEntry = async (name: string) => {
    if (!activeZip) return;
    const entry = activeZip.file(name);
    if (!entry) return;
    const blob = await entry.async('blob');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name.split('/').pop() || name;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">Professional Media Tools</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Real browser-side processing for images, videos, checksums, and ZIP archives. Your originals are never altered.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[#151515] border border-[#292929] w-fit">
        {(
          [
            { id: 'image', label: 'Image Tools', icon: ImageIcon },
            { id: 'video', label: 'Video Tools', icon: Video },
            { id: 'file', label: 'File & ZIP Tools', icon: Archive },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === t.id ? 'bg-[#FFD000] text-[#080808]' : 'text-neutral-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* IMAGE TOOLS */}
      {tab === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">Compress, Resize &amp; Convert</h2>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLoadImage(f);
              }}
              className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#FFD000] file:text-[#080808] file:font-bold file:cursor-pointer"
            />
            {imgFile && (
              <div className="text-xs text-neutral-400 font-mono bg-[#0D0D0D] p-3 rounded-lg border border-[#242424]">
                Original: {imgOrigDim.w}×{imgOrigDim.h} · {formatBytes(imgFile.size)} · {imgFile.type}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Width (px)</label>
                <input type="number" value={imgWidth || ''} onChange={(e) => setImgWidth(Number(e.target.value))} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white font-mono" />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Height (px)</label>
                <input type="number" value={imgHeight || ''} onChange={(e) => setImgHeight(Number(e.target.value))} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Output Format</label>
              <select value={imgFormat} onChange={(e) => setImgFormat(e.target.value as 'image/webp' | 'image/jpeg' | 'image/png')} className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white">
                <option value="image/webp">WEBP (High Efficiency)</option>
                <option value="image/jpeg">JPG (Universal)</option>
                <option value="image/png">PNG (Lossless)</option>
              </select>
            </div>
            <div>
              <label className="flex justify-between text-xs text-neutral-400 mb-1">
                <span>Compression Quality</span>
                <span className="font-mono text-[#FFD000]">{Math.round(imgQuality * 100)}%</span>
              </label>
              <input type="range" min={0.1} max={1} step={0.05} value={imgQuality} onChange={(e) => setImgQuality(Number(e.target.value))} className="w-full accent-[#FFD000]" />
            </div>
            <button
              type="button"
              onClick={handleProcessImage}
              disabled={!imgFile}
              className="w-full py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              Process Image
            </button>
          </div>
          <div className="lg:col-span-7 rounded-2xl border border-[#292929] bg-[#151515] p-6 flex flex-col items-center justify-center min-h-[340px]">
            {imgResultUrl && imgResultBlob ? (
              <div className="w-full space-y-4">
                <img src={imgResultUrl} alt="Processed preview" className="max-h-72 mx-auto rounded-xl border border-[#292929]" />
                <div className="flex items-center justify-between text-xs font-mono text-neutral-300 bg-[#0D0D0D] px-4 py-2.5 rounded-lg">
                  <span>New Size: {formatBytes(imgResultBlob.size)}</span>
                  {imgFile && (
                    <span className="text-[#FFD000]">
                      {Math.round((1 - imgResultBlob.size / Math.max(imgFile.size, 1)) * 100)}% smaller
                    </span>
                  )}
                </div>
                <div className="flex gap-3">
                  <a href={imgResultUrl} download={`vexora-processed.${imgFormat.split('/')[1] === 'jpeg' ? 'jpg' : imgFormat.split('/')[1]}`} className="flex-1 py-2.5 rounded-lg border border-[#292929] text-center text-xs font-semibold text-white hover:border-[#FFD000] inline-flex items-center justify-center gap-1.5">
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                  <button type="button" onClick={saveProcessedImage} className="flex-1 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <Save className="w-3.5 h-3.5" />
                    Save to Cloud Vault
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-500">Select an image and click Process Image to preview and export.</p>
            )}
          </div>
        </div>
      )}

      {/* VIDEO TOOLS */}
      {tab === 'video' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">Video Frame Extractor &amp; Metadata</h2>
            <input
              type="file"
              accept="video/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLoadVideo(f);
              }}
              className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#FFD000] file:text-[#080808] file:font-bold file:cursor-pointer"
            />
            {vidUrl && (
              <>
                <video
                  ref={videoRef}
                  src={vidUrl}
                  controls
                  className="w-full max-h-[340px] rounded-xl bg-black"
                  onLoadedMetadata={(e) =>
                    setVidMeta({
                      w: e.currentTarget.videoWidth,
                      h: e.currentTarget.videoHeight,
                      dur: e.currentTarget.duration,
                    })
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {vidMeta && vidFile && (
                    <span className="text-xs font-mono text-neutral-400">
                      {vidMeta.w}×{vidMeta.h} · {formatDuration(vidMeta.dur)} · {formatBytes(vidFile.size)}
                    </span>
                  )}
                  <button type="button" onClick={handleExtractFrame} className="px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer">
                    Capture Current Frame
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="lg:col-span-5 rounded-2xl border border-[#292929] bg-[#151515] p-6 flex flex-col items-center justify-center min-h-[280px]">
            {capturedFrameUrl && capturedBlob ? (
              <div className="w-full space-y-3">
                <img src={capturedFrameUrl} alt="Extracted frame" className="rounded-xl border border-[#292929] w-full" />
                <div className="flex gap-2">
                  <a href={capturedFrameUrl} download="vexora-frame.png" className="flex-1 py-2 rounded-lg border border-[#292929] text-center text-xs text-white font-semibold">
                    Download PNG
                  </a>
                  <button
                    type="button"
                    onClick={() => enqueueUploads([new File([capturedBlob], `vexora-thumb-${Date.now()}.png`, { type: 'image/png' })], '', 'tool_export')}
                    className="flex-1 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer"
                  >
                    Save to Vault
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-500 text-center">Scrub your video to the desired frame and click Capture Current Frame.</p>
            )}
          </div>
        </div>
      )}

      {/* FILE & ZIP TOOLS */}
      {tab === 'file' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* ZIP Creator */}
          <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">ZIP Archive Creator</h2>
            <input
              type="file"
              multiple
              onChange={(e) => setZipFiles(Array.from(e.target.files || []))}
              className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#FFD000] file:text-[#080808] file:font-bold file:cursor-pointer"
            />
            {zipFiles.length > 0 && (
              <p className="text-xs font-mono text-neutral-400">
                {zipFiles.length} files queued ({formatBytes(zipFiles.reduce((s, f) => s + f.size, 0))})
              </p>
            )}
            <button type="button" onClick={handleCreateZip} disabled={!zipFiles.length} className="px-4 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold disabled:opacity-50 cursor-pointer">
              Build &amp; Download ZIP
            </button>
          </div>

          {/* ZIP Extractor */}
          <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">ZIP Inspector &amp; Extractor</h2>
            <input
              type="file"
              accept=".zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleInspectZip(f);
              }}
              className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#FFD000] file:text-[#080808] file:font-bold file:cursor-pointer"
            />
            {zipEntries.length > 0 && (
              <div className="max-h-48 overflow-y-auto divide-y divide-[#222] rounded-xl bg-[#0D0D0D] border border-[#242424]">
                {zipEntries.map((entry) => (
                  <div key={entry.name} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span className="truncate text-neutral-200">{entry.name}</span>
                    {!entry.isDir && (
                      <button type="button" onClick={() => void handleExtractEntry(entry.name)} className="text-[#FFD000] hover:underline shrink-0 ml-2 cursor-pointer">
                        Extract
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SHA-256 & File Format Detector */}
          <div className="lg:col-span-2 rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileSearch className="w-5 h-5 text-[#FFD000]" />
              <h2 className="font-display font-bold text-lg text-white">File Size, Format &amp; SHA-256 Calculator</h2>
            </div>
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleHashFile(f);
              }}
              className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#FFD000] file:text-[#080808] file:font-bold file:cursor-pointer"
            />
            {hashFile && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono bg-[#0D0D0D] p-4 rounded-xl border border-[#242424]">
                <div><span className="text-neutral-500 block">Name</span><span className="text-white truncate block">{hashFile.name}</span></div>
                <div><span className="text-neutral-500 block">Size</span><span className="text-[#FFD000]">{formatBytes(hashFile.size)} ({hashFile.size.toLocaleString()} B)</span></div>
                <div><span className="text-neutral-500 block">MIME Type</span><span className="text-white">{hashFile.type || 'unknown'}</span></div>
                <div className="sm:col-span-3 pt-2 border-t border-[#222]">
                  <span className="text-neutral-500 block mb-1">SHA-256 Checksum</span>
                  <span className="text-neutral-200 break-all">{fileHash}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
