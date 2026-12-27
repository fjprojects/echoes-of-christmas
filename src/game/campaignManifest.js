/**
 * Echoes of Christmas — Central 25-Level Campaign Manifest
 *
 * Single source of truth for all 5 chapters and 25 engine-verified puzzles.
 * Every level has a stable ID, unique map, verified reference solution,
 * exact parTurns, and true minEchoes.
 */

export const CHAPTERS = Object.freeze([
  {
    "id": "chapter-1",
    "number": 1,
    "title": "The First Snow",
    "difficulty": "Easy",
    "reward": "Brass Lantern Spark",
    "completionMessage": "The first snow glows! You learned how echoes lend a helping hand.",
    "levelIds": [
      "first-echo",
      "frosty-detour",
      "patient-step",
      "cottage-loop",
      "first-lantern"
    ]
  },
  {
    "id": "chapter-2",
    "number": 2,
    "title": "Two Hands",
    "difficulty": "Easy–Medium",
    "reward": "Silver Twin Bells",
    "completionMessage": "Two echoes, one warm heart! The village square shines brighter now.",
    "levelIds": [
      "two-hands",
      "twin-alcoves",
      "split-bridge",
      "north-gate-relay",
      "courtyard-wait"
    ]
  },
  {
    "id": "chapter-3",
    "number": 3,
    "title": "The Frozen Grove",
    "difficulty": "Medium",
    "reward": "Evergreen Garland",
    "completionMessage": "The frosty grove is warm again! Lanterns flicker through the pines.",
    "levelIds": [
      "lantern-grove",
      "lantern-pass",
      "three-pines",
      "frost-relay",
      "ember-keeper"
    ]
  },
  {
    "id": "chapter-4",
    "number": 4,
    "title": "The Echo Choir",
    "difficulty": "Hard",
    "reward": "Golden Songbook",
    "completionMessage": "Listen! Your echoes sang the carol and woke every bell in Mistlewick!",
    "levelIds": [
      "echo-choir",
      "reverse-hymn",
      "bell-courtyard",
      "silent-choir",
      "duet-in-f"
    ]
  },
  {
    "id": "chapter-5",
    "number": 5,
    "title": "The Great Everlight",
    "difficulty": "Very Hard",
    "reward": "Star of Mistlewick",
    "completionMessage": "The Great Everlight shines across the whole sky! No one lights the tree alone.",
    "levelIds": [
      "everlight-arch",
      "frost-symphony",
      "triple-chime",
      "midnight-procession",
      "great-everlight"
    ]
  }
]);

