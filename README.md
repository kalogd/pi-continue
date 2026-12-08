# Pi Continue

An opt-in Pi extension that checks whether an agent has stopped before completing requested work. It uses a separate `openai-codex/gpt-6-luna` call with `xhigh` reasoning and may ask the agent to continue when there is no apparent blocker.

## Setup

Add the absolute path to `index.ts` to the `extensions` array in Pi's settings, or load it for one session:

```sh
pi -e /path/to/pi-completion-guard/index.ts
```

The extension requires an authenticated `openai-codex` provider with `gpt-6-luna` available. It starts disabled.

## Use

- `/completion-guard` toggles the guard on or off.
- `/completion-guard limit 3` sets the maximum number of continuations per user request. The allowed range is 1–10; the default is 1.

The toggle and limit reset on reload. Changing the limit does not enable the guard or reset the current request's count. The footer shows `guard: on` when enabled and `guard: checking` during an assessment. Notifications report the assessment; continuation instructions appear in the conversation.

## Caveats

- The assessor receives a bounded transcript including prompts, assistant messages, tool arguments, and tool output. These may contain source code or secrets and are sent to OpenAI using your configured credentials. Images and thinking blocks are omitted. Only enable the guard when this disclosure is appropriate.
- Each assessment adds cost and latency. Errors, timeouts, uncertain verdicts, cancellations, and genuine blockers do not trigger a continuation. Additional continuations depend on the assessor finding evidence of progress; its judgment may be wrong. The guard does not independently verify completion or override safety and permission rules.
- TUI/RPC notifications are not displayed in print or JSON mode.

## Tests

With Node.js 24 or a version supporting native TypeScript type stripping:

```sh
npm test
```
