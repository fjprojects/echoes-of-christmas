# Echoes of Christmas — Game Design Document

**Role:** Creative Game Direction  
**Version:** 1.1 — Technical compatibility review against the implemented engine  
**Scope:** Player experience, level design, art direction, audio direction, and competition presentation.  
**Boundary:** This document records the design direction. OpenCode owns architecture, engine code, and JavaScript implementation. The engine files are the source of truth for mechanics.

---

## 0. Implementation Baseline

This revision aligns the document with the actual project files:

- `src/game/levels.js` — three compiled levels and their gate wiring.
- `src/game/simulation.js` — turn rules, gate rules, echo replay, and win condition.
- `src/game/gameController.js` — recordings, rewinds, pause/resume, room restart, level select, return to title, and phases.
- `tests/simulation.test.js` and `tests/presentation.test.js` — automated tests for the engine and presentation adapter.
- `src/presentation/INTERFACE.md` — the boundary for visuals, UI, and audio.
- `src/main.js` — the wired app entry that connects the controller to the Canvas renderer, UI, and audio modules.

**What the engine actually does:**

| Topic | Implemented behavior |
|---|---|
| Time model | Turn-based. The player, echoes, plates, and gates do not change while the player thinks. |
| Commands | `UP`, `DOWN`, `LEFT`, `RIGHT`, `WAIT`. Every command advances exactly one tick, even when blocked or waiting. |
| Rewind | `R` saves the finished attempt as an echo, restarts the attempt at tick 0, and clears latches. An empty recording is ignored. |
| Echoes | Replay their command logs in lockstep from tick 0. Exhausted echoes wait forever and keep holding any plate under them. |
| Actors | The player and echoes never block each other. They may share a tile. |
| Plates and gates | Pressure plates use letters `A–Z`. Gates use digits `0–9`. A gate opens only when every required plate is occupied by at least one actor and every required latch is lit. |
| Latch switch | `K` is a lantern switch. Entering its tile latches it on for the rest of the attempt. It clears on rewind. Echoes can trigger it. One `K` per map is supported. |
| Goal | `T` is the Christmas tree goal tile, shown visually as the Star Socket at the foot of the Great Everlight. Only the current player completes a level by entering it. |
| Echo limit | None. Extra echoes are allowed and do not block other actors. `resetTimeline()` adds an echo; it never deletes one. `restartRoom()` clears all echoes and restarts the current level. There is no single-echo delete. |
| Flow | `title ⇄ playing ⇄ paused`; `playing → solved → playing (next level) → … → complete`. `restartRoom()` works in `playing`, `paused`, or `solved`; `selectLevel(n)` starts a chosen level fresh; `returnToTitle()` clears the active run and returns to `title`. After the last level is solved, `nextLevel()` enters `complete`; Play Again starts from Level 1. |

**Current UI status:** `src/main.js` now wires the real controller to the Canvas renderer, the UI layer, and the procedural audio module. The title screen, level select, How to Play, guided tutorial, echo choir HUD, whisper/hint strip, keyboard and touch controls, pause menu, room restart, level-complete card, and victory screen are connected. `UI_LEVELS` in `main.js` is built from the compiled engine levels, so the running app uses the engine titles, IDs, objectives, and hints. The static fallback `DEFAULT_LEVELS` in `ui.js` is not used when the app passes `UI_LEVELS`. Sections 5–8 describe this wired presentation plus a small number of labeled future ideas. The Stage Demo preload for the competition pitch is the main presentation hook that does not exist yet.

**Canonical level data:**

| # | Engine title | ID | Reference echoes | Reference ticks | Actual minimum echoes in the current map |
|---|---|---|---|---|---|
| 1 | The First Echo | `first-echo` | 1 | 16 | 1 |
| 2 | Two Hands | `two-hands` | 2 | 16 | 2 |
| 3 | The Lantern in the Grove | `lantern-grove` | 3 | 31 | **1, because of an unintended shortcut** |

The Level 3 shortcut is a real engine-valid path. It is documented in Section 3.3 and listed as a blocking compatibility issue in the final questions.

---

## 1. Game Design Vision

### 1.1 Elevator pitch

> **You cannot be in two places at once. Be in more.**

*Echoes of Christmas* is a short, hand-crafted 2D puzzle adventure set in a snowbound Christmas village. Every time Nell, a young lamplighter, rewinds time, her previous attempt stays behind as a frost ghost. That echo repeats everything she did — every step, every wait, every blocked bump — and can hold switches and gates open for the person she is now.

The giant village tree is dark. Nell cannot light it alone. She must learn to work with who she was a moment ago.

### 1.2 Player fantasy

You are small, warm, and slightly overwhelmed in a very large winter night. You have one magic bell and no special strength. Your power is not control over time. It is **trust in your past self**.

The game should make the player feel clever, not hurried. Because time only moves when the player gives a command, there is room to think, plan, and enjoy the "aha" moment.

### 1.3 Design pillars

1. **One rule, many aha moments.** A plate holds a gate while someone stands on it. Echoes repeat your attempt. Gates can ask for more than one plate, or for a lantern and a plate together. Every puzzle grows from those ideas.
2. **Read the room in one glance.** Plates use letters, gates use numbers, and matching floor threads show which plate and lantern feed which gate. The player should understand a new room without a paragraph of instructions.
3. **Every reset is a gift, not a failure.** Rewind is one key and always adds a helper. There is no death, no timer, and no fail screen.
4. **Small game, large feeling.** Three complete levels, each ending with the tree gaining another tier of light. The final image is the reward for the final idea.
5. **A diorama you want to touch.** The village looks like layered paper, painted wood, brass, frosted glass, and warm window light — not a generic tile set.

### 1.4 Theme

The tree was never powered by the star alone. It was powered by people doing small things for each other. Each echo is a small act of patience with your own past self. The final message is:

> **No one lights the tree alone.**

This theme is shown through play first and stated in one short line at the end. It is never explained in a long cutscene.

### 1.5 Audience and play time

- **Audience:** casual puzzle players, families, festival judges, and players who enjoy short "aha" games.
- **Intended first-run play time:** 8–15 minutes on the designed routes. Level 1: 2–3 minutes. Level 2: 4–6 minutes. Level 3: 6–10 minutes on the intended three-echo route. The current Level 3 shortcut can end the level much sooner.
- **Competition slice:** 30 seconds, described in Section 8.
- **Reading level:** short, simple English captions. Story text never blocks movement.

### 1.6 Name and tagline

- **Title:** *Echoes of Christmas*
- **Tagline:** *You cannot be in two places at once. Be in more.*
- **Character:** Nell, the Lamplighter's Apprentice
- **Village:** Mistlewick
- **The tree:** The Great Everlight

---

## 2. Main Gameplay Loop

### 2.1 The core rule card

These are the player-facing rules of the implemented engine.

1. **Every command is one tick.** Move with Up, Down, Left, or Right. Wait with Space or `.`. WAIT, blocked movement, and successful movement all advance exactly one tick and all are recorded.
2. **No jump, no attack, no inventory.** There is no separate interact button. Plates and the lantern switch activate when any actor occupies their tile.
3. **A plate is true while occupied.** A gate opens only when every required plate is occupied and every required switch is lit. Requirements live in the level data, not in the tile count.
4. **The lantern switch `K` latches.** Entering `K` lights it for the rest of the attempt. It stays lit when the actor leaves. It clears when time rewinds. Echoes can light it too.
5. **Gates read the world at the start of the tick.** A gate opened by a move becomes usable on the next tick. A gate closed by a move still lets an actor leave the gate tile, but blocks re-entry. There are no gate timers.
6. **Rewind adds an echo.** Press **R** after at least one command. The finished attempt becomes a new echo. Everyone returns to the spawn tile, all latches clear, and every echo replays its full recording from tick 0. Rewind with an empty recording does nothing.
7. **Echoes repeat, they do not obey.** An echo replays its recorded commands on the same tick numbers, including waits and bumps. It cannot be commanded, pushed, or edited. When its log ends, it waits forever and keeps pressing any plate under it.
8. **Actors never collide.** Nell and all echoes may share a tile and pass through each other. Only walls and closed gates block movement.
9. **Only the present Nell can finish.** The level ends when actor 0 enters the tree goal `T`. An echo standing on `T` does not complete the level.
10. **There is no hard echo limit.** Extra echoes only repeat more attempts. They never block a solution. Rewind adds an echo; it never deletes one.
11. **Pause and restart are available.** Escape pauses or resumes without changing any game state. Backspace, the pause menu, or Replay on the level-complete card calls `restartRoom()`, which clears the whole choir and restarts the current level from tick 0. There is no command to delete only one echo.

**Rule to protect readability:** minimum reference solutions are Level 1 = 1 echo, Level 2 = 2 echoes, Level 3 reference = 3 echoes. **Warning:** the current Level 3 map also allows a 1-echo shortcut, so "three echoes required" is not true in the current build until that map is fixed.

### 2.2 The loop

```
ENTER → READ THE ROOM → COMMAND → HIT A LIMIT
        ↑                               ↓
    LIGHT THE TREE ← SOLVE ← COORDINATE ← REWIND (R)
                                 ↑             ↓
                                 └── NEW ECHO FORMS
```

**Moment-to-moment loop (5–30 seconds):**

1. **Read.** The player sees a plate, a gate, and a light thread between them.
2. **Command.** The player moves one tick at a time, or waits to let echoes catch up and settle.
3. **Hit the limit.** The player discovers what one body cannot do: hold a plate and pass its gate, or hold two plates at once.
4. **Rewind.** One key. The run is saved as an echo. The world returns to tick 0.
5. **Watch.** The echo repeats the run. The player sees where it can now help.
6. **Combine.** The player uses WAIT or a new route to pass a gate the echo holds.
7. **Aha.** A new obstacle appears. The player already knows the answer is another version of themselves.

### 2.3 Why resets stay exciting

The loop avoids repetition because each level changes the **relationship** between Nell and her past:

- **Level 1 — Hold:** "You stay on plate A. I go through gate 1."
- **Level 2 — Two-hand gate:** "You hold plate A. I will hold plate B. The last gate needs both hands."
- **Level 3 — Lantern and keeper:** "One self holds A, one holds B, and the newest echo lights the lantern and keeps plate C warm while you walk through gate 3."

Each level adds one new question, not a new control. The player never learns a new button; they learn a new way to depend on someone else.

### 2.4 Failure, recovery, and tension

- **No death, no health, no time limit.**
- **Stuck-ness is visible:** a closed gate is blue and solid; its link thread is dark. The player can always walk, wait, or rewind.
- **Bad echo recovery:** extra echoes are allowed and harmless. If an echo records an unhelpful route, make a fresh attempt that ends in the right place and rewind again. Because echoes never collide and older echoes are not removed by a rewind, a bad echo cannot trap the player.
- **Restart Room clears the whole choir:** Backspace, **Pause → Restart Room (Clear Echoes)**, or **Replay** on the level-complete card clears every echo and restarts the current level at tick 0. It cannot delete only one echo. Pause freezes the phase and changes nothing; Resume continues at the same tick.
- **Tension comes from planning and trust**, not punishment. Because the game waits for input, the player can always stop, pause, or read the room.
- **Help without spoiling:** every compiled level has one built-in `hint` line. Pressing **H** or the hint button toggles that hint in the whisper strip. A skippable first-time Guided Tour and the How to Play panel are wired in the UI. Optional contextual whisper nudges in Section 3 are proposed copy, not automatic triggers.

