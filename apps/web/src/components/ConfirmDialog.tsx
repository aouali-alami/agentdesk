import { ShieldQuestion } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ChatItem } from '../chat/chat-reducer';
import { toolLabel } from '../lib/format';

type ToolItem = Extract<ChatItem, { kind: 'tool' }>;

interface Props {
  tool: ToolItem;
  busy: boolean;
  onDecision: (approved: boolean) => void;
}

/** Shown when the agent wants to run a tool that changes data. Nothing runs until approved. */
export function ConfirmDialog({ tool, busy, onDecision }: Props) {
  const approveRef = useRef<HTMLButtonElement>(null);
  const args = (tool.args ?? {}) as Record<string, unknown>;

  useEffect(() => approveRef.current?.focus(), []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onKeyDown={(event) => event.key === 'Escape' && !busy && onDecision(false)}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <ShieldQuestion className="h-5 w-5" />
          </div>
          <div>
            <h2 id="confirm-title" className="text-base font-semibold text-slate-900">
              {toolLabel(tool.name)}?
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              The assistant wants to make this change. Nothing happens until you approve it.
            </p>
          </div>
        </div>

        <dl className="mt-5 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          {Object.entries(args).map(([key, value]) => (
            <div key={key} className="flex gap-4 px-3 py-2">
              <dt className="w-28 shrink-0 text-slate-500">{key}</dt>
              <dd className="min-w-0 break-words font-medium text-slate-800">
                {typeof value === 'string' ? value : JSON.stringify(value)}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecision(false)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Decline
          </button>
          <button
            ref={approveRef}
            type="button"
            disabled={busy}
            onClick={() => onDecision(true)}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}
