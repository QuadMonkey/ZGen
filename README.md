<p align="center">
  <img src="assets/zgen-full-logo.png" alt="ZGen" width="560">
</p>

<p align="center">
  <em>The Z stands for Generation and Zombies.</em><br>
  An interactive survival fiction in the style of the 1980s text adventures, set in modern times.
</p>

<p align="center">
  A game by<br>
  <img src="assets/gammolore-badge.png" alt="Gammolore" width="240">
</p>

---

## The story

It is 6:40 on a Friday morning. You are a Gen Z kid in a small town called Millbrook, running on four hours of
sleep and 14% battery. Your mom, a nurse, was called in to the hospital before dawn. Your phone is about to scream.

Something is going around, and it is not the flu. The government has opened three evacuation sites. You have to
survive the morning, find out what happened to your mom, and get out of town through one of them:

1. **A ferry from Pier 9** to Haven Island, a secure island settlement built in preparation.
2. **Bunker Halcyon**, a huge underground shelter in the Mount Kestrel mountains, stocked for years.
3. **Fort Marrow Airfield**, a helicopter extraction to the fleet offshore.

The game runs in your browser on a 1980s color computer sitting on a desk in an 80s bedroom. The room is rendered
in Blender (`tools/room.py`); the screen itself has scanlines, glass glare, a fake "loading" boot sequence and a
40-column pixel font.

## Play

