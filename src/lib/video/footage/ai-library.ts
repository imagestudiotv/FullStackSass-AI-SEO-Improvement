import type { HookLibraryClip } from "./hook-library";

/**
 * RepGet's own AI-made hook clips (client, 2026-11-19: "the 10 generated
 * videos on each new ticket", landing in the Viral videos). Each clip is made
 * once with Google's Gemini Omni Flash (scripts/ai-clips.mjs), checked by a
 * person frame by frame, then stored in the video bucket's shared folder
 * (scripts/ai-clips-upload.mjs) - never generated while a customer's video is
 * made, so a video costs nothing more for it.
 *
 * About 70% of videos with a visual hook open on one of these, the rest on
 * the Pixabay library's (hook-library.ts; client: "AI:pixabay = 65%:35%",
 * then 70:30 on 2026-11-21),
 * each with the other as the fallback, then a Pixabay search
 * (footage/hooks.ts opensOnAiClip, make.ts). The
 * customer's text, brand and voice go over the clip as with any hook clip;
 * its own sound is muted. Google's SynthID mark is invisible.
 */
export type AiHookClip = HookLibraryClip & {
  /** Length in ms (all 9:16, 720x1280). */
  durationMs: number;
  /** What the clip was made from, kept to make similar ones. */
  prompt: string;
  /** What making it cost, in USD (the Gemini API's price per second). */
  costUsd: number;
  /** The day it was made (YYYY-MM-DD). */
  madeOn: string;
};

/**
 * RepGet's own AI-made POV clips (client, 2026-11-21: "similar videos, of
 * course without text, the text will be added individually to each client"):
 * a funny reaction character - mostly animals, original cartoon ones too -
 * in the meme cut-out style, 10 s, the top fifth left calm for the caption.
 * A POV clip video (ShotPlan.povClip) shows one full screen with the
 * customer's own POV line on top; half of the viral reels and Stories are
 * POV clip videos (client: "POV clip: 5, others: 5"). Original characters
 * only: never a copyrighted character or a real person.
 */
export type AiPovClip = {
  id: string;
  /** What it shows, for the idea writer to pick one that fits the POV line (English, one sentence). */
  shows: string;
  /** The situations it fits, for matching and the admin page. */
  tags: string[];
  /** Length in ms (all 9:16, 720x1280). */
  durationMs: number;
  prompt: string;
  costUsd: number;
  madeOn: string;
};

export const AI_PROVIDER = "ai";
export const AI_MODEL = "gemini-omni-1.2-flash";
export const AI_LICENCE = "AI-generated for RepGet with Google Gemini Omni Flash (Gemini API terms); RepGet's own footage";
export const AI_CLIP_SIZE = { width: 720, height: 1280 } as const;

/** Where a clip sits in the video bucket: the shared folder, which no website's cleanup touches. */
export function aiClipPath(id: string): string {
  return `shared/ai-clips/${id}.mp4`;
}

/**
 * The checked clips, newest batch last. Ids are "<day>-<subject>"; a removed
 * clip is deleted here (videos already made keep their copy of the URL).
 */
