'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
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

  const handleDelete = async () => {
    if (
      !confirm(
        `Êtes-vous sûr de vouloir supprimer le compte "${accountName}" et toutes ses transactions ?`
      )
    ) {
      return;
    }

    setIsPending(true);
    try {
      await deleteAccountAction(accountId);
      onSuccess?.();
    } catch {
      alert('Erreur de suppression du compte');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <button
      onClick={handleDelete}
      disabled={isPending}
      className="p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 rounded transition shrink-0 cursor-pointer"
      title="Supprimer le compte"
      type="button"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
