import { Bot } from 'lucide-react';
import Markdown from 'react-markdown';

interface Props {
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
}

export function MessageBubble({ role, text, streaming }: Props) {
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm text-white">
          {text}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <Bot className="h-4 w-4" />
      </div>
      <div className="prose-chat min-w-0 flex-1 text-sm leading-relaxed text-slate-800">
        <Markdown>{text}</Markdown>
        {streaming && (
          <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-blink bg-slate-400" />
        )}
      </div>
    </div>
  );
}