export const AI_HOOK_LIBRARY: readonly AiHookClip[] = [
  // Batch 1, 2026-11-19 (client: "for first 10 I rely on your visual creativity and strong hook possibilities").
  // steel ball rides a wooden marble run and drops into a glass of water
  {
    id: "2026-11-19-marble-run",
    type: "anticipation",
    tags: ["marble", "ball", "track", "run", "glass", "water", "splash", "precision"],
    climaxMs: 5750,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "A shiny steel ball rolls down a long twisting wooden marble track on a sunny kitchen table, speeding up through two loops. At about 5 seconds it flies off the last ramp and drops perfectly into a small glass of water, a slow-motion splash rising out of the glass, then the water settles. Photorealistic, vertical 9:16 framing with the action centred, one smooth continuous shot with the camera following the ball, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // paper ball bounces off an office wall into a bin
  {
    id: "2026-11-19-paper-ball-shot",
    type: "anticipation",
    tags: ["paper", "throw", "bin", "office", "trick shot", "aim", "work"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "In a long bright modern office, a crumpled paper ball is thrown from far away. It arcs slowly through the air in slow motion across the room, past desks and plants, bounces once off a white wall at about 4 seconds and at about 5 seconds drops cleanly into a small metal bin, which rocks slightly. Photorealistic, vertical 9:16 framing, one smooth continuous tracking shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // needle pops a water balloon, the water keeps its shape
  {
    id: "2026-11-19-water-balloon-pop",
    type: "anticipation",
    tags: ["balloon", "water", "pop", "needle", "slow motion", "macro", "burst"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "Macro slow motion on a white table: a thin needle moves very slowly towards a bright red water balloon. At about 5 seconds the needle touches it and the balloon pops, the red rubber peeling away while the water keeps the balloon's round shape for a moment in mid-air before collapsing in a big splash. Photorealistic, studio light, vertical 9:16 framing with the balloon centred, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // coffee splash crown turns into glass
  {
    id: "2026-11-19-coffee-crown",
    type: "impossible",
    tags: ["coffee", "drop", "splash", "crown", "freeze", "glass", "cafe", "morning"],
    climaxMs: 4750,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "Extreme close-up of a white cup of black coffee on a cafe table. A single drop falls in slow motion and hits the surface, and a perfect crown-shaped splash rises up. At about 5 seconds the splash freezes in mid-air and turns into clear sparkling glass, catching the morning light, while steam keeps drifting around it. Photorealistic, shallow depth of field, vertical 9:16 framing with the cup centred, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // paper crane on a desk flaps its wings and flies off
  {
    id: "2026-11-19-origami-crane",
    type: "impossible",
    tags: ["paper", "origami", "crane", "desk", "fly", "wings", "idea", "magic"],
    climaxMs: 5250,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "A white paper origami crane sits still on a wooden desk next to a laptop in soft morning light. The camera slowly pushes in. At about 5 seconds the paper crane gently flaps its folded wings, lifts off the desk and flies up and away towards the window. Photorealistic, vertical 9:16 framing with the crane centred, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // tiny storm cloud in a jar flashes lightning
  {
    id: "2026-11-19-storm-in-a-jar",
    type: "impossible",
    tags: ["storm", "cloud", "jar", "lightning", "glass", "weather", "miniature"],
    climaxMs: 4750,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "A small glass jar stands on a windowsill in a dim cosy room. Inside the jar a tiny grey storm cloud swirls and grows darker, with a little rain falling inside the glass. At about 5 seconds a small bright bolt of lightning flashes inside the jar and lights up the whole room for a moment. Photorealistic, vertical 9:16 framing with the jar centred, one continuous slow push-in shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // glass floor over a canyon cracks under the feet
  {
    id: "2026-11-19-glass-skywalk",
    type: "danger",
    tags: ["glass", "skywalk", "bridge", "canyon", "height", "crack", "travel", "view"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "Point of view looking straight down at a pair of white sneakers standing on a glass skywalk floor high above a deep green canyon with a river far below. A thin crack slowly creeps through the glass towards the feet. At about 5 seconds the crack suddenly branches across the whole glass panel with a sharp sound, and the feet freeze. Nothing breaks and nobody falls. Photorealistic, vertical 9:16 framing, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // block pulled from a tall wooden tower, it collapses
  {
    id: "2026-11-19-block-tower",
    type: "danger",
    tags: ["jenga", "blocks", "tower", "wood", "collapse", "game", "table", "risk"],
    climaxMs: 5250,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "A very tall tower of wooden blocks stands on a table. A hand very slowly slides one block out from near the bottom, and the tower starts to sway. At about 5 seconds the tower collapses in slow motion, wooden blocks tumbling and scattering across the table. Photorealistic, warm light, vertical 9:16 framing with the whole tower in view, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // climber over the sea hangs by one hand, then catches the hold
  {
    id: "2026-11-19-cliff-climber",
    type: "danger",
    tags: ["climber", "climbing", "cliff", "sea", "rock", "grip", "height", "adventure"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "A rock climber in a harness hangs from a steep overhanging sea cliff by one hand, high above crashing turquoise waves. They swing slightly and reach out for the next small hold, fingers slipping once. At about 5 seconds they lunge and firmly catch the hold with both hands. The climber is seen from the side at a distance, no close-up of the face. Photorealistic, vertical 9:16 framing, one continuous shot, no cuts. Natural sound of wind and waves only, no music, no dialogue, no text, no captions, no logos.",
  },
  // slackliner above the clouds slips and crouches back into balance
  {
    id: "2026-11-19-slackline-wobble",
    type: "danger",
    tags: ["slackline", "balance", "cliff", "height", "clouds", "mountain", "walk", "rope"],
    climaxMs: 4500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-19",
    prompt:
      "Medium shot from slightly below: a person in a red helmet and climbing harness, filling a third of the frame, balances on a thin slackline high above a sea of clouds and a deep rocky drop. The line bounces and sways hard under their feet, they wobble sideways with arms flailing and one foot slipping off the line. At about 5 seconds they catch the line with the foot, crouch low and freeze perfectly balanced, arms out. No close-up of the face. Photorealistic, golden morning light, vertical 9:16 framing with the walker centred, one continuous shot, no cuts. Natural wind sounds only, no music, no dialogue, no text, no captions, no logos.",
  },
  // Batch 3, 2026-11-26 (client: "for next ticket we will generate 20 clips"): 8 of 10 kept.
  // the press squashes a clear jelly ball until it bursts
  {
    id: "2026-11-26-hydraulic-press-bubble",
    type: "anticipation",
    tags: ["press", "pressure", "squeeze", "satisfying", "slow", "crunch"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "A shiny steel hydraulic press slowly lowers onto a perfectly round clear jelly ball on a metal plate in a clean workshop. The jelly bulges and stretches more and more, and at about 5 seconds it bursts outward in a slow-motion glossy splash. Photorealistic, vertical 9:16 framing, macro close-up, the press entering from the top, one smooth continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a hand adds one more cube to a tall ice-cube tower, which holds
  {
    id: "2026-11-26-ice-cube-tower",
    type: "anticipation",
    tags: ["balance", "tower", "stacking", "steady hands", "will it fall", "patience"],
    climaxMs: 4500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "A hand carefully places one more ice cube on top of a tall wobbly tower of ice cubes on a dark marble counter, water droplets glistening. The tower sways, the hand slowly lets go, and the tower holds perfectly still at about 5 seconds while light glints through the ice. Photorealistic, vertical 9:16 framing, the tower centred and tall in frame, one smooth continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a paper plane glides across an office and lands in a mug
  {
    id: "2026-11-26-paper-plane-window",
    type: "anticipation",
    tags: ["paper plane", "throw", "target", "aim", "perfect shot", "office"],
    climaxMs: 6500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "In a bright open-plan office, a white paper plane is thrown from across the room and glides in a long smooth arc between desks and chairs, and at about 6 seconds it lands perfectly inside a narrow coffee mug on a far desk. Photorealistic, vertical 9:16 framing, the camera following the plane, one smooth continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // poured water gathers into a floating sphere
  {
    id: "2026-11-26-floating-water-sphere",
    type: "impossible",
    tags: ["water", "floating", "sphere", "zero gravity", "magic", "impossible"],
    climaxMs: 3200,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "In a calm sunlit living room, water poured from a glass jug does not fall but gathers in mid-air into a perfect floating sphere of water, slowly rotating and catching the light, small droplets orbiting around it. Photorealistic, vertical 9:16 framing, the sphere in the centre, one smooth continuous shot, no cuts. Gentle natural sound only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a white spiral staircase rises from a meadow into the clouds
  {
    id: "2026-11-26-staircase-into-sky",
    type: "impossible",
    tags: ["stairs", "sky", "clouds", "growth", "climbing", "impossible", "surreal"],
    climaxMs: 4500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "A white spiral staircase rises from a green meadow straight up into the clouds, each step appearing just before the camera reaches it as the camera climbs upward along the staircase, golden sunset light. Photorealistic but surreal, vertical 9:16 framing, the staircase centred, one smooth continuous upward shot, no cuts. Gentle wind sound only, no music, no dialogue, no people, no text, no captions, no logos.",
  },
  // an old book opens and a tiny city unfolds out of it
  {
    id: "2026-11-26-book-city-unfolds",
    type: "impossible",
    tags: ["book", "city", "pop-up", "building", "growth", "magic", "surreal"],
    climaxMs: 3000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "An old leather book lying on a wooden desk opens by itself, and a tiny detailed city rises out of the pages like a living pop-up book: buildings unfolding, little trees springing up, tiny lights switching on in the windows. Photorealistic miniature look, vertical 9:16 framing, the book in the lower half, the camera slowly pushing in, one smooth continuous shot, no cuts. Soft natural sound only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a biker rides a knife-edge ridge above the clouds
  {
    id: "2026-11-26-mountain-bike-ridge",
    type: "danger",
    tags: ["ridge", "mountain", "bike", "edge", "focus", "risk", "steady"],
    climaxMs: 5100,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "A mountain biker in a red jacket rides along a very narrow rocky ridge high in the mountains, steep drops on both sides and clouds below, and at about 5 seconds hops over a gap in the rocks and keeps riding steadily. Seen from behind by a following drone, the rider small in frame and never facing the camera. Photorealistic, vertical 9:16 framing, one smooth continuous shot, no cuts. Wind sound only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a diver leaps off a white cliff into a turquoise sea
  {
    id: "2026-11-26-cliff-diver-blue",
    type: "danger",
    tags: ["dive", "cliff", "jump", "leap", "courage", "sea", "go for it"],
    climaxMs: 4000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-26",
    prompt:
      "A cliff diver stands at the edge of a high white limestone cliff above a deep turquoise sea, arms spread. At about 4 seconds the diver leaps, falling in a clean graceful dive, and enters the water with a small splash far below. Filmed from the side at a distance, the diver small in frame and the face never visible. Photorealistic, vertical 9:16 framing, one smooth continuous shot following the fall, no cuts. Wind and water sound only, no music, no dialogue, no text, no captions, no logos.",
  },
  // Batch 4, 2026-11-27 (client: "new 10 videos. I suggest few, the others you create" + 4 reference reels): 10 of 12 kept; the rooftop jump dropped (rooftop parkour is a copyable risk, see strategy/hooks.ts UNSAFE).
  // a giant wall switch flips green and lights a blank burgundy panel
  {
    id: "2026-11-27-wall-switch-reveal",
    type: "anticipation",
    tags: ["reveal", "switch", "turn it on", "launch", "announcement", "coming soon", "big news"],
    climaxMs: 4200,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "A plain white wall in a bright minimalist room. On the wall, at head height, is a huge flat grey toggle switch shape painted like a phone settings switch, in the off position. A woman with a blonde ponytail in a beige knit sweater and white trousers, seen only from behind, walks into frame, stretches up and pushes the switch to the right with her hand. At about 4 seconds the switch flips and turns bright green, and at the same moment a large blank deep-burgundy rectangular panel lights up on the wall below it with a soft warm glow around its edges, completely empty with no writing. She steps aside out of frame and the glowing blank panel stays in the centre. Photorealistic, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no letters, no captions, no logos anywhere.",
  },
  // an SUV drives off with the fuel hose still in until the nozzle pops out
  {
    id: "2026-11-27-fuel-hose-drive-off",
    type: "danger",
    tags: ["mistake", "forgot", "rushing", "oops", "warning", "check first", "too fast"],
    climaxMs: 5500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "Seen through the windscreen of a car parked behind it at a petrol station on a grey overcast day: a dark grey SUV stands at a blue petrol pump with the fuel nozzle still plugged into its tank and the black hose hanging to the pump. The SUV slowly starts to drive away, the hose straightens and stretches tighter and tighter, and at about 5 seconds the hose pulls tight and the nozzle pops out of the car and drops to the ground while the SUV rolls on. Photorealistic, vertical 9:16 framing with the SUV and the hose centred, the dashboard edge at the bottom of the frame, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no number plates, no brand names, no logos.",
  },
  // a leaning lamp post falls and just misses a parked red car
  {
    id: "2026-11-27-leaning-lamp-post",
    type: "danger",
    tags: ["about to fall", "risk", "warning signs", "ignored problem", "close call", "wait for it"],
    climaxMs: 5100,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "Filmed from a third-floor window looking down at a quiet European city street with cream-coloured apartment buildings and bare winter trees. A tall grey street lamp post on the pavement leans dangerously over a small parked red hatchback. It creaks and slowly tips further and further, and at about 5 seconds it falls and crashes onto the pavement right beside the red car, missing it by centimetres, while the car stays untouched. Photorealistic, overcast daylight, vertical 9:16 framing, the lamp post and the red car in the centre, handheld but steady, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no number plates, no logos.",
  },
  // a giant axe strikes a desert boulder and splits it in two
  {
    id: "2026-11-27-giant-axe-boulder",
    type: "anticipation",
    tags: ["one strike", "big move", "breakthrough", "split", "impact", "wait for it"],
    climaxMs: 5200,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "In a flat red desert under a clear deep-blue sky, a gigantic axe as tall as a house, with a red and yellow painted handle and a shining steel blade, stands balanced on its edge, slowly tipping towards a huge smooth round sandstone boulder beside it. It tips further and further, and at about 5 seconds it falls and its blade strikes the top of the boulder, splitting it cleanly into two halves that fall apart in a puff of red dust. Photorealistic, low angle looking up, vertical 9:16 framing with the axe and boulder filling the frame, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no logos.",
  },
  // a red theatre curtain opens on a blank white screen under a spotlight
  {
    id: "2026-11-27-curtain-reveal",
    type: "anticipation",
    tags: ["reveal", "launch", "big news", "unveil", "spotlight", "announcement", "drumroll"],
    climaxMs: 4000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "A heavy dark red velvet theatre curtain fills the frame, closed, lit by a single warm spotlight. The curtain trembles, then slowly parts from the middle and sweeps open to both sides, and at about 4 seconds it reveals a bright empty stage with a large blank white rectangular screen standing in the middle under the spotlight, completely empty with no writing. Light dust floats in the beam. Photorealistic, vertical 9:16 framing centred on the opening, static camera with a very slow push-in, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // a rainbow domino chain runs to the end and rings a brass bell
  {
    id: "2026-11-27-domino-chain-run",
    type: "anticipation",
    tags: ["domino", "chain reaction", "satisfying", "precision", "one push", "momentum", "compounding"],
    climaxMs: 6200,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "A long winding line of colourful wooden dominoes on a polished wooden floor, filmed from a low angle. In the first second a finger taps the first domino and the dominoes start falling one after another in a fast, clearly visible chain reaction that races along the whole line towards the camera, every single domino toppling, until at about 6 seconds the last domino hits a small brass bell which rings. By the end every domino is lying flat. Photorealistic, vertical 9:16 framing, the camera smoothly tracking alongside the falling wave, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a waiter nearly drops a tall stack of plates and saves it
  {
    id: "2026-11-27-waiter-plate-save",
    type: "danger",
    tags: ["close call", "balance", "almost", "save", "steady hands", "wait for it", "nailed it"],
    climaxMs: 5300,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "In a busy bright restaurant, a young waiter in a white shirt and black apron walks between tables carrying a very tall wobbly stack of white plates in both hands, the stack reaching above his head. He stumbles slightly, the tower of plates sways far to one side, then far to the other, and at about 5 seconds, just as it is about to topple, he catches it with a quick smooth move and the whole stack settles perfectly still. He gives a small relieved smile. Photorealistic, vertical 9:16 framing, the waiter and the plate tower centred, medium shot from the front, one continuous shot, no cuts. Natural restaurant sounds only, no music, no dialogue, no text, no captions, no logos.",
  },
  // a desk seedling grows into a full leafy tree in seconds
  {
    id: "2026-11-27-desk-plant-tree",
    type: "impossible",
    tags: ["growth", "grow", "results", "compounding", "from small to big", "organic growth", "time-lapse"],
    climaxMs: 3500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-11-27",
    prompt:
      "A tiny green seedling in a small white pot on a clean wooden office desk next to a closed laptop and a coffee cup, soft morning window light. The seedling starts to grow impossibly fast: its stem thickens and climbs, leaves unfold one after another, and by about 5 seconds it has become a small leafy tree reaching above the frame with its branches spreading across the room, the pot still on the desk. Photorealistic, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no captions, no logos, no readable screen.",
  },
  // hands tear open a white paper wall onto a blank black panel
  {
    id: "2026-11-27-paper-wall-reveal",
    type: "anticipation",
    tags: ["reveal", "unveil", "grand opening", "launch", "big news", "behind the scenes", "coming soon"],
    climaxMs: 4200,
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-27",
    prompt:
      "A plain white paper wall fills the whole frame, lit softly. Two hands with dark nail polish push through the paper from the front and tear a small hole, then keep ripping the paper away piece by piece, the hole growing wider with crisp torn white edges. By about 7 seconds the hole is large and shows a clean matte black panel behind the paper, completely empty with no writing, framed by the jagged torn edges. The hands move out of frame and the torn opening with the blank black panel stays centred. Photorealistic, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural paper tearing sounds only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // stick figures: one keeps aiming, the other shoots until he scores
  {
    id: "2026-11-27-overthinker-vs-doer",
    type: "anticipation",
    tags: ["overthinking", "take action", "just start", "practice", "doer", "consistency", "shoot your shot"],
    climaxMs: 7000,
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-27",
    prompt:
      "Minimal flat 2D animation on a plain black background: two simple white stick figures stand on a thin white ground line at the bottom, both facing a glowing white basketball hoop high in the middle of the frame. The figure on the left holds a ball and keeps adjusting his aim, raising and lowering it, small thought dots floating above his head, but never throws. The figure on the right throws ball after ball: the first misses and bounces away, the second hits the rim, and at about 7 seconds the third swishes through the hoop, which flashes bright red with a soft red glow while the left figure is still aiming. Clean vector style, smooth motion, vertical 9:16 framing, the hoop in the upper third, one continuous shot, no cuts. Simple sound effects only, no music, no dialogue, no text, no letters, no labels, no captions, no logos.",
  },
  // Batch 5, 2026-12-03 (client, 2026-12-02: "10 new AI videos"): 5 hook clips + 5 POV clips; 9 hook takes made, 5 kept (puzzles and tall stacks failed twice, see AI_REJECTED_TAKES).
  // scattered wooden blocks float up and stack themselves into a neat tower
  {
    id: "2026-12-03-blocks-build-themselves",
    type: "impossible",
    tags: ["automation", "on autopilot", "does itself", "while you sleep", "system", "builds itself", "hands off"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-03",
    prompt:
      "A clean light oak table in a bright minimalist room, soft daylight. About twenty plain natural wooden building blocks lie scattered and jumbled on the table. With no hands and no one in the frame, the blocks start to slide, lift into the air one by one and float into place, stacking themselves into a neat, perfectly straight tower. At about 5 seconds the last block lands softly on the top with a small click and the finished tower stands perfectly still in the centre. Photorealistic, vertical 9:16 framing, the tower in the lower two thirds, the top fifth of the frame plain light wall, static camera, one continuous shot, no cuts. Natural wooden clack sounds only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // a crumpled paper ball opens up by itself into a flat, blank sheet
  {
    id: "2026-12-03-paper-uncrumples",
    type: "impossible",
    tags: ["fixed", "back on track", "clean slate", "undo the mess", "starting over", "sorted", "fresh start"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-03",
    prompt:
      "A tightly crumpled ball of plain white paper lies alone in the centre of a clean light oak desk in a bright minimalist room, soft daylight. With no hands and no one in the frame, the paper ball slowly starts to open up by itself, unfolding and smoothing out, the creases fading away, and at about 5 seconds it lies there as one perfectly flat, smooth, blank white sheet with no creases at all, and stays perfectly still until the end. The paper is completely blank. Photorealistic, vertical 9:16 framing, the paper in the lower two thirds, the top fifth of the frame plain light wall, static camera at a slight angle above the desk, one continuous shot, no cuts. Soft paper rustle sounds only, no music, no dialogue, no text, no letters, no writing, no captions, no logos.",
  },
  // a water bottle flipped high lands upright on the table
  {
    id: "2026-12-03-bottle-flip-lands",
    type: "anticipation",
    tags: ["first try", "nailed it", "finally works", "it landed", "one shot", "wait for it", "success"],
    climaxMs: 3900,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-03",
    prompt:
      "A clear plastic water bottle, one third full of water, with no label, stands on a plain white table in a bright modern office. A hand comes in from the right, picks it up and flips it high into the air. The bottle spins end over end in slow motion, the water sloshing inside, and at about 4 seconds it lands perfectly upright on its base with a firm thud, wobbles once and stands still in the centre of the table. The hand gives a quick small celebratory fist off to the side and leaves the frame. Photorealistic, vertical 9:16 framing, the bottle centred, the top fifth of the frame plain bright wall, static camera, one continuous shot, no cuts. Natural sound effects only, no music, no dialogue, no text, no letters, no captions, no logos, no brand marks.",
  },
  // a golf ball rolls to the lip of the hole, pauses and drops in
  {
    id: "2026-12-03-long-putt-curve",
    type: "anticipation",
    tags: ["patience", "long game", "it pays off", "finally", "goal", "results take time", "aim"],
    climaxMs: 6250,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-03",
    prompt:
      "Low camera close to the ground on a bright green golf putting green on a sunny morning. A white golf ball rolls towards the camera on a long, slow, curving path across the slope, bending left then right, slowing down more and more near a hole with a small white flag pole. It looks like it will stop just short, pauses on the very lip of the hole for a breathless second, and at about 6 seconds it tips over the edge and drops into the hole. Photorealistic, vertical 9:16 framing, the hole in the lower third, the top fifth of the frame soft green background, static camera, one continuous shot, no cuts. Natural sound only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // a full coffee mug slides to the table edge, tips over it and rocks back
  {
    id: "2026-12-03-mug-table-edge",
    type: "danger",
    tags: ["close call", "almost lost it", "just in time", "on the edge", "risky", "saved", "near miss"],
    climaxMs: 4900,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-03",
    prompt:
      "Close-up, low camera at table height. A plain white ceramic coffee mug full of black coffee, with no logo and no writing, slides slowly across a smooth wooden table towards the edge on its own, the coffee rippling. It keeps sliding until about 4 seconds, when it stops right at the very edge of the table with almost half of its base hanging over the drop, tilting slightly and wobbling once, and then it settles and stays still on the edge without falling. Photorealistic, vertical 9:16 framing, the mug and the table edge in the lower two thirds, the top fifth of the frame a soft blurred bright kitchen wall, static camera, one continuous shot, no cuts. Natural sound only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // Batch 6, 2026-12-04 (client, 2026-12-04: "Generating new 10 AI videos"): 5 hook clips + 5 POV clips in the style of the client's reference reels (everyday phone look, one clear moment, reveals ending on a blank panel); 9 hook takes made, 5 kept (see AI_REJECTED_TAKES).
  // a shop's metal shutter rolls up onto a blank, warmly lit window panel
  {
    id: "2026-12-04-shop-shutter-reveal",
    type: "anticipation",
    tags: ["grand opening", "open for business", "launch", "reveal", "new shop", "big news", "we are open"],
    climaxMs: 4500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-04",
    prompt:
      "Front view of a small shop front on a quiet paved street in soft morning light, a grey corrugated metal roller shutter fully closed across the whole shop window. The camera stays still at chest height. At about 1 second the shutter starts rolling up smoothly with a rattling metal sound, revealing from the bottom up a clean glass shop window and, behind the glass, a large blank cream-coloured panel lit warmly from above, completely empty with no writing. At about 5 seconds the shutter is fully open and stops at the top, the glowing blank panel centred in the frame. No people. Photorealistic, filmed like a real phone video, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural sound only, no music, no dialogue, no text, no letters, no signs, no captions, no logos anywhere.",
  },
  // hands lift the lid of a plain white box and warm light glows out of it
  {
    id: "2026-12-04-gift-box-glow-reveal",
    type: "anticipation",
    tags: ["surprise", "something new", "special offer", "gift", "coming soon", "reveal", "unboxing"],
    climaxMs: 4000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-04",
    prompt:
      "Close view of a plain white gift box with a matching lid, no ribbon and no writing, standing in the middle of a light wooden table against a soft beige wall in warm afternoon light. Two hands enter from the sides and hold the lid, pause for a second, and at about 3 seconds lift it slowly straight up and away out of the frame. As the lid comes off, a warm golden light glows up from inside the open box and softly lights the wall, the inside of the box completely empty, with no objects and no writing. The open glowing box stays centred and still until the end. Photorealistic, filmed like a real phone video, vertical 9:16 framing, the box in the lower half, the top fifth of the frame plain wall, static camera, one continuous shot, no cuts. Natural soft sound only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // a buzzing phone creeps over a table edge, teeters and stays
  {
    id: "2026-12-04-phone-buzz-edge-b",
    type: "danger",
    tags: ["notifications", "busy", "new leads", "orders coming in", "so many messages", "almost", "close call"],
    climaxMs: 5300,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-04",
    prompt:
      "Low front view: the camera is just below the level of a light oak kitchen table, looking straight at its front edge, which runs as one straight line across the middle of the frame; the bright kitchen behind is softly blurred. A black smartphone lies face down on the table, its plain matte back with no logo, one end pointing at the camera and already close to the edge. It buzzes with short vibrations again and again, and every buzz slides it a little further towards the camera, over the edge. By about 5 seconds half of the phone sticks out over the edge into the air; one last buzz, it tips forward, teeters on the very edge for a breathless moment, and stops there, balanced, without falling. The camera never moves; the phone stays large, sharp and centred the whole time. Photorealistic, filmed like a real phone video, vertical 9:16 framing, the top fifth of the frame soft blurred kitchen, one continuous shot, no cuts. Natural soft buzzing sounds only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // drops make the water dome over a brim-full glass, and it holds
  {
    id: "2026-12-04-water-glass-dome",
    type: "anticipation",
    tags: ["one more thing", "the limit", "pressure", "too much", "perfect balance", "almost", "tension"],
    climaxMs: 5000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-04",
    prompt:
      "Extreme close side view at eye level of a clear drinking glass filled with water exactly to the brim, on a white table in front of a soft pale blue background. A hand holds a glass dropper above it and adds one drop of water at a time; with every drop the water surface rises above the rim in a shiny, trembling dome held by surface tension, bulging a little higher each time. It looks like it must overflow, and at about 5 seconds a last big drop lands, the dome wobbles, and it holds, without a single drop running down the glass. The hand moves the dropper away and the brim-full glass stays still in the centre. Photorealistic, filmed like a real phone video, vertical 9:16 framing, the glass in the lower half, the top fifth of the frame plain soft background, static camera, one continuous shot, no cuts. Natural soft dripping sounds only, no music, no dialogue, no text, no letters, no captions, no logos.",
  },
  // stick figures dig for gold: one quits just above it, the other strikes it
  {
    id: "2026-12-04-digging-almost-gold-b",
    type: "anticipation",
    tags: ["do not give up", "keep going", "almost there", "persistence", "consistency", "so close", "quitting too early"],
    climaxMs: 5900,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-04",
    prompt:
      "Minimal flat 2D animation on a plain black background showing a close cross-section of the ground: a thin white ground line runs across the frame about a third of the way down, and below it dark earth drawn as black with a few faint grey dots. Two big, bold white stick figures, each about a quarter of the frame tall, stand side by side on the ground line and each digs its own straight tunnel down with a white shovel. Near the bottom of the frame, at the same depth under each tunnel, a gold nugget glows. The left figure digs down to just above its nugget, with a clear thick band of dark earth still between the bottom of its tunnel and the gold; at about 4 seconds it shrugs, climbs out and walks away out of the left side of the frame. The right figure keeps digging; at about 6 seconds its tunnel reaches its gold nugget, which flashes with a warm golden glow, and the figure throws both arms up. Clean vector style, smooth motion, vertical 9:16 framing, one continuous shot, no cuts. Simple digging sound effects only, no music, no dialogue, no text, no letters, no labels, no captions, no logos.",
  },
  // Batch 7, 2026-12-08 (client, 2026-12-08: "Generating new 10 AI videos: This is my suggestion - [2 reels], the rest are yours"): his giant-food leap challenge and his stick-figure discipline vs regret, plus styles he chose before (reveal, near miss, one clear moment, stick-figure lesson); 8 hook takes made, 7 kept (see AI_REJECTED_TAKES).
  // a woman leaps onto a giant floating marshmallow over a canyon; it squishes and turns golden
  {
    id: "2026-12-08-marshmallow-leap",
    type: "impossible",
    tags: ["take the leap", "challenge", "step by step", "next level", "trust the process", "bold move", "satisfying"],
    climaxMs: 4000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-08",
    prompt:
      "Photorealistic fantasy shot at golden hour above a huge rocky canyon, soft mist far below and warm sunlight from the horizon. A young woman with long blonde hair, a cream knit sweater and loose striped trousers, barefoot, seen only from behind, stands on top of a giant soft white marshmallow as big as a small room that floats in the air. A second giant marshmallow floats a short jump ahead of her, slightly lower, clearly visible in the middle of the frame. The camera stays just behind her at shoulder height. At about 2 seconds she bends her knees and jumps forward; at about 4 seconds she lands on top of the second marshmallow, which squishes deep down under her feet with a soft, satisfying squish sound and slowly springs back up, its top turning golden brown where she stands. She stays standing on it, arms out for balance, to the end. Her face is never visible. Vertical 9:16 framing, one smooth continuous shot following her, no cuts. Natural sound only: wind, her landing and the squish. No music, no dialogue, no text, no captions, no logos.",
  },
  // a woman leaps onto a giant corn kernel above the clouds; it pops into popcorn under her feet
  {
    id: "2026-12-08-popcorn-kernel-leap",
    type: "impossible",
    tags: ["take the leap", "challenge", "transformation", "it pops", "breakthrough", "big results", "satisfying"],
    climaxMs: 4000,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-08",
    prompt:
      "Photorealistic fantasy shot at golden hour above a deep rocky canyon, a sea of soft white clouds far below and warm sunlight from the horizon. A young woman with long blonde hair, a cream knit sweater and loose striped trousers, barefoot, seen only from behind, stands on a giant shiny yellow corn kernel as big as a small room that floats in the air. A second giant yellow corn kernel floats a short jump ahead of her, slightly lower, in the middle of the frame. The camera stays just behind her at shoulder height. At about 2 seconds she jumps forward; at about 4 seconds she lands on the second kernel and it instantly bursts with one loud POP into a giant fluffy white popcorn puff under her feet, a few small white popcorn pieces flying out around it. She stays standing on top of the big popcorn puff, arms out for balance, to the end. Her face is never visible. Vertical 9:16 framing, one smooth continuous shot following her, no cuts. Natural sound only: wind, her landing and the loud pop. No music, no dialogue, no text, no captions, no logos.",
  },
  // a stick figure waters bare soil, nothing grows, then bamboo shoots up all at once
  {
    id: "2026-12-08-bamboo-shoots-up",
    type: "impossible",
    tags: ["seo takes time", "patience pays off", "slow then sudden", "growth", "keep going", "results", "overnight success"],
    climaxMs: 5250,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-08",
    prompt:
      "Minimal flat 2D animation on a plain dark charcoal background: a thin white ground line runs across the lower third of the frame, with a small mound of brown soil on it in the middle. A big, bold yellow stick figure, about a quarter of the frame tall, stands to the left of the mound holding a small white watering can and pours drops of water on the soil. Nothing grows. At about 2 seconds the figure shrugs, then keeps watering. At about 5 seconds a tall green bamboo stalk shoots straight up out of the soil in one fast motion all the way to the top of the frame with a loud whoosh, a few green leaves popping open along it; the figure jumps back and throws both arms up in joy and holds that pose to the end. Clean vector style, smooth motion, vertical 9:16 framing, one continuous shot, no cuts. Simple cartoon sound effects only: water drips, the whoosh and a happy chime. No music, no dialogue, no text, no letters, no labels, no captions, no logos.",
  },
  // steel lift doors ding and slide open onto a blank, warmly lit panel
  {
    id: "2026-12-08-lift-doors-reveal",
    type: "anticipation",
    tags: ["grand opening", "next level", "new chapter", "reveal", "big news", "coming soon", "we are ready"],
    climaxMs: 2500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-08",
    prompt:
      "Front view of a pair of closed brushed-steel lift doors in a clean, bright, modern lobby with pale stone walls. The camera stays still at chest height, the doors filling the middle of the frame. At about 2 seconds a soft bell ding sounds and the two doors slide smoothly apart to the sides, revealing inside the lift a back wall that is one large blank cream-coloured panel lit warmly from above, completely empty with no writing. At about 4 seconds the doors are fully open and stop, the glowing blank panel centred in the frame, and nothing moves to the end. No people, no floor display, no buttons with numbers. Photorealistic, filmed like a real phone video, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural sound only: the ding and the doors sliding. No music, no dialogue, no text, no letters, no numbers, no signs, no captions, no logos anywhere.",
  },
  // a boulder rolls down a hillside at a tent and stops just touching it
  {
    id: "2026-12-08-boulder-stops-at-tent",
    type: "danger",
    tags: ["close call", "that was close", "near miss", "risk", "just in time", "lucky", "dodged it"],
    climaxMs: 4500,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-08",
    prompt:
      "Wide side view of a steep green grassy hillside under a clear blue sky. At the bottom of the slope stands one small bright orange camping tent, and near the top of the slope rests one big round grey boulder. The camera stays still the whole time. At about 1 second the boulder starts rolling down the slope straight toward the tent, bouncing slightly with deep rumbling thuds, getting faster. At about 4 seconds it slows sharply on the flat ground and comes to a stop just touching the front of the tent, pushing the orange fabric in a little, and it stays there without moving to the end. No people anywhere. Photorealistic, filmed like a real phone video, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural sound only: the rumble, the thuds and the wind. No music, no dialogue, no text, no captions, no logos.",
  },
  // a basketball lands on the rim, circles it, pauses and drops in
  {
    id: "2026-12-08-ball-circles-rim-b",
    type: "anticipation",
    tags: ["almost", "will it go in", "so close", "finally", "keep going", "result", "nail it"],
    climaxMs: 5250,
    durationMs: 8000,
    costUsd: 0.56,
    madeOn: "2026-12-08",
    prompt:
      "Close view of an outdoor basketball hoop with an orange metal rim and a white net against a clear blue sky, the camera still at rim height with the rim filling the middle of the frame. At about 1 second an orange basketball flies in from the top left of the frame in a high arc and drops onto the top of the rim with a loud metal clang, never passing through the net from below, then rolls slowly around the rim one full circle with a soft rolling sound. At about 4 seconds it pauses on the front of the rim, balanced as if it will fall out, then at about 5 seconds it drops down into the hoop and through the white net with a loud, clean swish, and the net settles to the end. No people. Photorealistic, filmed like a real phone video, vertical 9:16 framing, static camera, one continuous shot, no cuts. Natural sound only: the clang, the roll and the swish. No music, no dialogue, no text, no captions, no logos.",
  },
  // stick figures: discipline (spikes first, then the easy slide) vs regret (slide first, then stuck in the spikes)
  {
    id: "2026-12-08-discipline-vs-regret",
    type: "anticipation",
    tags: ["discipline", "regret", "pay now or pay later", "hard work first", "short term pain", "consistency", "no shortcuts"],
    climaxMs: 7000,
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-08",
    prompt:
      "Minimal flat 2D animation on a plain dark charcoal background, the frame split into an upper half and a lower half. Upper half: a thin white line drawn as a row of small sharp zig-zag spikes on the left, which then becomes one big smooth U-shaped valley curve on the right; a small yellow stick figure stands at the start of the spikes. Lower half: the same picture mirrored, the big smooth U-shaped valley curve on the left and the row of sharp spikes on the right; a second small yellow stick figure stands at the top left of the valley. From the start to about 5 seconds only the upper figure moves: it walks carefully over the spikes, a tiny red spark flashing at each spike tip it steps on, then at the end of the spikes it slides smoothly down and across the valley with arms wide open and stands happily at the far end; the lower figure stays still. From about 5 seconds to the end only the lower figure moves: it slides happily down the smooth valley with arms wide open, then reaches the spikes and has to climb them, a red spark flashing at every step, and at the end it slumps down among the spikes, tired. Clean vector style, smooth motion, vertical 9:16 framing, one continuous shot, no cuts. Simple cartoon sound effects only: soft footsteps, a sharp tink at each red spark and a smooth whoosh on each slide. No music, no dialogue, no text, no letters, no labels, no captions, no logos.",
  },
];

/** The checked POV clips, newest batch last (ids "<day>-pov-<subject>"). */
export const AI_POV_LIBRARY: readonly AiPovClip[] = [
  // Batch 1, 2026-11-21: Daniel's 8 reference reels re-made with original characters, plus 2 of ours (suit dog, capybara).
  {
    id: "2026-11-21-pov-wizard-cat-typing",
    shows: "A ginger cat in a wizard hat types frantically at a keyboard, then looks at the camera and throws a paw up in frustration.",
    tags: ["frustrated", "manual work", "overwhelmed", "typing", "computer", "busy", "doing it yourself"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Photorealistic funny meme video. A fluffy ginger cat wearing a dark blue pointed wizard hat sits at a computer keyboard in a cosy office lit with purple light, typing frantically with both front paws, eyes wide. At about 6 seconds it stops, looks straight at the camera and throws one paw up in the air in frustration. Vertical 9:16 framing, the cat in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-tea-cat-seaside",
    shows: "A cut-out cat in sunglasses and a headscarf calmly sips tea in front of a sunny empty seaside promenade.",
    tags: ["relaxed", "calm", "sipping tea", "no stress", "while it works", "chill", "luxury"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a cat wearing a patterned orange headscarf and black sunglasses, with a slightly rough hand-cut edge like a sticker, floats in the middle of the frame holding a tiny white teacup in its paws and sipping calmly, then slowly lowering the cup with a satisfied look. Behind it, a still photo of an empty minimal seaside promenade under a clear deep-blue sky, a single seagull gliding past. Vertical 9:16, the top fifth of the frame plain sky for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-crying-owl-goggles",
    shows: "An original cartoon owl with aviator goggles slowly tears up, emotional, against a night highway.",
    tags: ["tears", "crying", "expensive", "agency bill", "relief", "emotional", "finally"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Funny meme video, 2D cartoon style: an original chubby round cartoon owl with brown leather aviator goggles pushed up on its forehead fills the lower half of the frame. Its big shiny eyes slowly fill with tears, its beak trembles, and at about 5 seconds a big tear rolls down its cheek while it sniffs. Behind it, a real night photo of a highway with blurred car lights under a starry sky. Vertical 9:16, the top fifth of the frame dark starry sky for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-smug-pug-sideeye",
    shows: "A cut-out pug in an empty arena slowly gives the camera a heavy, judging side-eye.",
    tags: ["smug", "side eye", "confident", "winning", "ahead of competitors", "know something"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a chubby fawn pug wearing a tiny gold chain necklace, with a slightly rough hand-cut edge like a sticker, shown from the chest up and filling the lower half of the frame, looking straight ahead. At about 2 seconds it slowly slides its big round eyes all the way to the side towards the camera, eyelids lowering into a heavy, exaggerated smug side-eye, its mouth curling into a tiny smirk, and it holds that look; at about 7 seconds it gives one slow satisfied nod. Behind it, a still photo of an empty dim indoor basketball arena. Vertical 9:16, the top fifth of the frame calm and dark for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-monkey-flip-phone",
    shows: "A cut-out monkey holds an old flip phone to its ear, listening seriously, in front of mountains.",
    tags: ["phone call", "calling", "new customer", "booking", "serious", "business call", "listening"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a macaque monkey, with a slightly rough hand-cut edge like a sticker, holds an old silver flip phone to its ear, listening very seriously, nodding twice and raising its eyebrows as if hearing great news. Behind it, a still photo of a dramatic alpine mountain range with green forest and moody clouds. The monkey fills the lower third of the frame. Vertical 9:16, the top fifth of the frame cloudy sky for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-lizard-zoom-dust",
    shows: "An original cartoon lizard in red sneakers grins on an office desk, then zooms off so fast it leaves a dust cloud.",
    tags: ["fast", "speed", "before competitors", "gone", "quick", "zoom", "first"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Funny meme video, 2D cartoon style: an original small green cartoon lizard wearing bright red sneakers stands on a desk next to a laptop in a sunny high-rise office with floor-to-ceiling windows and a city skyline at golden hour (realistic photo background). It grins at the camera, crouches, and at about 4 seconds zooms off upward out of the frame so fast that it leaves behind a puffy white cartoon dust cloud in its shape, which slowly drifts apart and fades. Vertical 9:16, the top fifth of the frame bright window light for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-teary-white-cat",
    shows: "A cut-out white cat looks at the camera with huge teary eyes, heartbroken, over a garden staircase.",
    tags: ["sad", "disappointed", "wasted money", "regret", "teary", "wrong choice", "heartbroken"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a fluffy white cat's head and chest, with a slightly rough hand-cut edge like a sticker, looking at the camera with huge glossy teary eyes and a trembling mouth, slowly blinking and tilting its head sadly. Behind it, a still photo looking down a curved concrete garden staircase with green ferns. The cat fills the middle of the frame. Vertical 9:16, the top fifth of the frame plain pale stone for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-nachos-dog-phone",
    shows: "A shih tzu lies back on a sofa scrolling its phone and munching nachos, totally relaxed.",
    tags: ["lazy", "relaxing", "on the sofa", "while it works", "scrolling", "weekend", "horizontal"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Photorealistic funny meme video: a fluffy shih tzu dog lies back like a person on a sofa, holding a smartphone in one paw and scrolling, a bowl of nachos resting on its belly. It slowly munches a nacho, glances at the phone, then looks at the camera, totally relaxed. A small dip bowl and a plain unlabeled can sit on a wooden tray beside it. Warm sunset light makes stripes on a brown wall behind. Vertical 9:16, the dog in the lower two thirds, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no labels, no watermark.",
  },
  {
    id: "2026-11-21-pov-suit-dog-confetti",
    shows: "A golden retriever in a business suit reads a laptop and nods, then confetti rains down around it.",
    tags: ["success", "new leads", "celebration", "results", "proud", "boss", "it worked"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Photorealistic funny meme video: a golden retriever wearing a tiny navy business suit and tie sits upright at an office desk in front of an open laptop, reading the screen and nodding slowly and confidently. At about 5 seconds colourful confetti bursts and rains down all around it while it keeps a proud calm face. Bright modern office. Vertical 9:16, the dog in the lower two thirds, the top fifth of the frame plain bright wall for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-21-pov-capybara-hot-spring",
    shows: "A capybara with sunglasses relaxes in a hot spring and ignores a phone buzzing with notifications.",
    tags: ["calm", "unbothered", "notifications", "chill", "no stress", "relaxing", "while it works"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-21",
    prompt:
      "Photorealistic funny meme video: a capybara sits relaxed in a steaming outdoor hot spring, wearing tiny round sunglasses with a small yellow citrus fruit balanced on its head. On a flat rock beside it a smartphone keeps lighting up and buzzing with notifications. The capybara ignores it completely, slowly closes its eyes and sinks a little lower into the warm water. Soft evening light, gentle steam. Vertical 9:16, the capybara in the lower two thirds, the top fifth of the frame calm steam and trees for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  // Batch 2, 2026-11-26: 10 new reaction characters (two remade after a check: a logo, no dance).
  {
    id: "2026-11-26-pov-raccoon-notifications",
    shows: "A raccoon at a desk stares at a phone that keeps buzzing with notifications, its eyes getting wider, then it slowly grins.",
    tags: ["notifications", "results", "new customers", "phone blowing up", "surprised", "it worked", "leads coming in"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A raccoon sits upright at a small wooden desk in a bright home office, holding a smartphone in both paws. The phone keeps lighting up and vibrating on its own, the raccoon's eyes get wider and wider, and at about 6 seconds it slowly breaks into a delighted grin and looks straight at the camera. Vertical 9:16 framing, the raccoon in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No readable screen content, no text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-golden-dog-hammock",
    shows: "A golden retriever in sunglasses naps in a hammock between palm trees, one paw lazily waving.",
    tags: ["relaxed", "on holiday", "while it works", "no stress", "autopilot", "sleeping", "passive"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A golden retriever wearing small round sunglasses lies on its back in a striped hammock strung between two palm trees on a quiet tropical beach, gently swinging. It lifts one front paw and waves it lazily, then lets out a contented sigh and settles deeper into the hammock. Vertical 9:16 framing, the dog in the lower two thirds, the top fifth of the frame plain blue sky for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-goat-laptop-shut",
    shows: "A goat in reading glasses stares at a plain grey laptop full of numbers, chews nervously, then pushes the lid shut with its nose and looks at the camera, unimpressed.",
    tags: ["overwhelmed", "spreadsheets", "manual work", "confused", "too much data", "giving up", "doing it yourself"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A white goat wearing small round reading glasses stands at a wooden kitchen table in front of a plain matte dark grey laptop with a completely blank lid, no logo and no markings anywhere on it. The screen glows with blurry rows of numbers. The goat chews nervously, leans closer and blinks twice, then at about 6 seconds pushes the same grey laptop's lid shut with its nose and looks straight at the camera, unimpressed. The laptop stays the same dark grey laptop for the whole clip. Vertical 9:16 framing, the goat in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No brand logos, no readable screen content, no text, no captions, no watermark.",
  },
  {
    id: "2026-11-26-pov-penguin-happy-dance",
    shows: "A small penguin on an office chair looks at a monitor, freezes, then hops up and down flapping both flippers wildly in a happy dance.",
    tags: ["celebrating", "success", "ranking", "first page", "good news", "happy dance", "it worked"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A small penguin stands on the seat of an office chair in front of a glowing computer monitor in a bright modern office, seen from the front so its face and both flippers are clearly visible. It stares at the screen, freezes for one second, then from about 3 seconds bursts into an obvious, energetic happy dance: hopping up and down several times, flapping both flippers wildly, wiggling its whole body from side to side and spinning around once on the chair, clearly overjoyed until the end. Vertical 9:16 framing, the penguin in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No brand logos, no readable screen content, no text, no captions, no watermark.",
  },
  {
    id: "2026-11-26-pov-sloth-waiting-clock",
    shows: "A sloth at a café table slowly turns to look at a wall clock, then very slowly face-palms.",
    tags: ["waiting", "slow results", "still waiting", "agency", "too slow", "frustrated", "time"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A sloth sits at a small café table with a cup of coffee in front of it. Very slowly it turns its head to look at a large round clock on the wall behind, the clock's second hand ticking, then even more slowly brings one long-clawed hand up to its face in a face-palm and holds it there. Vertical 9:16 framing, the sloth in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-cutout-frog-money-rain",
    shows: "A cut-out frog in a tiny crown sits calmly while paper confetti rains down around it.",
    tags: ["winning", "sales", "rich", "celebrating", "smug", "results", "money"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a green frog wearing a tiny golden crown, with a slightly rough hand-cut white edge like a sticker, sits in the middle of the frame with a smug, calm expression, blinking slowly while colourful paper confetti rains down around it and settles. Behind it, a still photo of a plain pastel pink wall. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. No banknotes, no text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-hamster-coffee-overload",
    shows: "A hamster surrounded by tiny coffee cups shakes with caffeine and types faster and faster on a mini keyboard.",
    tags: ["late night", "working too hard", "deadline", "burnout", "caffeine", "doing it yourself", "manual work"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A hamster sits at a miniature wooden desk at night, lit by a desk lamp, surrounded by six tiny empty espresso cups. It types on a tiny keyboard faster and faster, its whiskers twitching, eyes wide and slightly trembling with too much caffeine, and at about 7 seconds it stops abruptly and stares at the camera. Vertical 9:16 framing, the hamster in the lower two thirds, the top fifth of the frame dark and empty for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-parrot-side-eye",
    shows: "A green parrot on a perch slowly turns its head and gives the camera a long suspicious side-eye.",
    tags: ["suspicious", "competitor", "side-eye", "not convinced", "really?", "doubt", "judging"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A bright green parrot sits on a wooden perch in a sunny living room. It is preening calmly, then stops, slowly turns its head towards the camera and gives a long, suspicious side-eye, one eye narrowed, leaning back slightly, holding the look for several seconds. Vertical 9:16 framing, the parrot in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-cutout-bulldog-boss",
    shows: "A cut-out bulldog in a tie leans back in an office chair with paws behind its head, looking very pleased.",
    tags: ["boss", "in control", "everything handled", "smug", "relaxed", "automated", "confident"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a French bulldog wearing a red tie, with a slightly rough hand-cut white edge like a sticker, leans back in a black leather office chair with both front paws behind its head, rocking gently and looking very pleased with itself, then gives a slow satisfied nod. Behind it, a still photo of a bright minimal city office with large windows. Vertical 9:16, the top fifth of the frame plain bright window for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-11-26-pov-kitten-jaw-drop",
    shows: "A grey kitten looks at a tablet, its jaw slowly drops and it leans back in shock.",
    tags: ["shocked", "surprised", "results", "cannot believe", "jaw drop", "traffic", "numbers went up"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-11-26",
    prompt:
      "Photorealistic funny meme video. A fluffy grey kitten sits on a sofa cushion in front of a tablet propped up against a pillow, the screen glowing softly. The kitten leans in, its eyes widen, its mouth slowly drops open in disbelief, and at about 6 seconds it leans all the way back in shock and looks at the camera. Vertical 9:16 framing, the kitten in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts. No readable screen content, no text, no captions, no logos, no watermark.",
  },
  // Batch 3, 2026-12-03: 5 new reaction characters (the hedgehog remade after a check: a jump cut).
  {
    id: "2026-12-03-pov-otter-clapping",
    shows: "A sea otter floating on its back claps its paws excitedly and squeals with joy.",
    tags: ["celebrating", "great news", "excited", "it worked", "win", "first sale", "happy"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-03",
    prompt:
      "Photorealistic funny meme video. A sea otter floats on its back in calm, sparkling blue water on a sunny day, holding its paws on its chest. It looks at the camera, its eyes widen, and at about 4 seconds it starts clapping its little paws together excitedly again and again, wiggling with joy. Vertical 9:16 framing, the otter in the lower two thirds, the top fifth of the frame calm water for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-03-pov-alpaca-unimpressed",
    shows: "An alpaca in a small knitted scarf chews slowly and stares at the camera, totally unimpressed, then turns away.",
    tags: ["unimpressed", "not again", "same old advice", "boring", "heard it before", "deadpan", "really?"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-03",
    prompt:
      "Photorealistic funny meme video. A fluffy cream-coloured alpaca wearing a small red knitted scarf stands in a green meadow with soft hills behind it. It stares straight into the camera with a flat, deadpan, unimpressed face, chewing slowly from side to side. At about 6 seconds it blinks once, very slowly, and turns its head away from the camera as if it has heard enough. Vertical 9:16 framing, the alpaca's head and neck in the lower two thirds, the top fifth of the frame plain soft sky for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-03-pov-hedgehog-blanket-burrow",
    shows: "A hedgehog peeks at a glowing laptop, then burrows under a small blanket until only its face peeks out.",
    tags: ["avoiding it", "procrastinating", "hiding from tasks", "monday", "too much to do", "nope", "overwhelmed"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-03",
    prompt:
      "Photorealistic funny meme video. A small round hedgehog sits on a soft grey sofa cushion. On its right an open laptop stands still, its screen glowing softly with no readable content; on its left a small knitted light blue blanket lies loosely bunched up on the cushion. The hedgehog looks at the laptop screen, its nose twitching, then at about 5 seconds it turns away, pushes its head under the edge of the blanket and slowly burrows in, the blanket rising over its back, until only its little face peeks out from under the blanket, looking at the camera. The laptop and the camera do not move. Vertical 9:16 framing, the hedgehog in the lower two thirds, the top fifth of the frame calm and empty for a caption added later. One continuous shot, no cuts, the same angle from start to end. No readable screen content, no text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-03-pov-red-panda-arms-up",
    shows: "A red panda turns, sees something, and rears up on its hind legs with both arms raised in surprise.",
    tags: ["surprised", "wait what", "shocked", "sudden", "plot twist", "did not see that coming", "alarm"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-03",
    prompt:
      "Photorealistic funny meme video. A red panda sits on a wooden platform among green leaves, munching calmly. At about 4 seconds it turns its head, freezes, then rears up onto its hind legs and throws both front arms up wide above its head in surprise, holding the pose with its mouth slightly open, staring at the camera. Vertical 9:16 framing, the red panda in the lower two thirds, the top fifth of the frame soft green blur for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-03-pov-cutout-duck-headphones",
    shows: "A cut-out duck in big headphones bobs its head happily to music, eyes half closed, in the zone.",
    tags: ["in the zone", "focused", "vibing", "flow", "while it runs", "no stress", "deep work"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-03",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a white duck wearing large black over-ear headphones, with a slightly rough hand-cut white edge like a sticker, bobs its head up and down in rhythm, eyes half closed, completely in the zone, swaying a little from side to side. Behind it, a still photo of a calm, sunlit home office with plants. At about 6 seconds it does a small happy wiggle with its whole body and keeps bobbing. Vertical 9:16, the duck in the lower two thirds, the top fifth of the frame plain bright wall for a caption added later. One continuous shot, no cuts. No text, no captions, no logos, no watermark.",
  },
  // Batch 4, 2026-12-04: 5 new cut-out reaction characters (the bunny and the fox remade after a check).
  {
    id: "2026-12-04-pov-cutout-tortoise-finally",
    shows: "A cut-out tortoise waits very still, then slowly raises both front legs high in triumph.",
    tags: ["finally", "results at last", "patience paid off", "it worked", "slow and steady", "worth the wait", "long game"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-04",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a small tortoise, with a slightly rough hand-cut white edge like a sticker, sits in the lower two thirds of the frame on a still photo of a sunny green lawn, facing the camera, blinking slowly, perfectly patient, as if it has been waiting a very long time. At about 5 seconds it slowly stretches its neck up and raises both front legs high in the air in triumph, holding the pose with a proud little wiggle of its head until the end. Vertical 9:16, the top fifth of the frame plain soft blue sky for a caption added later. One continuous shot, no cuts. Quiet natural outdoor sound only, no music, no dialogue, no speech. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-04-pov-cutout-koala-wakes-up",
    shows: "A cut-out koala dozes off at a desk, head nodding, then jolts awake in shock and stares at the camera.",
    tags: ["monday morning", "overslept", "deadline", "wake up call", "forgot", "wait what", "panic"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-04",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a fluffy grey koala, with a slightly rough hand-cut white edge like a sticker, sits behind a small plain wooden desk with one white coffee mug on it, in the lower two thirds of the frame. Behind it, a still photo of a plain pale office wall in soft daylight. Its eyes are closed and its head slowly nods down, dozing. At about 5 seconds it jolts awake: its head snaps up, its eyes and mouth open wide in shock, and it stares straight at the camera, frozen, until the end. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. Quiet natural sound only, no music, no dialogue, no speech. No screens, no text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-04-pov-cutout-chicken-panic",
    shows: "A cut-out hen flaps and dashes back and forth in a panic in front of a desk piled with paper, then freezes and stares at the camera.",
    tags: ["panic", "deadline", "too much to do", "rush", "chaos", "everything at once", "stressed"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-04",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a brown hen, with a slightly rough hand-cut white edge like a sticker, in front of a small wooden desk piled high with blank white paper, in the lower two thirds of the frame. Behind it, a still photo of a plain pale yellow wall. The hen flaps its wings frantically and dashes left and right in front of the desk, beak open, a few feathers flying, in full panic. At about 6 seconds it suddenly stops in the middle, faces the camera with wide eyes, frozen, while one small feather floats slowly down beside it. The hen stays the same size and fully in frame the whole time. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. Natural clucking and flapping sounds only, no music, no dialogue, no speech. No writing on the paper, no text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-04-pov-cutout-bunny-slow-turn-b",
    shows: "A cut-out bunny stops nibbling a leaf and very slowly turns its head to stare at the camera in pure dread, the leaf still hanging from its mouth.",
    tags: ["one small change", "oh no", "dread", "uh oh", "last minute request", "here we go again", "scope creep"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-04",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a small grey-and-white bunny with long upright ears, with a slightly rough hand-cut white edge like a sticker, sits side-on in the lower half of the frame, nibbling a small green leaf. Behind it, a still photo of a plain soft lilac wall. At about 3 seconds it stops chewing, the leaf still in its mouth, and over two full seconds it slowly turns its head towards the camera until it stares straight into the lens with wide eyes, frozen in pure dread, the leaf hanging from its mouth, and holds that stare to the end. Its long ears stay upright the whole time, and it stays the same bunny, the same size, in the same spot; only its head turns. Static camera. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. Quiet natural sound only, no music, no dialogue, no speech. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-04-pov-cutout-fox-smug-squint",
    shows: "A cut-out fox slowly turns to the camera, narrows its eyes into a smug squint and gives a sly grin and a slow nod.",
    tags: ["smug", "told you so", "they copied you", "confident", "nailed it", "too cool", "they noticed"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-04",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a red fox, with a slightly rough hand-cut white edge like a sticker, sits in the lower two thirds of the frame, its head turned a little to the side, calm and still. Behind it, a still photo of a plain warm orange wall. At about 4 seconds it slowly turns its head to look straight at the camera, narrows its eyes into a long, smug, knowing squint, and the corners of its mouth curl up into a sly grin; it holds the smug look and gives one slow little nod. It stays the same fox, the same size, in the same spot the whole time. Static camera. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. Quiet natural sound only, no music, no dialogue, no speech. No text, no captions, no logos, no watermark.",
  },
  // Batch 5, 2026-12-08: 3 new cut-out reaction characters, each with a loud call of its own (no quiet clips).
  {
    id: "2026-12-08-pov-cutout-goose-honk",
    shows: "A cut-out white goose stands calmly, then stretches its neck at the camera and honks loudly three times, wings half up.",
    tags: ["back off", "do not touch my work", "angry", "client asks for a discount", "protective", "not today", "how dare you"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-08",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a white farm goose with an orange beak, with a slightly rough hand-cut white edge like a sticker, stands in the lower two thirds of the frame facing the camera, on a still photo of a pale green park lawn. For the first 3 seconds it stands calm and still. At about 3 seconds it stretches its long neck straight toward the camera, opens its beak wide and honks loudly three times, its wings half raised, glaring, then holds the angry stare to the end. It always faces the camera. Vertical 9:16, the top fifth of the frame plain soft sky for a caption added later. One continuous shot, no cuts. Natural sound: three loud goose honks. No music, no dialogue, no speech. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-08-pov-cutout-sheep-baa",
    shows: "A cut-out sheep chews calmly, stops, and lets out one long, loud, fed-up baa straight at the camera.",
    tags: ["fed up", "monday", "not again", "another meeting", "same question again", "deadpan", "over it"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-08",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a fluffy white sheep with a white face, head and shoulders, with a slightly rough hand-cut white edge like a sticker, sits in the lower two thirds of the frame facing the camera, on a still photo of a plain soft yellow wall. For the first 3 seconds it slowly chews with a blank, bored face. At about 3 seconds it stops chewing, opens its mouth wide and lets out one long, loud, fed-up baaa straight at the camera, then closes its mouth and stares flatly to the end. It always faces the camera. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. Natural sound: chewing, then one long loud sheep baa. No music, no dialogue, no speech. No text, no captions, no logos, no watermark.",
  },
  {
    id: "2026-12-08-pov-cutout-donkey-laugh",
    shows: "A cut-out donkey listens calmly, then throws its head up and brays loudly like it is laughing hysterically, teeth showing.",
    tags: ["that is hilarious", "you thought", "nice try", "laughing", "cannot stop laughing", "joke", "lol"],
    durationMs: 10000,
    costUsd: 0.7,
    madeOn: "2026-12-08",
    prompt:
      "Funny meme video in a cut-out collage style: a photo cut-out of a grey donkey, head and shoulders, with a slightly rough hand-cut white edge like a sticker, in the lower two thirds of the frame facing the camera, on a still photo of a plain soft blue wall. For the first 3 seconds it looks at the camera calmly, big ears up. At about 3 seconds it throws its head up, curls its lips to show its big teeth and brays loudly over and over like it is laughing hysterically, then drops its head back facing the camera, still grinning, to the end. It always faces the camera. Vertical 9:16, the top fifth of the frame plain wall for a caption added later. One continuous shot, no cuts. Natural sound: loud donkey braying. No music, no dialogue, no speech. No text, no captions, no logos, no watermark.",
  },
];

export function povClipById(id: string): AiPovClip | null {
  return AI_POV_LIBRARY.find((clip) => clip.id === id) ?? null;
}

/**
 * Takes that were paid for but not kept (too weak to read in the corner box,
 * wrong physics...), so the spend shown is the real one.
 */
export type AiRejectedTake = { id: string; madeOn: string; costUsd: number; why: string };

export const AI_REJECTED_TAKES: readonly AiRejectedTake[] = [
  { id: "2026-11-21-pov-smug-hamster", madeOn: "2026-11-21", costUsd: 0.7, why: "a blank stare, no smug side-eye" },
  { id: "2026-11-21-pov-smug-hamster-sideeye", madeOn: "2026-11-21", costUsd: 0.7, why: "still no readable side-eye (hamster eyes too small); remade as 2026-11-21-pov-smug-pug-sideeye" },
  { id: "2026-11-19-slackline-clouds", madeOn: "2026-11-19", costUsd: 0.56, why: "the walker was too small to see the wobble; remade closer as 2026-11-19-slackline-wobble" },
  { id: "2026-11-26-pov-goat-spreadsheet-panic", madeOn: "2026-11-26", costUsd: 0.7, why: "the closed laptop showed a brand logo and changed colour; remade as 2026-11-26-pov-goat-laptop-shut" },
  { id: "2026-11-26-pov-penguin-victory-dance", madeOn: "2026-11-26", costUsd: 0.7, why: "no visible dance; remade as 2026-11-26-pov-penguin-happy-dance" },
  { id: "2026-11-26-domino-spiral", madeOn: "2026-11-26", costUsd: 0.56, why: "only a few dominoes fell, no chain reaction" },
  { id: "2026-11-26-rooftop-skateboard-gap", madeOn: "2026-11-26", costUsd: 0.56, why: "the skater never jumped the gap, so no danger moment" },
  { id: "2026-11-27-rooftop-gap-jump", madeOn: "2026-11-27", costUsd: 0.56, why: "the gap between the roofs never showed, so no danger moment; remade as 2026-11-27-rooftop-gap-jump-b" },
  { id: "2026-11-27-rooftop-gap-jump-b", madeOn: "2026-11-27", costUsd: 0.56, why: "good take, but rooftop parkour is a copyable risk the platforms restrict (UNSAFE words); not used" },
  { id: "2026-12-03-puzzle-completes-itself", madeOn: "2026-12-03", costUsd: 0.56, why: "gaps were still open at the end and a glowing ring swept over the puzzle; remade as 2026-12-03-puzzle-last-piece" },
  { id: "2026-12-03-puzzle-last-piece", madeOn: "2026-12-03", costUsd: 0.56, why: "the three gaps never filled and the loose pieces showed letters; replaced by 2026-12-03-paper-uncrumples" },
  { id: "2026-12-03-cup-tower-carry", madeOn: "2026-12-03", costUsd: 0.56, why: "the cup tower bent like a rubber tube; remade as 2026-12-03-box-stack-carry" },
  { id: "2026-12-03-box-stack-carry", madeOn: "2026-12-03", costUsd: 0.56, why: "the stack went from five boxes to three, boxes appeared and vanished; replaced by 2026-12-03-mug-table-edge" },
  { id: "2026-12-03-pov-hedgehog-blanket-hide", madeOn: "2026-12-03", costUsd: 0.7, why: "a jump at 6.6 s: the hedgehog was suddenly under the blanket and the laptop changed sides; remade as 2026-12-03-pov-hedgehog-blanket-burrow" },
  { id: "2026-12-04-fogged-window-wipe", madeOn: "2026-12-04", costUsd: 0.56, why: "the fog never cleared, the board behind stayed blurred and the hand came in from odd places; replaced by 2026-12-04-gift-box-glow-reveal" },
  { id: "2026-12-04-phone-buzz-edge", madeOn: "2026-12-04", costUsd: 0.56, why: "the camera jumped at 5 s (a cut) and the phone never reached the edge; remade as 2026-12-04-phone-buzz-edge-b" },
  { id: "2026-12-04-latte-to-the-brim", madeOn: "2026-12-04", costUsd: 0.56, why: "no real will-it-spill moment, the milk jug jumped at 5.7 s and the sound was almost silent; replaced by 2026-12-04-water-glass-dome" },
  { id: "2026-12-04-digging-almost-gold", madeOn: "2026-12-04", costUsd: 0.56, why: "the quitter's tunnel touched its gold (the story broke) and the figures were tiny; remade as 2026-12-04-digging-almost-gold-b" },
  { id: "2026-12-04-pov-cutout-bunny-slow-turn", madeOn: "2026-12-04", costUsd: 0.7, why: "the turn took a third of a second and the upright ears became lop ears (another rabbit); remade as 2026-12-04-pov-cutout-bunny-slow-turn-b" },
  { id: "2026-12-04-pov-cutout-fox-sunglasses", madeOn: "2026-12-04", costUsd: 0.7, why: "the sunglasses never slid down, nothing happened; replaced by 2026-12-04-pov-cutout-fox-smug-squint" },
  { id: "2026-12-08-ball-circles-rim", madeOn: "2026-12-08", costUsd: 0.56, why: "the ball rose up through the bottom of the net at 0.6-1.5 s (the prompt said it came in from below); remade as 2026-12-08-ball-circles-rim-b" },
];
