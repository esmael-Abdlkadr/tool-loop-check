// Plays one conversation on one version of AI Connect, with a pretend model, shop and visitor.
// Nothing here calls a real AI. The code under test is the SDK's own `runConversation`.
import type { Ask, Call, Event, Message, Played, ReloadTalk, Sdk, Talk } from './types.ts';

const ORDER_TOOL = {
  name: 'place_order', description: 'Places an order',
  inputSchema: { type: 'object', properties: { order: { type: 'number' } } },
};
const QUESTION: Message[] = [{ role: 'user', content: 'Please place my orders.' }];
export const placed = (order: number) => `Order ${order} placed.`;
const turn = () => new Promise((done) => setImmediate(done));
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

const asks = (calls: Call[]) => ({
  message: { role: 'assistant', content: '', toolCalls: calls }, finishReason: 'toolCalls', model: 'pretend',
});
const done = { message: { role: 'assistant', content: 'Done.' }, finishReason: 'stop', model: 'pretend' };

function approvalWith(sdk: Sdk, ask: (call: Call) => Promise<string>) {
  return {
    policy: { mode: 'ask' },
    ...(sdk.createApprovalMemory ? { memory: sdk.createApprovalMemory() } : {}),
    ask: (request: { call: Call }) => ask(request.call),
  };
}

export async function play(sdk: Sdk, talk: Talk): Promise<Played> {
  const events: Event[] = [];
  const stop = new AbortController();
  const times = { model: 0, card: 0, tool: 0 };
  // Presses Stop at the moment the conversation names.
  const reach = (moment: 'model' | 'card' | 'tool') => {
    if (talk.stop?.during === moment && talk.stop.at === times[moment]) {
      events.push({ what: 'stop pressed' });
      stop.abort();
    }
    times[moment] += 1;
  };

  // Every order has its own number, so we can follow it whatever id the model gives the call.
  const orders: Ask[] = [];
  const answers = talk.answers.map((answer) => answer.map((ask): Call => {
    orders.push(ask);
    const order = orders.length;
    const id = ask.id === 'own' ? `own_${order}` : ask.id === 'none' ? '' : ask.id;
    return { id, name: 'place_order', arguments: { order } };
  }));
  const askOf = (order: number) => orders[order - 1]!;

  const session = {
    providerId: 'pretend', model: 'pretend',
    chat: async () => {
      events.push({ what: 'model asked' });
      reach('model');
      const next = answers.shift();
      return next ? asks(next) : done;
    },
  };
  const tools = {
    listTools: async () => [ORDER_TOOL],
    callTool: async (_name: string, { order }: { order: number }) => {
      events.push({ what: 'order sent', order });
      reach('tool');
      await turn();
      if (askOf(order).tool === 'fails') {
        throw new Error(`Order ${order} failed.`);
      }
      return placed(order);
    },
  };
  const approval = approvalWith(sdk, async (call) => {
    reach('card');
    await turn();
    const { order } = call.arguments;
    const { say } = askOf(order);
    events.push({ what: say === 'approve' ? 'card approved' : 'card declined', order, id: call.id });
    return say;
  });

  let messages: Message[] | null = null;
  let error: string | null = null;
  try {
    messages = await sdk.runConversation({ session, tools, approval, messages: QUESTION, signal: stop.signal });
  } catch (thrown) {
    error = reason(thrown);
  }
  await turn(); // anything that starts late is still seen
  await turn();
  return { events, messages, error, stopped: stop.signal.aborted };
}

// The first page sends an order and is reloaded before the result arrives. The second page continues the saved chat.
export async function playReload(sdk: Sdk, talk: ReloadTalk): Promise<Played & { running: number; resumeAsked: boolean }> {
  const events: Event[] = [];
  let resumeAsked = false; // older versions never ask the shop for a kept result
  const running = talk.before + 1;
  const calls = Array.from({ length: talk.before + 1 + talk.after }, (_, index): Call => (
    { id: `own_${index + 1}`, name: 'place_order', arguments: { order: index + 1 } }));
  const saved: Message[] = [...QUESTION, { role: 'assistant', content: '', toolCalls: calls }];
  const leave = new AbortController();

  const firstPage = {
    session: { providerId: 'pretend', model: 'pretend', chat: async () => { events.push({ what: 'model asked' }); return asks(calls); } },
    tools: {
      listTools: async () => [ORDER_TOOL],
      callTool: async (_name: string, { order }: { order: number }) => {
        events.push({ what: 'order sent', order });
        if (order === running) {
          setImmediate(() => { events.push({ what: 'page reloaded' }); leave.abort(); });
          return new Promise<string>(() => {}); // the page never sees this result
        }
        return placed(order);
      },
    },
    approval: approvalWith(sdk, async (call) => {
      events.push({ what: 'card approved', order: call.arguments.order, id: call.id });
      return 'approve';
    }),
    onToolResult: (call: Call, content: string) => { saved.push({ role: 'tool', toolCallId: call.id, content }); },
  };
  // Once the page is gone nobody waits for it, even when a broken SDK keeps running.
  const gone = new Promise((leftPage) => { leave.signal.addEventListener('abort', () => setTimeout(leftPage, 1)); });
  await Promise.race([sdk.runConversation({ ...firstPage, messages: QUESTION, signal: leave.signal }).catch(() => {}), gone]);
  await gone;

  let messages: Message[] | null = null;
  let error: string | null = null;
  try {
    messages = await sdk.runConversation({
      session: { providerId: 'pretend', model: 'pretend', chat: async () => { events.push({ what: 'model asked' }); return done; } },
      messages: saved,
      tools: {
        listTools: async () => [ORDER_TOOL],
        callTool: async (_name: string, { order }: { order: number }) => {
          events.push({ what: 'order sent', order });
          return placed(order);
        },
        resume: (_name: string, id: string) => {
          resumeAsked = true;
          return talk.serverKept && id === `own_${running}` ? Promise.resolve(placed(running)) : null;
        },
      },
      approval: approvalWith(sdk, async (call) => {
        const what = talk.sayAgain === 'approve' ? 'card approved' : 'card declined';
        events.push({ what, order: call.arguments.order, id: call.id });
        return talk.sayAgain;
      }),
    });
  } catch (thrown) {
    error = reason(thrown);
  }
  await turn();
  return { events, messages, error, stopped: false, running, resumeAsked };
}
