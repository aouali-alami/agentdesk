import { Bot, LogOut, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/auth-context';
import { useConversations, useDeleteConversation } from '../hooks/useConversations';
import { timeAgo } from '../lib/format';

interface Props {
  activeId?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDeleted: (id: string) => void;
}

export function Sidebar({ activeId, onSelect, onNew, onDeleted }: Props) {
  const { user, logout } = useAuth();
  const { data: conversations, isLoading } = useConversations();
  const remove = useDeleteConversation();

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col bg-slate-900 text-slate-300">
      <div className="flex items-center gap-2 px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Bot className="h-4 w-4" />
        </div>
        <span className="font-semibold text-white">AgentDesk</span>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onNew}
          className="flex w-full items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> New chat
        </button>
      </div>

      <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Conversations">
        {isLoading && <p className="px-3 text-xs text-slate-500">Loading…</p>}
        {conversations?.length === 0 && (
          <p className="px-3 text-xs text-slate-500">No conversations yet.</p>
        )}
        {conversations?.map((conversation) => (
          <div
            key={conversation.id}
            className={`group flex items-center rounded-lg ${
              conversation.id === activeId ? 'bg-slate-800 text-white' : 'hover:bg-slate-800/60'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(conversation.id)}
              className="flex min-w-0 flex-1 items-start gap-2 px-3 py-2 text-left"
            >
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <span className="min-w-0">
                <span className="block truncate text-sm">{conversation.title}</span>
                <span className="block text-xs text-slate-500">
                  {timeAgo(conversation.updatedAt)}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                remove.mutate(conversation.id, { onSuccess: () => onDeleted(conversation.id) })
              }
              className="mr-2 rounded p-1 text-slate-500 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
              aria-label={`Delete ${conversation.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </nav>

      {user && (
        <div className="flex items-center gap-3 border-t border-slate-800 px-4 py-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold uppercase text-white">
            {user.name.slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-white">{user.name}</p>
            <p className="truncate text-xs text-slate-500">
              {user.email}
              {user.role === 'ADMIN' && (
                <span className="ml-1 rounded bg-brand-600/20 px-1 text-brand-100">admin</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}
    </aside>
  );
}
