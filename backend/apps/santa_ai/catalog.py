"""
Authoritative read-only level catalog mirroring `src/game/campaignManifest.js`.

The 25-level campaign metadata is exported to `campaign_levels.json` from the
manifest (the single source of truth for level maps, gates, melodies and par
turns). The four original chapter-opener levels keep richer hand-authored
hints/story lines on top of that data. The AI companion and backend validators
rely strictly on these facts so Santa never invents game rules or accepts
impossible completion claims.
"""
import json
import re
from pathlib import Path

DATA_FILE = Path(__file__).with_name("campaign_levels.json")


def _sentence(text: str) -> str:
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    if not cleaned:
        return ""
    if cleaned[-1] not in ".!?":
        cleaned += "."
    return cleaned


def _first_sentence(text: str) -> str:
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    if not cleaned:
        return ""
    parts = re.split(r"(?<=[.!?])\s+", cleaned, maxsplit=1)
    return _sentence(parts[0])


def _normalize_gates(raw_gates: dict) -> dict:
    gates = {}
    for gate_id, rule in (raw_gates or {}).items():
        rule = rule or {}
        gates[str(gate_id)] = {
            "plates": [str(p) for p in (rule.get("plates") or [])],
            "switches": [str(s) for s in (rule.get("switches") or [])],
            "melody": bool(rule.get("melody", False)),
        }
    return gates


def _derive_mechanics(gates: dict, melody: list[str]) -> list[str]:
    mechanics = []
    all_plates = [p for gate in gates.values() for p in gate["plates"]]
    all_switches = [s for gate in gates.values() for s in gate["switches"]]
    if all_plates:
        mechanics.append("pressure-plate")
    if any(len(gate["plates"]) >= 2 for gate in gates.values()):
        mechanics.append("two-plate-gate")
    if all_switches:
        mechanics.append("lantern-switch")
    if melody:
        mechanics.extend(["musical-bells", "melody-order"])
    mechanics.extend(["echo", "rewind"])
    if any(not gate["melody"] for gate in gates.values()):
        mechanics.append("gate")
    if any(gate["melody"] for gate in gates.values()):
        mechanics.append("melody-gate")
    return mechanics


def _derive_first_step(detailed_hint: str, gates: dict, melody: list[str]) -> str:
    first = _first_sentence(detailed_hint)
    if first:
        return first
    if melody:
        return f"Walk to the {melody[0]} bell and press R to leave an echo there."
    if gates:
        return "Walk to the first glowing lock and check what it needs."
    return "Walk toward the tree and press R to leave an echo behind."


def _derive_hints(level: dict, gates: dict, melody: list[str], first_step: str) -> dict:
    challenge = _sentence(level.get("challenge") or level.get("objective") or "")
    detailed = _sentence(level.get("hint") or first_step)
    all_plates = [p for gate in gates.values() for p in gate["plates"]]
    has_switches = any(gate["switches"] for gate in gates.values())
    has_multi_plate = any(len(gate["plates"]) >= 2 for gate in gates.values())

    if melody:
        order = " → ".join(melody)
        normal = (
            f"The bells must ring in order: {order}. "
            "Plan who rings the first note before you touch the rest."
        )
    elif has_switches:
        normal = (
            f"{challenge} A lantern switch stays lit for the whole try, "
            "but a plate only counts while someone stands on it."
        )
    elif has_multi_plate:
        normal = f"{challenge} Every linked plate must be held at the same time."
    elif all_plates:
        normal = (
            f"{challenge} A plate only counts while someone stands on it — "
            "press R to leave an echo holding it."
        )
    else:
        normal = challenge or detailed

    first_lower = first_step[:1].lower() + first_step[1:] if first_step else "look at the glowing lock."
    beginner = (
        "Let's take one small step at a time! "
        "An echo is a glowing helper that copies your last walk; press R to rewind and leave one behind. "
        f"First, {first_lower} "
        "Tell me when you finish that step, and we'll do the next one together!"
    )
    return {"normal": normal, "extra": detailed, "beginner": beginner}


def _derive_why(level: dict) -> str:
    if level.get("id") == "great-everlight":
        return (
            "This is the final room beneath Mistlewick's Great Everlight: every lantern, "
            "bell, and echo you gathered comes together here to bring the village's light back."
        )
    chapter_title = level.get("chapterTitle") or "Mistlewick"
    reward = level.get("chapterReward") or "the next village light"
    challenge = (level.get("challenge") or level.get("objective") or "").rstrip(". ")
    challenge_lower = challenge[:1].lower() + challenge[1:] if challenge else "bring the next spark back"
    return (
        "Mistlewick's Great Everlight went dark tonight, and every room brings one more spark back. "
        f"This room in the {chapter_title} chapter asks you to {challenge_lower} "
        f"to earn the {reward}."
    )