### 2.5 Session and progression structure

Three levels, one continuous night, one tree:

| Level | Story setting | Tree tier restored | Reference solution | Actual minimum in current map | Main idea |
|---|---|---|---|---|---|
| 1. The First Echo | Village square — "The First Spark" | Bottom tier | 1 echo, 16 ticks | 1 echo | An echo holds plate A for gate 1 |
| 2. Two Hands | Frost Fair lane | Middle tier | 2 echoes, 16 ticks | 2 echoes | A relay through gate 1; gate 2 needs plates A and B together |
| 3. The Lantern in the Grove | Lantern grove — "The Longest Night" | Top tier and star | 3 echoes, 31 ticks | **1 echo, 15 ticks** (map shortcut) | Gate 3 needs the latched lantern K and plate C; the newest echo takes over C |

After each level is solved, the player continues with **Enter** or the **Next Level** button. On Level 3 the button reads **Light the Star**. The engine phase for the last level becomes `complete` only after `nextLevel()` is called from the `solved` phase. The wired UI shows the victory screen on `complete`, with **Play Again**, **Select Level**, and **Title** actions.

### 2.6 Player controls (implemented in `src/main.js`)

| Action | Keyboard | Notes |
|---|---|---|
| Move one tile | Arrow keys or WASD | One command = one tick, even when blocked. |
| Wait | Space or `.` | Recorded as `WAIT`. Allows echoes to move while Nell stays still. |
| Rewind and add an echo | R | Ignored when the current attempt has no commands. |
| Restart Room (clear all echoes) | Backspace | Also available as **Restart Room (Clear Echoes)** in Pause, and **Replay** on the level-complete card. |
| Pause / Resume | Escape | Opens the pause overlay in `playing`; closes it in `paused`. |
| Toggle hint | H | Shows or hides the level's built-in hint in the whisper strip. |
| Mute / Unmute | M | Also available as the sound button on the title and HUD; mute state persists. |
| Start / Next Level / Light the Star / Play Again | Enter | Advances the level flow when not in `playing`; Enter is ignored while a button is focused or a modal/tutorial is open. |

The engine accepts `UP`, `DOWN`, `LEFT`, `RIGHT`, `WAIT` through `GameController.handleAction()`. The wired UI also provides an on-screen Rewind button, hint/mute/pause HUD buttons, a touch D-pad with a center Wait button, Level Select, How to Play, a skippable Guided Tour, Return to Title, and touch-friendly menu actions. All of these are connected to real callbacks in `src/main.js`; none is a dead button.

---

## 3. Three Complete Level Designs

### 3.0 Map legend and conventions

Every map in this section is copied exactly from `RAW_LEVELS` in `src/game/levels.js`. Coordinates are `(x, y)` with the origin at the top-left, `x` growing to the right, and `y` growing downward.

| Symbol | Engine meaning | Player-facing meaning |
|---|---|---|
| `#` | Wall, not walkable | Snowbank, frozen hedge, or house front |
| `.` | Floor | Snow-covered walkable ground |
| `S` | Spawn, exactly one per map | Where Nell and all echoes begin every attempt |
| `T` | Goal, exactly one per map | The Christmas tree; drawn as the Star Socket at the foot of the Great Everlight |
| `A`–`Z` | Pressure plate, one tile each | Brass snowflake plate; pressed while any actor stands on it |
| `K` | Latch lantern switch, at most one per map | Brass lantern pedestal; lights when stepped on and stays lit for the attempt |
| `0`–`9` | Gate, one tile each | Holly or star gate; opens while all its requirements are true |

**Gate wiring is data, not a matching-letter rule.** The `gateRules` entry for each gate lists its `plates` and `switches`. The player sees this through matching glyphs, link threads, and glowing requirement marks.

**Command shorthand used below:** `↑` Up, `↓` Down, `←` Left, `→` Right, `•` Wait, `↶` Rewind (press the R key). Do not confuse the arrow `→` with the R key. Every arrow, `•`, and blocked command counts as one tick. `↶` is not a tick; it starts a new attempt at tick 0.

**Reference solutions:** each level gives a step-by-step reference attempt set that was tested with the real `GameController`. Par counts describe the reference solution. A separate note states the true minimum where it differs.

---

## 3.1 Level 1 — "The First Echo"

**Engine ID:** `first-echo`  
**Story chapter title:** "The First Spark"  
**Setting:** Village square, under the dark Great Everlight  
**Tree tier restored:** Bottom tier  
**New idea:** An echo can stay on a plate and keep its gate open.  
**Difficulty:** 1 / 5. About 2–3 minutes. One rewind, 18 player commands total.  
**Reference echoes:** 1 (par 1). **Verified minimum in the current map:** 1 echo.

### In-game objective and hint

- **Objective:** *Reach the Christmas tree beyond the gate.*
- **Built-in hint:** *A plate holds its gate open only while someone stands on it. Rewind on the plate to leave an echo behind.*

### Story

Mistlewick's square is empty and the Great Everlight is dark. Nell, the lamplighter's apprentice, finds a cracked brass bell hanging under the tree. When she rings it, the snow seems to breathe backward. The first spark is close. It is beyond the holly gate, and the gate only wakes when someone stands on plate A. Nell cannot be in both places.

**Opening caption (two short lines):**
> *The Great Everlight has gone dark.*
> *Under its branches, an old bell remembers how to fold a moment.*

**Completion caption:**
> *The first spark climbs the trunk.*
> *Somewhere above, a bell answers.*

### Map (13 columns × 9 rows)

```
#############
#S.A........#
#...........#
#...........#
######1######
#...........#
#...........#
#..........T#
#############
```

**Compiled data:** Spawn `S` = `(1,1)`. Plate `A` = `(3,1)`. Gate `1` = `(6,4)`, requiring plate `A` only. Goal `T` = `(11,7)`. No switches.

### Puzzle mechanics

- **Gate 1 reads plate A.** While any actor stands on `(3,1)`, gate `1` is open. When nobody stands there, the gate is closed.
- **One body, two jobs.** Plate A is in the top-left corner of the upper room. Gate 1 is the only opening in the wall across row 4, at `(6,4)`. The lower room, where the tree stands, can be reached only through that gate.
- **The direct lesson.** On the first attempt, Nell steps on A and sees gate 1 open across the room. If she walks away, the gate closes before she can use it. She must rewind while standing on A.
- **Echo rest.** Echo 1 repeats `Right, Right`, lands on A on tick 2, and waits there forever. Even when the present Nell leaves A on tick 3, Echo 1 keeps the plate pressed and gate 1 open.
- **Gate timing.** Echo 1 lands on A at the end of tick 2. Gate 1 is usable from tick 3. Nell reaches the gate tile on tick 8, a five-tick margin.
- **Visual grammar:** plate `A` has a brass snowflake glyph; gate `1` shows the requirement mark for `A`; an amber link thread runs between them.

### Step-by-step solution

**Attempt 1 — leave an echo on plate A**

| Tick | Command | Result |
|---|---|---|
| 1 | Right | `(2,1)` |
| 2 | Right | `(3,1)` = plate `A`. Gate 1 opens after this tick, usable from tick 3. |
| — | Press R (Rewind) | Attempt 1 is saved as Echo 1: `Right, Right`. Everyone returns to `S` at tick 0. |

**Final attempt — pass gate 1 and reach the tree**

Echo 1 replays `Right, Right`: it reaches `A` on tick 2 and remains there. Gate 1 stays open from tick 3 onward.

| Tick | Command(s) | Result |
|---|---|---|
| 1–2 | Right × 2 | `(2,1)`, then `(3,1)` = plate `A`. Echo 1 lands here too. |
| 3–5 | Right × 3 | `(4,1)`, `(5,1)`, `(6,1)`. Nell leaves A on tick 3; Echo 1 keeps it pressed. |
| 6–11 | Down × 6 | `(6,2)`, `(6,3)`, `(6,4)` gate `1` on tick 8, `(6,5)`, `(6,6)`, `(6,7)`. |
| 12–16 | Right × 5 | `(7,7)`, `(8,7)`, `(9,7)`, `(10,7)`, `(11,7)` = `T`. **Solved on tick 16.** |

**End state:** Nell at `(11,7)`; Echo 1 at `(3,1)`; plate `A` pressed; gate `1` open. Total player commands: 2 in Attempt 1 plus 16 in the final attempt = 18, with one rewind.

### What makes it memorable

It is the first time the player watches their own footprints continue after they have stopped. The echo does not look like a clone or a robot. It is Nell, lit in frost, quietly finishing what she started. Gate 1 opens in the distance, and the player realizes the room already accepts the echo as a person.

The caption lands the theme without a speech: the first spark was not made by Nell alone. It was made by two Nells who never existed at the same time.

### Failure recovery and optional presentation hints

- If Nell steps off A before rewinding, gate 1 closes. Nothing is lost: step back onto A and press R.
- Rewinding with no commands is ignored. Rewinding after an unhelpful route creates an extra echo. Extra echoes do not block Nell or other echoes, and the level has no fail state.
- **Optional whisper nudges (proposed presentation copy, not engine behavior):** after several idle ticks near the closed gate: *"The gate answers plate A. You cannot hold it and pass it."* After one unhelpful rewind: *"Press R while you stand on the plate. Let your echo keep it warm."*

---

## 3.2 Level 2 — "Two Hands"

**Engine ID:** `two-hands`  
**Story chapter title:** "The Frost Fair"  
**Setting:** Frost Fair market lane  
**Tree tier restored:** Middle tier  
**New idea:** A gate can require more than one plate at the same time. Echoes form a relay.  
**Difficulty:** 2 / 5. About 4–6 minutes. Two rewinds, 28 player commands total.  
**Reference echoes:** 2 (par 2). **Verified minimum in the current map:** 2 echoes.

### In-game objective and hint

- **Objective:** *Reach the tree beyond the two-plate gate.*
- **Built-in hint:** *Plate A opens the way to plate B. Both must be held at once for the last gate.*

### Story

The first spark wakes the market lane. The Frost Fair is frozen in the middle of a laugh: paper stars hang still, cocoa steam stops mid-curl, and the lane is sealed by a gate that asks for two hands at once. Plate A opens the first way. Plate B waits deeper in the market, and the final gate needs both plates held together. Nell rings the brass bell again and listens for an answer from the self she just left behind.

**Opening caption:**
> *The first spark wakes the Frost Fair.*
> *A way opens only when two hands hold it.*

**Completion caption:**
> *One echo holds the first way. One holds the last gate.*
> *The middle of the tree begins to glow.*

### Map (13 columns × 9 rows)

```
#############
#S.A........#
#...........#
######1######
#...........#
#....B......#
######2######
#........T..#
#############
```

**Compiled data:** Spawn `S` = `(1,1)`. Plate `A` = `(3,1)`. Plate `B` = `(5,5)`. Gate `1` = `(6,3)`, requiring plate `A` only. Gate `2` = `(6,6)`, requiring plates `A` and `B` together. Goal `T` = `(9,7)`. No switches.

