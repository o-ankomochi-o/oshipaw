// SYNTHETIC text for the demo pets: the rescuer's account and a few questions and comments.
// Written by hand for this prototype. The pets are invented, so these histories are invented too;
// the pages label them as demo content. Nothing here comes from a real listing.
// Some sections are left out on purpose, to show how a gap looks and how a visitor can ask.

export const SEED_ABOUT = {
  "demo-01": {
    story: "Biscuit was handed over by a family who moved to a flat that does not allow dogs. He came with his bowl, his lead and a rope toy. We know his whole history: he lived with them from a puppy and was never on the street.",
    health: "Healthy. Vaccinated, dewormed and neutered before he came to us. No medicine.",
    character: "Friendly with everyone he meets. He pulls on the lead for the first five minutes of a walk and then settles.",
    likes: "His rope toy, which he carries to visitors. Boiled chicken. He does not like carrots and leaves them in the bowl.",
  },
  "demo-02": {
    story: "Mochi was found alone in a car park drain after heavy rain. A security guard heard her and called us. She was about four weeks old. We do not know what happened to her mother or the rest of the litter.",
    health: "Dewormed. Not vaccinated yet: she had a cold when she arrived and the vet asked us to wait until she reached full weight. The cold has cleared. Her first vaccine is due this month.",
    likes: "Wet kitten food, and sleeping inside a slipper.",
  },
  "demo-03": {
    story: "Kopi lived outside a coffee shop for about three years. The owner fed him, and when the shop closed nobody was left to do it. A regular customer brought him to us. Before the coffee shop, nothing is known.",
    health: "He limps on his back left leg. The vet thinks it is an old injury that healed badly, probably from a car. It does not seem to hurt him, but he tires on long walks and will not be a running dog. He takes a joint supplement with his dinner, about RM40 a month. Vaccinated, dewormed and neutered.",
    character: "Calm and slow to trust. He watches new people from a distance for a few days and then decides. He has never snapped at anyone here. He is nervous of brooms.",
    likes: "A chew after his walk, then the sunny spot by the gate.",
  },
  "demo-04": {
    story: "Luna came from a house with eleven cats after the owner went into hospital. The neighbours asked for help. All eleven were in fair condition. Nine have found homes; Luna and one brother are still here.",
    health: "Healthy. Vaccinated, dewormed and spayed. Her coat needs brushing twice a week or it mats.",
    character: "Loud. She yawns and talks at the same time. She likes people more than other cats.",
  },
  "demo-05": {
    story: "Teh is one of six puppies born under a workshop. The mother is a street dog who is fed by the workers; she has since been spayed and returned there. Four of the litter have been adopted.",
    health: "Vaccinated (first two rounds) and dewormed. Too young to be spayed; we ask adopters to do it at six months and can help with the cost.",
    character: "The boldest of the litter. Chews everything.",
    likes: "Anything she is not supposed to have. Shoes, mainly.",
  },
  "demo-06": {
    story: "Oyen walked into a hawker stall every evening for leftovers. The stall owner could not keep him and asked us to take him before the stall moved. He was about five months old and had clearly been around people all his life.",
    health: "Vaccinated and dewormed. Not neutered yet: it is booked, and the cost is part of what fans are paying for. He had ear mites when he came in; treated and gone.",
    character: "Sleeps a great deal. Greets people by sitting on their feet.",
    likes: "Fried fish, which he is no longer given. He has accepted dry food with some complaint.",
  },
  "demo-07": {
    story: "Pandan was left in a carrier at our gate with a note that gave her name and age and nothing else. We have not been able to find who left her.",
    health: "Healthy. Vaccinated, dewormed and spayed. She was overweight on arrival and has lost about half a kilo on measured meals.",
    character: "Shy. She hid for her first two weeks and now sits in the quiet room by the window and watches birds. She lets people she knows stroke her, on her terms.",
  },
  "demo-08": {
    story: "Rusty belonged to an elderly man for eight years. When his owner died, the family could not take a dog. He arrived with his vet book, so his history is complete.",
    health: "Vaccinated, dewormed and neutered. He has lost four teeth to age and eats softened food. His heart and joints were checked on arrival and are fine for his age. At eight he may need more vet visits than a young dog, and we tell every adopter that.",
    character: "Settled and quiet. He was one person's dog and attaches to one person here too.",
    likes: "A blanket that came with him. Slow walks. Softened kibble with a little broth.",
  },
  "demo-09": {
    story: "Sesame was bought as a kitten and handed to us two months later because a child in the home turned out to be allergic. He has never been outside.",
    health: "Vaccinated and dewormed. Not neutered yet because of his age.",
    character: "Follows people from room to room and talks the whole time.",
    likes: "A wand toy with feathers. He will play until he falls over.",
  },
  "demo-10": {
    story: "Milo is from an unplanned litter of a family's pet Labrador. The family kept the mother and asked us to find homes for the puppies. The adoption fee covers his vaccinations.",
    health: "Dewormed. Not vaccinated yet: he is eight weeks old and his first vaccine is next week.",
    likes: "Being carried. Water bowls, which he stands in.",
  },
  "demo-11": {
    story: "Nala was caught in a council round-up of street dogs and was due to be put down. A volunteer took her out on the last day. She was about a year old. Nothing is known before that.",
    health: "Healthy now. She had a skin infection and was very thin when she came; both took about two months to put right. Vaccinated, dewormed and spayed.",
    character: "Afraid of men in uniform and of loud vehicles, and very gentle otherwise. She has been here longer than any other dog. People pass her by because she is plain and black, and for no other reason we can see.",
    likes: "Other dogs. She is happiest in a group.",
  },
  "demo-12": {
    story: "Kaya and Roti were found together in a cardboard box beside a bakery, which is where their names come from. They were about two months old. They have not been apart since, and we would like them to go to one home.",
    health: "We are not sure what they had before they came, so both are being treated as unvaccinated and start their course this month. No illness seen in three months here.",
    character: "They sleep in one pile. They hide from standing adults and come out when visitors sit on the floor.",
  },
};