def _derive_victory(level: dict, next_level: dict | None) -> str:
    title = level.get("title") or "this room"
    if not next_level:
        return "Ho ho ho! The Great Everlight shines across Mistlewick! You saved Christmas, my friend!"
    next_title = next_level.get("title") or "the next room"
    chapter_title = next_level.get("chapterTitle") or ""
    if next_level.get("chapterId") != level.get("chapterId"):
        if next_title.strip().lower() == chapter_title.strip().lower():
            return (
                f"Wonderful! You solved {title}. Next up is {next_title} — "
                "a brand-new chapter begins!"
            )
        return (
            f"Wonderful! You solved {title}. Next up is {next_title}, "
            f"opening the {chapter_title} chapter!"
        )
    return f"Wonderful! You solved {title}. Next up is {next_title}!"


# Concrete opening actions for the generated campaign rooms (the manifest hint
# sometimes opens with a rule fact instead of a move, so name the first action).
_FIRST_STEPS = {
    "frosty-detour": "Follow the winding lane up to plate A and press R to leave an echo there.",
    "patient-step": "Walk onto plate A and press R, then press Space to wait for your echo and the gate.",
    "cottage-loop": "Walk around the south bend to plate A and press R to leave an echo there.",
    "first-lantern": "Walk onto plate A and press R to leave an echo holding it.",
    "twin-alcoves": "Walk onto plate A and press R to leave echo 1 there.",
    "split-bridge": "Walk up to plate A and press R to leave your first echo there.",
    "north-gate-relay": "Walk onto plate A and press R so echo 1 holds gate 1 open.",
    "courtyard-wait": "Walk onto plate A and press R to leave echo 1 there.",
    "lantern-pass": "Walk onto plate A and press R to leave echo 1 there.",
    "three-pines": "Walk from the center to plate A and press R to leave your first echo there.",
    "frost-relay": "Walk onto plate A and press R to leave your first echo there.",
    "ember-keeper": "Walk onto plate A and press R to leave echo 1 there.",
    "reverse-hymn": "Walk onto plate A and press R to hold it with echo 1.",
    "bell-courtyard": "Walk onto plate A and press R to park echo 1 there.",
    "silent-choir": "Walk onto plate A and press R to leave echo 1 there.",
    "duet-in-f": "Walk onto plate A and press R to leave echo 1 there.",
    "everlight-arch": "Walk onto plate A and press R to hold it with echo 1.",
    "frost-symphony": "Walk onto plate A and press R to leave echo 1 there.",
    "triple-chime": "Walk onto plate A and press R to leave echo 1 there.",
    "midnight-procession": "Walk onto plate A and press R to leave your first echo there.",
    "great-everlight": "Walk onto plate A and press R to leave your first echo there.",
}


def _derive_level(raw: dict, next_raw: dict | None) -> dict:
    melodies = [str(note).upper() for note in (raw.get("melody") or [])]
    gates = _normalize_gates(raw.get("gates") or {})
    detailed_hint = _sentence(raw.get("hint") or "")
    first_step = _FIRST_STEPS.get(raw["id"]) or _derive_first_step(detailed_hint, gates, melodies)
    return {
        "id": raw["id"],
        "number": raw["number"],
        "chapterId": raw.get("chapterId") or "",
        "chapterNumber": raw.get("chapterNumber") or 1,
        "chapterTitle": raw.get("chapterTitle") or "",
        "chapterReward": raw.get("chapterReward") or "",
        "chapterCompletion": raw.get("chapterCompletion") or "",
        "difficulty": raw.get("difficulty") or "",
        "challenge": raw.get("challenge") or "",
        "title": raw.get("title") or raw["id"],
        "objective": raw.get("objective") or "",
        "mechanics": _derive_mechanics(gates, melodies),
        "why": _derive_why(raw),
        "first_step": first_step,
        "min_echoes": int(raw.get("minEchoes") or 1),
        "reference_turns": int(raw.get("parTurns") or 1),
        "melody": melodies,
        "gates": gates,
        "map": list(raw.get("map") or []),
        "hints": _derive_hints(raw, gates, melodies, first_step),
        "intro": _sentence(raw.get("santaIntro") or raw.get("objective") or ""),
        "victory": _derive_victory(raw, next_raw),
    }