### Puzzle mechanics

- **Gate 1 reads plate A.** It is the only opening in the wall across row 3 and leads from the upper room into the middle market room.
- **Gate 2 reads plates A and B together.** Both tiles must be occupied at the same time. Two actors on plate B alone do not satisfy plate A; plate A needs its own actor.
- **Plate B lies beyond gate 1 and above gate 2.** It is at `(5,5)`, in the middle room. Reaching B requires A to be held by someone else.
- **Echo relay.** Echo 1 holds A. Echo 2 records a route through gate 1 to B. In the final attempt, Echo 1 and Echo 2 hold A and B at the same time, so gate 2 opens for Nell.
- **Why one echo is not enough.** With only Echo 1 on A, Nell can reach B and open gate 2 while standing on B. But the moment she leaves B for the gate tile, B is released and gate 2 closes before she can enter it. Gate checks use the world at the start of the tick, so the move from B toward gate 2 is blocked. A second echo must remain on B.
- **No timing pressure.** Echo 1 reaches A on tick 2, and Nell enters gate 1 on tick 7. Echo 2 reaches B on tick 10, and Nell enters gate 2 on tick 12.
- **Visual grammar:** gate `2` displays two requirement marks, `A` and `B`, with two floor threads. The gate opens only when both threads glow.

### Step-by-step solution

**Attempt 1 — Echo 1 takes plate A**

| Tick | Command | Result |
|---|---|---|
| 1–2 | Right × 2 | `(2,1)`, then `(3,1)` = plate `A`. Gate 1 opens after tick 2. |
| — | Press R (Rewind) | Echo 1 is saved as `Right, Right` and rests on `A`. |

**Attempt 2 — Echo 2 passes Echo 1's gate and takes plate B**

Echo 1 opens gate 1 from tick 3 onward.

| Tick | Command(s) | Result |
|---|---|---|
| 1–5 | Right × 5 | `(2,1)`, `(3,1)` plate `A`, `(4,1)`, `(5,1)`, `(6,1)`. |
| 6–9 | Down × 4 | `(6,2)`, `(6,3)` gate `1` on tick 7, `(6,4)`, `(6,5)`. Echo 2 reaches this same tile on tick 7; Echo 1 keeps A pressed. |
| 10 | Left | `(5,5)` = plate `B`. With Echo 1 on A, both plates are now pressed and gate 2 opens after this tick. Nell stops here. |
| — | Press R (Rewind) | Echo 2 is saved as `Right × 5, Down × 4, Left` (10 commands) and rests on `B`. |

**Final attempt — two ghosts, two plates, two gates**

Echo 1 holds A from tick 2. Echo 2 repeats its 10-command route and rests on B from tick 10. Gate 2 is open from tick 11 onward.

| Tick | Command(s) | Result |
|---|---|---|
| 1–5 | Right × 5 | `(6,1)`, passing plate A on tick 2. |
| 6–9 | Down × 4 | `(6,2)`, `(6,3)` gate `1` on tick 7, `(6,4)`, `(6,5)`. |
| 10 | Left | `(5,5)` = plate `B`, together with Echo 2. Both plates are now held. |
| 11 | Right | `(6,5)`. Nell leaves B; Echo 2 stays, so B remains pressed and gate 2 stays open. |
| 12 | Down | `(6,6)` = gate `2`, open at the start of this tick. |
| 13 | Down | `(6,7)`. |
| 14–16 | Right × 3 | `(7,7)`, `(8,7)`, `(9,7)` = `T`. **Solved on tick 16.** |

**End state:** Nell at `(9,7)`; Echo 1 at `(3,1)` on A; Echo 2 at `(5,5)` on B; both plates pressed; both gates open. Total player commands: 2 + 10 + 16 = 28, with two rewinds.

### What makes it memorable

At the start of the final attempt, Nell, Echo 1, and Echo 2 all start together on the spawn tile. Nell and Echo 1 share the first two steps to plate A, then Echo 1 stops. Nell and Echo 2 continue on the same route through gate 1, sharing every tile. At plate B, Nell and Echo 2 stand together for one tick. Then Nell steps away, and the two ghosts remain behind on A and B like a pair of hands holding the last gate open.

The player is now **following the ghost of an attempt in which they followed a ghost**. That sentence is the heart of the game. Level 2 is the first time the mechanic stops being a single trick and becomes a language.

### Failure recovery and optional presentation hints

- If Nell leaves B in Attempt 2 before rewinding, gate 2 closes. Walk back onto B and rewind there, or make a fresh attempt that ends on B. Extra echoes never block a solution.
- If Echo 2 bumps into closed gate 1, Echo 1 is missing from the choir. Create a new echo that ends on A; older bad echoes can remain. If the whole choir becomes confusing, press **Backspace** or use **Pause → Restart Room (Clear Echoes)** to clear all echoes and start over. Echoes cannot be removed one at a time.
- **Optional whisper nudges (proposed presentation copy):** after two rewinds near the start: *"The second plate sleeps behind the first gate."* When the player first stands on B: *"Both plates must be held at once. Let this echo keep B, then fold again."* At closed gate 2: *"One hand for A, one hand for B. The gate needs both."*

---

## 3.3 Level 3 — "The Lantern in the Grove"

**Engine ID:** `lantern-grove`  
**Story chapter title:** "The Longest Night"  
**Setting:** The lantern grove around the Great Everlight  
**Tree tier restored:** Top tier and the star  
**New idea:** A gate can require a latched lantern switch **and** a held pressure plate. The newest echo lights the lantern on its way to plate C, then takes over C while Nell leaves it and walks through the gate.  
**Intended difficulty:** 3 / 5 on the reference route.  
**Reference echoes:** 3. **Reference length:** 31 ticks in the final attempt.  
**Verified minimum in the current map:** **1 echo, 15 ticks**, because of an unintended shortcut documented below.

> **Compatibility warning — current map flaw:** The authored map has an open central corridor that lets Nell reach the tree after opening gate 1, without opening gate 2 or gate 3 and without using plates B or C or the lantern K. This is verified with the real `GameController`. The three-echo reference solution in this section is valid, but the current level does **not** require three echoes. The map fix is recommended under "Map shortcut" below and must be done by OpenCode; this design document does not change source code.

### In-game objective and hint

- **Objective:** *Reach the Christmas tree in the grove.*
- **Built-in hint:** *The lantern switch stays lit for this attempt. The grove gate needs the lantern lit and plate C held.*

### Story

Midnight is close. The Frost Fair's lights climb higher, but the top of the Great Everlight is still black. In the lantern grove, three plates guard the way to the tree. The last gate is different: it asks for a lantern that remembers and a plate that is held. Nell has two echoes now. To walk the reference route, she needs a third: one to hold A, one to hold B, and one to light the old lantern, take over plate C, and keep it warm while Nell steps away and walks through. The last gate is not forced open. It is kept open by someone who stays.

**Opening caption:**
> *Midnight is close. The top of the tree is still dark.*
> *One lantern remembers. One echo stays. One last carol.*

**Completion caption:**
> *No one lights the tree alone.*

### Map (15 columns × 11 rows)

```
###############
#...#.........#
#...1.B.......#
#...#.........#
#...#......2###
#...#....#....#
#.A.#....#.C..#
#...#.T..3....#
#.S.#....#..K.#
#...#....#....#
###############
```

**Compiled data:**

- Spawn `S` = `(2,8)`; goal tree `T` = `(6,7)`.
- Plate `A` = `(2,6)`; plate `B` = `(6,2)`; plate `C` = `(11,6)`.
- Lantern switch `K` = `(12,8)`. The map contains exactly one switch.
- Gate `1` = `(4,2)`, requiring plate `A`.
- Gate `2` = `(11,4)`, requiring plate `B`.
- Gate `3` = `(9,7)`, requiring plate `C` **and** switch `K`.

### Puzzle mechanics

- **The left room is sealed except for gate 1.** Plate A is in that room at `(2,6)`. Echo 1 stays there and opens gate 1 at `(4,2)`.
- **Gate 2 sits at the top of the right chamber.** Plate B is at `(6,2)` on the top corridor. Echo 2 can reach B only through gate 1, and then holds B to open gate 2 for later attempts.
- **The lantern K latches for the attempt.** Stepping on `K` at `(12,8)` lights it. It stays lit when the actor leaves, and it clears only when time rewinds. It does not need to be held. Echoes can light it by replaying a route across it.
- **Gate 3 has two requirements: C and K.** Plate C is at `(11,6)`, in the right chamber, above K. Gate 3 at `(9,7)` is the only doorway between the right chamber and the corridor leading to the tree. It opens only when C is occupied and K is latched in the same attempt.
- **The handoff at plate C.** Nell's third attempt can reach K (tick 22) and then C (tick 25), with Echo 1 on A and Echo 2 on B. Gate 3 opens after tick 25. But if Nell leaves C to walk toward gate 3, C becomes empty, K alone is not enough, and gate 3 closes before she reaches it. She cannot open gate 3 for herself and walk through it. She must rewind while standing on C.
- **Why the reference route needs three echoes.** Echo 1 supplies A. Echo 2 supplies B. Echo 3 replays a route that lights K and ends on C, supplying both requirements of gate 3 while Nell walks through. Echo 2 cannot also hold C because gate 2 needs it on B; Echo 1 cannot also hold C because gate 1 needs it on A. Echoes cannot be in two places either.
- **No timing window.** The handoff is not a race in real time. Echo 3 and Nell follow the same 25-tick route and arrive on C on tick 25. On tick 26 Nell steps left and Echo 3 remains on C. K stays latched. Gate 3 remains open. The player may take as long as they like to plan each tick.
- **Visual grammar:** gate `3` shows two requirement marks, a snowflake for C and a small lantern for K. Its frame has two floor threads: one from plate C and one from K. The gate opens only when the plate is occupied and the lantern is lit.

### Step-by-step reference solution

**Attempt 1 — Echo 1 takes plate A (2 ticks)**

| Tick | Command(s) | Result |
|---|---|---|
| 1–2 | Up × 2 | `(2,7)`, then `(2,6)` = plate `A`. Gate 1 opens after tick 2, usable from tick 3. |
| — | Press R (Rewind) | Echo 1 is saved as `Up × 2` (2 commands) and rests on `A`. |

**Attempt 2 — Echo 2 passes gate 1 and takes plate B (10 ticks)**

Echo 1 holds A from tick 2.

| Tick | Command(s) | Result |
|---|---|---|
| 1–6 | Up × 6 | `(2,7)`, `(2,6)` plate A, `(2,5)`, `(2,4)`, `(2,3)`, `(2,2)`. |
| 7–10 | Right × 4 | `(3,2)`, `(4,2)` gate `1` on tick 8, `(5,2)`, `(6,2)` = plate `B` on tick 10. Gate 2 opens after tick 10, usable from tick 11. |
| — | Press R (Rewind) | Echo 2 is saved as `Up × 6, Right × 4` (10 commands) and rests on `B`. |

**Attempt 3 — Echo 3 lights the lantern and takes plate C (25 ticks)**

