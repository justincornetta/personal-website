# Builder mode

Change the VR game from inside it. You hold a button, point at something and say what you'd like. Claude Code changes the code on a small server of your own, and the new version loads around you while you stay in VR.

None of this is part of the public site. It works on a copy of the game that only you can open.

## Using it

| | In the headset | On a screen |
| --- | --- | --- |
| Ask for a change | Hold **Y** on the left controller, point, talk, let go | Hold **B**, point with the mouse, talk, let go |
| "Exactly this one" | Pull the trigger while you hold Y, for up to three things | Click while you hold B |
| Undo, redo, stop, try again, type | Tap **Y** | Tap **N** |

- You play on while Claude works. In a fight, a change waits until the fight is over, or until you choose "Load it now".
- You stay where you were, with the same health and enemies.
- A change that crashes is taken out again by itself, and Claude gets to fix it.
- It needs the controllers. Bare hands have no Y button.

## Playing together

Two people (up to four) can be in the town at once, for example one in the headset and one at a computer. Both see the same characters, presents and snowballs, and a change made by one shows up for both without anyone leaving.

- The front door has two buttons for it. "Copy a link for the second player" makes an invitation that works for a week. "The second player is on this computer" opens the game right there for them.
- They can only come in while you're playing, because they can't wake the server.
- They ask for changes the same way you do, but nothing they ask for goes to Claude by itself. You see their words, tap **Y** (or use the card on the screen), and choose "Send to Claude" or "Not this one". It's your Claude account, and [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance) don't let others use it, so every request has to be one you chose to send.
- With somebody else there, the world doesn't stop while you point and talk.
- Survival is for one or for a team. When somebody goes in, a sign in town lets the other one follow, also in the middle of a fight. Whoever runs out of health is down for 20 seconds: stay next to them for 3 seconds to help them up. Otherwise they're back for the next wave. You lose when nobody's standing. It's set to be a little harder to win than alone (`TEAM` in `team.js`).
- Boxing is still for one player. Whoever goes in leaves the town for that long.
- Your name over your head is the first line of `name` in the data folder on the server, or "Player 1".

## How it works

1. **The page** (`client/`) owns the screen, the headset and the microphone. Every version of the game runs in a frame of its own with a stand-in for the renderer, so a new one can take over without leaving VR.
2. **The server** (`server.mjs`) serves the page and the game, turns speech into text, hands requests to Claude Code, checks the code that comes back, and keeps each change as a git commit. Undo and redo go from one to the other.
3. **The front door** (`door/`) is a small page that's always up. It asks for your passphrase, wakes the server and sends you in. The server sleeps when nobody's playing.

| File | What it does |
| --- | --- |
| `work.mjs` | One request after the other: listen, change, check, keep. Takes back what crashes |
| `claude.mjs` | Talks to Claude Code, which runs as it comes, signed in with your own subscription |
| `prompt.md` | What Claude is told about its job |
| `also.md` | What else Claude may look at: the Secret Santa book and movie, so their characters can visit the game |
| `check.mjs` | Finds slips in the code that would break the game: bad syntax, names nobody defined, imports that aren't there |
| `history.mjs` | The versions, as commits in the copy |
| `live.mjs` | Playing together: passes messages between players, and keeps what guests ask for until you decide |
| `speech.mjs` | Speech to text on the server itself |
| `pass.mjs` | The signed passes between the front door and the server |
| `client/stage.js` | Shares one renderer and one VR session between versions |
| `client/point.js` | What you point at, what it's called, which code made it, and a picture of it |
| `client/games.js` | What's special about each game: when it's ready, and how to put you back where you were |
| `client/live.js` | The line to the other players, which stays open while versions come and go. What they share is up to the game (`together.js` there) |
| `client/stay.js` | Keeps the server awake while you play, and has it started afresh before its time is up |

## Trying it on your own computer

