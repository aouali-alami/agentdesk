import { AlertCircle, Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { pendingConfirmation } from '../chat/chat-reducer';
import { useAgentStream } from '../hooks/useAgentStream';
import { useConversation } from '../hooks/useConversations';
import { Composer } from './Composer';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState } from './EmptyState';
import { MessageBubble } from './MessageBubble';
import { ToolStep } from './ToolStep';

interface Props {
  /** Conversation to open; undefined starts a new one. Fixed for the lifetime of the component. */
  conversationId?: string;
  onConversationCreated: (id: string) => void;
}

export function Chat({ conversationId, onConversationCreated }: Props) {
  const history = useConversation(conversationId);
  const agent = useAgentStream({ conversationId, onConversationCreated });
  const { load } = agent;
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (history.data) load(history.data.messages);
  }, [history.data, load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [agent.items]);

  const pending = pendingConfirmation(agent.items);
  const lastItem = agent.items.at(-1);
  const thinking = agent.streaming && lastItem?.kind === 'user';

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        {history.isLoading ? (
          <div className="flex h-full items-center justify-center text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : agent.items.length === 0 ? (
          <EmptyState onPick={agent.send} />
        ) : (
          <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
            {agent.items.map((item) => {
              switch (item.kind) {
                case 'user':
                  return <MessageBubble key={item.id} role="user" text={item.text} />;
                case 'assistant':
                  return (
                    <MessageBubble
                      key={item.id}
                      role="assistant"
                      text={item.text}
                      streaming={item.streaming}
                    />
                  );
                case 'tool':
                  return <ToolStep key={item.id} tool={item} />;
                case 'error':
                  return (
                    <div
                      key={item.id}
                      className="ml-10 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {item.text}
                    </div>
                  );
              }
            })}
            {thinking && (
              <div className="ml-10 flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Thinking…
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-4 backdrop-blur">
        <div className="mx-auto max-w-3xl">
          <Composer streaming={agent.streaming} onSend={agent.send} onStop={agent.stop} />
          <p className="mt-2 text-center text-xs text-slate-400">
            Actions that change data always ask for your approval first.
          </p>
        </div>
      </div>

      {pending && !agent.streaming && (
        <ConfirmDialog
          key={pending.id}
          tool={pending}
          busy={agent.streaming}
          onDecision={(approved) => agent.confirm(pending.id, approved)}
        />
      )}
    </div>
  );
}
