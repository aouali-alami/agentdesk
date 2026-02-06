import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronRight,
  Loader2,
  ShieldQuestion,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import type { ChatItem, ToolItemStatus } from '../chat/chat-reducer';
import { formatArgs, toolLabel } from '../lib/format';
import { JsonView } from './JsonView';

type ToolItem = Extract<ChatItem, { kind: 'tool' }>;

const STATUS: Record<ToolItemStatus, { label: string; className: string; icon: JSX.Element }> = {
  RUNNING: {
    label: 'Running',
    className: 'bg-slate-100 text-slate-600',
    icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
  },
  PENDING: {
    label: 'Needs your approval',
    className: 'bg-amber-50 text-amber-700',
    icon: <ShieldQuestion className="h-3.5 w-3.5" />,
  },
  SUCCESS: {
    label: 'Done',
    className: 'bg-emerald-50 text-emerald-700',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  ERROR: {
    label: 'Failed',
    className: 'bg-red-50 text-red-700',
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
  },
  DECLINED: {
    label: 'Declined',
    className: 'bg-slate-100 text-slate-500',
    icon: <Ban className="h-3.5 w-3.5" />,
  },
};

export function ToolStep({ tool }: { tool: ToolItem }) {
  const [open, setOpen] = useState(false);
  const status = STATUS[tool.status];

  return (
    <div className="ml-10 rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <ChevronRight
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`}
        />
        <Wrench className="h-4 w-4 shrink-0 text-brand-600" />
        <span className="font-medium text-slate-800">{toolLabel(tool.name)}</span>
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-500">
          {formatArgs(tool.args)}
        </code>
        <span
          className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${status.className}`}
        >
          {status.icon}
          {status.label}
          {tool.latencyMs !== undefined && tool.status === 'SUCCESS' && (
            <span className="text-emerald-600/70">· {tool.latencyMs}ms</span>
          )}
        </span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-100 px-3 py-3">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
              Input <span className="normal-case text-slate-300">({tool.name})</span>
            </p>
            <JsonView value={tool.args} />
          </div>
          {tool.result !== undefined && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
                Result
              </p>
              <JsonView value={tool.result} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
