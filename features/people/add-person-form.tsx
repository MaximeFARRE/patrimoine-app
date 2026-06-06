'use client';

import { UserPlus } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';

import { createPersonAction } from './actions';

export function AddPersonForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submitCreate(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        await createPersonAction(formData);
        formRef.current?.reset();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Creation impossible.');
      }
    });
  }

  return (
    <form
      action={submitCreate}
      className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto]"
      ref={formRef}
    >
      <label className="min-w-0">
        <span className="mb-1 block text-sm font-medium text-slate-700">Nom</span>
        <input
          className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-slate-400"
          maxLength={80}
          name="displayName"
          required
          type="text"
        />
      </label>
      <button
        className="mt-auto inline-flex h-10 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        <UserPlus aria-hidden="true" className="size-4" />
        Ajouter
      </button>
      {error ? <p className="text-sm font-medium text-red-700 sm:col-span-2">{error}</p> : null}
    </form>
  );
}
