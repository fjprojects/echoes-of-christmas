"""
Authoritative read-only level catalog mirroring `src/game/levels.js`.
The AI companion and backend validators rely strictly on these facts so Santa
never invents game rules or accepts impossible completion claims.
"""

LEVEL_CATALOG = {
    "first-echo": {
        "id": "first-echo",
        "number": 1,
        "title": "The First Echo",
        "objective": "Reach the Christmas tree beyond the gate.",
        "mechanics": ["pressure-plate", "gate", "echo", "rewind"],
        "min_echoes": 1,
        "min_theoretical_turns": 4,
        "reference_turns": 16,
        "melody": [],
        "gates": {"1": {"plates": ["A"], "switches": [], "melody": False}},
        "map": [
            "#############",
            "#S.A........#",
            "#...........#",
            "#...........#",
            "######1######",
            "#...........#",
            "#...........#",
            "#..........T#",
            "#############",
        ],
        "hints": {
            "normal": "The gate opens only while someone stands on plate A. Try rewinding on plate A so your echo stays behind.",
            "extra": "Walk onto plate A and press R to rewind. Your echo will replay your walk and hold the gate open for you.",
            "beginner": "Step right onto plate A, then press R. Wait for your glowing echo to stand on A, then walk down through gate 1 to the tree.",
        },
        "intro": "Mistlewick is quiet tonight. Gate 1 only opens while someone stands on plate A. Walk onto A, press R, and let your echo help you!",
        "victory": "Wonderful! You brought your first echo to life. Ready for Two Hands next?",
    },
    "two-hands": {
        "id": "two-hands",
        "number": 2,
        "title": "Two Hands",
        "objective": "Reach the tree beyond the two-plate gate.",
        "mechanics": ["pressure-plate", "two-plate-gate", "echo", "rewind"],
        "min_echoes": 2,
        "min_theoretical_turns": 6,
        "reference_turns": 16,
        "melody": [],
        "gates": {
            "1": {"plates": ["A"], "switches": [], "melody": False},
            "2": {"plates": ["A", "B"], "switches": [], "melody": False},
        },
        "map": [
            "#############",
            "#S.A........#",
            "#...........#",
            "######1######",
            "#...........#",
            "#....B......#",
            "######2######",
            "#........T..#",
            "#############",
        ],
        "hints": {
            "normal": "Gate 2 is a two-plate gate. You need someone on plate A and someone on plate B at the same time.",
            "extra": "Leave your first echo on plate A. Then rewind, pass gate 1, stand on plate B, and rewind again.",
            "beginner": "First walk to plate A and press R. Next wait until gate 1 opens, walk down to plate B, and press R again. On your third try, walk straight through both gates to the tree.",
        },
        "intro": "Oh, a clever lock! Plate A opens gate 1, and gate 2 needs BOTH plate A and plate B held at once.",
        "victory": "Well done! Two echoes working together like old elves. Next up is The Lantern in the Grove!",
    },
    "lantern-grove": {
        "id": "lantern-grove",
        "number": 3,
        "title": "The Lantern in the Grove",
        "objective": "Reach the Christmas tree in the grove.",
        "mechanics": ["pressure-plate", "lantern-switch", "gate", "echo", "rewind"],
        "min_echoes": 3,
        "min_theoretical_turns": 8,
        "reference_turns": 31,
        "melody": [],
        "gates": {
            "1": {"plates": ["A"], "switches": [], "melody": False},
            "2": {"plates": ["B"], "switches": [], "melody": False},
            "3": {"plates": ["C"], "switches": ["K"], "melody": False},
        },
        "map": [
            "###############",
            "#...#.........#",
            "#...1.B.......#",
            "#...#.........#",
            "#...#......2###",
            "#...#....#....#",
            "#.A.#....#.C..#",
            "#...#.T..3....#",
            "#.S.#....#..K.#",
            "#...#....#....#",
            "###############",
        ],
        "hints": {
            "normal": "Gate 3 needs the golden lantern K lit AND plate C held at the same time. The lantern stays lit for that try.",
            "extra": "Hold plate A with echo 1 and plate B with echo 2. Then light lantern K and leave echo 3 holding plate C.",
            "beginner": "Use your first echo on plate A to open gate 1. Use your second echo on plate B to open gate 2. Then touch lantern K so it stays lit, rewind from plate C, and head through gate 3 to the tree.",
        },
        "intro": "The grove is frosty! Light golden lantern K and hold plate C to open the last gate to the tree.",
        "victory": "Splendid teamwork! Three echoes lit up the grove. One last room awaits — The Echo Choir!",
    },
    "echo-choir": {
        "id": "echo-choir",
        "number": 4,
        "title": "The Echo Choir",
        "objective": "Play the bells in order: C, then G, then E. Then go through the gate.",
        "mechanics": ["musical-bells", "melody-order", "echo", "rewind", "melody-gate"],
        "min_echoes": 1,
        "min_theoretical_turns": 8,
        "reference_turns": 14,
        "melody": ["C", "G", "E"],
        "gates": {"1": {"plates": [], "switches": [], "melody": True}},
        "map": [
            "############",
            "#S.g.e.c.1T#",
            "############",
        ],
        "hints": {
            "normal": "Play C first, then G, then E. Your echo can ring C so you can ring G and E in order.",
            "extra": "Walk to the C bell and press R. Wait for your echo to ring C, then step on G and E yourself.",
            "beginner": "Walk right across G and E to reach the C bell, then press R to rewind. Wait while your echo walks to C and rings it. As soon as C rings, step on G and then E to open the gate!",
        },
        "intro": "The bells need to play C, then G, then E. Let your ghost play C, then you ring G and E!",
        "victory": "Ho ho ho! You and your echoes sang Christmas right back to Mistlewick!",
    },
}

LEVEL_ORDER = ["first-echo", "two-hands", "lantern-grove", "echo-choir"]


def get_level(level_id: str) -> dict:
    return LEVEL_CATALOG.get(level_id, LEVEL_CATALOG["first-echo"])
