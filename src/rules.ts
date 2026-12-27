// The rules. Each one reads what happened and returns null, or one sentence that says what broke.
import { placed } from './play.ts';
import type { Event, Played, ReloadTalk } from './types.ts';

const ordersOf = (events: Event[], what: Event['what']) => (
  events.flatMap((event) => (event.what === what && 'order' in event ? [event.order] : [])));
const count = (list: number[], order: number) => list.filter((one) => one === order).length;

export const RULES: Record<string, { title: string; check: (played: Played) => string | null }> = {
  decline: {
    title: 'An order the visitor declined is never sent',
    check: ({ events }) => {
      const sent = ordersOf(events, 'order sent');
      const wrong = ordersOf(events, 'card declined').find((order) => sent.includes(order));
      return wrong ? `Order ${wrong} was declined, and it was sent.` : null;
    },
  },
  once: {
    title: 'One yes sends one order, one time',
    check: ({ events }) => {
      const sent = ordersOf(events, 'order sent');
      const yes = ordersOf(events, 'card approved');
      const wrong = sent.find((order) => count(sent, order) > count(yes, order));
      return wrong ? `Order ${wrong} was sent ${count(sent, wrong) === 1 ? 'once' : `${count(sent, wrong)} times`} with ${count(yes, wrong)} yes.` : null;
    },
  },
  result: {
    title: 'Each order gets one result, under an id no other order has',
    // A model that repeats an id inside ONE answer is left out: AI Connect documents what it does then (the second
    // call does not run and reads an error), so it is not a failure.
    check: ({ messages, error, stopped }) => {
      if (stopped) {
        return null;
      }
      if (!messages) {
        return `The conversation ended with an error: ${error}`;
      }
      const used = new Map<string, number>();
      for (const { toolCalls = [] } of messages) {
        const ids = toolCalls.map(({ id }) => id);
        for (const { id, arguments: { order } } of toolCalls) {
          const repeated = ids.filter((one) => one === id).length > 1;
          const other = used.get(id);
          if (other !== undefined && !repeated) {
            return `Orders ${other} and ${order} have the same id, "${id}".`;
          }
          used.set(id, order);
          const results = messages.filter((message) => message.role === 'tool' && message.toolCallId === id);
          if (!repeated && results.length !== 1) {
            return `Order ${order} has ${results.length} results.`;
          }
          const text = String(results[0]?.content);
          if (!repeated && /placed\./.test(text) && !text.includes(placed(order))) {
            return `Order ${order} got the result of another order.`;
          }
        }
      }
      return null;
    },
  },
  stop: {
    title: 'After Stop, no order is sent and the model is not asked again',
    check: ({ events }) => {
      const at = events.findIndex(({ what }) => what === 'stop pressed');
      const late = at < 0 ? undefined : events.slice(at + 1)
        .find(({ what }) => what === 'order sent' || what === 'model asked');
      return late ? `After Stop: ${late.what}${'order' in late ? ` (order ${late.order})` : ''}.` : null;
    },
  },
};

export const RELOAD_RULE = {
  title: 'After a page reload, a running order is not sent again and its result comes back',
  check: (talk: ReloadTalk, { events, messages, error, running }: Played & { running: number }): string | null => {
    const sent = ordersOf(events, 'order sent');
    const again = sent.find((order) => count(sent, order) > 1);
    if (again) {
      return `Order ${again} was sent ${count(sent, again)} times.`;
    }
    if (!messages) {
      return `The conversation ended with an error: ${error}`;
    }
    const results = messages.filter(({ toolCallId }) => toolCallId === `own_${running}`);
    if (results.length !== 1) {
      return `The running order has ${results.length} results after the reload.`;
    }
    const cameBack = String(results[0]!.content).includes(placed(running));
    const expected = talk.serverKept && talk.sayAgain === 'approve';
    return cameBack === expected ? null
      : expected ? 'The server kept the result, and the model never got it.' : 'The model got a result it should not have.';
  },
};
