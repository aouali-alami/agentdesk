import { useState } from 'react';
import { Chat } from './Chat';
import { Sidebar } from './Sidebar';

export function Workspace() {
  const [activeId, setActiveId] = useState<string>();
  // Changing the key remounts <Chat>. A conversation created mid-stream only updates
  // activeId, so the running stream isn't interrupted.
  const [chatKey, setChatKey] = useState(0);

  const open = (id?: string) => {
    setActiveId(id);
    setChatKey((key) => key + 1);
  };

  return (
    <div className="flex h-screen bg-slate-50">
      <Sidebar
        activeId={activeId}
        onSelect={(id) => id !== activeId && open(id)}
        onNew={() => open(undefined)}
        onDeleted={(id) => id === activeId && open(undefined)}
      />
      <main className="min-w-0 flex-1">
        <Chat key={chatKey} conversationId={activeId} onConversationCreated={setActiveId} />
      </main>
    </div>
  );
}
