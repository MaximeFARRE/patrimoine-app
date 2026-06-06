'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/dialog';
import { deleteTransactionAction } from './actions';

export function DeleteTransactionButton({
  transactionId,
  label,
}: {
  transactionId: number;
  label: string;
}) {
  const [isPending, setIsPending] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setIsPending(true);
    setError(null);
    try {
      await deleteTransactionAction(transactionId);
      setIsConfirmOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de suppression de la transaction.');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      {error ? (
        <span className="max-w-40 truncate text-xs font-medium text-red-700" title={error}>
          {error}
        </span>
      ) : null}
      <button
        onClick={() => setIsConfirmOpen(true)}
        disabled={isPending}
        className="p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 rounded transition shrink-0 cursor-pointer"
        title="Supprimer la transaction"
        type="button"
      >
        <Trash2 className="size-4" />
      </button>
      <ConfirmDialog
        confirmLabel="Supprimer"
        description={`Supprimer la transaction "${label}" ? Cette action est definitive.`}
        isOpen={isConfirmOpen}
        isPending={isPending}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Supprimer la transaction"
        tone="danger"
      />
    </>
  );
}
