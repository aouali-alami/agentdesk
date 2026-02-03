import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Conversation, ConversationSummary, ToolInfo } from '../lib/types';

export const conversationKeys = {
  list: ['conversations'] as const,
  detail: (id: string) => ['conversation', id] as const,
};

export function useConversations() {
  return useQuery({
    queryKey: conversationKeys.list,
    queryFn: () => api.get<ConversationSummary[]>('/conversations'),
  });
}

/** Loaded once when a chat opens; afterwards the live stream is the source of truth. */
export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: conversationKeys.detail(id ?? ''),
    queryFn: () => api.get<Conversation>(`/conversations/${id}`),
    enabled: !!id,
    staleTime: Infinity,
    gcTime: 0,
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/conversations/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: conversationKeys.list }),
  });
}

export function useTools() {
  return useQuery({
    queryKey: ['tools'],
    queryFn: () => api.get<ToolInfo[]>('/tools'),
    staleTime: Infinity,
  });
}
