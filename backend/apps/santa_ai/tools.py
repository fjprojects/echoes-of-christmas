"""
Controlled READ-ONLY tools for the AI Santa Companion.

Security guarantee:
  Every tool strictly reads authored level facts or sanitized progress state.
  NO tool can mutate coordinates, echoes, gates, rules, or completion state.
"""
from .catalog import get_level
from .schemas import GuidanceMode, ProgressSnapshot


def choose_adaptive_guidance(requested: GuidanceMode, progress: ProgressSnapshot) -> GuidanceMode:
    """
    Respect the player's explicitly selected guidance mode.
    Never silently override it without the player's permission.
    """
    return requested if requested in {"normal", "extra", "beginner"} else "normal"


def suggest_guidance_mode(requested: GuidanceMode, progress: ProgressSnapshot) -> GuidanceMode | None:
    """Suggest (never force) a gentler mode when struggle signals pile up."""
    if requested == "normal" and (progress.mistakes >= 2 or progress.rewinds >= 3 or progress.attempts >= 3):
        return "extra"
    if requested == "extra" and (progress.mistakes >= 4 or progress.time_spent_seconds >= 240 or progress.attempts >= 5):
        return "beginner"
    return None


def get_current_level(level_id: str) -> dict:
    level = get_level(level_id)
    return {
        "id": level["id"],
        "number": level["number"],
        "title": level["title"],
        "chapter": level.get("chapterTitle", ""),
        "difficulty": level.get("difficulty", ""),
        "challenge": level.get("challenge", ""),
        "mechanics": level["mechanics"],
        "why_player_is_here": level.get("why", ""),
        "first_step": level.get("first_step", ""),
        "min_echoes": level["min_echoes"],
    }


def get_level_objective(level_id: str) -> dict:
    level = get_level(level_id)
    return {
        "level_id": level["id"],
        "objective": level["objective"],
        "chapter": level.get("chapterTitle", ""),
        "challenge": level.get("challenge", ""),
        "why_player_is_here": level.get("why", ""),
        "first_step": level.get("first_step", ""),
        "gates": level["gates"],
        "melody": level["melody"],
    }


def get_player_progress(progress: ProgressSnapshot) -> dict:
    return {
        "turn": progress.turn,
        "echo_count": progress.echo_count,
        "attempts": progress.attempts,
        "rewinds": progress.rewinds,
        "mistakes": progress.mistakes,
        "time_spent_seconds": progress.time_spent_seconds,
        "gates_open": progress.gates_open,
        "plates_active": progress.plates_active,
        "switches_latched": progress.switches_latched,
        "player_position": progress.player_position,
    }


def get_recent_moves(progress: ProgressSnapshot) -> dict:
    return {"recent_moves": progress.recent_moves[-10:]}


def get_recent_mistakes(progress: ProgressSnapshot) -> dict:
    return {
        "mistake_count": progress.mistakes,
        "recent_mistakes": progress.recent_mistakes[-5:],
    }


def get_echo_information(level_id: str, progress: ProgressSnapshot) -> dict:
    level = get_level(level_id)
    return {
        "echo_count": progress.echo_count,
        "recommended_echoes": level["min_echoes"],
        "needs_more_echoes": progress.echo_count < level["min_echoes"],
    }


def get_melody_progress(level_id: str, progress: ProgressSnapshot) -> dict:
    level = get_level(level_id)
    melody = level["melody"]
    if not melody:
        return {"has_melody": False, "melody": [], "progress": 0, "next_note": None}
    next_note = melody[progress.melody_progress] if progress.melody_progress < len(melody) else None
    return {
        "has_melody": True,
        "melody": melody,
        "progress": progress.melody_progress,
        "completed": progress.melody_progress >= len(melody),
        "next_note": next_note,
    }


def generate_contextual_hint(
    level_id: str,
    progress: ProgressSnapshot,
    requested_mode: GuidanceMode = "normal",
) -> dict:
    level = get_level(level_id)
    mode = choose_adaptive_guidance(requested_mode, progress)
    suggested = suggest_guidance_mode(mode, progress)

    # Gate-specific missing requirement explanation
    missing = []
    for gate_id, rule in level["gates"].items():
        if progress.gates_open.get(gate_id):
            continue
        for plate in rule.get("plates", []):
            if not progress.plates_active.get(plate):
                missing.append(f"plate {plate} needs someone standing on it for gate {gate_id}")
        for sw in rule.get("switches", []):
            if not progress.switches_latched.get(sw):
                missing.append(f"lantern {sw} needs to be lit for gate {gate_id}")
        if rule.get("melody") and progress.melody_progress < len(level["melody"]):
            next_note = level["melody"][progress.melody_progress]
            missing.append(f"next bell to ring is {next_note} (order: {' -> '.join(level['melody'])})")

    hint_text = level["hints"][mode]
    if missing and mode == "extra":
        hint_text = f"{hint_text} Right now: {'; '.join(missing)}."

    return {
        "guidance_level": mode,
        "suggested_mode": suggested,
        "hint": hint_text,
        "missing_requirements": missing,
    }


READ_ONLY_TOOLS = (
    "get_current_level",
    "get_level_objective",
    "get_player_progress",
    "get_recent_moves",
    "get_recent_mistakes",
    "get_echo_information",
    "get_melody_progress",
    "generate_contextual_hint",
)