Echo 1 holds A. Echo 2 replays its 10-command route, passes gate 1 on tick 8, and rests on B from tick 10. Gate 2 is usable from tick 11.

| Tick | Command(s) | Result |
|---|---|---|
| 1–6 | Up × 6 | `(2,2)`, passing plate A on tick 2. |
| 7–15 | Right × 9 | `(3,2)`, `(4,2)` gate `1` on tick 8, `(5,2)`, `(6,2)` plate B, `(7,2)`, `(8,2)`, `(9,2)`, `(10,2)`, `(11,2)`. |
| 16–21 | Down × 6 | `(11,3)`, `(11,4)` gate `2` on tick 17, `(11,5)`, `(11,6)` plate `C` on tick 19, `(11,7)`, `(11,8)`. |
| 22 | Right | `(12,8)` = lantern `K`. The lantern latches on. It will stay lit for the rest of this attempt. |
| 23 | Left | `(11,8)`. K stays latched. |
| 24 | Up | `(11,7)`. |
| 25 | Up | `(11,6)` = plate `C`. K is latched and C is now pressed, so gate 3 opens after this tick. **Stop here and press R.** Echo 3 is saved with the 25-command route and rests on C. |

*Why this attempt cannot finish immediately:* at tick 25 all three gates are open, but the present Nell is the one holding C. If she steps left on tick 26 to `(10,6)`, C is released and gate 3 closes after tick 26. Moving down to `(10,7)` on tick 27 and left toward gate 3 on tick 28 is then blocked. The level needs an echo on C. Rewinding on C records exactly that helper.

**Final attempt — the lantern, the keeper, and the walk through gate 3 (31 ticks)**

Echo 1 holds A. Echo 2 holds B. Echo 3 replays its 25-command route: it latches K on tick 22, reaches C on tick 25, and stays there. Gate 2 is open from tick 11; gate 3 is open from tick 26, once K is latched and Echo 3 is on C.

| Tick | Command(s) | Result |
|---|---|---|
| 1–6 | Up × 6 | `(2,2)`, passing plate A on tick 2. |
| 7–15 | Right × 9 | Gate `1` on tick 8, plate B on tick 10, then `(11,2)`. |
| 16–21 | Down × 6 | Gate `2` on tick 17, plate C on tick 19, then `(11,8)`. |
| 22 | Right | `(12,8)` = lantern `K`. Nell latches it; Echo 3 also latches it on this tick. |
| 23–25 | Left, Up, Up | `(11,8)`, `(11,7)`, `(11,6)` = plate `C` on tick 25. Echo 3 lands on C on the same tick. |
| 26 | Left | `(10,6)`. Nell leaves C. Echo 3 remains on C, K remains latched, and gate 3 therefore stays open. |
| 27 | Down | `(10,7)`. |
| 28 | Left | `(9,7)` = gate `3`, open at the start of this tick. |
| 29–31 | Left × 3 | `(8,7)`, `(7,7)`, `(6,7)` = `T`. **Solved on tick 31.** |

**End state (verified against the real controller):** Nell at `(6,7)`; Echo 1 at `(2,6)` on A; Echo 2 at `(6,2)` on B; Echo 3 at `(11,6)` on C; plates A, B, and C pressed; latch K lit; gates 1, 2, and 3 open. Echo log lengths are 2, 10, and 25. Total player commands: 2 + 10 + 25 + 31 = 68, with three rewinds.

### Map shortcut — confirmed design flaw

The current map lets Nell reach `T` without gate 2, gate 3, plate B, plate C, or lantern K. This is a real, engine-valid solution, not a hypothetical.

**Shortcut walkthrough (1 echo, 15 ticks in the final attempt):**

1. **Attempt 1:** `Up × 2` to plate A `(2,6)`. Press R. Echo 1 is saved as `Up × 2` and holds A.
2. **Final attempt:** `Up × 6` to `(2,2)`; `Right × 3` to `(5,2)`, passing through gate 1 on tick 8; `Down × 5` to `(5,7)`; `Right` to `(6,7)` = `T` on tick 15.

**Verified result:** phase `solved`, tick 15, player at `(6,7)`, Echo 1 at `(2,6)`, echo log lengths `[2]`, gates `{1: true, 2: false, 3: false}`, plates `{A: true, B: false, C: false}`, latch `K: false`.

**Cause:** the central corridor at columns 5–8 is open from the top area down to `(5,7)`, directly left of `T`. Once gate 1 is held open by plate A, Nell can walk down that corridor and step right onto the tree. Gate 3 is not on the only route to `T`.

**Recommended fix (not applied; source code must not be changed by this review):** close the central corridor so the tree can be reached only through gate 3. For example, make row 6, columns 5–8 into walls. Then check that the 31-tick reference route still passes and that the 15-tick shortcut is blocked. Add an automated regression test for the shortcut. If the map is fixed, Level 3's verified minimum becomes 3 echoes and the intended finale and demo claim become valid.

### What makes it memorable

The whole intended level is a single 31-tick walk that the player builds for three rewinds. In the final attempt, three frost echoes peel away like a hand opening: one stops in the start room on A, one stops in the top corridor on B, and the newest one walks the whole loop, lights the old lantern, and settles on C. Nell walks beside Echo 3 for 25 ticks, then steps away at C. The gate stays open because the lantern remembers and the echo stays.

Echo 3 is the surprise. It does two jobs in one recorded run: it lights a switch that does not need to be held, and it holds a plate that does. The player feels the quiet click of the handoff at tick 26. The last walk through gate 3 is short and certain. Then the tree answers.

*If the map shortcut is not fixed before judging, judges may finish the level earlier and miss this entire handoff. Fix the corridor before using the three-echo finale as a required puzzle or as a claim in the pitch.*

### Failure recovery and optional presentation hints

- **Most common mistake on the intended route:** in Attempt 3, leaving C and walking down toward gate 3 before rewinding. Gate 3 opens, then closes the moment C is released. The player bumps into the closed gate. Recover by walking back to C (`Up` to `(10,6)`, then `Right` to `(11,6)` from the blocked position at `(10,7)`) and rewinding there, or by making a later attempt that ends on C. Extra echoes are allowed and do not block other actors.
- **Echo 2 bumps into closed gate 1:** Echo 1 is missing. Record a new echo that ends on A; older echoes can stay in the choir.
- **Echo 3 never lights K or never reaches C:** create a new echo with the complete 25-command route ending on C. There is no per-echo edit or delete command. If a clean rebuild is easier, press **Backspace** or use **Pause → Restart Room (Clear Echoes)** to clear all echoes and restart the level.
- **Built-in hint shown in the current HTML view:** *The lantern switch stays lit for this attempt. The grove gate needs the lantern lit and plate C held.*
- **Optional whisper nudges (proposed presentation copy):** when the player first stands on K: *"The lantern will remember. Leave it lit."* On first reaching C: *"This plate only holds while someone stays. Let an echo keep it. Then fold again."* At a closed gate 3: *"The grove gate needs the lantern lit and plate C held at the same time."*

---

## 4. Puzzle Walkthroughs — Quick Reference

The full tick-by-tick solutions are in Section 3. This is the compact, tested version. Shorthand: `↑` Up, `↓` Down, `←` Left, `→` Right, `↶` Rewind. Each arrow is one tick. A `↶` starts a new attempt at tick 0.

### 4.1 Reference solution table

| Level | Attempts before the final route | Final route | Final ticks | Total commands | Reference echoes | Verified minimum in current map |
|---|---|---|---|---|---|---|
| 1. The First Echo | `→ × 2`, `↶` | `→ × 5, ↓ × 6, → × 5` | 16 | 18 | 1 | **1** |
| 2. Two Hands | `→ × 2`, `↶`; then `→ × 5, ↓ × 4, ←`, `↶` | `→ × 5, ↓ × 4, ←, →, ↓ × 2, → × 3` | 16 | 28 | 2 | **2** |
| 3. The Lantern in the Grove (reference route) | `↑ × 2`, `↶`; then `↑ × 6, → × 4`, `↶`; then `↑ × 6, → × 9, ↓ × 6, →, ←, ↑ × 2`, `↶` | `↑ × 6, → × 9, ↓ × 6, →, ←, ↑ × 2, ←, ↓, ← × 4` | 31 | 68 | 3 | **1** (shortcut) |
| 3. Level 3 shortcut (unintended) | `↑ × 2`, `↶` | `↑ × 6, → × 3, ↓ × 5, →` | 15 | 17 | 1 | **1** |

### 4.2 Plain-language walkthroughs

**Level 1 — The First Echo**

1. `Right × 2` to plate A. Press R.
2. `Right × 5`, `Down × 6`, `Right × 5` to the tree. Solved on tick 16.

**Level 2 — Two Hands**

1. `Right × 2` to plate A. Press R.
2. `Right × 5`, `Down × 4`, `Left` to plate B. Press R.
3. `Right × 5`, `Down × 4`, `Left`, `Right`, `Down × 2`, `Right × 3` to the tree. Solved on tick 16.

**Level 3 — The Lantern in the Grove (intended three-echo route)**

1. `Up × 2` to plate A. Press R.
2. `Up × 6`, `Right × 4` to plate B. Press R.
3. `Up × 6`, `Right × 9`, `Down × 6`, `Right` onto K, `Left`, `Up × 2` to plate C. Press R on C.
4. Repeat the same 25 commands, then `Left`, `Down`, `Left × 4` through gate 3 to the tree. Solved on tick 31.

**Level 3 — confirmed shortcut (current map only)**

1. `Up × 2` to plate A. Press R.
2. `Up × 6`, `Right × 3`, `Down × 5`, `Right` to the tree. Solved on tick 15. Gates 2 and 3 remain closed; plates B and C and latch K remain untouched.

### 4.3 Design proof checklist

| Question | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| Is the goal reachable only through its gates? | Yes. Gate 1 is the only opening in the row-4 wall. | Yes. Gate 1 is the only opening in row 3; gate 2 is the only opening in row 6. | **No. The central corridor bypasses gate 3 and reaches the tree.** |
| Can the present Nell solve it with zero echoes? | No. Gate 1 closes when she leaves A. | No. Gate 2 closes when she leaves B; plate A is also needed. | No. Gate 1 closes when she leaves A. |
| Is each recorded echo route valid with only older echoes? | Yes. Echo 1 needs no gate. | Yes. Echo 2 uses only gate 1, held by Echo 1. | Yes. Echo 2 uses gate 1; Echo 3 uses gates 1 and 2. |
| Is the reference final route verified to solve the level? | Yes, tick 16. | Yes, tick 16. | Yes, tick 31. |
| Is the claimed minimum echo count proven against the engine? | Yes, 1. Zero is impossible and the 1-echo route solves it. | Yes, 2. With only one echo, two actors cannot keep A and B held while a third actor passes gate 2. | **No three-echo minimum: the confirmed shortcut solves it with 1 echo in 15 ticks.** |
| Does any step need same-tick precision from the player? | No. | No. | No. The handoff is deterministic; tick 26 follows tick 25 automatically once inputs are entered. |
| Is there an unrecoverable state? | No. | No. | No. Extra echoes never block, and old echoes cannot be deleted. |

### 4.4 Engine details that the walkthroughs depend on

