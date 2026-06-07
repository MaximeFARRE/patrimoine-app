import { AlertCircle } from 'lucide-react';

type InlineErrorProps = {
  message: string | null;
  id?: string;
};

/**
 * Standardized inline error display for forms and server action feedback.
 * Renders nothing when `message` is null or empty.
 */
export function InlineError({ message, id }: InlineErrorProps) {
  if (!message) return null;

  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 text-sm text-red-600 mt-2">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
