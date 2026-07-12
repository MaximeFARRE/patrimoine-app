import { InlineError } from '@/components/inline-error';

export function PrivateAssetsFeedback({
  errorMessage,
  successMessage,
}: {
  errorMessage: string | null;
  successMessage: string | null;
}) {
  return (
    <>
      {successMessage && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800 flex items-center gap-2">
          <span>{successMessage}</span>
        </div>
      )}
      <InlineError message={errorMessage} />
    </>
  );
}