- **Gate snapshot:** gate checks use the world at the start of each tick. Echo 1 landing on A at tick 2 opens gate 1 for tick 3, not for tick 2.
- **Gate closing under an actor:** an actor already on a gate may step off after it closes, but may not re-enter. Leaving plate B closes gate 2 before Nell can step onto it from an adjacent tile.
- **Echo exhaustion:** an echo whose log has ended issues `WAIT` forever. This is why Echo 1 keeps A pressed and Echo 2 keeps B pressed.
- **Rewinds clear latches:** in Level 3, K is off at the start of every attempt. Echo 3 relights it on tick 22 of each replay, and Nell also lights it on tick 22 of the final attempt. It never needs to be held.
- **Solved phase:** entering `T` as the player sets phase `solved` and stops accepting movement. The walkthrough totals stop on that tick.

---

## 5. Visual Design Specification

*The Canvas renderer, UI layer, and audio module are now wired in `src/main.js`. Sections 5–8 describe the art and feel direction; specific timings, flourishes, and extra effects are design targets where the current implementation may differ.*

### 5.1 Art direction: "Frosted storybook diorama"

A tiny Christmas village built from layered paper, painted wood, brass, frosted glass, and warm lamplight. Shapes are simplified and hand-cut, with soft irregular edges. The camera looks down at the scene from a slight tilt, so roofs show their steep snow-covered slopes and the world feels like a pop-up book on a table.

**Mood:** quiet, magical, cozy, a little lonely at first. Never glossy, never plastic, never a generic mobile-game template.

### 5.2 Color script

| Role | Color | Use |
|---|---|---|
| Night base | Midnight ink `#101A2B` | Sky, deepest shadows, negative space |
| Spruce shadow | Blue spruce `#173D4A` | Tree silhouette, roofs, walls |
| Snow light | Warm snow `#F4F1E8` | Snow, paper highlights, text |
| Frost echo | Ice cyan `#9BD7E6` | Echo bodies, trails, cold locks |
| Warmth | Lantern amber `#FFB547` | Windows, lantern, active plates, open gates |
| Heart | Holly red `#C83E3A` | Nell's coat, berries, ribbons |
| Treasure | Brass gold `#F5D27A` | Plates, bells, star, victory light |

**Proportion:** roughly 70% cool dark blue, 20% snow white, 10% warm accent. Warm light always means *someone is helping or something is active*. Cold blue always means *closed or waiting*. Extra echoes never add new colors; they are all frost cyan so the player reads them as one kind of thing.

### 5.3 Environment

- **Village of Mistlewick:** steep-gabled paper houses, icing-like snow on roofs, glowing amber windows, tiny wreaths, stalls with striped awnings, a frozen fountain, strings of unlit paper stars that brighten as the tree is restored.
- **The Great Everlight:** a huge tree at the back of every scene, layered like folded paper. It starts as a dark blue silhouette. Each completed level lights a whole tier in gold, red, and cream bulbs; the star wakes after Level 3.
- **Ground:** pale snow tiles with soft blue footprints and stone paths. Walkable tiles must read clearly as walkable through lighter snow and a subtle stone border. Walls are dark hedges, snowbanks, and house fronts; they never use plate or gate colors.
- **Goal tile `T`:** in the art layer this is the Star Socket at the foot of the Great Everlight. It must read as the one bright destination in the room. An echo standing on it produces no victory flare; only the present Nell completes the level.
- **Background layers:** far mountains and paper stars; middle village roofline; the giant tree; foreground snow drift and paper-cut pine branches. Background layers move very little. The playfield stays the star.
- **Level identity through composition, not new assets:**
  - **The First Echo:** a wide, open square with the tree centered above it and plenty of empty snow so the first echo reveal is easy to read.
  - **Two Hands:** a narrower market lane with stalls framing the two-plate gate; two link threads run into gate 2.
  - **The Lantern in the Grove:** a tighter courtyard with the tree filling the top of the frame. A brass lantern pedestal (K) and the grove gate are the visual anchors.

### 5.4 Nell, the player character

- **Silhouette:** small, round-faced lamplighter with a short crimson coat, oversized mustard scarf, dark teal boots, and a round fur cap. A small brass bell hangs at her belt. She carries a crook with a tiny lantern; it is the warmest light source on the field.
- **Readability at small size:** the long scarf and the round lantern create an instantly recognizable outline. The lantern always sits on the side away from walls so it is rarely hidden.
- **Animation personality:** purposeful, a little bouncy, never grim. She leans into each step. On a blocked command she rocks back and looks up at the obstacle. When she waits, she pulls her scarf closer and breathes a small cloud.
- **No Santa costume, no generic elf ears.** She is a working child with a job to do.

### 5.5 Frost Echoes

- **Shape:** the same silhouette as Nell, so the player instantly reads "that is me." Fill is translucent cyan with a white paper-cut rim, a faint inner snowflake texture, and a soft additive glow. The lantern is pale blue.
- **Motion:** echoes move smoothly between grid tiles. Their feet leave small frost sparkles instead of snow puffs. A thin trail of cyan ribbon hangs in the air behind each echo for the length of its route. Trails overlay faintly so the shared route in Level 2 and the three-role split in Level 3 are visible.
- **Order markers:** one, two, or three tiny brass pips above the head, matching echo creation order. No large labels.
- **Active state:** when an echo presses a plate, its body glow swells warm gold from the chest outward, its scarf lifts, and a ring of amber runes rises from its feet. This is the key visual: *a cold memory makes warm light.*
- **When its recording ends:** the echo settles into a relaxed standing pose and keeps its glow if it is holding a plate. A small circular ripple marks the end of its route. The engine reports this as `finished` when `tick >= log.length`.
- **Never frightening:** no hollow eyes, no distortion, no horror trope. Echoes are friendly memories made of frost.

### 5.6 Plates, lantern switch, and gates

- **Pressure plates A, B, C:** a round stone base sunk into the snow with a brass medallion. Each carries its engine letter and a snowflake or leaf inlay. Unpressed: frosted blue and still. Pressed: the medallion sinks about 4 pixels, turns amber, and throws a soft upward glow; tiny snow dust jumps off the rim. The letter and its gate-requirement glyph must match the engine IDs `A`, `B`, `C` exactly.
- **Lantern switch K:** a waist-high brass lantern pedestal on a stone base, marked with the letter `K` and a small flame glyph. Unlit: cool blue glass and a thin wisp of smoke. Lit: warm gold flame, a ring of amber runes, and a soft spotlight. Once lit, it stays bright for the rest of the attempt. On rewind, the flame goes out with a brief downward wisp and rising ice motes. Echoes light it with the same warmth pulse as a plate.
- **Link threads:** each gate's requirements are drawn as thin floor threads from the plates and lantern named in `gateRules`. Unmet: faint dotted blue. Met: glowing gold. For gate 2, two threads (A and B) must glow together. For gate 3, the snowflake thread from C and the lantern thread from K must both glow. The threads teach the rules without text.
- **Gates 1 and 2 (holly gates):** curved wooden panels woven with frosted holly, a stained-glass lock in the center, and small brass requirement glyphs. Closed: cold blue and visibly solid. Open: the lock turns, the panels fold down into the snow like a pop-up card, and warm light spills through. Gate 2 opens only when both requirement glyphs light.
- **Gate 3 (the grove gate):** taller, darker wood with a star-shaped lock and two lock marks: a snowflake for C and a small lantern for K. Its opening is the biggest non-finale effect: a ring of gold light travels up the frame and a soft choir chord joins the music.
- **Closing:** the reverse of opening, faster and crisper, with a soft wooden "clack" and a puff of snow. Closing must feel final and readable, never like a glitch. Because turns are untimed, the game does not draw a predictive "closing soon" warning; the player can always see which requirement is no longer met.
- **Display rule:** show engine IDs plainly enough for debugging and accessibility. Letters are plates; numbers are gates; K is the lantern. Do not relabel plate `A` as gate `A`, and do not replace the goal with an invented extra socket rule.

### 5.7 Snow, particles, and lighting

- **Snowfall:** three parallax layers of paper-cut flakes. The far layer is tiny, slow, and dim; the near layer is larger, soft, and blurred. A gentle diagonal wind drift keeps the scene alive without hiding the grid.
- **Ground snow:** step puffs on every Nell step; thinner sparkle puffs for echoes. Footprints fade over about 2 seconds. Echo footprints glow cyan before they fade.
- **Rewind snow:** flakes slow, reverse direction for a moment, and turn to small rising ice motes. No full-screen blur. The sky does not need to spin or rewind like a video; the rewind is a brief visual breath on top of an instant engine reset.
- **Lighting approach:** baked and additive 2D glows, gradients, and soft sprites rather than a heavy dynamic lighting engine. Nell's lantern casts a warm oval; windows glow; echoes emit cool halos; open gates spill amber pools. The tree's glow grows with each restored tier.
- **Palette shift on victory:** the scene warms from midnight blue to deep plum-blue with gold snowfall. This is the only time the base palette changes.

### 5.8 Visual hierarchy and readability rules

1. Walkable snow is always lighter than walls and background.
2. Amber/gold is used only for "active, warm, helping." Never use amber for danger or decoration that could be confused with a mechanism.
3. Cyan is used only for echoes and their trails.
4. Plate letters, gate numbers, lantern `K`, and requirement glyphs are always identical to the engine data. Color-blind players can solve the game using letters, numbers, shape, motion, and sound alone.
5. Decorations live at the map edges and in the background. Nothing decorative sits on a walkable route, plate, gate, lantern, or floor thread.
6. Echoes are drawn above floor threads and below Nell, so the present player is never lost behind a ghost.
7. An echo on the goal tile `T` does not stop the game or light the victory flare. The goal only answers the player.

---

## 6. Sound and Animation Direction

### 6.1 Music

**Theme:** an original gentle carol-waltz called *Three Bells for Mistlewick*. Instrumentation: music box, celesta, soft sleighbells, warm string pad, and a small wordless choir pad. The musical tempo may be around 72 BPM for feel, but **ticks are not timed and the score must not act as a puzzle metronome.** The player can think as long as they like and can enter commands quickly.

The score grows with the player's choir:

- **Title and Level 1:** music box melody, wind, and sparse celesta. Fragile and open.
- **Level 2:** add a soft string bed and a second bell counter-melody whenever two or more echoes are present.
- **Level 3:** add low strings and a wordless choir. The grove gate opening adds a bright bell flourish. The score may add intensity as more echoes settle into their posts, without implying a time limit.
- **Victory:** the full theme swells once, then resolves on a warm major chord as the star lights. No longer than 8–10 seconds before the final card.

The melody must be original or clearly licensed. Do not rely on a recognizable copyrighted recording. The procedural Web Audio module is wired in `src/main.js` and starts the ambient bed on load. Browsers may keep audio suspended until a click or key press; the first Play or Enter input is the natural unlock moment. The current score is procedural; a separately composed theme is a later production step. Music should duck by about 3 dB under key sound effects, and fade rather than cut at transitions.

### 6.2 Ambience

