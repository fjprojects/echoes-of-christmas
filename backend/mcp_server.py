"""
Optional Read-Only Developer MCP Server for Echoes of Christmas.

Exposes safe read-only inspection & validation tools for the four authored
levels. Never exposes database credentials or destructive gameplay actions.

Run locally:
    python backend/mcp_server.py
"""
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.santa_ai.catalog import LEVEL_CATALOG, LEVEL_ORDER  # noqa: E402

try:
    from mcp.server.fastmcp import FastMCP
except ImportError as exc:  # pragma: no cover
    raise SystemExit(f"mcp package is required to run mcp_server.py: {exc}")

mcp = FastMCP("echoes-of-christmas-readonly")


@mcp.tool()
def list_levels() -> list[dict]:
    """List all four playable Echoes of Christmas levels (read-only)."""
    return [
        {
            "id": LEVEL_CATALOG[lid]["id"],
            "number": LEVEL_CATALOG[lid]["number"],
            "title": LEVEL_CATALOG[lid]["title"],
            "min_echoes": LEVEL_CATALOG[lid]["min_echoes"],
        }
        for lid in LEVEL_ORDER
    ]


@mcp.tool()
def get_level_rules(level_id: str) -> dict:
    """Inspect objective, mechanics, gates, and melody rules for a level."""
    level = LEVEL_CATALOG.get(level_id)
    if not level:
        return {"error": f"Unknown level_id: {level_id}"}
    return {
        "id": level["id"],
        "title": level["title"],
        "objective": level["objective"],
        "mechanics": level["mechanics"],
        "gates": level["gates"],
        "melody": level["melody"],
        "map": level["map"],
    }


@mcp.tool()
def get_reference_solution(level_id: str) -> dict:
    """Return non-destructive reference completion metadata for a level."""
    level = LEVEL_CATALOG.get(level_id)
    if not level:
        return {"error": f"Unknown level_id: {level_id}"}
    return {
        "id": level["id"],
        "min_echoes": level["min_echoes"],
        "reference_turns": level["reference_turns"],
        "beginner_hint": level["hints"]["beginner"],
    }


@mcp.tool()
def get_campaign_metadata() -> dict:
    """Return overall campaign summary metadata."""
    return {
        "game": "Echoes of Christmas",
        "level_count": len(LEVEL_ORDER),
        "level_order": LEVEL_ORDER,
        "has_echo_choir": "echo-choir" in LEVEL_CATALOG,
    }


@mcp.tool()
def validate_level_layout(level_id: str) -> dict:
    """Run safe structural validation checks on a level's ASCII map."""
    level = LEVEL_CATALOG.get(level_id)
    if not level:
        return {"valid": False, "error": f"Unknown level_id: {level_id}"}
    rows = level["map"]
    widths = {len(r) for r in rows}
    flat = "".join(rows)
    errors = []
    if len(widths) != 1:
        errors.append("Inconsistent row widths.")
    if flat.count("S") != 1:
        errors.append(f"Expected 1 start 'S', found {flat.count('S')}.")
    if flat.count("T") != 1:
        errors.append(f"Expected 1 goal 'T', found {flat.count('T')}.")
    for note in level["melody"]:
        if note.lower() not in flat:
            errors.append(f"Missing melody bell '{note.lower()}' on map.")
    return {
        "valid": len(errors) == 0,
        "level_id": level_id,
        "rows": len(rows),
        "cols": len(rows[0]) if rows else 0,
        "errors": errors,
    }


if __name__ == "__main__":
    mcp.run()
