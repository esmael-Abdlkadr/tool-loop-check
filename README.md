# Testing the tool loop of AI Connect

[AI Connect](https://github.com/tensorpass/aiconnect) is TensorPass's open source SDK. It lets a website's AI chat use tools, such as placing an order. This project plays random conversations on it and checks five rules:

1. An order the visitor declined is never sent.
2. One yes sends one order, one time.
3. Each order gets one result, under an id no other order has.
4. After Stop, no order is sent and the model is not asked again.
5. After a page reload, a running order is not sent again and its result comes back.

**Result:** the newest code on 27 December 2026 (commit `291a1cb`) passes all five. Versions 0.1.23 to 0.1.26 fail rule 3, because two orders in one chat could have the same id. TensorPass fixed that in 0.1.27.

**[See the results page](https://esmael-abdlkadr.github.io/tool-loop-check/)**

## Run it

You need Node.js 22.18 or newer and git. No API key is needed.

```bash
npm install
npm run all
```

Then open `docs/index.html`.

| Command | What it does |
| --- | --- |
| `npm run setup` | Downloads the newest AI Connect code, at a fixed commit |
| `npm run check` | Tests five published versions and the newest code |
| `npm run broken` | Breaks copies of the code on purpose, to prove the rules can fail |
| `npm run report` | Makes the page |

## How it works

- `src/check.ts` makes the conversations with [fast-check](https://fast-check.dev). When one breaks a rule, fast-check makes it as small as it can.
- `src/play.ts` plays a conversation with a pretend model, shop and visitor. The code in the middle is AI Connect's own `runConversation`.
- `src/rules.ts` has the rules.

The seed is fixed, so everyone gets the same conversations.

## Limits

- No real AI model is used. This tests the code around the model, not how a real model behaves.
- I read AI Connect's docs and code first, so I knew that ids can repeat. I did not find that bug blind.
- Auto approval, "Always approve in this chat" and real MCP servers are not tested yet.

This is my own project. It is not made by TensorPass.