A quiet bed of winter wind, soft snow crunch, distant sleigh bells, and occasional fire crackle from houses. Ambience sits well below the music. When at least one echo is active, add a very soft high "choir breath" pad; when echoes are all settled, let that pad settle into a held warm hum. This gives the player an audible sense that they are not alone, without linking sound to a clock. Ambience must not become a ticking timer.

### 6.3 Sound effect sheet

The engine emits concrete events: `moved`, `blocked`, `plateOn`, `plateOff`, `latched`, `gateOpened`, `gateClosed`, `solved`, plus controller events such as `reset`, `paused`, `resumed`, `roomRestarted`, `levelStarted`, and `campaignComplete`. The wired `main.js` already plays sounds for Nell and echo steps, wait, blocked commands, plate on/off, `latched` (currently reusing the `plateOn` cue), gate open/close, rewind, restart, level complete, victory, and UI clicks. Rows marked **proposed** below are richer distinctions that are not yet separately implemented.

| Event / source | Sound direction | Mix / feel |
|---|---|---|
| Nell steps (`moved`, actor 0) | Soft snow crunch with a tiny paper rustle | Quiet; small pitch variation so repeated steps do not fatigue |
| WAIT by Nell | Soft held breath or muffled cloth tick | Very quiet; confirms the turn passed without sounding like an error |
| Blocked command (`blocked`) | Muffled snow bump and cloth rustle | Soft, never a buzzer |
| Echo steps (`moved`, actor > 0) | Lighter, glassier version of the step with a faint high tick | Sits beside Nell's steps, not on top |
| Plate pressed (`plateOn`) | Deep wooden click, then a small brass shimmer | Satisfying weight; the loudest ordinary interaction |
| Plate released (`plateOff`) | Wooden rise and tiny ice crack | Quiet, clear |
| Lantern K lights (`latched`) — **proposed distinct cue** | Soft flame whoosh, brass latch click, and a warm sustained bell | Distinct from a plate: this one will not turn off until rewind. Current wiring reuses `plateOn`. |
| Gate opens (`gateOpened`) | Holly leaves unclasp, soft wooden unfold, rising two-note chime | Medium; gate 2 is richer than gate 1; gate 3 adds a brass chord |
| Gate closes (`gateClosed`) | Short wooden clack and snow puff | Crisp and final |
| Echo is the actor completing a plate or lighting K — **proposed** | Icy bell tone answered by a warm bell tone, layered over the normal plate/latch sound | Signature sound of cooperation; the brightest ordinary moment |
| Rewind (`reset` from controller) | Reverse music-box flourish, quick airy "inhale," then one clear bell strike | Very short; must feel refreshing, not rewind-scary |
| Echo appears — **proposed distinct cue** | Frosty shimmer, like breath on glass | Soft sparkle layer |
| Goal reached (`solved`) | Currently the `levelComplete` cue; proposed richer version: a rising three-note motif matching the number of echoes that helped, up to three notes | Level 1: one note. Level 2: two. Level 3 reference: three-note chord |
| Lantern reset by rewind — **proposed** | Small flame-out wisp and soft descending glass note | Quiet; reminds the player that K must be lit again by the replay |
| Campaign complete (`campaignComplete`) | Wired as the `victory` cue; target: full carol phrase, bells, soft choir pad | 8–10 seconds, then settles for the final card |
| UI click | Felt-and-brass tap | Tiny |

Mobile haptics are optional and proposed only: a light pulse on plate press or K latch and a firm small pulse on gate opening. No continuous vibration.

### 6.4 Animation and game-feel moments

**Core rule for animation:** the engine resolves a tick immediately when the player gives a command. Visuals may smooth the transition, but they must never delay input or build up a queue of stale animations. If commands arrive quickly, animations accelerate, blend, or cut to the latest state. The player should always feel that Nell responds on the same key press.

- **Step:** target about 0.12–0.18 seconds of visual interpolation per tile, with a small bob and scarf follow-through. If a new command arrives before that finishes, snap or speed up the previous motion and start the next. Echoes use the same tick timing with a short afterimage.
- **Blocked command:** a 0.10–0.15 second lean and settle toward the obstacle, plus a small head turn. A blocked tick still happened, so show the bump even though position did not change.
- **WAIT:** Nell settles, breathes a small cloud, and her scarf curls closer. Echoes do not need a special animation beyond their replay wait.
- **Plate press:** 0.15–0.2 seconds: medallion drops, ring expands, snow dust rises, and the floor thread lights up. The logical gate is already open on the next tick; the thread animation is feedback, not a delay.
- **Lantern K latch:** flame catches, latch clicks, a ring of amber runes rises, and the link thread to gate 3 begins to glow. Once lit, the flame holds steady. On rewind, it goes out at once with a small wisp.
- **Gate opens:** target about 0.2 seconds, with a one- to two-pixel scene nudge (not a full screen shake) and drifting snow dust. Gate 3 gets a longer light ring and a soft chord. The player can walk through on the next tick even if the flourish is still finishing.
- **Gate closes:** target about 0.15 seconds, slightly snappier, with a small snow puff at the seam. When gate 3 closes because C is released, the snowflake requirement glyph should visibly go dark while the lantern glyph stays lit. This teaches the two-condition rule immediately.
- **Echo activation (signature moment):** when an echo is the actor that steps onto a plate or K, run a gold pulse from that echo's feet along the link thread to the gate, lift its scarf, and raise a ring of amber runes. Carry the pulse along every requirement thread of that gate. When the last required thread lights, the gate opens as the pulse arrives. This should be the most satisfying ordinary moment in the game: *your past self just did something for you.*
- **Rewind transition:** the engine reset is instant. Add a visual flourish of about 0.2–0.3 seconds: flakes slow and reverse, a cyan ring contracts toward Nell's bell, echoes fade in at spawn with a slight stagger by order, and K's flame goes out. The player can input immediately during the flourish; if they do, cancel or shorten it and show the new tick. Never lock input until a rewind animation finishes.
- **Recording end:** when an echo's log ends, it settles with a small ripple and relaxed posture. If it is on a plate, the plate stays gold and the thread stays lit. This visually teaches "an echo rests and keeps holding."
- **Level solved:** entering `T` puts the controller into the `solved` phase. The wired renderer triggers the level-complete event and the UI shows the level-complete card with Turns, Echoes, **Replay**, and **Next Level**. On Level 3, the label is **Light the Star**; activating it enters `complete` and starts the victory cue and screen. Do not confuse the Level 3 `solved` card with the final `complete` victory; the `complete` phase is the canonical trigger for the full celebration.
- **Final victory sequence (8–10 seconds, on `complete`):**
  1. The three echoes appear beside Nell as clear, warm-edged figures — still translucent, but now glowing gold and cyan together.
  2. Three threads of light rise from the echoes to the bottom, middle, and top of the tree. The tree lights tier by tier, then the star catches with a soft starburst of paper-cut rays.
  3. Snowfall turns gold, windows across the village warm in a ripple, and music reaches its full phrase.
  4. The three echoes lift their lanterns, then fade into snow motes with a final bell tone. Nell remains, small and warm under the lit tree.
  5. Final card on midnight blue: **No one lights the tree alone.** Then the title, *Echoes of Christmas*, and a **Play Again** prompt.

No new controls, no quick-time events, and no fail states appear in the finale.

---

## 7. UI and Player Experience

### 7.1 UI philosophy

The stage is the interface. The HUD should disappear during the best moments. It shows only what the player needs to make the next decision: current level, tick, echo count, rewind control, and the current hint. No health bar, score, timer, or fail meter.

### 7.2 What the wired UI provides

`src/main.js` now connects the real controller to the Canvas renderer, the UI layer, and the procedural audio module. `UI_LEVELS` is built from `LEVELS`, so the running app uses the engine titles, IDs, objectives, and tree tiers. The static fallback `DEFAULT_LEVELS` in `ui.js` is bypassed because `main.js` passes `UI_LEVELS`.

- **Title:** the *Mistlewick Winter Tale* title card with the game title and tagline; **Play**, **Select Level**, **How to Play**, and a Sound toggle. A skippable first-time **Guided Tour** can start after the first Play; it is stored as seen, and **Replay Tutorial** is available from Pause and How to Play.
- **Playing HUD:** level badge with tree progress, engine level title, subtitle (`Level 1`, etc.), and objective; **Turn** counter; **Echoes** counter shown as `n/par` with Roman-numeral pips (`I`, `II`, `III`, …); Hint (`H`), Mute, and Pause buttons; the whisper strip for the current hint; a keycap strip (Move, Wait, Rewind, Restart, Hint, Pause); an on-screen **Rewind** bell button; and a touch D-pad with a center Wait button.
- **Canvas stage:** the renderer draws the village backdrop, Great Everlight, plates, gates, lantern switch, Star Socket, Nell, echoes, link threads, particles, and snow. Actors are interpolated visually while the logical state stays discrete. `controllerToPresentationState` supplies engine data, derived plates/latches/gates, and presentation metadata.
- **Level complete card:** Turns, Echoes, **Replay**, and **Next Level**; on Level 3 the primary button reads **Light the Star**.
- **Pause overlay:** **Resume**, **Restart Room (Clear Echoes)**, **Select Level**, **How to Play**, **Replay Tutorial**, and **Return to Title**.
- **Level select:** three cards built from engine levels, showing each title, level number, echo par, and completion state. Choosing a card calls `controller.selectLevel(index)` and starts that level fresh with zero echoes.
- **Victory screen:** *"No one lights the tree alone."*, total turns and echoes shared, **Play Again**, **Select Level**, and **Title**.
- **Sound:** the procedural audio module is wired for gameplay and UI cues; mute works from the button or **M**, and mute state persists.

### 7.3 HUD and readability

- **Top-left:** a glass-and-brass level badge with tree progress, level subtitle, engine title, and the objective below it. No health bar, score, or timer.
- **Top-right:** Turn count, Echoes `n/par` with pips, and Hint, Mute, and Pause icon buttons. Extra echoes are shown beyond par, so the HUD never implies a hard cap.
- **Bottom dock:** whisper strip, compact keycap strip, large Rewind bell button, and the touch D-pad. The touch pad uses a center Wait button and four direction buttons.
- **Par display warning:** the HUD marks Level 3 par as 3. That is the reference-route par, not the current true minimum, because the corridor shortcut still exists. Fix the map before treating the `3` as a requirement.
- **Engine names only:** the running app uses **The First Echo**, **Two Hands**, and **The Lantern in the Grove**. Do not introduce a second set of level names in the wired UI.
- **Copy detail:** the How to Play overlay and one touch label currently say "beat" where the engine means a turn/tick. The rules are turn-based and untimed. Treat "beat" there as informal wording, and change it to "turn" when presentation copy is next edited.

### 7.4 Whisper-strip voice

Short, warm, concrete. Never scold. Never say "You failed." Use "Try," "Let," "The gate is listening," and "Fold again." Story captions are poetic but short. The HUD's Hint button or **H** toggles the level's built-in hint in the whisper strip.

Each compiled level has one built-in `hint` string, quoted in Section 3. It is a single hint, not a progressive hint sequence. The optional contextual whisper nudges in Section 3 are proposed copy for a future context-aware system; they are not automatic engine triggers.

### 7.5 Onboarding in the first 20 seconds

