'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

type DialogProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
};

export function Dialog({ isOpen, onClose, title, children }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      // Prevents re-showing if already open
      if (!dialog.open) {
        dialog.showModal();
      }
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open) {
        dialog.close();
      }
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 z-50 m-auto w-full max-w-lg rounded-xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-sm animate-in fade-in zoom-in-95 duration-200 focus:outline-none"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
        <button
          onClick={onClose}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          type="button"
          aria-label="Fermer"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="px-6 py-5">{children}</div>
    </dialog>
  );
}

type ConfirmDialogProps = {
  cancelLabel?: string;
  confirmLabel?: string;
  description: string;
  isOpen: boolean;
  isPending?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  tone?: 'danger' | 'default';
};

export function ConfirmDialog({
  cancelLabel = 'Annuler',
  confirmLabel = 'Confirmer',
  description,
  isOpen,
  isPending = false,
  onClose,
  onConfirm,
  title,
  tone = 'default',
}: ConfirmDialogProps) {
  const confirmClass =
    tone === 'danger'
      ? 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300'
      : 'bg-slate-950 text-white hover:bg-slate-800 disabled:bg-slate-400';

  return (
    <Dialog isOpen={isOpen} onClose={isPending ? () => undefined : onClose} title={title}>
      <p className="text-sm leading-6 text-slate-600">{description}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button
          className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          disabled={isPending}
          onClick={onClose}
          type="button"
        >
          {cancelLabel}
        </button>
        <button
          className={`rounded-md px-3 py-2 text-sm font-semibold transition ${confirmClass}`}
          disabled={isPending}
          onClick={onConfirm}
          type="button"
        >
          {isPending ? 'Traitement...' : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
