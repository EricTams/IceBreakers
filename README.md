# IceBreakers

A Jackbox-style word game. One screen shows a QR code, everyone joins from their
phone, and each round you get two words and have to say what connects them.

**Play:** https://erictams.github.io/IceBreakers/

## How a game goes

1. Someone taps **Start a game**, on a laptop, a TV or just their phone. Everyone
   else scans the code or types it in, then picks a name and an icon. Icons are one each,
   first come first served.
2. The host starts the game. It takes 3 to 8 players.
3. **Fill in the blanks.** Everyone gets five prompts asking for a good or bad
   person, place or thing. The answers become the words of the game.
4. **Link two words.** Each round everyone gets two pairs, one word from our list
   and one from somebody's blanks. Never your own.
5. **Head to head.** Two players had each pair. Whoever wrote the madlib reads
   both answers out loud and taps **I read it**; then everyone else taps the
   answer they like best. One tap, and it is final.
6. **Reveal.** Who wrote what, who voted for it, and where the word came from.
   Anyone can thumbs-up an answer that is not theirs and that they did not vote
   for.
7. Three rounds, then the final scores.

| | Round 1 | Round 2 | Round 3 |
| --- | --- | --- | --- |
| Each vote | 100 | 200 | 300 |
| Winning the pair | 50 | 100 | 150 |
| Each thumbs up | 25 | 50 | 75 |

Anyone who finishes writing early can draw on a shared canvas until the rest are
done, in their icon's colour or a darker one. The shared screen shows it too. The
newest pixel wins, and the drawing lasts the whole game.

If only one of the two answered, they win the pair without a vote. If neither
did, the pair is skipped.

## How it works

The networking is ArtSlicer's, and its README explains it in full. In short: the
host device is the server. It owns all the state and every deadline, phones only
send intents, and both run the same static bundle from GitHub Pages.

Messages travel through **ArtSlicer's WebSocket relay**, which carries strings
and never reads them, so one relay serves both games. If it goes down, or its
`ALLOWED_ORIGINS` stops covering this site, this game stops connecting too.
Builds without `VITE_RELAY_URL` fall back to WebRTC, which needs a shared Wi-Fi.

```
src/
  shared/   protocol, room state and per-player view types, used by both sides
  game/     reducer, dealing, scoring, prompts, words: pure, no React or network
  net/      the transports, behind one interface
  host/     host device: lobby, shared screen, loopback for the local player
  client/   joining, identity, reconnecting
  sound/    which sound goes with what, the player for them, the mute button
  screens/  everything after the lobby, for phones and the shared screen alike
```

The canvas (`shared/doodle.ts`) travels outside the room state, as batches of
pixels stamped with when they were drawn, so every screen settles on the same
picture whatever order they arrive in.

Every device plays sound, once it has been touched. `sound/cues.ts` decides what
plays when; the low-time loop is only for a player who has yet to submit.

`game/view.ts` decides what each screen may know. Answers go only to the reader
until they have been read, and authors go to nobody until the votes are in.

To change the content, edit `src/game/prompts.ts` and `src/game/words.ts`. Icons
and their colours are in `src/shared/avatars.ts`.
Timers and player limits are in `src/shared/gameState.ts`, and points are in
`src/game/scoring.ts`.

## Development

```bash
npm install
npm run dev     # http://localhost:5173/IceBreakers/, also on the LAN
npm test
npm run build
```

To play through a relay locally, set `VITE_RELAY_URL`; see `.env.example`.
Add `?as=name` before the `#` to be several players in one browser.
Open `#/draw` to go straight to the canvas, with no room, or `#/crowns` to see
every icon wearing the winner's crown.

Pushing to `main` tests, builds and deploys. The relay's address comes from the
repository variable `RELAY_URL`.