A skippable Guided Tour (Movement → Wait → Rewind → Echoes and Plates) can run on the first Play. For a timed competition demo, skip it or pre-mark it as seen. The core lesson still works without the tour:

1. Player starts Level 1. Nell is two steps from plate A, gate 1 is closed, and the path to the tree is visible below it.
2. The player moves. Footprints and scarf make movement readable immediately.
3. The player steps on A. Gate 1 opens across the room with a light thread and chime. The `R` prompt is visible in the keycap strip and on the Rewind button.
4. The player presses R. Echo 1 reappears at spawn and repeats `Right, Right`.
5. Echo 1 lands on A. Gate 1 opens again. The player walks through. **Lesson complete.**

### 7.6 Menus and flow

- **Title:** title card, Play, Select Level, How to Play, Sound toggle. The town and the Great Everlight are rendered behind the title card. Play starts the campaign from Level 1 and clears campaign stats.
- **Level select:** opened from Title, Pause, or Victory. It starts the selected level immediately with a fresh timeline. It does not preload echoes.
- **Pause:** Escape pauses and resumes. Pause offers Resume, Restart Room (Clear Echoes), Select Level, How to Play, Replay Tutorial, and Return to Title. `restartRoom()` works from pause, gameplay, or the solved screen; `returnToTitle()` clears the active run and returns to the title.
- **How to Play and Guided Tour:** the field-guide overlay explains movement, waiting, rewind, and glyph matching. The guided tour highlights the HUD controls and can be skipped or replayed.
- **Level solved:** the level-complete card shows the restored tier, turns, echoes, Replay, and Next Level. On Level 3 the primary action is **Light the Star**, which calls `nextLevel()` and enters `complete` with the victory cue and screen.
- **Level intro/captions:** short captions from Section 3 are still presentation copy to add around the wired flow; they must not delay the first tick.
- **Still proposed, not wired:** a Full Screen button, separate Music/Effects/Ambience sliders, a manual Reduce Motion toggle, and a Stage Demo preload. Do not show these as working until they are implemented.

### 7.7 Accessibility and inclusiveness

- **Color independence:** plates use letters, gates use numbers, and requirements are shown with glyphs plus link threads, opening animation, and sound. K has a distinct lantern shape. Color-blind players never need to distinguish red from green.
- **Turn-based access:** there is no timer, no reaction-time test, and no penalty for waiting. This is the strongest accessibility feature of the engine. Do not add timed windows in presentation.
- **Rapid input:** the renderer interpolates actors between discrete states, but input is handled immediately. Animations must not queue or delay commands. Players who think slowly and players who enter commands quickly should both get immediate responses.
- **Reduce Motion:** the renderer and styles react to the operating system's `prefers-reduced-motion: reduce` setting. A manual in-game toggle is proposed, not wired.
- **Audio:** mute works with **M** or the sound button and persists. Separate Music, Effects, and Ambience sliders are proposed. No crucial information is audio-only; objectives, hints, and echo state are visible in the HUD as well as represented in sound.
- **Touch / motor access:** the wired UI has a large Rewind button, a four-way touch pad, a center Wait button, and large menu buttons. No action requires pressing two keys at once.
- **Captions and language:** simple English, short lines, high contrast on the whisper strip. Avoid text over busy snow.

---

## 8. Competition Presentation Strategy

### 8.1 The one-sentence pitch

> **"Every time you rewind in Echoes of Christmas, your last attempt becomes a frost ghost that repeats everything you did — so you can hold doors, trade places, and literally work with yourself to relight the village tree."**

Say this sentence before showing anything. Then prove it in 30 seconds. Do not open with village lore or the name of the apprentice.

### 8.2 The 30-second demonstration

The demo must show three things in order: **the rule in 7 seconds, the depth in 10 seconds, the payoff in 10 seconds.**

**Proposed setup:** a presentation-only **Stage Demo** state for Level 3. It is the real Level 3 at the start of the final attempt, with three correct echo logs preloaded — Echo 1 `[Up, Up]`, Echo 2 `[Up × 6, Right × 4]`, Echo 3 `[Up × 6, Right × 9, Down × 6, Right, Left, Up, Up]` — and Nell at the spawn tile at tick 0. No new gameplay rules are added. **This hook is not implemented today.** The wired **Select Level** menu can start Level 3 fresh, but it cannot preload these echoes. Without the hook, record the same real Level 3 final attempt from the engine and edit it into the 30-second video.

Because the engine is turn-based, there is no fixed tick clock. For a live demo, the presenter enters commands at about 3–3.5 per second. For a recorded demo, pace or speed-ramp the capture so the timing marks below land on time. The commands shown are the real engine-valid commands from Section 3.

| Time | Picture | Action / input | Why it matters |
|---|---|---|---|
| 0:00–0:02.5 | Midnight title card, single line of snow-gold text | On-screen: **"You cannot be in two places at once."** Breath of wind. | Creates a question the demo will answer. |
| 0:02.5–0:10.0 | Live Level 1, clean single take, no commentary | `Right × 2` to plate A. Gate 1 opens. Press **R**. Echo 1 repeats the walk and holds A. Nell takes `Right × 5, Down × 6, Right × 5` through gate 1 to the tree. | The entire unique mechanic is understood with no explanation. The judge sees: *my past self just helped me.* |
| 0:10.0–0:10.6 | Gold-white paper-burn transition | Quick cut to prepared Level 3 final attempt. Small caption: **"Now watch three of them."** | Resets scale expectations without claiming three are mandatory. |
| 0:10.6–0:20.4 | Level 3 final attempt, full stage, minimal HUD | On-screen tags appear as each ghost takes its post: **ECHO 1 — HOLDS A**, **ECHO 2 — HOLDS B**, **ECHO 3 — LIGHTS THE LANTERN K, TAKES C**. Nell follows Echo 3 for 25 ticks. On tick 26 Nell steps left off C; Echo 3 stays; the lantern K stays lit; gate 3 stays open. Nell walks through gate 3 and reaches the tree on tick 31. | Shows the depth: echoes are not just buttons. They light a lasting lantern, take over a plate at the exact handoff, and let the player walk through a two-condition gate. Every word shown is true in the engine. |
| 0:20.4–0:29.0 | Real victory sequence: the Great Everlight lights tier by tier, snow turns gold, three echoes raise their lanterns and fade | If playing live through the controller, press **Enter** on the level-complete card (the primary button reads **Light the Star**) to move from `solved` to `complete`, then let the victory run. In an edited video, cut straight to the `complete` presentation. | The emotional payoff: warmth, completion, and a memorable final image. |
| 0:29.0–0:30.0 | Final card | **"No one lights the tree alone."** Then title: *Echoes of Christmas*. | The theme and the name are the last things judges remember. |

**Fallback without a Stage Demo hook:** record the exact Level 3 reference final attempt during normal play and edit the 30-second video as: Level 1 live 7 seconds, then Level 3 final attempt 10 seconds, then victory 9 seconds, then cards. Do not try to play all three setup attempts of Level 3 live inside 30 seconds; those attempts take too long and add dead time.

**Claim discipline:** do **not** say "Level 3 needs three echoes" unless the map shortcut has been fixed. Say "watch three echoes work together" and show the handoff. The 31-tick reference route is real. The current one-echo shortcut is also real. Fix the corridor before judging so the puzzle and the pitch agree.

**Presenter discipline:**

- Do not talk over the Level 1 rewind or the moment Nell steps off C while Echo 3 stays. Those two images are the pitch.
- Press **R** clearly on the reveal. If possible, use a large keycap overlay or a small physical handbell as the presenter's reset cue; the bell is optional, the clarity is not.
- Hide debug UI, cursor, and development overlays for the demo. Skip or pre-dismiss the first-time **Guided Tour** so it does not cover the 30-second run.
- Keep a working fallback that does not depend on the Stage Demo state. Test the recorded clip before presenting.

### 8.3 Making the game memorable at judging

1. **Lead with the verb, not the theme.** "Watch what happens when I rewind" is stronger than any lore.
2. **Make the judges play Level 1 themselves.** It takes under a minute and gives them the personal shock of watching their own ghost. Have the build open at the title screen with Level 1 one click away.
3. **Show the handoff at plate C.** The surprise is that the grove gate needs two different kinds of help: a lantern that stays lit by itself, and a plate that needs someone to stay. Echo 3 supplies both, and Nell steps away exactly when her echo takes over. Let the gate stay open in silence before the last four steps.
4. **Give them one sentence to repeat.** *"You cannot be in two places at once. Be in more."* Print it on the booth card or final slide.
5. **End on the tree, not on a menu.** The final image must be the lit Great Everlight with the figures of all three echoes around Nell, with the title only arriving after a short pause.
6. **Be honest about scope.** Three polished, complete, logically solvable levels are more impressive than ten half-built ideas. Present the game as a finished short story, not a prototype with missing chapters. If the Level 3 map shortcut could not be fixed before the event, present the three-echo route as a showcase route, not as a requirement.

### 8.4 A 60-second follow-up for judges who ask for more

Let them play Level 1 fresh. If they solve it quickly, show Level 2 and explain the relay: the second echo's route runs through the first echo's gate, and gate 2 needs plates A and B together. Then show the Level 3 handoff on a prepared screen if available. This converts a 30-second demo into a hands-on memory without risking a live failure on the main stage.

**Level select for judging:** the wired app now has **Select Level** on the title, pause, and victory screens, and it starts the chosen level fresh through `controller.selectLevel()`. Use it to jump to Level 1 or Level 2 for hands-on play. It does **not** preload the Level 3 choir, so for the Level 3 handoff use a prepared recording or a Stage Demo hook. Also skip or pre-dismiss the first-time Guided Tour before a timed run.

---

## 9. Feature Priorities

Priorities are ordered by what makes the submitted game complete, solvable, and memorable. Engine changes and implementation order remain OpenCode's responsibility; this document does not modify source code.

### P0 — Must ship (the game does not count without these)

