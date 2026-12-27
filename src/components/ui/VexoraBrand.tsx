import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { getFirebaseFileUrl, isFirebaseStorageKey } from '../../lib/cloudStorage';

export function VexoraLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <div className="w-8 h-8 rounded-lg bg-[#FFD000] text-[#080808] flex items-center justify-center font-display font-extrabold text-sm tracking-tight shrink-0 shadow-[0_0_16px_rgba(255,208,0,0.25)]">
        VX
      </div>
      {!compact && (
        <div className="flex flex-col leading-none min-w-0">
          <span className="font-display font-extrabold text-[15px] tracking-[0.14em] text-white whitespace-nowrap">
            VEXORA
          </span>
          <span className="text-[9px] font-medium tracking-[0.22em] text-[#FFD000] whitespace-nowrap mt-0.5">
            ULTIMATE
          </span>
        </div>
      )}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#292929] bg-[#151515] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="font-display font-bold text-lg text-white">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-neutral-300 leading-relaxed mb-6">{message}</p>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-[#292929] text-sm font-medium text-neutral-300 hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
              danger
                ? 'bg-red-500 text-white hover:bg-red-400'
                : 'bg-[#FFD000] text-[#080808] hover:bg-[#FFDC40]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Loads authenticated thumbnail or full image from the persistent vault API using short-lived ID token.
 */
export function VaultImage({
  storageKey,
  hasThumbnail,
  useFull = false,
  alt,
  className = '',
  fallbackIcon,
}: {
  storageKey: string;
  hasThumbnail?: boolean;
  useFull?: boolean;
  alt: string;
  className?: string;
  fallbackIcon?: React.ReactNode;
}) {
  const { idToken } = useVexora();
  const [failed, setFailed] = useState(false);
  const [firebaseUrl, setFirebaseUrl] = useState<string>('');

  const isFirebase = isFirebaseStorageKey(storageKey);
  const fileId = storageKey.split('/').pop() || '';
  const ownerId = storageKey.includes('/') ? storageKey.split('/')[0] : '';

  useEffect(() => {
    setFailed(false);
    setFirebaseUrl('');
    if (!isFirebase) return;
    let active = true;
    const load = async () => {
      try {
        const url = await getFirebaseFileUrl(storageKey, !useFull && Boolean(hasThumbnail));
        if (active) setFirebaseUrl(url);
      } catch {
        if (!useFull && hasThumbnail) {
          try {
            const fullUrl = await getFirebaseFileUrl(storageKey, false);
            if (active) setFirebaseUrl(fullUrl);
            return;
          } catch {
            // Fall through to failed state
          }
        }
        if (active) setFailed(true);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [storageKey, useFull, hasThumbnail, isFirebase]);

  const src = isFirebase
    ? firebaseUrl
    : idToken && fileId
      ? `${
          !useFull && hasThumbnail
            ? `/api/storage/files/${encodeURIComponent(fileId)}/thumbnail`
            : `/api/storage/files/${encodeURIComponent(fileId)}`
        }?token=${encodeURIComponent(idToken)}${ownerId ? `&ownerId=${encodeURIComponent(ownerId)}` : ''}`
      : '';

  if ((!isFirebase && (!idToken || !fileId)) || failed || !src) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#121212] text-neutral-500 p-3 text-center">
        {fallbackIcon}
        <span className="mt-1.5 text-[11px] truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 rounded-2xl border border-dashed border-[#292929] bg-[#111111]/60">
      <div className="w-12 h-12 rounded-xl bg-[#1A1A1A] border border-[#292929] flex items-center justify-center text-[#FFD000] mb-4">
        {icon}
      </div>
      <h3 className="font-display font-bold text-lg text-white mb-1.5">{title}</h3>
      <p className="text-sm text-neutral-400 max-w-sm leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export class VexoraErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#292929] bg-[#151515] p-6 text-center">
            <AlertTriangle className="w-8 h-8 text-[#FFD000] mx-auto mb-3" />
            <h2 className="font-display font-bold text-xl mb-2">Something went wrong</h2>
            <p className="text-sm text-neutral-400 mb-5 break-words">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
