/**
 * Handcrafted Santa introductions for the 25-level Mistlewick campaign.
 *
 * Each entry is written for its exact level in campaignManifest.js:
 * story connection, actual puzzle mechanic, objective, and first action.
 * `text` is both the displayed subtitle and the exact Kokoro recording text.
 */
export const SANTA_LEVEL_INTROS = Object.freeze({
  'first-echo': Object.freeze({
    audioFile: 'first-echo-intro.mp3',
    text:
      'Mistlewick is so quiet tonight. That gate will only stay open while someone stands on plate A. Walk onto the plate, press R to rewind, and your ghost will stay there for you! '
      + 'The Great Everlight went dark tonight, so we came to the village edge to find the first spark. '
      + 'Reach the Christmas tree beyond gate 1. A plate opens its gate only while someone stands on it, and an echo repeats your walk. '
      + 'Start by moving right twice onto plate A, then press R.',
  }),
  'frosty-detour': Object.freeze({
    audioFile: 'frosty-detour-intro.mp3',
    text:
      'Welcome to Frosty Detour, the snowy lane just past the village edge. The first spark is glowing, but snowdrifts have buried the path to the tree. '
      + 'Reach the tree beyond gate 1. A plate keeps its gate open only while someone stands on it, and your echo can follow a winding route around the snow. '
      + 'Start by walking right twice, down twice, right twice, up twice, and right four times onto plate A, then press R.',
  }),
  'patient-step': Object.freeze({
    audioFile: 'patient-step-intro.mp3',
    text:
      'The next house in Mistlewick needs a steady hand. The snow has slowed the old gate, and waiting one turn lets your echo catch up. '
      + 'Wait for your echo to hold plate A, then slip past gate 1 to reach the tree. Space waits in place for one turn while echoes keep moving. '
      + 'Start by walking right eight times onto plate A, then press R.',
  }),
  'cottage-loop': Object.freeze({
    audioFile: 'cottage-loop-intro.mp3',
    text:
      'A cozy cottage blocks the shortest path through Mistlewick. Its owner lit a candle for us, but the gate to the tree still needs a helper. '
      + 'Send one echo around the cottage to plate A while you take the upper road to the tree. Plates open gates only while someone stands on them, so plan two different walks. '
      + 'Start by walking left three times and up three times onto plate A, then press R.',
  }),
  'first-lantern': Object.freeze({
    audioFile: 'first-lantern-intro.mp3',
    text:
      'A brass lantern glows beside Mistlewick\'s first cottage, and its warm light can wake the next spark. The gate needs both the lantern and a held plate, so you will need an echo\'s help. '
      + 'Light lantern K while your echo holds plate A, then pass gate 1 to reach the tree. A lantern stays lit for the whole try. '
      + 'Start by walking up once, right once, up once, right twice, up once, and right twice onto plate A, then press R.',
  }),
  'two-hands': Object.freeze({
    audioFile: 'two-hands-intro.mp3',
    text:
      'Oh, what a clever lock! Plate A opens the first gate, but the last gate needs BOTH plate A and plate B held at once. One echo on A, one on B — teamwork! '
      + 'With the first lantern glowing behind us, we reached the village square to wake the next light. Reach the tree beyond gate 2. '
      + 'Press R on plate A to leave your first echo, then reach plate B and press R again. Start by walking right twice onto plate A and pressing R.',
  }),
  'twin-alcoves': Object.freeze({
    audioFile: 'twin-alcoves-intro.mp3',
    text:
      'Two twin alcoves guard a shortcut through the square. Plate A opens gate 1, but the south gate needs both plates held together. '
      + 'Hold both alcoves so the south gate opens to the tree. Plates stay held only while an echo or you remain on them. '
      + 'Start by walking right three times, up three times, and left onto plate A, then press R. Next, reach plate B on the right side.',
  }),
  'split-bridge': Object.freeze({
    audioFile: 'split-bridge-intro.mp3',
    text:
      'The village square splits into two wings at this bridge. We need both hands on deck before the east bridge will lower. '
      + 'Send one echo north to plate A and another south to plate B, holding both plates to open gate 2, then reach the tree. Both plates must be held at the same time. '
      + 'Start by walking up twice and right twice onto plate A, then press R.',
  }),
  'north-gate-relay': Object.freeze({
    audioFile: 'north-gate-relay-intro.mp3',
    text:
      'A cold wind blows down from the north ridge, and the next light waits beyond two gates. This is a relay: one echo holds plate A so another can reach the corner plate B. '
      + 'Hold A and B together to open the way to the tree, then walk south. '
      + 'Start by walking right twice onto plate A, then press R.',
  }),
  'courtyard-wait': Object.freeze({
    audioFile: 'courtyard-wait-intro.mp3',
    text:
      'We are deep in the village square now, where a tight courtyard controls the inner gate. Timing matters because both plates must be held at once. '
      + 'Open gate 2 with plate A and plate B, then reach the tree. Space waits one turn while echoes move, and press R to leave a second echo. '
      + 'Start by walking up twice and right four times onto plate A, then press R.',
  }),
  'lantern-grove': Object.freeze({
    audioFile: 'lantern-grove-intro.mp3',
    text:
      'Brr, the grove is frosty! You will see plates A, B, and C, plus a golden lantern K. Light that lantern and hold plate C so the last gate will open. '
      + 'The village lights are brighter behind us, so we followed the trail into the frozen grove. Reach the Christmas tree past gate 3. '
      + 'A lantern stays lit for the whole try once touched, and plates need echoes to stay held. Start by walking up twice onto plate A and pressing R.',
  }),
  'lantern-pass': Object.freeze({
    audioFile: 'lantern-pass-intro.mp3',
    text:
      'The pines open into Lantern Pass, where an old lantern waits behind gate 1. The grove\'s warmth has reached this path, but the tree gate still needs both held plates and a lit lantern. '
      + 'Light lantern K while echoes hold plates A and B to open gate 2, then reach the tree. '
      + 'Start by walking right three times onto plate A and pressing R to keep gate 1 open.',
  }),
  'three-pines': Object.freeze({
    audioFile: 'three-pines-intro.mp3',
    text:
      'Three tall pines watch over this quiet clearing in the grove. A single helper cannot reach all three plates in time, so we need a little choir of echoes. '
      + 'Place echoes on plates A, B, and C at the same time to open gate 1 and reach the tree. '
      + 'Start by walking down once, left four times, up twice, and left onto plate A, then press R.',
  }),
  'frost-relay': Object.freeze({
    audioFile: 'frost-relay-intro.mp3',
    text:
      'The frozen grove stretches on, and three chained gates block the trail to the tree. Each gate leans on the plate before it, so build your echo team from left to right. '
      + 'Hold A and B for gate 2, then B and C for gate 3, and reach the tree. '
      + 'Start by walking right twice onto plate A, then press R.',
  }),
  'ember-keeper': Object.freeze({
    audioFile: 'ember-keeper-intro.mp3',
    text:
      'An ember lantern burns behind gate 1, keeping watch over the grove\'s warmest secret. The final seal needs both plates held and the lantern lit. '
      + 'Hold plates A and B with echoes, touch lantern K, then pass gate 2 to reach the tree. The lantern stays lit for the whole try. '
      + 'Start by walking right twice onto plate A and pressing R.',
  }),
  'echo-choir': Object.freeze({
    audioFile: 'echo-choir-intro.mp3',
    text:
      'The bells need to play C, then G, then E! Let your ghost play C, then you ring G and E. '
      + 'We followed the warm grove into the Echo Choir doorway, where the old lock only opens for that song. Play the three bells in order, then walk through gate 1 to the tree. '
      + 'An echo repeats your walk and rings every bell you cross. Start by walking right six times onto bell C, then press R.',
  }),
  'reverse-hymn': Object.freeze({
    audioFile: 'reverse-hymn-intro.mp3',
    text:
      'The Echo Choir sings in every direction, and this hymn runs backwards. Hold plate A so the choir gate stays ready, then ring G, then E, then C. '
      + 'Play G, E, C in order and pass gate 1 to reach the tree. An echo can hold A while another rings the first bell. '
      + 'Start by walking up twice and right five times onto plate A, then press R.',
  }),
  'bell-courtyard': Object.freeze({
    audioFile: 'bell-courtyard-intro.mp3',
    text:
      'Four golden bells wait in the Bell Courtyard beyond the Echo Choir. The carol needs one more voice, and plate A must stay held the whole time. '
      + 'Keep plate A held and ring C, D, G, then E to open the shrine gate and reach the tree. '
      + 'Start by walking down once and left once onto plate A, then press R.',
  }),
  'silent-choir': Object.freeze({
    audioFile: 'silent-choir-intro.mp3',
    text:
      'Hush now. The Silent Choir waits just ahead, and its music only wakes when plate A stays warm. '
      + 'Hold plate A while the bells ring C, G, and E in order to unlock gate 1 and reach the tree. You can leave one echo on A, let another ring C, then finish G and E yourself. '
      + 'Start by walking up twice and right five times onto plate A, then press R.',
  }),
  'duet-in-f': Object.freeze({
    audioFile: 'duet-in-f-intro.mp3',
    text:
      'The Echo Choir has one last duet before the great arch. This harmony in F needs a held plate and four clear notes. '
      + 'Hold plate A and perform C, F, A, then E to open the arch and reach the tree. Let an echo ring C on cue while you play the rest. '
      + 'Start by walking right twice onto plate A, then press R.',
  }),
  'everlight-arch': Object.freeze({
    audioFile: 'everlight-arch-intro.mp3',
    text:
      'At last, the Great Everlight Arch stands before us, its lanterns dark and waiting. First open gate 1 with plate A and lantern K, then wake the choir for gate 2. '
      + 'Hold plate A and ring C, G, E to pass the arch and reach the tree. '
      + 'Start by walking right twice onto plate A, then press R.',
  }),
  'frost-symphony': Object.freeze({
    audioFile: 'frost-symphony-intro.mp3',
    text:
      'Beyond Mistlewick\'s great arch, frost covers every bell in a sparkling symphony. The finale gate needs a held plate and a winding four-note song. '
      + 'Hold plate A and play C, E, G, then D to open gate 1 and reach the tree. An echo can ring C for you while you weave through the other bells. '
      + 'Start by walking up once onto plate A, then press R.',
  }),
  'triple-chime': Object.freeze({
    audioFile: 'triple-chime-intro.mp3',
    text:
      'Three bells, three echoes, one bright bridge to the Great Everlight. Every skill from Mistlewick comes together now. '
      + 'Hold A and B, light lantern K, then chime C, G, and E to cross gate 2 and reach the tree. '
      + 'Start by walking up once and right twice onto plate A, then press R.',
  }),
  'midnight-procession': Object.freeze({
    audioFile: 'midnight-procession-intro.mp3',
    text:
      'It is nearly midnight, and the whole village is holding its breath. Four gates stand between us and the Great Everlight, and a procession of echoes can open them. '
      + 'Place echoes on A, B, and C, light lantern K, and ring C, G, then E to pass gate 4 and reach the tree. '
      + 'Start by walking right twice onto plate A, then press R.',
  }),
  'great-everlight': Object.freeze({
    audioFile: 'great-everlight-intro.mp3',
    text:
      'This is the moment we have worked toward all night: the Great Everlight itself. Every echo, every lantern, and every bell in Mistlewick must join together. '
      + 'Hold plates A and B, keep C held, light lantern K, and complete the melody C, G, E, D to light the Great Everlight and save Christmas. '
      + 'Start by walking up once and right twice onto plate A, then press R.',
  }),
});