// Joint live sessions (web/js/live.js). No link is given: an invented session must not point at a real channel.
// at: days from now (negative = past), hour of day.
export const SEED_LIVES = [
  { id: "seed-live-1", title: "December visit: four who are still waiting", days: -22, hour: 20, petIds: ["demo-03", "demo-06", "demo-12", "demo-11"],
    note: "Forty minutes from the yard and the cat room.",
    recap: "Kopi did his walk on camera and lay down in the sun halfway through, as promised. Oyen slept through his part. Kaya and Roti came out after ten minutes when the volunteer sat on the floor. Nala met two new dogs. We answered eleven questions; the most asked was about Kopi's leg, and the answer is now on his page." },
  { id: "seed-live-2", title: "January visit: the long-waiters", days: 8, hour: 20, petIds: ["demo-03", "demo-11", "demo-07", "demo-01"],
    note: "We will walk round the yard, then go to the quiet room for Pandan. Send questions before the day and we will start with the ones most people want answered." },
];
// [session id, days ago, fan id, text, ids of others who voted]
export const SEED_LIVE_QUESTIONS = [
  ["seed-live-2", 3, "demo-fan-6", "Can we see how Kopi walks on his bad leg?", ["demo-fan-7", "demo-fan-1", "demo-visitor-1"]],
  ["seed-live-2", 2, "demo-visitor-2", "What would Nala need from a new home?", ["demo-fan-0"]],
  ["seed-live-2", 1, "demo-fan-2", "Does Biscuit still carry his rope toy to everyone?", []],
];

// [pet id, days ago, fan id, kind, text, answer or null, days ago the answer was given]
export const SEED_TALK = [
  ["demo-03", 20, "demo-fan-6", "question", "Does his leg hurt him? Can he still go on walks?", "It does not seem to. He walks twice a day, about twenty minutes each, and lies down when he has had enough. The vet saw him again last month and did not change anything.", 19],
  ["demo-03", 12, "demo-fan-7", "question", "Has he lived with other dogs?", "Not in a home that we know of. Here he shares a yard with two others and mostly ignores them.", 11],
  ["demo-03", 2, "demo-visitor-1", "question", "Is he all right with small children?", null, 0],
  ["demo-03", 1, "demo-fan-7", "comment", "Day 100 is nearly here. Still rooting for you, Kopi.", null, 0],
  ["demo-06", 9, "demo-fan-6", "question", "When is he being neutered?", "The vet has him booked for the 20th. We will post an update when he is back.", 8],
  ["demo-06", 3, "demo-fan-8", "comment", "The sitting-on-feet thing is exactly what my old cat did.", null, 0],
  ["demo-11", 6, "demo-visitor-2", "question", "Why has she waited so long?", "We wish we knew. Black dogs are passed over more often, here and everywhere. She is one of the easiest dogs we have.", 5],
  ["demo-07", 4, "demo-visitor-3", "question", "What does she like to eat?", null, 0],
];