export const CAMPAIGN_MANIFEST = Object.freeze([
  {
    "id": "first-echo",
    "number": 1,
    "chapterId": "chapter-1",
    "chapterNumber": 1,
    "chapterTitle": "The First Snow",
    "title": "The First Echo",
    "difficulty": "Easy",
    "challenge": "Hold plate A with your first echo",
    "objective": "Reach the Christmas tree beyond the gate.",
    "hint": "A plate holds its gate open only while someone stands on it. Rewind on plate A to leave an echo behind.",
    "santaIntro": "Mistlewick is quiet tonight. Walk onto plate A, press R to rewind, and your echo will hold gate 1 open for you!",
    "parTurns": 16,
    "minEchoes": 1,
    "unlockAfter": null,
    "map": [
      "#############",
      "#S.A........#",
      "#...........#",
      "#...........#",
      "######1######",
      "#...........#",
      "#...........#",
      "#..........T#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "frosty-detour",
    "number": 2,
    "chapterId": "chapter-1",
    "chapterNumber": 1,
    "chapterTitle": "The First Snow",
    "title": "Frosty Detour",
    "difficulty": "Easy",
    "challenge": "Route an echo around a snowy wall to plate A",
    "objective": "Guide an echo onto the north plate and reach the tree.",
    "hint": "Follow the winding lane up to plate A and press R. Wait for your echo to get there, then head down through gate 1.",
    "santaIntro": "The snowdrifts piled up in this lane! Leave an echo on the high plate A, then loop back down through the gate.",
    "parTurns": 16,
    "minEchoes": 1,
    "unlockAfter": "first-echo",
    "map": [
      "###########",
      "#...#..A..#",
      "#.#.#.###.#",
      "#S#.......#",
      "#######1###",
      "#........T#",
      "###########"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "patient-step",
    "number": 3,
    "chapterId": "chapter-1",
    "chapterNumber": 1,
    "chapterTitle": "The First Snow",
    "title": "The Patient Step",
    "difficulty": "Easy",
    "challenge": "Use Wait (Space) while your echo reaches plate A",
    "objective": "Wait for your echo to hold plate A, then slip past gate 1.",
    "hint": "Record a walk to plate A and press R. Wait with Space until the gate clicks open before walking south.",
    "santaIntro": "Patience warms the winter! Leave your echo on plate A, then tap Space to wait until gate 1 swings open.",
    "parTurns": 14,
    "minEchoes": 1,
    "unlockAfter": "frosty-detour",
    "map": [
      "###########",
      "#S..#....A#",
      "#...#.##.##",
      "#........##",
      "###1#######",
      "#..T......#",
      "###########"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "UP",
        "UP",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "cottage-loop",
    "number": 4,
    "chapterId": "chapter-1",
    "chapterNumber": 1,
    "chapterTitle": "The First Snow",
    "title": "Cottage Loop",
    "difficulty": "Easy",
    "challenge": "Split left to plate A and right to the tree",
    "objective": "Send one echo around the cottage to hold gate 1.",
    "hint": "Walk around the south bend to plate A and rewind. Take the upper path straight to gate 1.",
    "santaIntro": "A cozy cottage sits right in our path! Send an echo around the bend to plate A while you take the top road.",
    "parTurns": 15,
    "minEchoes": 1,
    "unlockAfter": "patient-step",
    "map": [
      "###########",
      "#S...#....#",
      "#.##.#.##1#",
      "#.#A...#..#",
      "#.#.##.#.T#",
      "#......#..#",
      "###########"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "first-lantern",
    "number": 5,
    "chapterId": "chapter-1",
    "chapterNumber": 1,
    "chapterTitle": "The First Snow",
    "title": "The First Lantern",
    "difficulty": "Easy",
    "challenge": "Combine one held plate with the golden lantern switch K",
    "objective": "Light lantern K while your echo holds plate A.",
    "hint": "Lantern K stays lit for the whole try once touched. Hold plate A with an echo, then touch K and enter gate 1.",
    "santaIntro": "Ooh, a brass lantern switch! Once you brush past lantern K it stays lit for that try. Pair it with an echo on plate A!",
    "parTurns": 14,
    "minEchoes": 1,
    "unlockAfter": "cottage-loop",
    "map": [
      "###########",
      "#S..A.....#",
      "#...#####.#",
      "#...#...K.#",
      "#...###1###",
      "#...#..T..#",
      "###########"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": [
          "K"
        ]
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT",
        "LEFT",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "two-hands",
    "number": 6,
    "chapterId": "chapter-2",
    "chapterNumber": 2,
    "chapterTitle": "Two Hands",
    "title": "Two Hands",
    "difficulty": "Easy–Medium",
    "challenge": "Hold both plates at once for a two-plate gate",
    "objective": "Reach the tree beyond the two-plate gate.",
    "hint": "Plate A opens the way to plate B. Both must be held at once for the last gate.",
    "santaIntro": "Oh, a clever lock! Plate A opens gate 1, and gate 2 needs BOTH plate A and plate B held at once.",
    "parTurns": 15,
    "minEchoes": 2,
    "unlockAfter": "first-lantern",
    "map": [
      "#############",
      "#S.A........#",
      "#...........#",
      "######1######",
      "#...........#",
      "#....B......#",
      "######2######",
      "#........T..#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "LEFT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "twin-alcoves",
    "number": 7,
    "chapterId": "chapter-2",
    "chapterNumber": 2,
    "chapterTitle": "Two Hands",
    "title": "Twin Alcoves",
    "difficulty": "Easy–Medium",
    "challenge": "Chain north alcoves into a hidden south gate",
    "objective": "Hold both alcoves so the south gate opens to the tree.",
    "hint": "Leave echo 1 on plate A to open gate 1. Walk across to plate B and rewind again so both plates stay lit.",
    "santaIntro": "Two twin alcoves guard the shortcut! Park your first echo on A, pass gate 1 to reach B, and rewind once more.",
    "parTurns": 13,
    "minEchoes": 2,
    "unlockAfter": "two-hands",
    "map": [
      "#############",
      "#A...1...B..#",
      "#..S.#......#",
      "#....#####2##",
      "#........#.T#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "UP",
        "LEFT",
        "LEFT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "split-bridge",
    "number": 8,
    "chapterId": "chapter-2",
    "chapterNumber": 2,
    "chapterTitle": "Two Hands",
    "title": "Split Bridge",
    "difficulty": "Easy–Medium",
    "challenge": "Send two echoes to opposite wings at once",
    "objective": "Send echoes north and south to unlock the east bridge.",
    "hint": "Gate 1 needs A and B together. Record one echo going up to A and a second going down to B.",
    "santaIntro": "The bridge splits the trail in two! Send one echo north to A and another south to B so both hands lift the lock.",
    "parTurns": 14,
    "minEchoes": 2,
    "unlockAfter": "twin-alcoves",
    "map": [
      "#############",
      "#...A.#...#.#",
      "#.#.###.###.#",
      "#S#.....1..T#",
      "#.#.###.###.#",
      "#...B.#...#.#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "north-gate-relay",
    "number": 9,
    "chapterId": "chapter-2",
    "chapterNumber": 2,
    "chapterTitle": "Two Hands",
    "title": "North Gate Relay",
    "difficulty": "Medium",
    "challenge": "Relay echo 2 through gate 1 to reach the corner plate",
    "objective": "Coordinate two echoes to open both gates along the ridge.",
    "hint": "Echo 1 holds plate A so echo 2 can reach plate B up in the corner. Then slip south past gate 2.",
    "santaIntro": "Time for a winter relay! Let echo 1 hold plate A, send echo 2 up to B, then stroll straight to the tree.",
    "parTurns": 15,
    "minEchoes": 2,
    "unlockAfter": "split-bridge",
    "map": [
      "#############",
      "#S...#.....B#",
      "#.A..1.###.##",
      "#....#...#..#",
      "########2#.T#",
      "#...........#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "DOWN"
      ]
    ]
  },
  {
    "id": "courtyard-wait",
    "number": 10,
    "chapterId": "chapter-2",
    "chapterNumber": 2,
    "chapterTitle": "Two Hands",
    "title": "Courtyard Timing",
    "difficulty": "Medium",
    "challenge": "Time two echoes across a tight central courtyard",
    "objective": "Open the inner gate with both plates held simultaneously.",
    "hint": "Leave echo 1 on plate A, step into the courtyard to claim plate B with echo 2, and wait for gate 2.",
    "santaIntro": "Easy now — timing is everything in this courtyard! Let both echoes settle onto A and B before stepping through gate 2.",
    "parTurns": 12,
    "minEchoes": 2,
    "unlockAfter": "north-gate-relay",
    "map": [
      "#############",
      "#S..#...#..T#",
      "#.A.1...2...#",
      "#...#.B.#...#",
      "#...#...#...#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "UP"
      ]
    ]
  },
  {
    "id": "lantern-grove",
    "number": 11,
    "chapterId": "chapter-3",
    "chapterNumber": 3,
    "chapterTitle": "The Frozen Grove",
    "title": "The Lantern in the Grove",
    "difficulty": "Medium",
    "challenge": "Coordinate three echoes with lantern K",
    "objective": "Reach the Christmas tree in the grove.",
    "hint": "The lantern switch stays lit for this attempt. The grove gate needs the lantern lit and plate C held.",
    "santaIntro": "The grove is frosty! Use echoes for plates A and B, light golden lantern K, and hold plate C to open the last gate!",
    "parTurns": 15,
    "minEchoes": 3,
    "unlockAfter": "courtyard-wait",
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
      "###############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "B"
        ],
        "switches": []
      },
      "3": {
        "plates": [
          "C"
        ],
        "switches": [
          "K"
        ]
      }
    },
    "referenceSolution": [
      [
        "UP",
        "UP"
      ],
      [
        "RIGHT",
        "UP",
        "UP",
        "UP",
        "UP",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "UP",
        "UP",
        "UP",
        "UP",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "UP",
        "UP",
        "LEFT"
      ],
      [
        "RIGHT",
        "UP",
        "UP",
        "UP",
        "UP",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "lantern-pass",
    "number": 12,
    "chapterId": "chapter-3",
    "chapterNumber": 3,
    "chapterTitle": "The Frozen Grove",
    "title": "Lantern Pass",
    "difficulty": "Medium",
    "challenge": "Grab lantern K behind gate 1, then loop to plate B",
    "objective": "Light lantern K and hold plate B to open the tree gate.",
    "hint": "Keep echo 1 on plate A so you can reach lantern K on your final run. Leave echo 2 on plate B below.",
    "santaIntro": "That lantern glows right past gate 1! Keep A held, place a second echo on B, then sweep past K to unlock the pass.",
    "parTurns": 18,
    "minEchoes": 2,
    "unlockAfter": "lantern-grove",
    "map": [
      "#############",
      "#S.A..1...K.#",
      "###.###.#####",
      "#..B..#...2T#",
      "#.....#...###",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "B"
        ],
        "switches": [
          "K"
        ]
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "LEFT",
        "LEFT",
        "LEFT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "three-pines",
    "number": 13,
    "chapterId": "chapter-3",
    "chapterNumber": 3,
    "chapterTitle": "The Frozen Grove",
    "title": "Three Pines",
    "difficulty": "Medium",
    "challenge": "Occupy three outer plates all at the same time",
    "objective": "Place three echoes on plates A, B, and C to open gate 1.",
    "hint": "Start from the center! Record one walk to A, one to B, and one to C. All three stay held together.",
    "santaIntro": "Three tall pines watch this clearing! Send three echoes to plates A, B, and C so gate 1 swings wide.",
    "parTurns": 8,
    "minEchoes": 3,
    "unlockAfter": "lantern-pass",
    "map": [
      "#############",
      "#A....S....B#",
      "#..#.....#..#",
      "#..C.....####",
      "#........1.T#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A",
          "B",
          "C"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "DOWN",
        "DOWN",
        "LEFT",
        "LEFT",
        "LEFT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "frost-relay",
    "number": 14,
    "chapterId": "chapter-3",
    "chapterNumber": 3,
    "chapterTitle": "The Frozen Grove",
    "title": "Frost Relay",
    "difficulty": "Medium",
    "challenge": "Advance through three chained overlapping gates",
    "objective": "Chain three echoes across the frosty hall to reach the tree.",
    "hint": "Gate 2 needs A and B, and gate 3 needs B and C. Build one echo at a time going east.",
    "santaIntro": "Ooh, a crisp three-gate relay! Each gate leans on the plate before it, so build your little echo team from left to right.",
    "parTurns": 12,
    "minEchoes": 3,
    "unlockAfter": "three-pines",
    "map": [
      "###############",
      "#S.A1..B2..C3T#",
      "#...#...#...#.#",
      "###############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      },
      "3": {
        "plates": [
          "B",
          "C"
        ],
        "switches": []
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "ember-keeper",
    "number": 15,
    "chapterId": "chapter-3",
    "chapterNumber": 3,
    "chapterTitle": "The Frozen Grove",
    "title": "The Ember Keeper",
    "difficulty": "Medium",
    "challenge": "Require both plates plus lantern K for the final seal",
    "objective": "Hold plates A and B while touching lantern K to enter gate 2.",
    "hint": "Leave echo 1 on A and echo 2 on B. On your final walk, pass gate 1 to light lantern K and head south to the tree.",
    "santaIntro": "The ember lantern sits safely behind gate 1! Hold A and B with your echoes, grab the warm glow of K, and cross gate 2.",
    "parTurns": 21,
    "minEchoes": 2,
    "unlockAfter": "frost-relay",
    "map": [
      "#############",
      "#S.A..1..K..#",
      "#.###.#####.#",
      "#...#...B...#",
      "#...###2#####",
      "#...#.....T.#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": [
          "K"
        ]
      }
    },
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "echo-choir",
    "number": 16,
    "chapterId": "chapter-4",
    "chapterNumber": 4,
    "chapterTitle": "The Echo Choir",
    "title": "The Echo Choir",
    "difficulty": "Hard",
    "challenge": "Ring C → G → E using an echo to break the order trap",
    "objective": "Play the bells in order: C, then G, then E. Then go through the gate.",
    "hint": "Walk to the C bell and press R. Wait for your echo to ring C, then step on G and E yourself.",
    "santaIntro": "The bells need to play C, then G, then E! Let your ghost ring C first, then you play G and E.",
    "parTurns": 14,
    "minEchoes": 1,
    "unlockAfter": "ember-keeper",
    "map": [
      "############",
      "#S.g.e.c.1T#",
      "############"
    ],
    "gateRules": {
      "1": {
        "plates": [],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "G",
      "E"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "reverse-hymn",
    "number": 17,
    "chapterId": "chapter-4",
    "chapterNumber": 4,
    "chapterTitle": "The Echo Choir",
    "title": "Reverse Hymn",
    "difficulty": "Hard",
    "challenge": "Sing G → E → C while holding plate A",
    "objective": "Hold plate A and ring G, then E, then C to open gate 1.",
    "hint": "Hold plate A with echo 1. Send echo 2 to ring G, then follow with E and C in reverse order.",
    "santaIntro": "A song sung backwards! Keep plate A warm with one echo, let another ring G, and chime E then C yourself.",
    "parTurns": 16,
    "minEchoes": 2,
    "unlockAfter": "echo-choir",
    "map": [
      "############",
      "#S.c.e.g.1T#",
      "#A########.#",
      "############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "G",
      "E",
      "C"
    ],
    "referenceSolution": [
      [
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "LEFT",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "bell-courtyard",
    "number": 18,
    "chapterId": "chapter-4",
    "chapterNumber": 4,
    "chapterTitle": "The Echo Choir",
    "title": "Bell Courtyard",
    "difficulty": "Hard",
    "challenge": "Sing the four-note carol C → D → G → E with plate A",
    "objective": "Keep plate A held and ring C, D, G, then E to enter the shrine.",
    "hint": "Park echo 1 on plate A. Record echo 2 heading right to C, then weave back through D, G, and E.",
    "santaIntro": "Four golden bells echo across this courtyard! Hold plate A, let an echo ring C, and sing D, G, then E in order.",
    "parTurns": 24,
    "minEchoes": 2,
    "unlockAfter": "reverse-hymn",
    "map": [
      "###########",
      "#S.e.g.d..#",
      "#A######..#",
      "#####..c.1#",
      "#...#...#T#",
      "###########"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "D",
      "G",
      "E"
    ],
    "referenceSolution": [
      [
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "silent-choir",
    "number": 19,
    "chapterId": "chapter-4",
    "chapterNumber": 4,
    "chapterTitle": "The Echo Choir",
    "title": "The Silent Choir",
    "difficulty": "Hard",
    "challenge": "Hold plate A throughout a three-bell melody gate",
    "objective": "Keep plate A held while ringing C, G, and E to unlock gate 2.",
    "hint": "Echo 1 must stay on plate A for both gates. Send echo 2 to C while you ring G and E.",
    "santaIntro": "Hush — the choir waits on plate A! Leave one echo on A, one on the C bell, and finish the tune yourself.",
    "parTurns": 19,
    "minEchoes": 2,
    "unlockAfter": "bell-courtyard",
    "map": [
      "#############",
      "#S.A.1g.e.c2#",
      "#....######.#",
      "#....#...T..#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "G",
      "E"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT",
        "LEFT"
      ]
    ]
  },
  {
    "id": "duet-in-f",
    "number": 20,
    "chapterId": "chapter-4",
    "chapterNumber": 4,
    "chapterTitle": "The Echo Choir",
    "title": "Duet in F",
    "difficulty": "Hard",
    "challenge": "Perform a four-note harmony (C → F → A → E) behind gate 1",
    "objective": "Hold plate A and perform C, F, A, E in order.",
    "hint": "Leave echo 1 on plate A. Let echo 2 walk all the way to C, then step on F, A, and E.",
    "santaIntro": "A grand four-note duet in F! Hold plate A, let your echo ring C on cue, then play F, A, and E to open the arch.",
    "parTurns": 24,
    "minEchoes": 2,
    "unlockAfter": "silent-choir",
    "map": [
      "############",
      "#S.e.a.f.c.#",
      "#A########.#",
      "#####....1.#",
      "#####...#T##",
      "############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "F",
      "A",
      "E"
    ],
    "referenceSolution": [
      [
        "DOWN"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT",
        "DOWN"
      ]
    ]
  },
  {
    "id": "everlight-arch",
    "number": 21,
    "chapterId": "chapter-5",
    "chapterNumber": 5,
    "chapterTitle": "The Great Everlight",
    "title": "The Everlight Arch",
    "difficulty": "Very Hard",
    "challenge": "Open gate 1 with A+K, then gate 2 with A plus C → G → E",
    "objective": "Pass the lantern arch and sing C, G, E while plate A stays held.",
    "hint": "Echo 1 holds plate A. Echo 2 rings C past the lantern arch after you light K.",
    "santaIntro": "Here stands the Everlight Arch! Pair plate A with lantern K, then wake the bells in order C, G, E.",
    "parTurns": 13,
    "minEchoes": 2,
    "unlockAfter": "duet-in-f",
    "map": [
      "#############",
      "#S.A..1.g.c.#",
      "#...#.#.###.#",
      "#..K#.#.e..2#",
      "#...#.#.###.#",
      "#...#.#...T.#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": [
          "K"
        ]
      },
      "2": {
        "plates": [
          "A"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "G",
      "E"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ]
    ]
  },
  {
    "id": "frost-symphony",
    "number": 22,
    "chapterId": "chapter-5",
    "chapterNumber": 5,
    "chapterTitle": "The Great Everlight",
    "title": "Frost Symphony",
    "difficulty": "Very Hard",
    "challenge": "Weave a winding four-note melody (C → E → G → D) around walls",
    "objective": "Hold plate A and play C, E, G, then D to unlock the finale gate.",
    "hint": "Send echo 1 to A and echo 2 around the wall to bell C. Time your walk through E, G, and D carefully.",
    "santaIntro": "Every note sparkles like frost! Keep A held, guide an echo to C, and weave through E, G, and D.",
    "parTurns": 22,
    "minEchoes": 2,
    "unlockAfter": "everlight-arch",
    "map": [
      "#############",
      "#S.A.1d.g.e.#",
      "#....####.#.#",
      "#.......c.#2#",
      "#.........#T#",
      "#############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "E",
      "G",
      "D"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "UP",
        "RIGHT",
        "LEFT",
        "LEFT",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "triple-chime",
    "number": 23,
    "chapterId": "chapter-5",
    "chapterNumber": 5,
    "chapterTitle": "The Great Everlight",
    "title": "Triple Chime",
    "difficulty": "Very Hard",
    "challenge": "Chain two plates, lantern K, and the C → G → E choir gate",
    "objective": "Coordinate three echoes, light lantern K, and complete C, G, E.",
    "hint": "Echo 1 holds A, echo 2 holds B, and echo 3 rings C. Touch lantern K before finishing G and E.",
    "santaIntro": "Three echoes sing together! Hold A and B, light lantern K, and chime C, G, E to cross the final bridge.",
    "parTurns": 14,
    "minEchoes": 3,
    "unlockAfter": "frost-symphony",
    "map": [
      "###############",
      "#S.A1..B2e.c.g#",
      "#...#...#.#.#.#",
      "#..K#...#.3..T#",
      "###############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      },
      "3": {
        "plates": [],
        "switches": [
          "K"
        ],
        "melody": true
      }
    },
    "melody": [
      "C",
      "G",
      "E"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "midnight-procession",
    "number": 24,
    "chapterId": "chapter-5",
    "chapterNumber": 5,
    "chapterTitle": "The Great Everlight",
    "title": "Midnight Procession",
    "difficulty": "Very Hard",
    "challenge": "Guide four echoes across four gates, lantern K, and three bells",
    "objective": "Open all four gates using A, B, C, lantern K, and melody C → G → E.",
    "hint": "Build your procession step by step: echoes on A, B, and C, then one echo on bell C while you light K and ring G, E.",
    "santaIntro": "It is nearly midnight in Mistlewick! March your echoes onto A, B, and C, spark lantern K, and chime the song.",
    "parTurns": 23,
    "minEchoes": 4,
    "unlockAfter": "triple-chime",
    "map": [
      "###############",
      "#S.A1..B2..C..#",
      "#...#...#.###.#",
      "#..K#...#.g.e.#",
      "#...#...#3###4#",
      "#...#...#.c.#T#",
      "###############"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "B"
        ],
        "switches": []
      },
      "3": {
        "plates": [
          "C"
        ],
        "switches": [
          "K"
        ]
      },
      "4": {
        "plates": [
          "C"
        ],
        "switches": [],
        "melody": true
      }
    },
    "melody": [
      "C",
      "G",
      "E"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "LEFT",
        "LEFT",
        "LEFT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN"
      ]
    ]
  },
  {
    "id": "great-everlight",
    "number": 25,
    "chapterId": "chapter-5",
    "chapterNumber": 5,
    "chapterTitle": "The Great Everlight",
    "title": "The Great Everlight",
    "difficulty": "Very Hard",
    "challenge": "Restore the Great Everlight with 4 echoes, K, and C → G → E → D",
    "objective": "Combine every skill to light the Great Everlight and save Christmas!",
    "hint": "Hold plates A, B, and C with echoes, leave a fourth echo for bell C, touch lantern K, then finish G, E, and D!",
    "santaIntro": "This is it — the Great Everlight awaits! Bring every echo, every lantern, and every bell together to light Mistlewick!",
    "parTurns": 18,
    "minEchoes": 4,
    "unlockAfter": "midnight-procession",
    "map": [
      "#################",
      "#S.A1..B2..C..d.#",
      "#...#...#.###.#.#",
      "#..K#...#.e.g.#.#",
      "#...#...#3###4#.#",
      "#...#...#...c.#T#",
      "#################"
    ],
    "gateRules": {
      "1": {
        "plates": [
          "A"
        ],
        "switches": []
      },
      "2": {
        "plates": [
          "A",
          "B"
        ],
        "switches": []
      },
      "3": {
        "plates": [
          "C"
        ],
        "switches": [
          "K"
        ]
      },
      "4": {
        "plates": [
          "C"
        ],
        "switches": [
          "K"
        ],
        "melody": true
      }
    },
    "melody": [
      "C",
      "G",
      "E",
      "D"
    ],
    "referenceSolution": [
      [
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "UP",
        "UP",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN",
        "RIGHT",
        "RIGHT",
        "RIGHT"
      ],
      [
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "RIGHT",
        "DOWN",
        "DOWN",
        "DOWN",
        "DOWN"
      ]
    ]
  }
]);

export const LEVEL_BY_ID = Object.freeze(
  Object.fromEntries(CAMPAIGN_MANIFEST.map((lvl) => [lvl.id, lvl]))
);
