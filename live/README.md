# live

What stands beside a live stream, for whoever puts the picture on the air. Plain functions with no packages under them: your own worker keeps the state
they give back and starts the programs they name. Off by default, and nothing in the workspace needs it.

| File | What it does |
|---|---|
| `sdp-bitrate.ts` | Asks the browser for a steady picture: the most it may send, and the least it should |
| `content-health.ts` | Looks once a second at what goes out: black, frozen, silent, nothing there, or not known |
| `brb-slate.ts` | Puts up a still card when the picture is gone for more than four seconds, and takes it down again |
| `pair.ts` | Two relays, never both sending to one place: when one falls silent the other takes over |
| `ladder.ts` | What is tried, in which order and how long, for each way a stream fails; at last it calls a person |
| `watchdog.ts` | Starts a program that stalled again, waits longer each time, and stops when it is no use |
| `leak-gate.ts` | Takes stream keys, passwords and inside addresses out of whatever is written down |

`import { createRelayPair, reconcileRelayPair } from '@siso-blocks/live'`. The page a person sees is Shows (`bos/workspace/src/shows`).
