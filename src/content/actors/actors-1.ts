import type { ActorDefinition } from "./actor-types";

export const actors1 = {
  cat: {
    flavor:
      "A town cat who has heard every adventurer's story twice. Nobody remembers who taught it to talk.",
    charClass: "warrior",
    profile: { userName: "Cat", race: "cat" },
    baseStats: { level: 1 },
    dialogues: {
      greet: "Meow. I take it this isn't the first time you've talked to a cat.",
    },
  },
  chickpea: {
    flavor:
      "A black cat who naps on the warm stones near Danny's door. She has opinions about everyone, and keeps most of them.",
    charClass: "rogue",
    profile: { userName: "Chickpea", race: "blackCat" },
    baseStats: { level: 1 },
    dialogues: {
      greet: "Mrrp. You smell like adventure, and a little like fish. Mostly fish.",
      quests: "Mrrp. Bring me what I asked for and you'll have something of mine. Maybe.",
    },
    quests: ["chickpeas-fish"],
  },
  dog: {
    flavor:
      "A loyal hound who greets every traveler at the gate. Its tail has never once stopped wagging.",
    charClass: "warrior",
    profile: { userName: "Dog", race: "dog" },
    baseStats: { level: 1 },
    dialogues: { greet: "Woof. Woof. Greetings adventurer!" },
  },
  trista: {
    state: { catchable: false },
    flavor:
      "The Crab Warden of the shore. She has watched the tides for years and knows every crab by its pinch.",
    charClass: "rogue",
    profile: {
      userName: "Trista",
      face: { texture: "face-1", tint: "0xFFFFFF" },
      hair: { texture: "hair-4", tint: "0x886666" },
      gender: "female",
      race: "human",
    },
    behaviors: { guard: {} },
    baseStats: { level: 50 },
    abilities: { "1": "waterball" },
    equipment: {
      handLeft: "spear",
      handRight: null,
      helmet: "crabHat",
      accessory: null,
      armor: "linenRobe",
      pants: "rawhidePants",
      boots: "crabWalkers",
    },
    dialogues: {
      greet:
        "Greetings, traveler! I am <strong>Trista</strong>, the Crab Warden, guardian of these shores. Be sure to join our <a target='_blank' href='https://discord.com/invite/yadDyqpb6D'>Discord</a> channel for updates. Looking for more info about the game? Check out our <a target='_blank' href='https://aether.onrender.com/items'>Wiki</a>.",
      quests:
        "Your readiness and willingness to confront these quests warms my heart, noble adventurer. Remember, the journey itself is as valuable as the destination. The sea watches over you, and with each trial you overcome, you shall forge your legend in the annals of this realm.",
      shop: "Ah, my tools of the sea are myriad. Also, you can sell me things by dragging them in to my shop.",
      home: "You can set your home here so that when you die, you respawn by the campfire.  Pretty convenient, huh?",
    },
    quests: ["crab-catching", "crab-claws", "fish-spearing", "find-tudwick"],
    shop: [
      { item: "shortBow", stock: 1 },
      { item: "linenGloves", stock: 1 },
      { item: "linenRobe", stock: 1 },
      { item: "rawhidePants", stock: 1 },
    ],
    home: { x: 1496, y: 2028 },
  },
  sergio: {
    state: { catchable: false },
    flavor:
      "Once the keeper of a great river valley, until the killer plants overran it. He still plans its revival.",
    charClass: "cleric",
    profile: {
      userName: "Sergio",
      face: { texture: "face-1" },
      hair: { texture: "hair-5", tint: "0x553355" },
      whiskers: { texture: "whiskers-3", tint: "0x553355" },
      gender: "male",
      race: "human",
    },
    behaviors: { guard: {} },
    baseStats: { level: 50 },
    equipment: {
      handLeft: "katar",
      handRight: "katar",
      helmet: null,
      accessory: null,
      armor: "ironPlate",
      pants: "rawhidePants",
      boots: "leatherBoots",
    },
    dialogues: {
      greet:
        "Greetings, traveler! I am Sergio, the former keeper of this once-great river valley. The killer plants have overrun its beauty, but I still believe in its revival.",
      quests:
        "Understanding the intricacies of these plants holds the key to restoring the valley's lost splendor. Help me to gather samples and I'll reward you.",
      shop: "Check out my gardener's wares to equip yourself. Let's bring life back to this forgotten land!",
      home: "Please, make yourself at home.",
    },
    quests: ["orchid-gathering", "weed-wacker", "big-momma", "talk-derek"],
    shop: [
      { item: "spikes", stock: 1 },
      { item: "staff", stock: 1 },
      { item: "tomahawk", stock: 1 },
      { item: "mediumHpPotion", stock: 10 },
    ],
    home: { x: 1554, y: 664 },
  },
  tudwick: {
    state: { catchable: false },
    flavor:
      "A shirtless forest ranger who gave up on conventions long ago. He knows every trail in the eastern woods.",
    charClass: "warrior",
    profile: {
      userName: "Tudwick",
      face: { texture: "face-2", tint: "0xFFFFFF" },
      whiskers: { texture: "whiskers-2", tint: "0xFFFFFF" },
      tint: "0x888888",
      hair: { texture: "hair-1", tint: "0xFFFFFF" },
      gender: "male",
      race: "human",
    },
    behaviors: { guard: {} },
    baseStats: { level: 50 },
    equipment: {
      handLeft: "shortBow",
      handRight: null,
      helmet: "tudwicksCap",
      accessory: null,
      gloves: "linenGloves",
      armor: null,
      pants: "rawhidePants",
      boots: "leatherBoots",
    },
    dialogues: {
      greet:
        "Well, well, well, look who stumbled into my neck of the woods. I'm <strong>Tudwick</strong>, the forest ranger who defies the conventions of shirts and embraces the wildness of nature. What brings you here, brave traveler? ",
      quests:
        "Ah, still interested, are ya? Well, I've got some intriguing tasks lined up for you, perfect for an adventurous soul like yourself.",
      shop: "Behold! I've gathered a curious collection of forest finds on my woodland wanderings. Feast your eyes upon these treasures I've stumbled upon. Who knows? You might find them rather handy on your own journey.",
      home: "These woods make a great home.",
    },
    quests: ["slime-roundup", "slime-eggs", "hornet-hunting", "find-lynne"],
    shop: [
      { item: "rawhideBoots", stock: 1 },
      { item: "barkShield", stock: 1 },
      { item: "dagger", stock: 1 },
      /* For anyone who sold the dodge they started with */
      { item: "dodge", stock: 1 },
      { item: "rawhide", stock: 4, chance: 0.4 },
      { item: "leatherScrap", stock: 2, chance: 0.25 },
      { item: "linenScrap", stock: 4, chance: 0.4 },
      { item: "silkScrap", stock: 2, chance: 0.2 },
    ],
    home: { x: 253, y: 581 },
  },
  lynne: {
    state: { catchable: false },
    flavor:
      "A filmmaker chasing the perfect nature documentary. The wildlife keeps attacking her crew, and her.",
    charClass: "rogue",
    profile: {
      userName: "Lynne",
      face: { texture: "face-1", tint: "0xFFFFFF" },
      hair: { texture: "hair-1", tint: "0xDD6644" },
      gender: "female",
      race: "human",
    },
    behaviors: { guard: {} },
    baseStats: { level: 50 },
    equipment: {
      handLeft: null,
      handRight: "scythe",
      helmet: null,
      accessory: null,
      gloves: "linenGloves",
      armor: "theMossmanProphecy",
      pants: "rawhidePants",
      boots: "rawhideBoots",
    },
    dialogues: {
      greet:
        "My name is <strong>Lynne</strong>.  I am trying to film a nature documentary out here, but the critters keep attacking me.",
      quests:
        "In these woods, good production assistants don't grow on trees. Sure, I've got some jobs for you.",
      shop: "Some useful goods here. I take gold.",
      home: "Please make your self at home.",
    },
    quests: ["raccoon-hunting", "grape-finding", "hawkwing-hunting", "shrooms"],
    shop: [
      { item: "scythe", stock: 1 },
      { item: "rawhideCoat", stock: 1 },
    ],
    home: { x: 442, y: 567 },
  },
} as const satisfies Readonly<Record<string, ActorDefinition>>;