**[Play it in your browser](https://quadmonkey.github.io/ZGen/)**, on a computer, phone or tablet. There is nothing to
install. To run your own copy, download this repository and open `index.html`.

- The title floats over the room. Click, or press any key: it fades, the view zooms in to the monitor, and the computer switches **on**. This also takes the game full screen (press `Esc` to leave).
- A new game asks for **your name**. Press Enter to skip it. Type `my name is <name>` to change it later. The game never
  assumes anything else about you.
- Any key or click while text is typing skips ahead to the end of it.
- The up and down arrow keys recall earlier commands.
- The monitor's **POWER** button switches the computer off and glides back out to the room and the title. Your game is autosaved.
- Add `?skip` to the address (`index.html?skip`) to skip the boot sequence.

### On a phone or tablet

The CRT picture fills the screen and you play by tapping. You never have to type.

- **Tap an underlined word** in the description of the room you are in. Scenery is examined straight away; a thing or
  a person opens a sheet of everything you can do with it.
- **The exit buttons** along the bottom show only the ways that really exist, with the place name once you have been there.
- **Bag** is what you are carrying. **Look** describes the room and lists everything in it, so nothing depends on
  spotting a word.
- **Menu** has Help, Wait, Hint, Undo, Map, Score, Save, Load, Text size, Clear text, Color, Sound, Restart and Full screen.
- A red **Attack** button appears when there is something to attack.
- **Type** opens the keyboard if you would rather write. The keypad at the bunker is on screen.
- On the **Map**, tap a place you have visited to walk there.
- The game **autosaves** as you play. If your browser throws the tab away, choose **Continue** when it starts again.

On a desktop the underlined words can be clicked too, `Tab` completes a word, and typing is always ready.

## How to play

You type short commands and the game answers, the way text adventures always have. Plain English works more often
than you would expect: try things.

```
> take phone and charger
> what do i do
> ask mrs alvarez about hector
> give her the pills
> go to town square
> throw speaker north
> undo
```

| What you want to do | Commands |
| --- | --- |
| Move | `n` `s` `e` `w` `ne` `nw` `se` `sw` `up` `down` `in` `out`, `leave`, `go back` |
| Walk somewhere you have been | `go to <place>` |
| Look around (free) | `look`, `examine <thing>`, `read <thing>`, `search <thing>`, `look in <thing>`, `listen`, `exits`, `where am i`, `map` |
| Handle things | `take`, `take all`, `take all except <x>`, `drop`, `open`, `close`, `put <x> in <y>`, `wear`, `remove`, `eat`, `drink`, `use <x> on <y>` |
| Phone | `check phone`, `turn on phone`, `turn off phone`, `plug phone into charger`, `call mom`, `text dani` |
| Fight | `attack zombie` (uses what you are holding), `attack zombie with <weapon>` |
| People | `talk <person>`, `ask <person> about <topic>`, `give <thing> to <person>`, `show <thing> to <person>` |
| Tools | `pry`, `cut`, `unlock`, `push`, `barricade`, `throw <x> <direction>`, `tape`, `make spear` |
| Help | `hint` (ask twice for the plain answer), `help`, `what now`, `where is <thing>` |
| Screen | `clear` (clear text: a plain readable font, no scanlines or flicker), `size` (text size), `color`, `sound` |
| Game | `inventory` (or `i`), `score`, `diagnose`, `undo` (or `oops`), `save`, `restore`, `restart`, `quit`, `verbose`, `brief`, `again` (or `g`) |

You can chain commands with `and`, `then`, commas or periods, and say `it`, `them`, `him` or `her`.

**Looking around is free.** Time only passes when you do something: move, take, open, fight, wait and so on. Reading,
examining, talking and asking for hints never cost a turn.

**Undo** takes back your last move, up to 20 in a row, including the one that killed you.

The text is color-coded: room names in yellow, things you can pick up in cyan, people speaking in green, your phone in mint, the
world moving on in pink, danger as white on a red bar, and routine replies such as "Taken." in a quiet blue. Your own commands are
amber. Type `color` to switch the colors off (and on again) if you prefer plain text.

### Sound

A short startup jingle plays when the ZGen logo appears, and there are three sound effects: a thump when you hit a zombie, a phone notification chime when your phone gets the alert or a new text,
and a blip when you score points. Type `sound` to switch them off and on (or `mute` and `unmute`). Sound is only an extra: everything
that happens is always in the text too, and a phone that is off, dead or left in another room makes no sound.

### Saving and loading

Your games are saved in **your own browser's storage** on the device you are playing on. Nothing is sent anywhere.

- **Autosave:** the game saves itself every time you make a move and when you leave the tab.
- **Manual save:** `save` keeps one extra copy that you control. `restore` (or `load`) brings it back. Saving again replaces it.
- **Start menu:** if a saved game exists, the game asks what you want when it starts: **New game**, **Continue** (the autosave) or
  **Load saved game**. Each option shows the room, score and move number so you can tell them apart. Choosing New game does not delete
  your saves. Autosaving only starts once you have made a move, so choosing the wrong save cannot wipe a newer one.
- **`quit` and `restart` ask "are you sure?"** first. Answer `y` or `yes` to go ahead; anything else cancels.

Saves belong to one browser, on one device, at one web address. They do not follow you to another phone or computer, and clearing
the site's data (or using a private window) removes them.

## How survival works

**Your phone is everything.** It is your only light, your clock, and (later) your boarding pass for the ferry.

- The battery drains by 1% every 2 moves while the phone is on. `turn off phone` stops the drain, but then you
  have no light and cannot show the ferry pass. The game warns you at 10% and 5%.
- It charges by 10% a move while it is plugged in: the charger must be in an outlet with the phone lying
  next to it. Picking up the phone or the charger stops it.
- **The power goes out at move 45.** After that wall outlets are dead. Portable power banks and a solar charger
  still work, and the **guard's generator at the Pier 9 gate** has a spare outlet that never goes out, so a flat
  phone can always be brought back.
- Dark places (the stockroom, the evidence room, the mine tunnel) need your phone on. In the dark you are
  likely to be bitten by something.

**Zombies get one free move, then they bite.** When you walk into a room with zombies you get one free action.
After that, every action you take lets them bite. Leave, or fight. Three bites and you are done. A hoodie takes
one bite for you, and a ballistic vest takes two. First-aid kits and bandages heal you, and so do some snacks.

Zombies are drawn to noise. There are more of them, in more places, the longer the morning goes on.

**You can only carry so much.** You can hold 6 things in your hands, plus 8 more inside your backpack. `wear`
things to carry them for free. Weapons: a baseball bat, nightstick, hockey stick, hammer, crowbar, or a spear
you can build yourself.

**Talk to people.** There are survivors in Millbrook. Some of them need help, and some of them can help you.

**Stuck?** Type `hint`. Hints follow where you are and what you have done. The first ask is a nudge; ask again for
the plain answer.

## How to win

You win by reaching one of the three escapes. Each one needs a different set of things, and you only get
to take one. The spoilers are folded away. Open one only when you want it.

<details>
<summary><strong>Spoilers: Pier 9 and the ferry to Haven Island</strong></summary>

1. Your phone receives a **boarding pass** with the emergency alert, a few moves into the game. Keep the phone charged, and keep it on.
2. Head south from Maple Street to the town square, then southeast to the river. Pier 9 is east along Harbor Road.
3. Harbor Road fills with a **horde** around move 30, and you cannot get through it. Draw it off with noise: take
   the Bluetooth speaker from Zap! Electronics (in the mall, southwest of the square), `turn on speaker`, then
   from Riverside Walk `throw speaker north` into the skate park. The zombies follow the music.
4. At the gate, `show phone to guard`. He scans the pass and opens the gate.
5. Go east to the pier and `board boat`.

Bonus: go to the hospital's staff room and open your mom's locker before you leave town. If you find her note,
you will find her on the island. The other two endings remember her as well.
</details>

<details>
<summary><strong>Spoilers: Bunker Halcyon</strong></summary>

1. The bunker is at the end of the old mine tunnel, up Mount Kestrel. Go northwest from the town square through
   Greenwood Park to the trailhead, then keep going north.
2. The **Ranger Station** door is locked. Mrs. Alvarez, on the porch west of Maple Street, has the key, and she
   will trade it for her heart pills from the pharmacy. You can also pry the door open with a crowbar.
3. Inside, read the **logbook** for the keypad code, and take the **keycard**.
4. The tunnel past the station is pitch black. Turn your phone on.
5. At the Halcyon Gate, `swipe keycard`, then `enter code 6174`. When the door opens, go north.
</details>

<details>
<summary><strong>Spoilers: Fort Marrow Airfield and the helicopter</strong></summary>

1. Go northeast from the town square to the Route 9 on-ramp, then east to the airfield gate.
2. The gate is chained shut. You need **bolt cutters**, which Handy Hank's Hardware (east off Main Street) sells.
   `cut chain with bolt cutters`.
3. The helicopter comes for a **signal flare**, and the **flare gun** is locked in the police station's evidence
   room, below the station. Its door needs prying open with a crowbar (the garage toolbox has one), and the room
   is dark, so bring your phone.
4. Cross the hangar (watch for zombies) and go east to the helipad. `fire flare gun`.
</details>

## Scoring

The game is scored out of **125**. You earn points for finishing quests, for finding things, for fighting, for
helping people, and 20 points for reaching an escape. Type `score` any time.

| Score | Rank |
| --- | --- |
| 100 or more | GOATED |
| 85 to 99 | Main Character |
| 65 to 84 | Locked In |
| 45 to 64 | Mid |
| 25 to 44 | Background Character |
| 10 to 24 | NPC |
| 0 to 9 | Cooked |

A full 125 is possible, but it means doing almost everything in Millbrook before you leave, and that includes
helping people along the way and doing a few things before the power goes out.

## Develop

- `game.js`: the whole game. World data (rooms, items, events, endings) is at the top, and the parser and verbs
  are below.
- `index.html`: the monitor, the screen effects, the boot sequence and the phone layout. Add `?mobile` to the address
  to force the phone layout on a desktop browser.
- When you change `game.js` in a way `index.html` depends on, bump the `?v=` number on the `game.js` script tag in
  `index.html`. Browsers cache files for a few minutes, and the number makes sure a new page never runs an old engine.
- `tools/room.py`: the Blender script that builds and renders the bedroom into `assets/room/`.
- `test.js`: run `node test.js`. It replays all three endings (typed, and using only what the tap buttons offer), the
  side quests and a perfect 125-point run, and fuzzes the engine with 20,000 commands.

## Licence

Everything original in this repository, including the code, text, names and artwork, is released under the MIT
licence (see `LICENSE`).

Third party: the pixel font [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) is under the
SIL Open Font License 1.1 (see `assets/fonts/OFL.txt`).

ZGen is inspired by the classic text adventures of the 1980s. It is an original game and is not affiliated with,
or endorsed by, any of their makers.