It needs Node.js 22 or newer, and [Claude Code](https://code.claude.com/docs) installed and signed in. Give it a spare copy of this repository, because every change becomes a commit on whatever branch that copy is on.

```sh
npm ci
npm start -- --repo ../../../a-spare-copy
```

Then open http://localhost:8080. Without `BUILDER_KEY` it only answers this computer. `--game` picks another folder in `public/`, `--model` and `--effort` are passed on to Claude Code (Opus 5.6 at medium effort if you leave them out), `--speech` is a folder with the speech model (without it, type), and `--look` is another copy of the repository that Claude may look at but not change.

## Setting up a server

This uses [Vercel Sandbox](https://vercel.com/docs/vercel-sandbox), where the free plan covers roughly 100 hours of play a month (as of late 2026) and pauses instead of charging. Any Linux server with an https address would do, but then the front door needs changing.

1. Make a sandbox that keeps its files (2 processors, 4 GB of memory, port 8080, snapshots that never expire), in a Vercel project of its own.
2. On it, run `sh setup.sh <repository> <branch with the game> <branch with builder mode> <branch with the Secret Santa movie>`. Leave the last ones out once everything is on one branch.
3. Sign in to Claude Code there, from your own terminal: `npx sandbox exec -it --project <project> --scope <team> <sandbox> -- claude auth login`. That's Anthropic's own sign-in. Nothing in here sees it or passes it on.
4. Deploy `door/` to that project: root directory `tools/vr-builder/door`, files outside it included, output directory `public`. It needs three environment variables:
   - `DOOR_SECRET`: a long random text, such as the output of `openssl rand -hex 32`
   - `SANDBOX`: the sandbox's name
   - `SIGN_IN`: the command from step 3, which is shown when the sign-in is about to run out
5. Make the link for choosing the passphrase. It works once, within a week:

   ```sh
   DOOR_SECRET=… node -e 'import("./door/door.mjs").then((d) => console.log(d.setupLink(process.argv[1], process.env.DOOR_SECRET)))' https://<front door>
   ```

## Looking after it

- **Changes made in VR** only live on the server until somebody brings them into the game's branch. `sync.sh` does the server's half: it brings in what's new in the branch, and prints what the branch doesn't have yet. The steps are at the top of that file.
- **Claude's sign-in** runs out after about four weeks. Builder mode says so from five days before. Sign in again with the command from step 3.
- **A forgotten passphrase**, or signing every device out: make a new link with step 5. If `DOOR_SECRET` is gone too, set a new one and deploy the front door again first.
- **What Claude can see**: the game's folder, which it may change, and `~/also`, which it may only look at. `setup.sh` picks what goes in there and `also.md` explains it to Claude. It can't see photos, other projects or the web.
- **A different Claude**: the model and effort are set near the top of `server.mjs`. A smaller model or less effort answers sooner and uses less of your plan, more effort suits bigger changes. A new choice starts a new conversation, which gets to see the last few changes.
- **A newer builder mode**: run `setup.sh` again, and deploy the front door again if `door/` or `pass.mjs` changed. It's used from the next time the server wakes up.
- **When something's wrong**, look in `~/.vr-builder/log` on the server.

## What keeps it safe

- The passphrase isn't kept anywhere, only a scrypt hash of it that's no use without `DOOR_SECRET`. After ten wrong tries the door stays shut for an hour.
- A guest has a pass of another kind, which opens the game and nothing else: no undo, no view of what you asked for, no way to wake or restart the server. The words of a guest are cleaned of anything you couldn't see, and what they pointed at is put into words by the server. A new passphrase ends every invitation.
- Claude Code can only read and change files inside the game's folder of that one copy. It can't run commands or open web pages, and it can't see its own sign-in.
- The game's code never runs on the server. In the browser, it can't load from or send to any other site.
- The server has no key to the repository, so it can't push anything. What gets into the game goes through a pull request like everything else.
- Recordings are turned into text on the server and then dropped. The text, the pictures and the code go to Claude, as with any use of Claude Code.

## Tests

`npm test` covers the server, the front door, what guests may do, and `sync.sh`, with a stand-in for Claude.

Speech to text is [NVIDIA's parakeet-tdt-0.6b-v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) (CC BY 4.0), run with [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx).
