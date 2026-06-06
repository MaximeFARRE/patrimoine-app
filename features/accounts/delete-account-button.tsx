'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/dialog';
import { deleteAccountAction } from './actions';

export function DeleteAccountButton({
  accountId,
  accountName,
  onSuccess,
}: {
  accountId: number;
  accountName: string;
  onSuccess?: () => void;
}) {
  const [isPending, setIsPending] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setIsPending(true);
    setError(null);
    try {
      await deleteAccountAction(accountId);
      setIsConfirmOpen(false);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de suppression du compte.');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      {error ? (
        <span className="max-w-48 truncate text-xs font-medium text-red-700" title={error}>
          {error}
        </span>
      ) : null}
      <button
        onClick={() => setIsConfirmOpen(true)}
        disabled={isPending}
        className="p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 rounded transition shrink-0 cursor-pointer"
        title="Supprimer le compte"
        type="button"
      >
        <Trash2 className="size-4" />
      </button>
      <ConfirmDialog
        confirmLabel="Supprimer"
        description={`Supprimer le compte "${accountName}" supprimera aussi toutes ses transactions. Cette action est definitive.`}
        isOpen={isConfirmOpen}
        isPending={isPending}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Supprimer le compte"
        tone="danger"
      />
    </>
  );
}
