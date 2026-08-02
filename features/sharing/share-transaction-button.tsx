'use client';

import { HandCoins } from 'lucide-react';
import { useState } from 'react';

import { Dialog } from '@/components/dialog';
import type { TransactionPageItem } from '../transactions/queries';
import { ShareTransactionForm } from './share-transaction-form';
import type { SharingCredit, SharingPerson } from './sharing-form-fields';

export function ShareTransactionButton({
  transaction,
  people,
  creditAccounts,
}: {
  transaction: TransactionPageItem;
  people: SharingPerson[];
  creditAccounts: SharingCredit[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        onClick={() => setOpen(true)}
        title="Partager entre nous"
        type="button"
      >
        <HandCoins className="size-4" />
      </button>
      <Dialog isOpen={open} onClose={() => setOpen(false)} title="Partager entre nous">
        <ShareTransactionForm
          close={() => setOpen(false)}
          creditAccounts={creditAccounts}
          people={people}
          transaction={transaction}
        />
      </Dialog>
    </>
  );
}