# Hand-authored chapter-opener metadata (keeps the original warm story voice).
_MANUAL_LEVELS = {
    "first-echo": {
        "mechanics": ["pressure-plate", "gate", "echo", "rewind"],
        "why": "Mistlewick's Great Everlight went dark tonight, and gate 1 is the first path toward relighting it.",
        "first_step": "Walk right onto plate A, then press R to leave an echo holding it.",
        "min_theoretical_turns": 4,
        "reference_turns": 16,
        "hints": {
            "normal": "The gate opens only while someone stands on plate A. Try rewinding on plate A so your echo stays behind.",
            "extra": "Walk onto plate A and press R to rewind. Your echo will replay your walk and hold the gate open for you.",
            "beginner": "Step right onto plate A, then press R. Wait for your glowing echo to stand on A, then walk down through gate 1 to the tree.",
        },
        "intro": "Mistlewick is quiet tonight. Gate 1 only opens while someone stands on plate A. Walk onto A, press R, and let your echo help you!",
        "victory": "Wonderful! You brought your first echo to life. Next up is Frosty Detour — a snowy lane with a clever detour!",
    },
    "two-hands": {
        "mechanics": ["pressure-plate", "two-plate-gate", "echo", "rewind"],
        "why": "The next stretch of Mistlewick needs two helpers at once, so this room teaches you to build a little team of echoes.",
        "first_step": "Walk right onto plate A, then press R to leave your first echo there.",
        "min_theoretical_turns": 6,
        "reference_turns": 16,
        "hints": {
            "normal": "Gate 2 is a two-plate gate. You need someone on plate A and someone on plate B at the same time.",
            "extra": "Leave your first echo on plate A. Then rewind, pass gate 1, stand on plate B, and rewind again.",
            "beginner": "First walk to plate A and press R. Next wait until gate 1 opens, walk down to plate B, and press R again. On your third try, walk straight through both gates to the tree.",
        },
        "intro": "Oh, a clever lock! Plate A opens gate 1, and gate 2 needs BOTH plate A and plate B held at once.",
        "victory": "Well done! Two echoes working together like old elves. Next up is Twin Alcoves!",
    },
    "lantern-grove": {
        "mechanics": ["pressure-plate", "lantern-switch", "gate", "echo", "rewind"],
        "why": "A frosty grove hides an old lantern that can warm the path to Mistlewick's tree, but the last gate needs teamwork.",
        "first_step": "Walk up to plate A and press R so your first echo can hold gate 1 open.",
        "min_theoretical_turns": 8,
        "reference_turns": 31,
        "hints": {
            "normal": "Gate 3 needs the golden lantern K lit AND plate C held at the same time. The lantern stays lit for that try.",
            "extra": "Hold plate A with echo 1 and plate B with echo 2. Then light lantern K and leave echo 3 holding plate C.",
            "beginner": "Use your first echo on plate A to open gate 1. Use your second echo on plate B to open gate 2. Then touch lantern K so it stays lit, rewind from plate C, and head through gate 3 to the tree.",
        },
        "intro": "The grove is frosty! Light golden lantern K and hold plate C to open the last gate to the tree.",
        "victory": "Splendid teamwork! Three echoes lit up the grove. Next up is Lantern Pass!",
    },
    "echo-choir": {
        "mechanics": ["musical-bells", "melody-order", "echo", "rewind", "melody-gate"],
        "why": "The choir gate to the Great Everlight opens only for music: the bells must sing C, then G, then E in order.",
        "first_step": "Walk right to the C bell (past G and E), press R, then wait for your echo to ring C before stepping on G and E.",
        "min_theoretical_turns": 8,
        "reference_turns": 14,
        "hints": {
            "normal": "Play C first, then G, then E. Your echo can ring C so you can ring G and E in order.",
            "extra": "Walk to the C bell and press R. Wait for your echo to ring C, then step on G and E yourself.",
            "beginner": "Walk right across G and E to reach the C bell, then press R to rewind. Wait while your echo walks to C and rings it. As soon as C rings, step on G and then E to open the gate!",
        },
        "intro": "The bells need to play C, then G, then E. Let your ghost play C, then you ring G and E!",
        "victory": "Ho ho ho! You and your echoes sang Christmas right back to Mistlewick! Next up is Reverse Hymn!",
    },
}


def _load_catalog() -> dict:
    with DATA_FILE.open(encoding="utf-8") as handle:
        raw_levels = json.load(handle)
    catalog = {}
    for index, raw in enumerate(raw_levels):
        next_raw = raw_levels[index + 1] if index + 1 < len(raw_levels) else None
        level = _derive_level(raw, next_raw)
        manual = _MANUAL_LEVELS.get(level["id"])
        if manual:
            level.update(manual)
        catalog[level["id"]] = level
    return catalog


LEVEL_CATALOG = _load_catalog()
LEVEL_ORDER = list(LEVEL_CATALOG.keys())


def get_level(level_id: str) -> dict:
    return LEVEL_CATALOG.get(level_id, LEVEL_CATALOG["first-echo"])
