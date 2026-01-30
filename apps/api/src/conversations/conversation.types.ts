/** A tool call as requested by the model and stored on the assistant message. */
export interface StoredToolCall {
  id: string;
  name: string;
  arguments: unknown;
}
