'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteTransactionAction } from './actions';

export function DeleteTransactionButton({
  transactionId,
  label,
}: {
  transactionId: number;
  label: string;
}) {
  const [isPending, setIsPending] = useState(false);

  const handleDelete = async () => {
    if (!confirm(`Supprimer la transaction "${label}" ?`)) {
      return;
    }

    setIsPending(true);
    try {
      await deleteTransactionAction(transactionId);
    } catch {
      alert('Erreur de suppression de la transaction');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <button
      onClick={handleDelete}
      disabled={isPending}
      className="p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 rounded transition shrink-0 cursor-pointer"
      title="Supprimer la transaction"
      type="button"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
