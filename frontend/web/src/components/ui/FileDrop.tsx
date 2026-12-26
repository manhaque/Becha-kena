'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export function FileDrop({
  files,
  onChange,
  maxFiles = 6,
  maxSizeMb = 5,
  accept = 'image/jpeg,image/png,image/webp',
  label = 'Drag & drop photos or click to browse',
}: {
  files: File[];
  onChange: (next: File[]) => void;
  maxFiles?: number;
  maxSizeMb?: number;
  accept?: string;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  function addFiles(incoming: FileList | null) {
    if (!incoming) return;
    setError('');
    const maxBytes = maxSizeMb * 1024 * 1024;
    const valid: File[] = [];
    for (const file of Array.from(incoming)) {
      if (file.size > maxBytes) {
        setError(`"${file.name}" exceeds ${maxSizeMb} MB limit.`);
        continue;
      }
      valid.push(file);
    }
    onChange([...files, ...valid].slice(0, maxFiles));
  }

  function removeAt(idx: number) {
    onChange(files.filter((_, i) => i !== idx));
  }

  function move(idx: number, delta: number) {
    const target = idx + delta;
    if (target < 0 || target >= files.length) return;
    const copy = [...files];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  }

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors',
          dragging ? 'border-brand-600 bg-brand-100/50' : 'border-ink-300 bg-white hover:border-brand-500',
        )}
      >
        <ImagePlus className="mb-2 h-7 w-7 text-brand-700" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink-900">{label}</p>
        <p className="mt-1 text-xs text-ink-500">
          {files.length}/{maxFiles} selected • JPEG, PNG, WebP • Max {maxSizeMb} MB each
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple={maxFiles > 1}
          accept={accept}
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {error && <p className="text-xs font-medium text-danger-500">{error}</p>}

      {previews.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {previews.map((p, idx) => (
            <div key={p.url} className="group relative overflow-hidden rounded-xl border bg-cream-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`Upload preview ${idx + 1}`} className="h-24 w-full object-cover" />
              {idx === 0 && (
                <span className="absolute left-1 top-1 rounded bg-brand-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Cover
                </span>
              )}
              <button
                type="button"
                onClick={() => removeAt(idx)}
                aria-label="Remove photo"
                className="absolute right-1 top-1 rounded-full bg-brand-950/80 p-1 text-white hover:bg-danger-500"
              >
                <X className="h-3 w-3" />
              </button>
              <div className="flex justify-between bg-white/90 px-1 py-0.5">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  aria-label="Move left"
                  className="p-0.5 text-ink-700 disabled:opacity-30"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === previews.length - 1}
                  onClick={() => move(idx, 1)}
                  aria-label="Move right"
                  className="p-0.5 text-ink-700 disabled:opacity-30"
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