1. **Fix the Level 3 map shortcut.** Close the central corridor at row 6, columns 5–8 (or an equivalent wall layout) so the tree can be reached only through gate 3. Keep the 31-tick reference route working and add a regression test showing the 15-tick shortcut is blocked. Until this is done, do not claim three echoes are required.
2. **Keep the deterministic turn engine intact.** One command = one tick, blocked and WAIT commands recorded, gates read the start-of-tick world, echoes replay in lockstep and wait after exhaustion, K latches per attempt and clears on rewind, only the player completes on `T`.
3. **Keep all three levels complete and verified.** The reference solutions must pass through the real controller after every map or rule change. Minimum echoes must be rechecked after the Level 3 fix: 1, 2, and 3.
4. **Keep the wired presentation connected and playable.** `src/main.js` already wires the controller to the Canvas renderer, UI, and audio. Keep it that way. Title → Play → Level 1 → Level 2 → Level 3 → **Light the Star** → victory → Play Again must work end to end. Keep the adapter non-mutating.
5. **Use engine data everywhere.** The app builds `UI_LEVELS` from `LEVELS`, so it shows the engine titles and IDs (*The First Echo* / `first-echo`, *Two Hands* / `two-hands`, *The Lantern in the Grove* / `lantern-grove`) and engine objective and hint strings. Keep it that way and do not reintroduce the old fallback labels in a wired screen.
6. **Readable states at a glance:** plates `A`, `B`, `C`; lantern `K`; gates `1`, `2`, `3`; goal `T`; requirement glyphs and link threads; closed/open gates; lit/unlit lantern; echo order and settled state. Plate letters must never be confused with gate numbers.
7. **Correct feedback for real events:** step, WAIT, blocked command, plate on/off, latch, gate opened/closed, rewind, level complete, room restart, campaign complete. Animations must never delay or queue input. Do not describe the proposed sound distinctions in Section 6.3 as already implemented.
8. **A short completion moment after every level and the full victory sequence after Level 3.** Keep the engine's `solved` → **Light the Star** (`nextLevel()`) → `complete` flow. The final image must show the Great Everlight lit and the three echoes honored.
9. **No dead controls and no regressions in the wired controls.** Pause, Restart Room, Backspace-clear, Select Level, Hint (`H`), Mute (`M`), guided tour, touch pad, and on-screen Rewind are now wired. The controller operations behind pause, restart, select level, and return to title are covered by the automated tests; the UI wiring itself still needs a browser check. Keep these controls connected; do not add Stage Demo or other unimplemented buttons as if they worked.
10. **No blocking bugs in the three reference walkthroughs or UI flow.** Run `npm test` (both simulation and presentation tests) and `npm run build`; run all three reference solutions through the real controller; check the Level 3 shortcut regression once fixed.

### P1 — Should ship (turns a working game into a polished one)

1. **Harden the presentation adapter and UI flow:** keep `controllerToPresentationState` non-mutating and covered by tests for title, playing, paused, solved, complete, restart, select level, and return to title. Use the interface described in `src/presentation/INTERFACE.md`.
2. **Signature echo feedback:** amber pulse from an echo to the plate or lantern it activates, along the matching link thread to the gate; icy/warm double chime; visible settled pose. For gate 3 in Attempt 3, show the lantern thread staying lit after C's thread goes dark and gate 3 closes. In the final attempt, show Echo 3 arriving on C on tick 25 so C's thread stays lit when Nell leaves on tick 26. Some of these cues are still targets rather than separate wired effects.
3. **Scarf follow-through, afterimages, and snow dust.** Small motion details give the diorama its charm without slowing ticks.
4. **Rewind flourish with input cancellation,** plus sparkle-and-stagger echo spawns. The engine reset is instant; the flourish must never lock input.
5. **Story captions and optional contextual hints.** Use the engine titles, objective, and hint as the base. The built-in hint is already wired to `H`; the optional whisper nudges in Section 3 need extra UI logic and are not automatic.
6. **Stage Demo or recorded competition clip.** A small presentation-only preload hook for the Level 3 final attempt is ideal. Recorded footage from the real engine is an acceptable fallback.
7. **Accessibility polish:** keep the OS-driven Reduce Motion support and persistent mute; add visible keyboard focus checks, readable contrast, and optional manual motion/volume controls if time allows. Turn-based play already removes reaction-time barriers.
8. **Optional local progress memory** for completed levels or tutorial state, if easy and safe. Never require an account or network.

### P2 — Nice to have only after P0 and P1 are solid

1. **Optional manual Reduce Motion toggle, separate Music/Effects/Ambience sliders, and Full Screen.** The current build uses OS-level reduced motion and a single persistent mute; these extra controls are not wired.
2. **Richer victory presentation:** extra snow, window-light ripple, echo lantern raise, or extra choir pad layers beyond the current victory screen and Canvas celebration.
3. **A second pass on the original music theme** or an alternate softer mix.
4. **Photo mode or share card** for the final lit-tree image.
5. **More detailed per-level stats** on the victory screen or an optional post-completion speedrun view.
6. **Localization hooks** or a second language, only if the event requires it.

### P3 — Cut without regret under deadline pressure

Anything not listed in P0–P2, including every item in Section 10.

### Priority rule for every new idea

> If a feature does not make the 30-second demo clearer, make one of the three levels more fun or more readable, or make the final victory more moving, it does not go into this build.

---

## 10. Features to Avoid Due to the Short Deadline

### 10.1 Avoid unsupported rules and tiles

The engine supports only `#`, `.`, `S`, `T`, `A–Z` plates, at most one `K` latch switch per map, and gates `0–9` with a `gateRules` entry. Do not add a temporary "Door Bell" plate, a separate `X` exit, a second switch, a timed gate, a pushable object, an inventory item, a key, an enemy, or an extra "Star Gate D". Gate requirements are data: do not invent relationships that are not in `gateRules`, and do not assume plate A must map to gate 1 by name.

### 10.2 Avoid real-time pressure and timers

The game is turn-based. Do not add a beat clock, a 0.42-second step timer, a countdown, a timed gate window, a Last-Call Flicker that promises engine lookahead, lives, energy, scores, star ratings, fail screens, or penalties for extra echoes. A gentle "Echoes used" or tick count is fine. The reference timing margins are counts of ticks, not seconds.

### 10.3 Avoid claiming or adding unsupported features

Pause/resume, **Restart Room (Clear Echoes)**, Backspace-clear, **Select Level**, the **H** hint toggle, the touch D-pad, the on-screen Rewind button, mute, the guided tour, How to Play, and Return to Title are now wired and tested. Do not remove or break them. Do not claim features that still do not exist: single-echo deletion, a Stage Demo preload, progressive/contextual automatic hints, a hint-cycling key, a Full Screen button, separate volume sliders, a manual Reduce Motion toggle, or per-level echo preloading. `R` adds an echo and never removes one; only Restart Room clears the whole choir. `Select Level` starts a level fresh with zero echoes; it is not a demo preload.

### 10.4 Avoid hiding the Level 3 flaw

Do not claim "three echoes required", "the gate needs three echoes", or "Level 3 is the three-echo finale" while the central corridor shortcut exists. Show the three-echo route as a reference route or showcase, fix the wall layout first, and add the regression test. A judge who finds the 15-tick shortcut will expose the mismatch.

### 10.5 Avoid content multiplication

No fourth level, endless mode, daily challenge, hub world that must be walked, multiple biomes, side quests, collectibles, costumes, upgrades, skill tree, achievements system, or procedural level generation. Three strong levels are the product.

### 10.6 Avoid expensive presentation

No 3D engine, full dynamic 2D lighting engine, real-time reflections, shader-heavy post-processing, physics-based cloth, cinematic camera rig, full voice acting, lip sync, or long unskippable cutscenes. Use additive glows, simple sprites, tweened transforms, and short particle bursts. The signature look comes from palette, paper-cut shapes, and a few strong effects, not from technical spectacle.

### 10.7 Avoid online and account scope

No backend, login, cloud saves, online leaderboards, multiplayer, real-time sync, analytics dashboard, or social sharing service. No external service is needed for the single-player experience. Local browser storage is enough for optional progress memory.

### 10.8 Avoid narrative and licensing traps

No copyrighted characters, music recordings, or recognizable film references. No Santa Claus as a main character, no Grinch-like plot, no narrated lore dump, no dialogue trees, no multiple endings. The story is three short captions, one theme, and one final line.

### 10.9 Avoid bad time-loop feel

No long blocking rewind animation, unskippable logo sequence, menu friction between rewinds, full-screen blur that hides the puzzle, or actor collisions. Do not make echoes solid, controllable, deletable, or able to collect items. Do not make the player wait for an echo to "finish loading" or perform a second confirmation to rewind. Resetting must feel like a fast breath, not a punishment.

### 10.10 Avoid scope creep disguised as polish

No settings page with dozens of options, no custom level editor, no replay editor, no achievements, no save slots, no localization system for languages the event does not need, and no rewrite of working engine systems for elegance alone. Freeze features early, then spend the remaining time on the Level 3 corridor fix, presentation wiring, readability, sound, and playtesting the three reference solutions.

---

## Unresolved Design and Compatibility Questions

These are the decisions that still need an answer from OpenCode, the user, or a short playtest. Each has a recommended default so work is not blocked.

1. **Level 3 corridor shortcut (critical).** The map in `src/game/levels.js` allows the tree to be reached in 15 ticks with one echo, bypassing gates 2 and 3, plates B and C, and lantern K. Recommended fix: make row 6, columns 5–8 into walls (or an equivalent barrier), then verify that the 31-tick reference route still passes and the 15-tick shortcut fails. After the fix, this document's "actual minimum" for Level 3 changes from 1 to 3. Also fix the related claims: the UI currently shows Level 3 par as 3 echoes and the automated test name says the reference solution "needs three echoes"; both should be true only after the map is fixed. Source code was not changed by this review.
2. **Presentation copy and unused fallback labels.** The current app passes engine-built `UI_LEVELS` into `createGameUI`, so the live app shows *The First Echo*, *Two Hands*, and *The Lantern in the Grove*. The static `DEFAULT_LEVELS` in `src/presentation/ui.js` still contains older names (`first-spark`, `frost-fair`, `longest-night`) and should not be used without updating. Also, How to Play and one touch label still say "beat" for a turn/tick. Update that copy to "turn" when presentation edits are allowed. These files were not modified by this review.
3. **Stage Demo hook.** The 30-second pitch wants to jump into the Level 3 final attempt with three echo logs preloaded. No such mode exists. `Select Level` starts Level 3 fresh with zero echoes, not preloaded. Decide whether OpenCode adds a small presentation-only preload hook or whether the team records the real final attempt and edits the clip. Default: record the clip.
4. **Remaining presentation gaps.** Pause/resume, room restart, level select, return to title, hint toggle, mute, touch controls, and guided tutorial are wired. Still absent are a manual Reduce Motion toggle, separate Music/Effects/Ambience sliders, a Full Screen button, single-echo deletion, and a Stage Demo hook. Decide whether any are worth adding before the event. Default: keep the OS reduced-motion support and single mute, skip the rest, and never show dead buttons.
5. **Visual pacing for a turn-based game.** There is no fixed tick duration. Choose the interpolation speed and cancel behavior for rapid commands, and test both slow planners and fast key repeaters. Recommended target: about 0.12–0.18 seconds per step for normal input, accelerated or snapped when commands arrive faster; never queue input behind animation.
6. **Audio source and balance.** The procedural Web Audio module is wired and starts ambient audio on load. Confirm whether the event build keeps the procedural score or adds a composed carol theme, verify browser audio unlock on the judging machine, and tune the mix so `levelComplete` and `victory` cues land with the visual celebration after **Light the Star**. Separate volume sliders remain proposed.
7. **Hint and tutorial experience.** Pressing **H** or the hint button toggles the current level's one built-in hint. The first Play may auto-start a skippable Guided Tour. Decide whether optional contextual whisper nudges are worth building; they are not automatic engine triggers. For timed demos, pre-dismiss the tour.
8. **Real browser review.** Engine and presentation-adapter tests plus the production build can pass without a browser. The final Canvas look, responsive layout, touch behavior, guided tour, audio unlock and mix, and the full title-to-victory click path still need an actual browser pass before judging.
9. **Language.** All captions and hints here are written in simple English. If the event needs another language, the whisper strip and fonts must be checked for length. Recommended default: English only, with short lines that are easy to translate later.

---

*End of document.*
