import { test } from 'node:test';
import assert from 'node:assert/strict';
import guard, { parseAssessment, transcript } from '../index.ts';

const assistant = { role: 'assistant', stopReason: 'stop', content: [{ type: 'text', text: 'Not implemented yet.' }] };
const user = { role: 'user', content: 'Implement persistence.' };
function setup(reply = '{"verdict":"continue","reason":"Not implemented","next":"Implement it"}') {
  const handlers: Record<string, Function> = {};
  const calls: any[] = [];
  const pi = { on: (name: string, fn: Function) => { handlers[name] = fn; }, registerCommand: (_name: string, command: { handler: Function }) => { handlers.toggle = command.handler; }, appendUsage: () => {} };
  guard(pi as any);
  const model = { provider: 'openai-codex', id: 'gpt-6-luna', reasoning: true };
  const ctx = { hasUI: false, signal: new AbortController().signal, modelRegistry: {
    find: (...args: any[]) => { calls.push(args); return model; },
    streamSimple: (_model: any, context: any, options: any) => { calls.push(options); calls.push(context); return { result: async () => ({ stopReason: 'stop', content: [{ type: 'text', text: reply }] }) }; },
  } };
  const event = { outcome: 'completed', continue: false, entries: [], context: { canContinue: true, pendingMessages: [], contextMessages: [user, assistant] } };
  handlers.before_agent_start({ messageType: 'user' });
  return { handlers, ctx, event, calls };
}

test('continues once using Luna xhigh', async () => {
  const { handlers, ctx, event, calls } = setup();
  assert.equal(await handlers.agent_before_settle(event, ctx), undefined);
  await handlers.toggle('', ctx);
  const result = await handlers.agent_before_settle(event, ctx);
  assert.equal(result.continue, true);
  assert.match(result.entries[0].content, /Implement it/);
  assert.deepEqual(calls[0], ['openai-codex', 'gpt-6-luna']);
  assert.equal(calls[1].reasoning, 'xhigh');
  assert.equal(await handlers.agent_before_settle(event, ctx), undefined);
  handlers.before_agent_start({ messageType: 'user' });
  assert.equal((await handlers.agent_before_settle(event, ctx)).continue, true);
});

test('configurable limit bounds continuations and resets for a new request', async () => {
  const { handlers, ctx, event, calls } = setup();
  await handlers.toggle('limit 3', ctx);
  await handlers.toggle('', ctx);
  assert.equal((await handlers.agent_before_settle(event, ctx)).continue, true);
  event.context.contextMessages.push({ role: 'toolResult', content: 'Test passed' } as any, assistant);
  assert.equal((await handlers.agent_before_settle(event, ctx)).continue, true);
  assert.match(calls[5].messages[0].content[0].text, /concrete evidence of meaningful progress/);
  assert.match(calls[5].messages[0].content[0].text, /Test passed/);
  assert.equal((await handlers.agent_before_settle(event, ctx)).continue, true);
  assert.equal(await handlers.agent_before_settle(event, ctx), undefined);
  handlers.before_agent_start({ messageType: 'user' });
  assert.equal((await handlers.agent_before_settle(event, ctx)).continue, true);
});

test('rejects invalid limits without changing the default or toggling', async () => {
  const { handlers, ctx, event } = setup();
  for (const arg of ['limit 0', 'limit 11', 'limit 1.5', 'unknown']) await handlers.toggle(arg, ctx);
  assert.equal(await handlers.agent_before_settle(event, ctx), undefined);
  await handlers.toggle('', ctx);
  assert.equal((await handlers.agent_before_settle(event, ctx)).continue, true);
  assert.equal(await handlers.agent_before_settle(event, ctx), undefined);
});

test('stops safely on uncertainty, invalid JSON, and missing action', async () => {
  for (const response of ['{"verdict":"uncertain","reason":"unknown","next":""}', 'no', '{"verdict":"continue","reason":"unfinished","next":""}']) {
    const { handlers, ctx, event } = setup(response);
    await handlers.toggle('', ctx);
    assert.equal(await handlers.agent_before_settle(event, ctx), undefined);
  }
  assert.equal(parseAssessment('null'), undefined);
});

test('skips errors, pending messages, other continuations and aborted requests', async () => {
  for (const change of [{ outcome: 'error' }, { continue: true }, { context: { canContinue: true, pendingMessages: [user], contextMessages: [user, assistant] } }]) {
    const { handlers, ctx, event, calls } = setup();
    await handlers.toggle('', ctx);
    assert.equal(await handlers.agent_before_settle({ ...event, ...change }, ctx), undefined);
    assert.equal(calls.length, 0);
  }
});

test('shows enabled and checking statuses and clears on toggle', async () => {
  const { handlers, ctx, event } = setup();
  const statuses: (string | undefined)[] = [];
  Object.assign(ctx, { hasUI: true, ui: { setStatus: (_key: string, value: string | undefined) => statuses.push(value), notify: () => {} } });
  await handlers.toggle('', ctx);
  await handlers.agent_before_settle(event, ctx);
  await handlers.toggle('', ctx);
  assert.deepEqual(statuses, ['guard: on', 'guard: checking', 'guard: on', undefined]);
});

test('filters thinking and truncates long tool output', () => {
  const text = transcript([user, { role: 'assistant', content: [{ type: 'thinking', thinking: 'secret' }, { type: 'text', text: 'answer' }] }, { role: 'toolResult', content: [{ type: 'text', text: 'a'.repeat(10000) }] }]);
  assert.doesNotMatch(text, /secret/);
  assert.match(text, /content truncated/);
});
