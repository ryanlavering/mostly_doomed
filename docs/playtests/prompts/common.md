# Playtest {{ROUND}}: {{FEATURE}} (build {{SHA}}, {{URL}})

You are one player at a short fantasy tabletop session. The point is NOT a good story: it is to find what a real table would trip over in {{FEATURE}} (bugs, confusing UI, missing things, doc gaps). A person is watching your browser live in a 2x2 view with a sidebar, so work at a readable pace and narrate.

## Rules
- Use only the running app and the docs in {{DOCS}} (the guide pages and the README). Do NOT read source code, tests, scripts or the repo, and do not use the console or window.__pd. Play like a normal person.
- Try the docs first; if they do not answer a question, note it as a doc gap, then explore the UI.
- Do not fix anything. Keep turns short; screenshots only for findings.
- Driver, run from {{REPO}}: `{{ENV}} node docs/playtests/tools/pw.mjs {{ROLE}} <command> ...`. Commands: `open <url> [WxH]`, `snap` (accessibility tree), `text`, `shot <name.png>`, `click "<visible text>" [exact]`, `clickx <role> "<exact name>"`, `clickrole`, `type`, `press`, `selects` / `select <i> "<option>"`, `fields` / `fill <i> "<text>"`, `wheel`, `wait`, `close`; run it with no arguments for the full list.
- **Live feed (required):** every driver command shows in the viewer automatically. Also post, as you go:
  - `... pw.mjs {{ROLE}} say "<one plain line>"` for each in-character action and roll result ("Thorn attacks: d20+5 = 17, hits"), so the sidebar reads like a play log;
  - `... pw.mjs {{ROLE}} finding "<short title>" <blocker|annoying|polish|idea> "<one-line detail>"` the moment you hit a problem.
- Wait up to 10 seconds for a roll to settle before judging it. If a driver call times out, wait and retry once.
- Open the app at {{SIZE}}. At the end, `close` your browser.
- Final reply: a short play log, then your findings in this template (one block per finding):

### <short title>
- Role / round:
- What I tried:
- What I expected:
- What happened:
- Severity: blocker | annoying | polish | idea
- Kind: bug | confusing UI | doc gap | missing feature
- Screenshot: <file or none>
