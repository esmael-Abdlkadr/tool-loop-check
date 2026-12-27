// What one version of AI Connect gives us. Only the parts this project uses.
export interface Call { id: string; name: string; arguments: { order: number } }
export interface Message { role: string; content?: unknown; toolCalls?: Call[]; toolCallId?: string }
export interface Sdk {
  runConversation(options: Record<string, unknown>): Promise<Message[]>;
  createApprovalMemory?: () => unknown;
}

// One order the pretend model asks for, and what the visitor says to it.
export interface Ask { id: 'own' | 'call_0' | 'call_1' | 'none'; say: 'approve' | 'decline'; tool: 'works' | 'fails' }
export interface Talk { answers: Ask[][]; stop: { during: 'model' | 'card' | 'tool'; at: number } | null }

// A conversation whose page is reloaded while an order is still running.
export interface ReloadTalk {
  before: number; // orders in the same answer that finished before the reload
  after: number; // orders in the same answer that had not started yet
  serverKept: boolean; // whether the server kept the running order, so its result can come back
  sayAgain: 'approve' | 'decline'; // the visitor's answer to the card on the new page
}

export type Event =
  | { what: 'model asked' } | { what: 'stop pressed' } | { what: 'page reloaded' }
  | { what: 'card approved' | 'card declined' | 'order sent'; order: number; id?: string };
export interface Played { events: Event[]; messages: Message[] | null; error: string | null; stopped: boolean }
