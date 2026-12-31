# My desk

On Home press the lamp beside **Here now** (on phones, open the face and choose **Walk the office**, or tap the dark lamp when alone) or open People, choose your profile and press **My desk**. Tap the lamp, drag things by hand or use the arrow keys. The first arrangement follows your profile ID. Tidy up restores it. The drawer adds and removes things. Turn the photograph over for a paper animal. Press a leaf to read the Thanks that grew it. Press the pot for the full history.

Swipe across the window or use the arrow buttons beside the name to walk through the office. On a wide screen, choose either neighbouring desk. Lamps start lit for colleagues shown as available. Tap the coffee icon to carry a coffee or note, then choose **Set down** on a colleague’s desk.

On someone else's profile choose **Desk**, then **Leave a note**. Coffee and notes are also ordinary private messages. The desk reads them from the two-person room, so deleting a message removes the corresponding delivery. No new delivery store is needed. The server saves validated furniture positions on the staff profile. Share the address `#/people/<id>/desk` with a colleague to show the same arrangement on their phone or computer. Guests cannot visit.

Run the tests from the kit root.

```sh
npx vitest run --project blocks bos/workspace/src/desk/desk.test.ts
```

## Materials and motion

The existing Agency OS StillWorld supplies the view, Living the paper otter, ClaySpot the drawer pieces and awards, and LiftOut and TurningTrophy the trophy viewer. The window and desk objects are original paper props made for this scene. The otter and hedgehog on the mugs come from the team’s sticker sheet. Each window uses the public profile landscape. The wood and paper textures were generated locally.

Who made the pictures: Gemini painted the lamp, mug, radio, books, pot, frame, dormouse, takeaway cup and window on 30 December 2026. The gold and green lamps, the blue and green mugs, the lit bulbs and the dormouse's open eye are edits of those paintings in Pillow. `oak.webp` and `paper.webp` are noise drawn by NumPy, `../kitchen/cork.webp` is drawn procedurally by `../kitchen/cork.py`, and the kettle in `../live` is drawn in Pillow.

Three approaches considered were painted on/off states, a 3D scene, and movable paper cutouts with shadows projected from the lamp. The third lets a finger interrupt the movement and makes the light follow a moved lamp with no new engine. Positions are the centres of footprints in a 390 × 510 scene. Depth follows the foot of each object and the held object comes forward until release.

Interaction references were [use-gesture](https://github.com/pmndrs/use-gesture) (MIT) for pointer capture and [dnd kit](https://github.com/clauderic/dnd-kit) (MIT) for keyboard movement. The implementation uses browser Pointer Events and React. No third-party code or dependency was added.

Tap your own mug to save how you take your drink. Use the kettle in the office or the + menu in a team room to offer tea or coffee. Colleagues here at the same published shift location can join for five minutes. Only the maker sees their orders. Press “It’s ready” to send the cups home. Invitations and orders stay in memory and disappear when the round ends. Quiet hours and calls take precedence.

The [tea-bot](https://github.com/kyle-ilantzis/tea-bot) Slack announcement flow (GPL-3.0) was a reference. The tray, kettle and presence implementation are original.

The kitchen is the last room on the office walk. Open `#/people/<your-id>/desk?room=kitchen` to go straight to the kettle. The optional shared board loads on its wall.
