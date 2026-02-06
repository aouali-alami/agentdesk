import { Lock, Sparkles } from 'lucide-react';
import { useTools } from '../hooks/useConversations';
import { toolLabel } from '../lib/format';

const SUGGESTIONS = [
  'Which orders from last week are still unpaid?',
  'What was our revenue over the last 30 days?',
  'Who placed order A-1042 and what else have they bought?',
  'Open a high-priority ticket for the biggest unpaid order.',
];

export function EmptyState({ onPick }: { onPick: (prompt: string) => void }) {
  const { data: tools } = useTools();

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 pt-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <Sparkles className="h-6 w-6" />
      </div>
      <h2 className="text-xl font-semibold text-slate-900">What can I do for you?</h2>
      <p className="mt-1 text-sm text-slate-500">
        I can look things up and make changes in the shop. Every step I take is shown below.
      </p>

      <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onPick(prompt)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 transition hover:border-brand-500 hover:bg-brand-50/50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {tools && (
        <div className="mt-8 flex flex-wrap justify-center gap-1.5">
          {tools.map((tool) => (
            <span
              key={tool.name}
              title={tool.description}
              className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600"
            >
              {tool.requiresConfirmation && <Lock className="h-3 w-3 text-amber-600" />}
              {toolLabel(tool.name)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
