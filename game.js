'use strict';
// ZGEN — a text adventure. World data first, engine below. Runs in the browser (index.html) and in Node (test.js).
const MAX = 125, CARRY = 6, PACK = 8;
const DIR = { n: 'n', north: 'n', s: 's', south: 's', e: 'e', east: 'e', w: 'w', west: 'w', ne: 'ne', northeast: 'ne', nw: 'nw', northwest: 'nw', se: 'se', southeast: 'se', sw: 'sw', southwest: 'sw', u: 'u', up: 'u', d: 'd', down: 'd', upstairs: 'u', downstairs: 'd', in: 'in', inside: 'in', out: 'out', outside: 'out' };
Object.setPrototypeOf(DIR, null); // so typing "constructor" is just an unknown word
const DNAME = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest', u: 'up', d: 'down', in: 'in', out: 'out' };
const ZW = new Set('zombie zombies walker walkers undead horde crowd soldiers driver creature monster'.split(' '));
const ZOMBIE = { id: 'zombie', name: 'zombie', zombie: true };
let S, out, tags, ctx = '', pending = null, sounds = []; // pending: a yes/no question waiting for an answer
// Routine confirmations recede (shown dim); everything else is plain unless the caller labels it.
const DIM = /^(.+: )?(Taken|Dropped|Done|Closed|Removed|Opened)\.|^(You can't|You don't|You already|You are carrying too much|You are not wearing|There is nothing here|There are no zombies|I don't know the word|You wait\.|It is already|Nobody answers|That won't budge|Which direction|Take what|Drop what|Open what|Read what|Put what|Use what|Talk to whom)/;
const ask = (q, yes) => { pending = yes; say(q, 'hint'); };
const say = (s, c) => { tags.push(c || ctx || (DIM.test(s) ? 'dim' : '')); return out.push(s); };
const sfx = n => sounds.push(n);
const buzz = () => { if (vis('phone') && S.f.phone_on) sfx('ding'); }; // a phone notification, if you can hear your phone
const aw = (k, p) => { if (!S.f['s_' + k]) { S.f['s_' + k] = 1; S.score += p; sfx('ding2'); } };
const cap = s => s[0].toUpperCase() + s.slice(1);
const ids = loc => Object.keys(items).filter(i => S.at[i] === loc);
const isOpen = i => !!S.f['o_' + i];
const val = v => (typeof v === 'function' ? v() : v);
function vis(i) {
  const a = S.at[i];
  if (a === S.room || a === 'inv' || a === 'worn') return true;
  if (a && a.startsWith('in:')) { const c = a.slice(3); return vis(c) && isOpen(c); }
  return false;
}
const powered = r => !!(S.f.power || rooms[r].gen); // the pier guard's generator outlives the grid
const charging = () => !!(S.f.plugged && powered(S.f.plugged) && S.at.phone === S.f.plugged && S.at.charger === S.f.plugged);
const lit = () => !!(S.f.phone_on && S.bat > 0 && vis('phone'));
const fullName = () => (S.name ? S.name + ' ' : '') + 'Torres'; // Mom is M. Torres
function setName(raw) { // what the player calls themselves; blank is fine
  const n = String(raw).replace(/^\s*(my name is|call me|i am|i['’]?m)\s+/i, '').replace(/[^\p{L}\p{N}' -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
  S.name = n === n.toLowerCase() ? n.replace(/(^|[ -])\p{L}/gu, c => c.toUpperCase()) : n;
}
const phoneTime = () => { const m = 400 + S.moves * 2, h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };

const TEXTS = [ // [move it arrives, line]
  [0, '  Dani (6:31 AM): "anyone elses feed completely cooked rn??"'],
  [10, '  Dani (6:52 AM): "bro my neighbor just BIT the mailman. this is not a bit."'],
  [10, '  Kai (6:55 AM): "ok but why is everyone walking like that"'],
  [30, () => '  Dani (7:38 AM): "' + (S.name ? S.name.toLowerCase() + '?? ' : '') + 'im ok. locked in my uncles garage. DO NOT go outside. group chat is chaos"'],
  [45, '  Kai (8:07 AM): "is the wifi down for anyone else??"'],
  [45, '  You to Dani (8:09 AM): "where are you" [Not Delivered]']
];
function phoneScreen() {
  if (!S.f.phone_on) return 'The screen is black. (TURN ON PHONE.)';
  let t = `Lock screen: ${phoneTime()}.  Battery: ${S.bat}%${charging() ? ' (charging)' : ''}.\n`;
  t += '\nMESSAGES\n  Mom (5:12 AM): "They called me in early. The hospital is chaos, something is going around. Lock the door and stay home. I will call you. Eat something."\n';
  t += TEXTS.filter(x => S.moves >= x[0]).map(x => val(x[1]) + '\n').join('');
  if (S.moves >= 30) t += `  Group chat "The Girlies and Kevin": 212 unread.${S.moves >= 70 ? ' Nobody has posted for almost an hour.' : ''}\n`;
  if (S.f.alert) {
    S.f.pass = 1;
    t += '\nEMERGENCY ALERT - MILLBROOK COUNTY\n  A Level Five contagion outbreak is underway. Do not approach infected persons. Do NOT go to the hospital.\n  Government evacuation sites are open to all civilians:\n' +
      '   1) PIER 9 HARBOR - ferry to Haven Island, a secure, self-sufficient settlement. Show the gate officer the boarding pass on this phone.\n' +
      '   2) BUNKER HALCYON - Mount Kestrel. A deep shelter stocked for years. Enter through the old mine tunnel. Keycard and keypad code are held at the Ranger Station.\n' +
      '   3) FORT MARROW AIRFIELD - helicopter extraction to the fleet. Fire a signal flare from the helipad.\n  [QR] FERRY BOARDING PASS - ' + fullName().toUpperCase() + ' - saved to this phone.';
  } else t += '\n(No new alerts.)';
  return t;
}

// ---------------------------------------------------------------- ROOMS
const rooms = {
  bedroom: { name: 'Your Bedroom', outlet: 1, x: { e: 'hall' },
    desc: () => (S.moves < 5 ? 'It is 6:40 on a Friday morning. ' : '') + 'Your room is a mess: clothes on the floor, a ring light on the desk, an unmade bed, and a poster of a band you claim to like ironically. A doorway leads east to the upstairs hall. A window looks out over the street.',
    scn: { 'window street': () => S.moves < 20 ? 'Maple Street looks normal. An SUV is parked crooked at the curb with its door hanging open. Somewhere a dog is barking.' : 'A man in a bathrobe is walking down the middle of Maple Street with his head at the wrong angle. This is not a normal Friday.',
      'clothes floor pile': 'Mostly clean. Probably.', 'desk ring light lamp': () => S.f.power ? 'The ring light is still on. You fell asleep mid-scroll. Again.' : 'The ring light is dark now. Even it has given up.', 'bed': 'You had maybe four hours in it.', 'poster band': 'They broke up before you were born. You know every word.' } },
  hall: { name: 'Upstairs Hall', x: { w: 'bedroom', e: 'bathroom', d: 'living' },
    desc: 'A narrow hallway lined with family photos. Your bedroom is to the west, the bathroom to the east, and the stairs lead down.',
    scn: { 'photos photo pictures family': 'You at every age, mostly mid-complaint. Mom is hardly in any of them. She was the one holding the camera.', 'stairs staircase': 'Carpeted. Creaky on the fourth step.' } },
  bathroom: { name: 'Bathroom', outlet: 1, x: { w: 'hall' },
    desc: 'A small bathroom with a mirror, a tub with a shower curtain printed with tiny avocados, and a medicine shelf. The hall is back to the west.',
    scn: { 'mirror': 'Dark circles, bed hair. You have looked worse for school.', 'tub bath shower curtain': 'Tiny smiling avocados. Mom chose it.', 'sink toilet shelf': 'Two toothbrushes in a cup. Yours is dry.' } },
  living: { name: 'Living Room', outlet: 1, x: { u: 'hall', e: 'kitchen', s: () => S.f.barricade ? 'The couch is jammed against the front door from the inside. Try the garage, or PULL the couch back.' : 'front_yard', out: () => S.f.barricade ? 'The couch is jammed against the front door from the inside. Try the garage, or PULL the couch back.' : 'front_yard' },
    desc: 'A couch, a coffee table with three remotes, and a TV on the wall. The front door is to the south, the kitchen is east, and the stairs go up.',
    scn: { 'table coffee remotes remote': 'Three remotes. None of them turns on the TV. The button on the TV does.', 'window curtains': () => S.f.barricade && S.moves >= 30 ? 'Through the curtain you see a dark shape bumping slowly into your porch railing.' : 'The front yard looks empty. For now.' } },
  kitchen: { name: 'Kitchen', outlet: 1, x: { w: 'living', e: 'garage' },
    desc: () => 'A tidy kitchen. Mom cleans when she is worried. A fridge in the corner ' + (S.f.power ? 'hums' : 'sits silent') + ', covered in magnets. A dish rack sits by the sink. The living room is west and a door east leads to the garage.',
    scn: { 'sink dishes counter': 'One coffee cup in the sink, still half full. She left in a hurry.', 'door back window': 'The back window shows the fence and nothing else.' } },
  garage: { name: 'Garage', outlet: 1, x: { w: 'kitchen', sw: 'front_yard', out: 'front_yard' },
    desc: 'A cluttered one-car garage. Your Corolla sits dead in the middle. You left the dome light on again. A workbench runs along one wall. The big door is rolled up halfway, letting daylight in from the southwest. The kitchen is west.',
    scn: { 'car corolla hatchback': 'The battery is dead, the tire is flat, and Maple Street is a parking lot anyway. Walking it is.', 'workbench bench': 'Tools, jars of screws, and a toolbox. Dad\'s old stuff.', 'door garage': 'Rolled up halfway. You could duck out to the southwest.' } },
  front_yard: { name: 'Front Yard', x: { n: () => S.f.barricade ? 'You barricaded the front door from the inside. Try the garage.' : 'living', in: () => S.f.barricade ? 'You barricaded the front door from the inside. Try the garage.' : 'living', ne: 'garage', s: 'maple' },
    desc: 'A small lawn that your mom insists on calling "curb appeal". The front door is to the north, the garage to the northeast, and Maple Street is south. There is a small mailbox here.',
    scn: { 'lawn grass yard': 'Short and green. Mom mows it on Sundays.', 'door house': 'The front door leads north into the living room.' } },
  maple: { name: 'Maple Street', x: { n: 'front_yard', w: 'porch', e: 'quik', s: 'main_st' },
    desc: 'A quiet suburban street of identical houses, each with an identical lawn. Your house is to the north. Mrs. Alvarez\'s porch is west, the Quik-Stop stands on the corner to the east, and Main Street runs south. An abandoned SUV sits crooked in the road, door open, its radio murmuring.',
    scn: { 'suv car': 'Keys in the ignition, engine dead, and a half-eaten breakfast burrito on the dash. Whoever was driving did not come back.', 'houses house street': 'All the curtains are drawn.' } },
  porch: { name: "Mrs. Alvarez's Porch", x: { e: 'maple' },
    desc: 'A neat porch with a welcome mat that says BLESS THIS MESS, three potted plants, and a locked front door with a curtained window. Maple Street is east.',
    scn: { 'mat plants plant': 'The plants are thriving. Mrs. Alvarez has never missed a watering.', 'window curtain curtains': 'The curtain twitches. Someone is watching you.' } },
  quik: { name: 'Quik-Stop', outlet: 1, x: { w: 'maple', out: 'maple', n: 'stockroom' },
    desc: () => (S.f.power ? 'A brightly lit' : 'A dim') + ' convenience store with rows of chips, a coffee machine, and a rack of energy drinks. The checkout counter is abandoned. A door behind it leads north to the stockroom. The street is west.',
    scn: { 'counter register checkout': 'The register drawer is open and empty. A lottery ticket lies next to it, half-scratched.', 'chips snacks shelves rack': 'Most of it is still here. Nobody had time to loot.', 'coffee machine': () => S.f.power ? 'The coffee machine is still on. The glass pot is cold.' : 'The coffee machine is dead. The glass pot is cold.' } },
  stockroom: { name: 'Quik-Stop Stockroom', dark: 1, x: { s: 'quik' },
    desc: 'A cramped stockroom with cases of soda stacked to the ceiling and a metal shelf. The only way out is south.',
    scn: { 'cases soda boxes': 'Cases of off-brand cola.', 'shelf': 'A metal shelf with a few odds and ends.' } },
  main_st: { name: 'Main Street', x: { n: 'maple', w: 'cafe', e: 'hardware', s: 'square' },
    desc: 'Millbrook\'s one "downtown" street: brick storefronts, a vape shop that used to be a bank, and banners for a street fair that won\'t be happening. Maple Street is north. The Brew Haha Cafe is to the west, Handy Hank\'s Hardware to the east, and Town Square lies south.',
    scn: { 'banners banner fair': 'FALL FESTIVAL - COME ONE, COME ALL. Not anymore.', 'shops storefronts vape bank': () => S.f.power ? 'Nobody inside. The OPEN signs are all still on.' : 'Dark windows and dead OPEN signs.' } },
  cafe: { name: 'Brew Haha Cafe', outlet: 1, x: { e: 'main_st', out: 'main_st' },
    desc: 'An overpriced cafe with mismatched thrift-store chairs, a chalkboard menu, and a sign: "WIFI: espresso123". Half-drunk drinks sit on every table. The door is east.',
    scn: { 'menu chalkboard board': 'Today\'s special: Pumpkin Spice Everything. The last item is crossed out and replaced with "RUN".', 'tables table chairs chair': 'Half-finished oat-milk lattes and a phone left face-down. Whoever sat here left fast.', 'sign wifi': () => S.f.power ? 'You try the password. Connected! Then nothing loads.' : 'The password still works. The wifi does not.' } },
  hardware: { name: "Handy Hank's Hardware", outlet: 1, x: { w: 'main_st', out: 'main_st' },
    desc: 'Narrow aisles of paint, pipe fittings, and bins of screws. A pegboard of tools covers the back wall. The door is west.',
    scn: { 'pegboard tools wall': 'Hammers, wrenches, everything for a normal weekend.', 'aisles paint bins screws': 'Paint and screws. Nothing you need today.' } },
  square: { name: 'Town Square', x: { n: 'main_st', w: 'pharmacy', e: 'police', s: 'hospital', se: 'riverside', sw: 'mall', nw: 'park', ne: 'ramp' },
    desc: 'The heart of Millbrook: a dry fountain and a statue of Founder Josiah Millbrook, wearing a traffic cone. A sign reads WELCOME TO MILLBROOK - POP. 14,208 (someone has crossed out the number). Main Street is north. The pharmacy is west, the police station east, and St. Brigid\'s Hospital south. Roads lead southeast to the river, southwest to the Galleria mall, northwest to Greenwood Park, and northeast to the Route 9 on-ramp.',
    scn: { 'statue josiah founder cone': 'Founder Josiah Millbrook, 1802-1871, topped with a traffic cone. Somebody puts it back every time the town takes it down.', 'fountain': 'Dry since the budget cuts.', 'sign': 'WELCOME TO MILLBROOK - POP. 14,208. The number has been scratched out and replaced with a question mark.' } },
  pharmacy: { name: 'Millbrook Pharmacy', x: { e: 'square', out: 'square' },
    desc: 'Shelves of cold medicine, greeting cards, and seasonal candy that has been on sale since August. The pharmacy counter is at the back. The square is east.',
    scn: { 'counter pharmacy shelf shelves': 'A shelf of pickup bags labeled in neat handwriting.', 'cards candy': 'A whole rack of Get Well Soon.' } },
  police: { name: 'Police Station', x: { w: 'square', out: 'square', d: () => S.f.evid ? 'evidence' : 'The evidence room door at the foot of the stairs is shut tight: reinforced steel, with a heavy lock.' },
    desc: 'The station lobby is ransacked: overturned chairs, a front desk, and a bulletin board of faded notices. A stairwell leads down to the evidence room. The square is west.',
    scn: { 'desk front': 'A sign-in sheet. The last name on it is from four this morning.', 'board bulletin notices': 'A lost cat, a stolen bike, a bake sale. Across all of it, in fresh marker: IF YOU ARE BITTEN, STAY OUTSIDE.', 'stairs stairwell': 'The stairs go down to a steel door.' } },
  evidence: { name: 'Evidence Room', dark: 1, x: { u: 'police' },
    desc: 'Rows of metal shelves, evidence bags, and labeled boxes. Everything the Millbrook PD ever confiscated is down here, mostly illegal fireworks. The stairs go up.',
    scn: { 'shelves shelf boxes bags': 'Labeled evidence bags. Mostly illegal fireworks, a lot of vapes, and a flare gun case in the corner.' } },
  hospital: { name: "St. Brigid's Hospital Lobby", x: { n: 'square', e: 'staff', w: 'ward' },
    desc: 'The sliding doors are stuck open. Overturned gurneys, scattered clipboards, and a lot of dark stains on the white floor. A sign points east to STAFF ONLY, and the ward wing is west. The square is north.',
    scn: { 'gurney gurneys gurneys': 'Empty. The straps on one of them have been torn through.', 'clipboards clipboard': 'Patient notes, from around midnight: "Fever. Aggression. Tried to bite triage nurse." The last line is underlined.', 'sign': 'STAFF ONLY, with an arrow east.', 'stains stain floor': 'You look away.' } },
  staff: { name: 'Nurses\' Staff Room', outlet: 1, x: { w: 'hospital', out: 'hospital' },
    desc: 'A break room with a mini-fridge, a corkboard, and a row of lockers. One locker has your mom\'s name on it, in her handwriting. The lobby is west.',
    scn: { 'fridge': 'Someone\'s lunch has a label: "DO NOT TOUCH, DEBRA".', 'corkboard board': 'Staff roster, a flyer for a pizza party. "Mandatory fun."', 'lockers': 'A row of gray lockers. Your mom\'s is easy to spot: it has a sticker of you at age six.' } },
  ward: { name: "St. Brigid's Ward", x: { e: 'hospital' },
    desc: 'A long ward of curtained beds, most of them empty. One is not. Charts hang from rails, an IV stand lies on its side, and the emergency lights buzz overhead. The lobby is east.',
    scn: { 'beds bed curtains curtain': 'You check the occupied bed from a safe distance. Then you stop checking.', 'charts chart': 'Every chart ends with the same underlined word: BITTEN.', 'iv stand': 'The bag is long empty.', 'figure body delgado': 'A man in a police uniform, half out of bed, very still. His badge is missing; it must have fallen.' } },
  mall: { name: 'Galleria Mall Atrium', x: { ne: 'square', e: 'electronics', w: 'sports', s: 'foodcourt' },
    desc: 'The mall is eerily quiet. The skylights spill light onto a frozen escalator and a fountain filled with pennies and one abandoned stroller. Zap! Electronics is east, Sports Depot is west, and the food court is south. The exit to the square is northeast.',
    scn: { 'fountain pennies': 'Years of pocket change, gone green.', 'escalator': 'Stopped. A shopping bag sits halfway up.', 'stroller': 'Empty. There is a blanket on the floor beside it.', 'skylights skylight': 'Clear blue sky. It is a nice day out there.' } },
  electronics: { name: 'Zap! Electronics', outlet: 1, x: { w: 'mall', out: 'mall' },
    desc: () => (S.f.power ? 'Walls of TVs, all showing the same emergency broadcast on a dozen different brands.' : 'Walls of dead TVs, each reflecting your own tired face.') + ' A demo table displays gadgets. The mall atrium is west.',
    scn: { 'tvs tv television': () => S.f.power ? 'The same newscaster, in a dozen different color profiles. She has stopped blinking.' : 'Dark screens. You can see yourself in them, which is worse.', 'table demo gadgets': 'Smartwatches, earbuds, drones, and one extremely loud speaker.' } },
  sports: { name: 'Sports Depot', x: { e: 'mall', out: 'mall' },
    desc: 'Aisles of team jerseys, treadmills, and camping gear. A wall of hockey sticks and baseball bats lines the back. The mall atrium is east.',
    scn: { 'jerseys jersey': 'Millbrook Millers, home and away.', 'treadmill treadmills': () => S.f.power ? 'One is still running, very slowly, with nobody on it.' : 'All stopped.', 'camping gear tents': 'A display tent. Somebody has slept in it.' } },
  foodcourt: { name: 'Galleria Food Court', outlet: 1, x: { n: 'mall', w: 'arcade' },
    desc: () => 'A wide food court ringed by shuttered stalls: a pizza counter, a noodle bar, and a smoothie place called Just Kale It. Trays and chairs are scattered everywhere. The atrium is north and an arcade ' + (S.f.power ? 'glows' : 'sits dark') + ' to the west.',
    scn: { 'stalls stall pizza noodle noodles': 'All shuttered, except the noodle bar, which has been recently disturbed.', 'trays chairs tables': 'Chairs on their sides, trays on the floor. People ran.', 'smoothie kale': 'Just Kale It. The blender is the only thing nobody has touched.' } },
  arcade: { name: 'Galaxy Warp Arcade', outlet: 1, x: { e: 'foodcourt' },
    desc: () => 'A dim arcade of dead cabinets, one of which ' + (S.f.power ? 'still blinks INSERT COIN in cheerful green' : 'sits dark, its INSERT COIN long gone') + '. Prize tickets spill from a busted machine like a paper waterfall. The food court is east.',
    scn: { 'cabinets cabinet games': 'Racing games, light-gun games, and a claw machine.', 'tickets ticket': 'Thousands of them. Finally enough for the plastic vampire fangs.', 'claw plush': 'A claw machine full of plush zombies. They were cuter yesterday.' } },
  riverside: { name: 'Riverside Walk', x: { nw: 'square', e: 'harbor', n: 'skate' },
    desc: 'A jogging path along the slow, brown Millbrook River. Gulls scream overhead. Harbor Road continues east toward the docks, and the Millbrook Skate Park is just north. A road leads northwest back to the square.',
    scn: { 'river water': 'Slow and brown. A single running shoe floats past.', 'gulls gull birds': 'They are the loudest thing in town.', 'path': 'It follows the river east to the docks.' } },
  skate: { name: 'Millbrook Skate Park', x: { s: 'riverside', se: 'harbor' },
    desc: 'Concrete bowls, rails, and a half-pipe covered in layers of graffiti. The park is empty. The river path is south, and a gap in the fence leads southeast to Harbor Road.',
    scn: { 'bowl bowls rails rail halfpipe ramp': 'Dozens of tags, a few memorial ones. You remember kids learning to kickflip here. You never did.', 'graffiti tags': 'Tags layered on tags. One says "STAY WEIRD". Another, newer: "THEY\'RE COMING".' } },
  harbor: { name: 'Harbor Road', x: { w: 'riverside', nw: 'skate', e: 'pier_gate' },
    desc: 'A wide road lined with shipping containers, closed seafood shacks, and a rusted chain-link fence. The smell of salt and something worse hangs in the air. The river path is west, a gap in the fence leads northwest to the skate park, and the Pier 9 gate is east.',
    scn: { 'containers container': 'Stacked three high, with narrow gaps between them.', 'fence chain link': 'The fence is dented in places, as if someone pushed against it. Hard.' } },
  pier_gate: { name: 'Pier 9 Gate', outlet: 1, gen: 1, x: { w: 'harbor', e: () => S.f.gate ? 'pier' : 'The gate is shut. The guard shakes his head. "Pass first."' },
    desc: 'A steel gate topped with razor wire guards the entrance to Pier 9. A grim-faced guard in a hi-vis vest watches from behind a barrier, a clipboard in one hand and a rifle slung over his shoulder. A generator chugs beside the barrier, with a spare outlet on its side. Beyond the gate you can see the pier, and a white ferry waiting. Harbor Road is west.',
    scn: { 'gate fence wire barrier': () => S.f.gate ? 'The gate is open. Beyond it, the pier.' : 'A heavy steel gate with razor wire. Behind it, the pier and the boat.', 'ferry boat pier': 'You can see it from here: a white ferry with a red stripe, engines idling.', 'clipboard': 'A manifest of names. Yours is not on it. Yet.', 'generator outlet': 'The guard\'s generator, chugging away. Its spare outlet still has juice, even when nothing else in town does.' } },
  pier: { name: 'Pier 9', x: { w: 'pier_gate' },
    desc: 'A long wooden pier stretches into the gray water. A white ferry, the SEA HAVEN, idles at the end. Weary survivors sit on duffel bags, and a deckhand waves people up a gangway. The gate is west.',
    scn: { 'survivors people crowd': 'Maybe fifty people, quiet and exhausted. Some are crying. Some are asleep standing up.', 'gangway deckhand': 'A deckhand in an orange vest, ticking names off a list. "Keep it moving," he says, gently.', 'water': 'Cold and dark. The far shore is just a smudge.' } },
  park: { name: 'Greenwood Park', x: { se: 'square', n: 'trailhead', e: 'pond' },
    desc: 'A big, shady park with a playground, picnic tables, and a duck pond to the east. A trail leads north toward Mount Kestrel. A road goes southeast to the town square.',
    scn: { 'playground swings swing slide': 'The swings are still moving, slightly.', 'pond ducks duck': 'Not a duck in sight.', 'tables picnic': 'A backpack, a flask, a sandwich with one bite out of it.' } },
  pond: { name: 'Duck Pond', x: { w: 'park' },
    desc: 'A scummy pond with a leaning bench and a shopping cart poking out of the water like a shipwreck. No ducks. The park is west.',
    scn: { 'trolley cart': 'Every pond has one. Nobody knows how. Nobody ever will.', 'bench': 'A plaque reads: IN MEMORY OF GERALD, WHO FED THE DUCKS. Gerald is not here either.', 'water ducks duck': 'Something ripples once, far out. Probably a fish.' } },
  trailhead: { name: 'Kestrel Trailhead', x: { s: 'park', n: 'switchback' },
    desc: 'A gravel lot and a wooden signboard where the trail begins. Mount Kestrel looms to the north, gray rock and dark pine. The park is south.',
    scn: { 'sign signboard board map': 'KESTREL TRAIL - RANGER STATION 1.2 MI. Someone has added: "HALCYON, GO LEFT AT THE MINE" in marker, and someone else has tried to scribble it out.', 'mountain mount kestrel': 'Gray rock above dark forest. There is a green roof partway up.' } },
  switchback: { name: 'Switchback Trail', x: { s: 'trailhead', e: 'lookout', n: () => S.f.ranger ? 'ranger' : 'The Ranger Station door at the top of the trail is locked, a heavy dead-bolt.' },
    desc: 'The trail zigzags up the mountainside through dark pines. At the top stands a stout log building with a green roof: the Ranger Station. A weathered sign hangs on its door. A wooden lookout platform juts from the slope to the east. The trailhead is south.',
    scn: { 'pines trees pine': 'Close together and very dark underneath.', 'building station roof': 'A log cabin with a green roof, the Ranger Station. Its door is shut.' } },
  lookout: { name: 'Kestrel Lookout', x: { w: 'switchback' },
    desc: 'A wooden platform above the treeline with a coin-op telescope and a view of all of Millbrook: the river, the mall, and thin smoke rising in three places. The trail is west.',
    scn: { 'telescope': 'It wants a dollar, but the coin slot is broken and it works anyway. You find your street, then your house. Nothing is moving there.', 'view town smoke': 'Three columns of smoke: downtown, the hospital, and somewhere near your street.' } },
  ranger: { name: 'Ranger Station', outlet: 1, x: { s: 'switchback', n: 'mine' },
    desc: 'A cozy cabin with a woodstove, a wall map of Mount Kestrel, and a gun rack, empty. A desk sits under the window. A dark doorway leads north into the old mine tunnel. The door south leads back to the trail.',
    scn: { 'map wall': 'Mount Kestrel, hand-drawn: trails, the old Kestrel Mine, and a mark labeled "H" deep in the mountain, circled twice.', 'stove woodstove': 'Still faintly warm.', 'desk window': 'Neat and squared away, apart from the logbook.', 'rack gun': 'Empty.' } },
  mine: { name: 'Old Mine Tunnel', dark: 1, x: { s: 'ranger', n: 'bunker_door' },
    desc: 'A long, timber-braced tunnel descending into the mountain. Rusted rails run along the floor, and the air is cold and smells of stone. The tunnel continues north. The ranger station is south.',
    scn: { 'rails rail track': 'Rusty narrow-gauge mine rails.', 'timber beams braces': 'Black with age.' } },
  bunker_door: { name: 'Halcyon Gate', x: { s: 'mine', n: () => S.f.swiped && S.f.coded ? 'END_BUNKER' : 'The blast door is sealed.' },
    desc: 'The tunnel ends in a perfectly smooth concrete wall, in the middle of which is a massive steel blast door, three feet thick, with a green HALCYON logo. Beside it is a keypad and a card slot, both glowing patiently. The tunnel leads south.',
    scn: { 'door blast': () => S.f.swiped && S.f.coded ? 'The door stands open. Warm light spills from inside.' : 'A gigantic blast door. There is no handle on this side.', 'logo halcyon': 'A green HALCYON logo, a stylized bird. "Peace for generations," it says.' } },
  ramp: { name: 'Route 9 On-Ramp', x: { sw: 'square', e: 'afgate' },
    desc: 'Cars are jammed bumper to bumper up the ramp, doors open, engines dead. A stranded sedan sits in the middle with its trunk open. A road sign points east to FORT MARROW AIRFIELD. The town square is southwest.',
    scn: { 'cars car sedan': 'Abandoned. Doors open. A child\'s drawing is taped to a back window.', 'sign': 'FORT MARROW AIRFIELD - EAST. A hastily painted arrow adds "FLY OUT!"', 'trunk': 'Empty apart from a spare tire and a lot of dust.' } },
  afgate: { name: 'Fort Marrow Gate', x: { w: 'ramp', e: () => S.f.chain ? 'hangar' : 'A heavy chain with a padlock the size of your fist holds the gate shut.' },
    desc: 'A chain-link gate, topped with barbed wire, closes off the airfield. A thick chain and padlock secure it. Beyond, you can see an open hangar and a helipad. The on-ramp is west.',
    scn: { 'gate fence wire': 'Chain-link, ten feet high, with barbed wire along the top.', 'airfield hangar helipad': 'Through the fence you see a big hangar and a helipad beyond it. Nothing moves.' } },
  hangar: { name: 'Hangar 3', x: { w: 'afgate', e: 'helipad' },
    desc: 'A vast hangar with a high ceiling, crates of equipment, and a jeep with its door hanging open. Open bay doors to the east lead to the helipad. The gate is west.',
    scn: { 'crates crate equipment': 'Military crates, stamped and sealed.', 'jeep': 'The key is in the ignition and the battery is flat. Somebody left the radio on.' } },
  helipad: { name: 'Helipad', x: { w: 'hangar' },
    desc: 'A broad concrete pad painted with a big white H. Beyond it, a fence, then fields. The sky is huge and empty. The hangar is west.',
    scn: { 'pad h helipad': 'A big white H. Waiting.', 'sky': 'Huge and empty. No helicopters. Yet.', 'fence fields': 'Dry grass, gold in the sun, all the way to the trees.' } }
};

// ---------------------------------------------------------------- ITEMS
const items = {
  phone: { n: 'your phone', al: 'phone telephone smartphone iphone cell mobile screen pass boarding evac messages message texts flashlight torch', at: 'bedroom', lst: () => S.at.charger === 'bedroom' ? 'Your phone sits on the nightstand, plugged in to its charger.' : 'Your phone sits on the nightstand.',
    d: () => 'Your phone, in a cracked rose-gold case covered in stickers. ' + phoneScreen(),
    on: { switchon: () => { if (S.bat <= 0) return 'Nothing happens. It is dead.'; if (S.f.phone_on) return 'It is already on.'; S.f.phone_on = 1; return 'The screen lights up.'; }, switchoff: () => { S.f.phone_on = 0; return 'The screen goes dark. Battery saved.'; }, use: () => 'Your phone, in a cracked rose-gold case. ' + phoneScreen() } },
  charger: { n: 'a phone charger', al: 'charger cable cord charging', at: 'bedroom', lst: '', d: 'A white wall charger with a frayed cable you have been meaning to replace since 2022. It only works where there is an outlet and power.', on: { use: () => { V.plug.fn(null, null, {}); return true; } } },
  hoodie: { n: 'an oversized hoodie', al: 'hoodie sweatshirt sweater hood', at: 'bedroom', wear: 1, armor: 1, lst: 'An oversized hoodie hangs off the desk chair.',
    d: 'Heather gray, enormous, and thick enough to count as armor. "TOUCH GRASS" is printed on one sleeve. That is now the plan.' },
  backpack: { n: 'a backpack', al: 'backpack bag pack rucksack', at: 'bedroom', lst: 'Your backpack slumps in the corner.', cont: 1, open: 1, pts: ['pack', 1], d: 'A sturdy backpack covered in enamel pins. It holds about eight things.', on: { use: () => 'Try PUT something IN the backpack.' } },
  airpods: { n: 'a pair of earbuds', al: 'airpods earbuds earphones buds headphones case', at: 'bedroom', lst: 'A pair of earbuds sits on the desk.', d: 'Your earbuds. The case is at 3%.',
    on: { wear: () => 'You pop them in. The world goes silent. You would not hear anything coming. You take them out.' } },
  firstaid: { n: 'a first-aid kit', al: 'first aid kit firstaid medkit', at: 'bathroom', lst: 'A first-aid kit sits on the shelf.', pts: ['kit', 2], d: 'A red plastic box with a white cross. Bandages, antiseptic, tape. Enough for one good patch-up.',
    on: { use: () => healKit('firstaid', 2) } },
  note: { n: 'a sticky note', al: 'note sticky paper', at: 'kitchen', lst: 'A sticky note is stuck to the fridge door.', read: 1, pts: ['note', 2],
    d: 'In Mom\'s handwriting: "Kiddo - I didn\'t want to wake you. It\'s bad at work, worse than they\'re saying. If you can\'t reach me, I\'ll leave word in my locker in the staff room. There\'s pad thai in the fridge. Eat it. Love you. - Mom xx"' },
  fridge: { n: 'the fridge', al: 'fridge refrigerator', at: 'kitchen', lst: '', fixed: 1, cont: 1, d: 'A stainless-steel fridge covered in magnets.' },
  drink: { n: 'an energy drink', al: 'drink energy can gnarly blue', at: 'in:fridge', eat: 'You crack it open and drink it in one go. Your heart does a drum solo. You feel capable of anything.', heal: 1, d: 'A neon blue can of GNARLY BLUE energy. "Not recommended for anyone."' },
  padthai: { n: 'some leftover pad thai', al: 'pad thai leftover leftovers food takeout container', at: 'in:fridge', eat: 'Cold, glorious, and strangely emotional. A little of Mom in every bite. You feel better.', heal: 1, d: 'Mom\'s pad thai, in a container labeled "EAT ME" in her handwriting.' },
  knife: { n: 'a kitchen knife', al: 'knife kitchen blade', at: 'kitchen', lst: 'A kitchen knife is in the dish rack.', wp: { msg: 'You jab the knife into the zombie\'s skull, hard. It drops, but not before it grabs you.', risk: 1 }, d: 'A sharp chef\'s knife. Close-quarters, risky.',
    on: { tape: () => makeSpear() } },
  tv: { n: 'the TV', al: 'tv television news screen', at: 'living', lst: '', fixed: 1, d: 'A big flat-screen TV, currently off.',
    on: { switchon: () => { if (!S.f.power) return 'You press the power button. Nothing. The power is out.'; aw('tv', 3); return 'The TV blinks on mid-sentence. A news anchor with a crooked tie is reading from paper, because the teleprompter has died: "- repeat, a Level Five contagion event is in progress in Millbrook County. Remain indoors. Do not approach anyone showing signs of aggression, fever, or an unusual gait. A map flashes with three glowing pins: PIER 9 HARBOR, MOUNT KESTREL, FORT MARROW AIRFIELD. Boarding passes for the ferry have been sent to every phone in the county." The anchor looks off-camera, goes pale, and the feed cuts to a test pattern.'; }, switchoff: () => 'You switch it off. The silence is worse.', use: () => items.tv.on.switchon() } },
  couch: { n: 'the couch', al: 'couch sofa', at: 'living', lst: '', fixed: 1, d: 'A large, deep couch that has seen too many movie marathons. It looks heavy enough to block a door.',
    on: { use: () => barricade(), push: () => barricade(), pull: () => { if (!S.f.barricade) return 'It is already where it belongs.'; S.f.barricade = 0; return 'You drag the couch back across the floor. The front door is accessible again.'; } } },
  frontdoor: { n: 'the front door', al: 'door front', at: 'living', lst: '', fixed: 1, d: () => S.f.broken ? 'Split down the middle and hanging off one hinge. The front yard is south.' : 'Your front door. Mom locked it on her way out, but it opens from the inside. The front yard is south.', on: { push: () => barricade(), open: () => 'It opens from the inside. Go south.' } },
  bat: { n: 'a baseball bat', al: 'bat baseball aluminum club', at: 'garage', lst: 'A baseball bat leans against the wall.', pts: ['weapon', 3], wp: { msg: 'You swing the bat with everything you have. The zombie\'s head snaps sideways and it goes down. Quiet again.' }, d: 'A dented aluminum bat, bruised from many seasons of Little League. Reassuringly heavy.' },
  toolbox: { n: 'a toolbox', al: 'toolbox box tool tools', at: 'garage', lst: 'A red toolbox sits on the workbench.', fixed: 1, cont: 1, d: 'A dented red metal toolbox with a rusty latch.' },
  crowbar: { n: 'a crowbar', al: 'crowbar pry bar', at: 'in:toolbox', pts: ['crowbar', 2], wp: { msg: 'You bring the crowbar down hard on the zombie. It stops moving.' }, d: 'A heavy steel crowbar. Good for prying open things. Or skulls.', on: { use: () => { const d = ['edoor', 'rdoor'].find(vis); return d ? items[d].on.pry() : 'Nothing here needs prying. (You can also ATTACK a zombie with it.)'; } } },
  mailbox: { n: 'the mailbox', al: 'mailbox mail box', at: 'front_yard', lst: '', fixed: 1, cont: 1, d: 'A small mailbox with a flag. The flag is up.' },
  leaflet: { n: 'a leaflet', al: 'leaflet pamphlet flyer brochure paper', at: 'in:mailbox', read: 1, pts: ['leaflet', 2],
    d: 'COUNTY OFFICE OF EMERGENCY PREPAREDNESS - "BE READY, MILLBROOK!" In the event of a Level Five emergency, three shelters will open:\n  1. HAVEN ISLAND (via Pier 9 Harbor) - ferry service. Your phone will receive a digital boarding pass.\n  2. BUNKER HALCYON, Mount Kestrel - entrance through the old mine tunnel. Park rangers hold the access codes.\n  3. FORT MARROW AIRFIELD - helicopter extraction. Signal with a flare at the helipad.\nPlease do not call the number on this leaflet; it is not staffed and never was.' },
  suvradio: { n: 'the SUV radio', al: 'radio suv', at: 'maple', lst: '', fixed: 1, d: 'The SUV\'s radio is on, murmuring.', on: { listen: () => { aw('radio', 2); return 'You lean into the SUV. A calm voice repeats on a loop: "Evacuation sites are OPEN. Pier 9 Harbor. Bunker Halcyon, Mount Kestrel. Fort Marrow Airfield. Remain calm. Rangers hold the Halcyon codes. A boarding pass for the ferry has been sent to your phone. Remain calm."'; } } },
  mrs: { n: 'Mrs. Alvarez', al: 'mrs alvarez woman lady neighbor door', at: 'porch', lst: '', fixed: 1, d: 'You can just see her face in the gap of the curtain: elderly, worried, and very much alive.',
    on: { talk: () => mrsTalk(), knock: () => mrsTalk(), give: b => mrsGive(b), open: () => 'Locked, and chained on the inside. From behind it: "Don\'t come in, mi amor! Talk to me through the window."' } },
  biscuit: { n: 'Biscuit the corgi', al: 'biscuit dog corgi', at: 'nowhere', lst: 'Biscuit the corgi trots along at your heels.', always: 1, fixed: 1, d: 'A rotund corgi with the confidence of a much larger dog. His tail is a blur.',
    on: { pet: () => 'You scratch behind his ears. Biscuit exhales with his whole body.', talk: () => 'Biscuit sits and listens like you are the most interesting person alive.' } },
  water: { n: 'a bottle of water', al: 'water bottle', at: 'quik', lst: 'A bottle of water sits on the counter.', eat: 'You drink all of it. You had not noticed how thirsty you were.', d: 'A plastic bottle of spring water, cold.' },
  chips: { n: 'a bag of chips', al: 'chips bag snack crunchos', at: 'quik', lst: 'A bag of FLAMIN\' HOT CRUNCHOS sits on a shelf.', eat: 'You crunch through them. Your fingers are now radioactive orange.', heal: 1, d: 'FLAMIN\' HOT CRUNCHOS. The bag is huge. The flavor is "mostly red".' },
  bank: { n: 'a power bank', al: 'power bank battery portable charger powerbank', at: 'stockroom', lst: 'A portable power bank lies on a shelf.', pts: ['bank', 2], d: () => S.f.bankUsed ? 'A drained power bank.' : 'A chunky ChargeBuddy portable battery. The little lights say it is full.',
    on: { use: () => usePower('bank') } },
  bandage: { n: 'a box of adhesive bandages', al: 'bandage bandages bandaid box adhesive', at: 'pharmacy', lst: 'A box of adhesive bandages is on the floor.', d: 'A box of adhesive bandages. Enough for one patch job.', on: { use: () => healKit('bandage', 1) } },
  pills: { n: "Mrs. Alvarez's prescription bag", al: 'pills bag prescription alvarez medicine meds digoxin', at: 'pharmacy', lst: 'A paper bag on the pickup shelf is stapled shut and labeled ALVAREZ, ROSA.', pts: ['pills', 3], d: 'A white paper bag stapled shut: ALVAREZ, ROSA - DIGOXIN, 0.125MG. Heart medication, taken daily. That is Mrs. Alvarez, your neighbor.' },
  hammer: { n: 'a claw hammer', al: 'hammer claw', at: 'hardware', lst: 'A claw hammer hangs on the pegboard.', pts: ['weapon', 3], wp: { msg: 'You bring the hammer down on the zombie. It stops moving.' }, d: 'A solid claw hammer. Better than nothing.' },
  cutters: { n: 'a pair of bolt cutters', al: 'bolt cutters boltcutters cutters', at: 'hardware', lst: 'A pair of bolt cutters hangs on the pegboard.', pts: ['cutters', 2], d: 'Heavy-duty bolt cutters with red rubber handles. For when a padlock stands between you and the future.', on: { use: () => vis('chain') ? items.chain.on.cut() : 'There is nothing here to cut.' } },
  latte: { n: 'a cold oat latte', al: 'latte coffee oat cup', at: 'cafe', lst: 'A cold oat latte sits on a table.', eat: 'Lukewarm, over-sweet, and absolutely worth it.', d: 'An oat milk latte, half-finished, with heart latte art long gone.' },
  nightstick: { n: 'a nightstick', al: 'nightstick baton club', at: 'police', lst: 'A nightstick lies on the front desk.', pts: ['weapon', 3], wp: { msg: 'You crack the nightstick across the zombie\'s skull. It drops.' }, d: 'A standard-issue police baton. Solid, and comforting to hold.' },
  flaregun: { n: 'a flare gun', al: 'flare gun flaregun signal', at: 'evidence', lst: 'A bright orange flare gun sits in an evidence bag tagged "EXHIBIT 14B: SPRING BREAK, PIER 9".', pts: ['flare', 4], d: 'A bright orange flare gun, already loaded. Evidence tag: "Exhibit 14B". The sort of thing a pilot would see for miles.',
    on: { fire: () => fireFlare(), use: () => fireFlare() } },
  locker: { n: "your mom's locker", al: 'locker mom moms mothers', at: 'staff', lst: '', fixed: 1, cont: 1, d: 'A gray metal locker with "MOM (M. TORRES, RN)" on a label, and a sticker of you at age six, missing a front tooth.' },
  momnote: { n: "Mom's note", al: 'note mom moms letter paper', at: 'in:locker', read: 1, pts: ['mom', 6],
    d: 'On a torn piece of chart paper, in her handwriting: "Kiddo - they are evacuating staff and families to Pier 9. A boat to Haven Island. I\'m going with the convoy. Find me there. My phone is dead because I forgot my charger, as always. I love you. Eat something. - Mom." There is a lipstick kiss in the corner.' },
  speaker: { n: 'a Bluetooth speaker', al: 'speaker bluetooth boombox boomblast', at: 'electronics', lst: 'A BoomBlast Bluetooth speaker sits on the demo table, fully charged.', pts: ['speaker', 2],
    d: () => S.f.spk ? 'The BoomBlast is blasting a slowed-and-reverb track at ear-splitting volume.' : 'A chunky BoomBlast Bluetooth speaker. Rated for "outdoor stadium use". It is probably loud enough to wake the dead. Literally.',
    on: { use: () => items.speaker.on.switchon(), switchon: () => { S.f.spk = 1; S.f.spk_t = 0; return 'You tap it. It immediately blasts a slowed-and-reverb remix of a song that should not exist, at maximum volume. Every dead thing in a half-mile turns its head.'; }, switchoff: () => { S.f.spk = 0; return 'You turn it off. The silence rings.'; } } },
  hockey: { n: 'a hockey stick', al: 'hockey stick', at: 'sports', lst: 'A hockey stick leans against the wall.', pts: ['weapon', 3], wp: { msg: 'You swing the hockey stick like a slapshot. The zombie\'s head leaves the conversation.' }, d: 'A composite hockey stick. Light, with a long reach.' },
  protein: { n: 'a protein bar', al: 'protein bar energy snack', at: 'sports', lst: 'A protein bar is on the checkout counter.', eat: 'Chalky, and tastes like a vanilla-flavored brick. It helps anyway.', heal: 1, d: 'A "CHOCOLATE FUDGE" protein bar. Mostly chalk.' },
  skateboard: { n: 'a skateboard', al: 'skateboard board skate', at: 'skate', lst: 'A skateboard lies abandoned at the foot of the half-pipe.', d: 'A well-worn skateboard, stickers peeling.', on: { ride: () => { return 'You attempt a kickflip. The skateboard goes one way and you go the other. A distant gull judges you silently.'; } } },
  maya: { n: 'Maya', al: 'maya girl teen teenager barista kid', at: 'foodcourt', lst: 'A teenager in a Zap! Electronics hoodie, name tag MAYA, is holed up behind the noodle bar counter, gripping a soup ladle.', fixed: 1,
    d: 'Maybe fifteen, eyes huge, holding the ladle like a sword. Her name tag says ASK ME ABOUT TABLETS.',
    on: { talk: () => mayaTalk(), give: g => mayaGive(g) } },
  reyes: { n: 'Officer Reyes', al: 'officer reyes policewoman cop police', at: 'police', lst: () => S.z.police > 0 ? 'Officer Reyes is pinned behind a tipped-over filing cabinet, her pistol empty, shouting at the zombies to back off.' : 'A police officer has barricaded herself behind a tipped-over filing cabinet. Her tag reads R. REYES.', fixed: 1,
    d: 'Mid-thirties, cropped hair, eyes that have seen the whole thing. She keeps her pistol low but ready.',
    on: { talk: () => reyesTalk(), give: g => reyesGive(g) } },
  sam: { n: 'an injured hiker', al: 'sam hiker man guy', at: 'lookout', lst: 'A hiker sits against the telescope pedestal with one leg stuck out straight, wincing.', fixed: 1,
    d: 'Twenty-something, trail runners, a very swollen ankle. He gives you a weak thumbs up.',
    on: { talk: () => samTalk(), give: g => samGive(g) } },
  bank2: { n: 'a ChargePod mini bank', al: 'chargepod pod minibank', at: 'nowhere', pts: ['bank2', 2],
    d: () => S.f.bank2Used ? 'A drained ChargePod.' : 'A slim ChargePod mini power bank, display model, still in its shrink-wrap. Fully charged.',
    on: { use: () => usePower('bank2') } },
  solar: { n: 'a folding solar charger', al: 'solar panel solarpanel suncharger charger', at: 'nowhere', pts: ['solar', 2],
    d: () => S.f.solarUsed ? 'A folding solar panel. It needs a long rest in the sun now.' : 'A folding solar panel the size of a paperback. It drinks sunshine, slowly.',
    on: { use: () => useSolar() } },
  badge: { n: 'a police badge', al: 'badge delgado shield', at: 'ward', lst: 'A police badge glints on the floor by the occupied bed.', pts: ['badge', 2],
    d: 'A heavy Millbrook PD badge, the name plate reading D. DELGADO. The pin is bent, like it was pulled at.' },
  coins: { n: 'a handful of pennies', al: 'pennies coins change cents', at: 'mall', lst: 'A few pennies glint in the fountain.',
    d: 'A fistful of fountain pennies, each one a wish somebody made. You are now the custodian of several wishes.',
    on: { put: b => b && b.id === 'machine' ? playMachine() : undefined, use: () => vis('machine') ? playMachine() : 'You need something to put them in.' } },
  machine: { n: 'an arcade cabinet', al: 'machine game arcadecabinet', at: 'arcade', lst: '', fixed: 1,
    d: () => S.f.power ? 'GALAXY WARP, a cabinet older than you. The screen blinks INSERT COIN. The high score belongs to ASS.' : 'GALAXY WARP, a cabinet older than you. The screen is dead black. The high score, wherever it is, still belongs to ASS.',
    on: { use: () => 'The coin slot stares back at you. It wants a coin. (PUT COINS IN MACHINE.)' } },
  ducttape: { n: 'a roll of duct tape', al: 'duct tape roll gaffer', at: 'hardware', lst: 'A roll of duct tape sits in a bin of washers.',
    d: 'The silver kind. The correct kind. Fixes everything except the current situation.', on: { tape: () => makeSpear(), use: () => makeSpear() } },
  pipe: { n: 'a length of steel pipe', al: 'pipe steel plumbing length', at: 'hardware', lst: 'A length of steel pipe leans in the plumbing aisle.',
    d: 'About five feet of galvanized steel pipe. Heavy and awkward on its own, but it is long, straight, and exactly the right width to tape something sharp to.', on: { tape: () => makeSpear() } },
  spear: { n: 'a makeshift spear', al: 'spear pipe lance', at: 'nowhere', wp: { msg: 'You drive the spear in at full extension. The zombie drops, and you never had to get close. That was the whole point.' },
    d: 'A kitchen knife taped to a length of steel pipe with heroic amounts of duct tape. Range: better than hugging.' },
  guard: { n: 'the guard', al: 'guard officer man soldier', at: 'pier_gate', lst: '', fixed: 1, d: 'A tired man in a hi-vis vest, a rifle slung over his shoulder and a tablet scanner in one hand. He is polite in the way of someone who has been told not to shoot anybody unless necessary.',
    on: { talk: () => S.f.gate ? '"Go on through, kid. Mind the gangway."' : again('guard', '"Pass. On your phone."') || '"Boarding pass. Show me your phone. No pass, no boat. I wish I could do otherwise."', give: b => guardShow(b) } },
  boat: { n: 'the ferry', al: 'boat ferry ship sea haven', at: 'pier', lst: '', fixed: 1, go: 'END_DOCK', on: { use: () => win('END_DOCK') }, d: 'A white ferry with a red stripe. SEA HAVEN, in neat black letters. Its deck rail is crowded with tired faces.' },
  logbook: { n: "the ranger's logbook", al: 'logbook log book ranger ledger', at: 'ranger', lst: "A ranger's logbook lies open on the desk.", read: 1, pts: ['log', 3],
    d: 'The final entry, in shaky capitals: "HECTOR ALVAREZ, RANGER, RETIRED. They called me back last night to open the shelter. I have taken the first families down and I am staying to help. HALCYON GATE: swipe the spare keycard (on the desk, next to this book) and enter code 6174. The tunnel is dark - bring a light. If anyone sees my Rosa, on Maple Street, tell her I am all right."' },
  keycard: { n: 'a Halcyon keycard', al: 'keycard card halcyon staff', at: 'ranger', lst: 'A green HALCYON keycard sits on the desk.', pts: ['card', 3], d: 'A green plastic card with a gold chip. HALCYON PROJECT - STAFF ACCESS. A bird logo.',
    on: { use: () => swipe() } },
  rangerkey: { n: 'a ranger station key', al: 'key ranger station kestrel', at: 'nowhere', d: 'A heavy brass key on a leather tag. "KESTREL STN". Hector Alvarez\'s spare.' },
  rdoor: { n: 'the station door', al: 'door lock deadbolt station', at: 'switchback', lst: '', fixed: 1, d: () => S.f.ranger ? 'The Ranger Station door stands open.' : 'A heavy oak door with a dead-bolt. A small sign reads AUTHORIZED PERSONNEL ONLY.',
    on: { open: () => rangerDoor(), unlock: () => rangerDoor(), pry: b => { if (S.f.ranger) return 'It is already open.'; if (!hasTool(b, 'crowbar')) return 'You need something to pry with.'; S.f.ranger = 1; aw('rdoor', 1); return 'You jam the crowbar in and heave. The door cracks open with a splintering sound.'; } } },
  edoor: { n: 'the evidence room door', al: 'door lock evidence steel', at: 'police', lst: '', fixed: 1, d: () => S.f.evid ? 'The evidence room door is pried open.' : 'A heavy steel door with a reinforced lock. A crowbar would do it.',
    on: { open: () => S.f.evid ? 'It is open.' : 'It is locked solid. You will need to force it.', unlock: () => 'No key. You could pry it with the right tool.', pry: b => { if (S.f.evid) return 'It is already open.'; if (!hasTool(b, 'crowbar')) return 'You need something strong to pry with.'; S.f.evid = 1; aw('evid', 2); return 'You jam the crowbar into the doorframe and lean on it. The lock shrieks, and the door swings open, revealing a dark room.'; } } },
  chain: { n: 'the chain', al: 'chain padlock lock gate', at: 'afgate', lst: '', fixed: 1, d: () => S.f.chain ? 'The chain lies cut on the ground.' : 'A thick chain and a padlock the size of your fist.',
    on: { cut: b => { if (S.f.chain) return 'Already cut.'; if (!hasTool(b, 'cutters')) return 'You will need bolt cutters.'; S.f.chain = 1; aw('chain', 2); return 'The padlock holds, but the chain does not. It parts with a CLANG. The gate swings free.'; }, open: () => S.f.chain ? 'The gate is already open.' : 'The padlock is firmly shut. You need to cut it.', pry: () => 'The padlock is too thick to pry. You need something to cut it.' } },
  keypad: { n: 'the keypad', al: 'keypad keys panel slot reader door code', at: 'bunker_door', lst: '', fixed: 1, go: 'n', d: () => 'A numeric keypad and a card slot. ' + (S.f.swiped ? 'The slot shows a green light. ' : 'The slot is waiting for a card. ') + (S.f.coded ? 'The keypad has accepted a code.' : 'The keypad is waiting for a four-digit code.'),
    on: { use: () => 'Try SWIPE KEYCARD, then ENTER CODE followed by the numbers.', open: () => S.f.swiped && S.f.coded ? 'It is already open.' : 'The door is sealed. It needs a keycard and a code.' } },
  vest: { n: 'a ballistic vest', al: 'vest ballistic armor body armour tactical', at: 'hangar', lst: 'A ballistic vest hangs on a hook.', wear: 1, armor: 2, pts: ['vest', 3], d: 'A heavy tactical vest with Kevlar plates. It would stop a couple of bites, if a zombie cares to try.' },
  helipadh: { n: 'the helipad', al: 'helipad pad h', at: 'helipad', lst: '', fixed: 1, d: 'A broad concrete pad with a big white H.' },
  heli: { n: 'the helicopter', al: 'helicopter heli chopper', at: 'nowhere', fixed: 1, d: 'A big olive-green helicopter.' }
};
for (const [k, v] of Object.entries(items)) v.id = k;

// ---------------------------------------------------------------- SPECIAL BEHAVIOURS
const hasTool = (b, id) => b ? b.id === id : vis(id);
const healKit = (id, n) => { if (S.hp >= 3) return 'You are not hurt. Save it for later.'; S.hp = Math.min(3, S.hp + n); S.at[id] = 'gone'; return 'You patch yourself up. ' + (S.hp === 3 ? 'You feel almost human again.' : 'It helps, a bit.'); };
function makeSpear() {
  if (S.at.spear === 'inv') return 'You already made one. It is wobbly but it is yours.';
  const need = [['knife', 'a knife'], ['pipe', 'a length of pipe'], ['ducttape', 'duct tape']].filter(x => !vis(x[0])).map(x => x[1]);
  if (need.length) return 'To make a spear you still need: ' + need.join(' and ') + '. (The hardware store has pipe and tape.)';
  S.at.knife = S.at.pipe = S.at.ducttape = 'gone'; S.at.spear = 'inv'; aw('spear', 2);
  return 'You lash the knife to the end of the steel pipe with half a roll of tape. The result is ugly, wobbly, and absolutely a spear.';
}
function barricade() {
  if (S.room !== 'living') return 'There is nothing to barricade here.';
  if (S.f.barricade) return 'The couch is already jammed in front of the door.';
  S.f.barricade = 1; aw('barricade', 3);
  return 'You put your back into it and shove the couch across the floor until it blocks the front door. It is heavy, loud, and exactly where it needs to be. (You can still leave through the garage.)';
}
function usePower(id) {
  if (!vis(id)) return 'You do not have a power bank.';
  if (S.f[id + 'Used']) return 'That power bank is drained.';
  S.f[id + 'Used'] = 1; S.bat = Math.min(100, S.bat + 60); if (id === 'bank2') aw('bank2', 2);
  return `You plug your phone into the power bank. Battery: ${S.bat}%. The bank blinks and goes dark.`;
}
function useSolar() {
  if (!vis('solar')) return 'You do not have a solar charger.';
  if (rooms[S.room].dark) return 'No sun down here. The little panel stays dark.';
  if (S.f.solarUsed) return 'The panel needs hours of sun to recharge. It is spent for today.';
  S.f.solarUsed = 1; S.bat = Math.min(100, S.bat + 50); aw('solar', 2);
  return `You unfold the panel and angle it at the sun. After a while your phone reads ${S.bat}%. The panel goes cold and dim.`;
}
function swipe() {
  if (S.room !== 'bunker_door') return 'There is nothing here to swipe a card on.';
  if (!vis('keycard')) return 'You have no keycard.';
  if (S.f.swiped) return 'The card slot is already glowing green.';
  S.f.swiped = 1; aw('swipe', 2);
  return S.f.coded ? doorOpens() : 'You swipe the keycard. The slot turns green. The keypad is still waiting for a code.';
}
function doorOpens() { return 'With a deep mechanical groan the great blast door begins to roll aside, revealing warm light and a corridor beyond. You can go north.'; }
// The whole speech once; after that, one line about what they still want.
const again = (id, line) => { const told = S.f['t_' + id]; S.f['t_' + id] = 1; return told ? line : null; };
function mrsTalk() {
  if (S.f.pillsGiven) return (S.f.s_log ? 'You tell her what the logbook said. ' : '') + 'Mrs. Alvarez, through the curtain: ' + (S.f.s_log  ? '"He is all right? He is at the shelter?" A long breath. "Thirty years, and he still cannot call. Thank you, mi amor. Go, be safe."' : '"Go, mi amor. Be safe. If you see my Hector, tell him to call me."') + '';
  return again('mrs', 'The curtain twitches. "My heart pills, mi amor. From the pharmacy. Please."') || 'A curtain twitches. A voice: "Is that you from next door? Don\'t come in, there are things in the street!" A pause. "My heart pills are at the pharmacy, in a bag with my name on it. I cannot go out there. Bring them and I will give you my husband\'s spare key to the Ranger Station. Hector is retired, but last night they called him back up the mountain. He has not come home."';
}
function mrsGive(b) {
  if (!b) return 'Give her what?';
  if (b.id !== 'pills') return 'Mrs. Alvarez peers at it. "No, mi amor. My pills."';
  if (S.f.pillsGiven) return 'She already has them.';
  S.f.pillsGiven = 1; S.at.pills = 'gone'; S.at.rangerkey = 'inv'; S.at.biscuit = S.room; S.f.dog = 1; aw('give', 6); aw('dog', 3);
  return 'You slide the bag through the mail slot. A gasp, then a shaky laugh. "Bless you, mi amor!" The door chain rattles. A small hand pushes a heavy brass key out through the slot, tagged KESTREL STN. "Hector\'s. He said there is a shelter in the mountain, and he writes everything in his logbook. Find him, please. And take Biscuit! I cannot run, and he needs to." A flap at the bottom of the door bangs open, and a very round corgi shoots out, spins twice, and falls in beside you.';
}
function mayaTalk() {
  if (S.f.maya) return '"They come through the atrium in groups, so I hide in the cold room. My mom is meeting me here. You should get to the pier, seriously." She pauses. "Thanks again. For the food."';
  return again('maya', '"Still starving. Anything edible. I am not picky anymore."') || '"Don\'t eat me, I\'m basically skin and bone - oh. You\'re ALIVE. Sorry." She lowers the ladle. "I came in at five to do stock. I have been under this counter ever since, with no breakfast. I am so hungry I considered the kale place. The KALE place."';
}
function mayaGive(g) {
  if (!g) return 'Give her what?';
  if (!g.eat) return 'She looks at it, then at you. "I\'m hungry, not... whatever this is."';
  S.at[g.id] = 'gone';
  if (S.f.maya) return 'She takes it with both hands. "You are the best person left alive. Statistically that bar is low right now, but still."';
  S.f.maya = 1; S.at.bank2 = 'inv'; aw('maya', 4);
  return 'She takes it reverently, like communion. "Okay. Okay okay okay. Here -" She digs a slim power bank out from under the counter. "Cleaned out the display shelf at work before I hid. Take it. Phones are life. Literally, now." (ChargePod acquired.)';
}
function reyesTalk() {
  if (S.f.reyesDone) return '"Delgado was the best of us. Get yourself to one of the evac points, kid. That\'s an order. ...Please."';
  return again('reyes', '"Delgado. St. Brigid\'s. His badge, if nothing else."') || '"Hands where I can see them - okay. Okay. Not bit." She exhales. "My partner, Delgado, went to St. Brigid\'s at four this morning to help. He never called in. If you\'re going that way... find him. Or find his badge. I just need to know."';
}
function reyesGive(g) {
  if (!g) return 'Give her what?';
  if (g.id !== 'badge') return 'She shakes her head. "Not mine to take. Go on."';
  if (S.f.reyesDone) return 'She already has it.';
  S.f.reyesDone = 1; S.at.badge = 'gone'; aw('reyes', 4);
  return 'You hold out the badge. She looks at it for a long moment, then pins it inside her jacket, over her heart. "He was the best of us," she says quietly. "Thank you for bringing him home."';
}
function samTalk() {
  if (S.f.samDone) return '"I\'ll make it down. I\'ve got a system: hop, swear, rest, repeat. Good luck out there, legend."';
  return again('sam', '"Bandages or a first-aid kit, legend. My ankle is begging."') || '"I\'m Sam. Rolled my ankle coming down from the peak, which is SO embarrassing, I was being literally so careful." He laughs, then winces. "I can hop it, but if you\'ve got bandages or a first-aid kit, I would owe you my actual life. No pressure."';
}
function samGive(g) {
  if (!g) return 'Give him what?';
  if (g.id !== 'bandage' && g.id !== 'firstaid') return '"That\'s... not gonna help my ankle, but I appreciate the energy."';
  S.at[g.id] = 'gone';
  if (S.f.samDone) return '"Dude. You already patched me up. You\'re a saint."';
  S.f.samDone = 1; S.at.solar = 'inv'; aw('sam', 4);
  return 'You strap his ankle tight. He tests it and beams. "Okay, you absolute legend. Here -" He pulls a folding solar charger from his pack. "Never get to use it, I\'m more of a night hiker. Take it. Sun\'s free, right?" (Solar charger acquired.)';
}
function playMachine() {
  if (!S.f.power) return 'The cabinet stays dark. The power is out, and a penny will not fix that.';
  S.at.coins = 'gone'; aw('arcade', 2);
  return 'You feed in a penny. The cabinet wheezes awake and plays a jaunty 8-bit jingle as the screen blooms: GALAXY WARP. You play one glorious, terrible game and die in forty seconds. Somewhere in the mall, something groans along to the music.';
}
function rangerDoor() {
  if (S.f.ranger) return 'The door is already open.';
  if (!vis('rangerkey')) return 'The dead-bolt is locked. You need the key, or something to pry with.';
  S.f.ranger = 1; aw('rdoor', 1);
  return 'You turn the brass key. The dead-bolt gives with a heavy clunk. The Ranger Station is open.';
}
function guardShow(b) {
  if (!b) return 'Show him what?';
  if (b.id !== 'phone') return 'The guard glances at it, unimpressed. "Pass. On your phone."';
  if (S.f.gate) return 'He nods. "You\'re good."';
  if (!S.f.phone_on || S.bat <= 0) return 'You hold up a black screen. The guard raises his eyebrows. "Kid. Turn it on."';
  if (!S.f.alert) return 'The guard squints at your screen. "Nothing there. Come back when you get your alert."';
  S.f.gate = 1; aw('gate', 4);
  return 'You open the boarding pass and hold the phone up. His scanner beeps. "' + fullName() + '," he reads, and checks it against your face. He unlatches the gate. "Pier\'s straight on."' + (S.f.dog ? ' He looks down at Biscuit. "Dogs are allowed. Don\'t tell anyone I said so."' : '');
}
function fireFlare() {
  if (!vis('flaregun')) return 'You have nothing to fire.';
  if (S.room !== 'helipad') return 'You fire a flare. It arcs over the rooftops and falls in a fizzle of red smoke. Probably nobody saw it, but every zombie within earshot did. You reload.';
  return win('END_AIR');
}

// ---------------------------------------------------------------- ENDINGS
const rank = s => s >= 100 ? 'GOATED' : s >= 85 ? 'Main Character' : s >= 65 ? 'Locked In' : s >= 45 ? 'Mid' : s >= 25 ? 'Background Character' : s >= 10 ? 'NPC' : 'Cooked';
const ENDINGS = {
  END_DOCK: () => 'You walk up the gangway, past a deckhand who does not look up from his list. "Name?" "' + fullName() + '." He writes it down. The ferry\'s engines shudder. As Pier 9 slides away, you watch Millbrook shrink behind you: a thin column of smoke, a sky full of gulls, and a town that used to be home.\n\nBy afternoon, a green line appears on the horizon: HAVEN ISLAND. White dunes, a lighthouse, solar arrays, and kids running on real grass. A volunteer hands you a blanket and a hot meal.' +
    (S.f.s_mom ? '\n\nOn the dock, a woman in scrubs turns around. "...Kiddo?" She crosses the planks in four strides and hugs you so hard your ribs creak. "You ate something, didn\'t you?" "Yeah, Mom. I ate something."' : '\n\nYou do not know where Mom is. You leave her name with the volunteers, and yours, and you find a place to sit where you can see every boat come in.') +
    (S.f.dog ? '\n\nBiscuit has found the one person on the island who will give him cheese. It is a good day for Biscuit.' : '') +
    (lit() ? `\n\nYou check your phone. ${S.bat}% battery and no signal. ` + (S.f.s_mom ? 'For once, you do not mind.' : 'You keep checking it anyway.') : '') + '\n\n      *** YOU HAVE REACHED HAVEN ISLAND ***',
  END_BUNKER: () => 'You step through, and the blast door seals behind you with a sound like the world closing a book. A corridor of soft white light leads downward. A calm recorded voice asks for your name, and you give it. "Welcome to Halcyon, ' + fullName() + '. You are Resident 4,112."\n\nYou walk through hydroponic gardens under purple grow lamps, a cafeteria, a library, bunk pods, and a wall-sized screen looping a sunrise. A volunteer hands you a mug of something hot. "Wi-Fi\'s halcyon_guest," she says. "No password. One bar."\n\nIt is the safest place on Earth. You are going to be here a very long time.' +
    (S.f.s_log ? '\n\nAn old man in a ranger\'s hat is counting people in. "You found my logbook," he says. ' + (S.f.pillsGiven ? 'You tell him Rosa has her pills. He has to turn away for a moment.' : 'He asks if you came by Maple Street, and tries not to look as if it matters.') : '') +
    (S.f.s_mom ? '\n\nThere is a radio room. You ask them to try Haven Island, and you wait. On the second night a voice crackles through. "...Kiddo? Are you eating?"' : '\n\nThere is a radio room. You ask about a nurse named Torres, from St. Brigid\'s. They add her to a long list. You check it every morning.') +
    (S.f.dog ? '\n\nBiscuit, for his part, finds the hydroponic lettuce. He is thrilled.' : '') +
    '\n\n      *** YOU HAVE REACHED BUNKER HALCYON ***',
  END_AIR: () => 'You fire the flare. It screams skyward and blossoms into a hanging red star. For a long minute nothing happens. Then, a thud, then a rhythm, and over the treeline a helicopter swings in low, its rotor wash flattening the grass.\n\nThe loadmaster hauls you aboard by the back of your ' + (S.at.hoodie === 'worn' ? 'hoodie' : 'shirt') + '. "Where to, passenger?" he yells. "Anywhere with a door that locks!" He grins. "We\'ve got a carrier."\n\nBelow, Fort Marrow and Millbrook fall away. On the horizon, a line of gray ships. Someone hands you a blanket and a cup of terrible coffee. It is the best thing you have ever tasted.' +
    (S.f.s_mom ? '\n\n"Haven Island," you shout. "My mom is there!" The loadmaster checks a list and holds up two fingers. "Supply run. Two days." You can do two days.' : '\n\nYou ask about the staff at St. Brigid\'s. The loadmaster does not know. You watch the hospital until it is too small to see.') +
    (S.f.dog ? '\n\nBiscuit rides with his head out the window, ears streaming. He has never been happier.' : '') +
    '\n\n      *** YOU HAVE BEEN EVACUATED ***'
};
function win(k) {
  aw('end', 20);
  say(ENDINGS[k](), 'win');
  S.over = 'won';
  say(`\nYour score is ${S.score} (out of ${MAX}), in ${S.moves} moves.\nThis gives you the rank of ${rank(S.score)}.\n\nType UNDO to take back the last move, RESTART to play again, or RESTORE to load a saved game.`, 'win');
  return '';
}
function die(why) {
  say(`\n${why}\nYour vision narrows. The world goes quiet. When you wake up, you are hungry, and you cannot remember why that is a problem.\n\n   ****  You're cooked. You have joined the walking dead.  ****\n\nYour score is ${S.score} (out of ${MAX}), in ${S.moves} moves.\nThis gives you the rank of ${rank(S.score)}.\n\nType UNDO to take that back, and UNDO again to go further back if one move is not enough. Or RESTART, RESTORE a saved game, or QUIT.`, 'danger');
  S.over = 'dead';
}

// ---------------------------------------------------------------- ENGINE
// Nouns the room text mentions that are not worth a button: they only need to answer EXAMINE.
const MORE = {
  bedroom: { 'doorway hall': 'The doorway east, to the upstairs hall.', 'nightstand chair corner': 'Buried in laundry.' },
  hall: { 'hallway hall': 'Narrow, lined with photos of you.', 'bedroom bathroom': 'A door off the hall.' },
  bathroom: { 'avocados avocado': 'Tiny, smiling avocados.', 'medicine hall': 'Cough syrup and old sunscreen.' },
  living: { 'stairs staircase': 'The stairs lead up to the hall.', 'kitchen': 'The kitchen is east.' },
  kitchen: { 'magnets magnet': 'Magnets from places Mom swears you all had fun.', 'rack dish': 'A dish rack.', 'room living garage': 'Another part of the house.', 'water': 'The tap still works.' },
  garage: { 'light dome': 'The dome light. Off now, because the battery is dead.', 'daylight kitchen': 'Daylight southwest, the kitchen west.' },
  front_yard: { 'garage street maple mailbox': 'Right where it was yesterday.' },
  maple: { 'lawn lawns porch road': 'Neat lawns, empty road.', 'store stop quik corner': 'The Quik-Stop, on the corner to the east.', 'door dashboard keys engine': 'The SUV\'s door hangs open. The keys are in it and the engine is dead.', 'burrito breakfast': 'Half a breakfast burrito, going cold on the dash.' },
  porch: { 'porch street maple': 'A very neat porch.' },
  quik: { 'drinks rack store': 'A rack of energy drinks, mostly the flavors nobody wants.', 'door stockroom street': 'Stockroom north, street west.' },
  stockroom: { 'stockroom ceiling': 'Soda, floor to ceiling.' },
  main_st: { 'street downtown brick shop cafe brew hardware square maple': 'The cafe is west, the hardware store east, the square south.' },
  cafe: { 'drinks door': 'Cold drinks and a door back east.', 'phone': 'Somebody else\'s phone, face-down. It is locked.' },
  hardware: { 'fittings pipe plumbing washers bin door': 'Plumbing supplies and washers.' },
  square: { 'road roads street pharmacy police station hospital brigid river mall galleria park greenwood ramp onramp': 'Everything in Millbrook is a short walk from the square.' },
  pharmacy: { 'medicine greeting bags bag square': 'Cold medicine, cards, and pickup bags.' },
  police: { 'chairs chair lobby cabinet station square': 'Tipped over, by the look of it, in a hurry.', 'room evidence': 'The evidence room is down the stairs, behind a steel door.' },
  evidence: { 'fireworks case room': 'Confiscated fireworks, all damp.', 'stairs staircase': 'The stairs go back up.' },
  hospital: { 'door doors sliding lobby ward wing square staff': 'The staff room is east, the ward is west, the square is north.' },
  staff: { 'lobby room': 'The break room. The lobby is west.' },
  ward: { 'rails rail lights light lobby uniform': 'Emergency lights. The lobby is east.' },
  mall: { 'atrium mall square exit depot sports electronics zap court food': 'Electronics is east, sports west, the food court south, the square northeast.' },
  electronics: { 'faces face broadcast atrium mall walls': 'Screens on every wall.' },
  sports: { 'wall sticks bats aisles counter checkout atrium mall': 'Sporting goods. The atrium is east.' },
  foodcourt: { 'counter bar atrium arcade ladle court': 'Most of it is overturned. The atrium is north, the arcade west.' },
  arcade: { 'coin waterfall court food': 'The coin slots still work, if the power does.' },
  riverside: { 'road harbor docks park skate square': 'Docks east, skate park north, square northwest.' },
  skate: { 'pipe park path river gap fence road harbor': 'Concrete, fencing, and a gap that leads to Harbor Road.' },
  harbor: { 'shacks seafood gap salt smell path river park skate gate pier road': 'Shut up tight, all of it. The pier gate is east.' },
  pier_gate: { 'rifle vest hi vis hivis road harbor razor': 'He notices you looking.' },
  pier: { 'pier bags duffel gate': 'Wet planks, and whatever people could carry.' },
  park: { 'trail road square mount kestrel mountain park': 'The trail north heads for Mount Kestrel.' },
  pond: { 'pond park': 'Green water, no ducks.' },
  trailhead: { 'lot gravel trail rock pine pines park': 'Gravel, pine, and a long way up.' },
  switchback: { 'sign': 'AUTHORIZED PERSONNEL ONLY, weathered almost off.', 'lookout platform slope trail trailhead mountainside': 'The lookout is east, the trailhead is back south.' },
  lookout: { 'platform treeline trees river mall trail millbrook': 'Millbrook, laid out like a map.' },
  ranger: { 'cabin doorway mine tunnel door trail': 'The tunnel is north, the trail is south.' },
  mine: { 'tunnel air stone station': 'Cold stone and stale air.' },
  bunker_door: { 'tunnel concrete wall': 'Smooth, cold, and featureless.' },
  ramp: { 'ramp road airfield square town': 'Gridlock, all the way up.' },
  afgate: { 'ramp': 'The on-ramp, back west.' },
  hangar: { 'bay doors door helipad pad gate hangar': 'Open bay doors east, the gate west.' },
  helipad: { 'hangar': 'The hangar, back west.' }
};
const REAL = { living: { s: 'front_yard', out: 'front_yard' }, front_yard: { n: 'living', in: 'living' }, police: { d: 'evidence' }, switchback: { n: 'ranger' }, afgate: { e: 'hangar' }, pier_gate: { e: 'pier' } }; // where a shut way leads
const PLAIN_TO_SEE = ['living', 'front_yard', 'afgate', 'pier_gate', 'bunker_door']; // shut ways you can see without trying them
// Map grid: x east, y south, z up.
const POS = { bedroom: [-1, -4, 1], hall: [0, -4, 1], bathroom: [1, -4, 1], living: [0, -4, 0], kitchen: [1, -4, 0], garage: [2, -4, 0], front_yard: [0, -3, 0], maple: [0, -2, 0], porch: [-1, -2, 0], quik: [1, -2, 0], stockroom: [1, -3, 0],
  main_st: [0, -1, 0], cafe: [-1, -1, 0], hardware: [1, -1, 0], square: [0, 0, 0], pharmacy: [-1, 0, 0], police: [1, 0, 0], evidence: [1, 0, -1], hospital: [0, 1, 0], staff: [1, 1, 0], ward: [-1, 1, 0],
  mall: [-2, 2, 0], electronics: [-1, 2, 0], sports: [-3, 2, 0], foodcourt: [-2, 3, 0], arcade: [-3, 3, 0], riverside: [2, 2, 0], skate: [2, 1, 0], harbor: [3, 2, 0], pier_gate: [4, 2, 0], pier: [5, 2, 0],
  park: [-3, -2, 0], pond: [-2, -2, 0], trailhead: [-3, -3, 0], switchback: [-3, -4, 0], lookout: [-2, -4, 0], ranger: [-3, -5, 0], mine: [-3, -6, 0], bunker_door: [-3, -7, 0],
  ramp: [2, -1, 0], afgate: [3, -1, 0], hangar: [4, -1, 0], helipad: [5, -1, 0] };
// Nicknames for GO TO (the room's own name always works).
const NICK = { bedroom: 'bedroom my room', hall: 'hall hallway upstairs', bathroom: 'bathroom toilet', living: 'living room home house', kitchen: 'kitchen', garage: 'garage', front_yard: 'front yard lawn', maple: 'maple street', porch: 'porch mrs alvarez', quik: 'quik stop quikstop shop store', stockroom: 'stockroom',
  main_st: 'main street', cafe: 'cafe brew haha', hardware: 'hardware store handy hanks', square: 'town square', pharmacy: 'pharmacy', police: 'police station', evidence: 'evidence room', hospital: 'hospital lobby st brigids', staff: 'staff room', ward: 'ward', mall: 'mall galleria atrium', electronics: 'electronics zap', sports: 'sports depot', foodcourt: 'food court', arcade: 'arcade galaxy warp',
  riverside: 'riverside walk river', skate: 'skate park skatepark', harbor: 'harbor road', pier_gate: 'pier 9 gate', pier: 'pier 9 boat ferry', park: 'greenwood park', pond: 'duck pond', trailhead: 'trailhead kestrel', switchback: 'switchback trail', lookout: 'lookout', ranger: 'ranger station', mine: 'mine tunnel', bunker_door: 'halcyon gate bunker', ramp: 'ramp onramp route 9', afgate: 'airfield gate fort marrow', hangar: 'hangar 3', helipad: 'helipad' };
const bare = n => n.replace(/^(an?|the|your|some) /, '');
const words = s => s.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);

let undoStack = [], stop = false; // undoStack: snapshots for UNDO (never saved). stop: something happened, drop the rest of a chain.
function init() {
  pending = null; undoStack = [];
  S = { ...fresh(), name: S ? S.name : '' }; // RESTART keeps your name
}
function fresh() {
  const s = { room: 'bedroom', moves: 0, score: 0, hp: 3, bat: 14, over: 0, name: '', verbose: 0, zt: 0, visited: {}, f: { plugged: 'bedroom', power: 1, phone_on: 1 }, at: {}, z: { hospital: 2, mine: 1, hangar: 2, ward: 1 }, rng: 22222, last: '' };
  for (const [k, v] of Object.entries(items)) { s.at[k] = v.at; if (v.open) s.f['o_' + k] = 1; if (v.armor) s.f['a_' + k] = v.armor; }
  return s;
}
function load(json) { // saves from older versions are laid over a fresh game
  const v = JSON.parse(json), d = fresh();
  if (!v || !rooms[v.room]) throw new Error('bad save');
  S = { ...d, ...v, f: { ...d.f, ...v.f }, at: { ...d.at, ...v.at }, z: { ...d.z, ...v.z }, visited: { ...v.visited } };
  undoStack = [];
}
// What counts as the world changing: everything except bookkeeping and points.
const sig = () => JSON.stringify(S, (k, v) => (/^(score|last|back|visited|seen|it|them|who|hint|pass|s_.*|k_.*|t_.*)$/.test(k) ? undefined : v));
function exitTo(dir) { return val(rooms[S.room].x[dir]); }
function neighbours(r) { return Object.values(rooms[r].x).map(val).filter(t => rooms[t]); }
const destOf = (r, d) => { const t = val(rooms[r].x[d]); return rooms[t] ? t : (REAL[r] || {})[d]; };
const exitDirs = () => Object.keys(rooms[S.room].x).filter(d => DNAME[d]);
// IN and OUT still work when typed, but are not offered when a compass or stair exit goes to the same place.
const inOut = d => d === 'in' || d === 'out';
const offeredDirs = () => exitDirs().filter(d => !inOut(d) || !exitDirs().some(o => !inOut(o) && destOf(S.room, o) === destOf(S.room, d)));
function exitList() { return offeredDirs().map(d => { const t = destOf(S.room, d); return DNAME[d] + (t && S.visited[t] ? ` (${rooms[t].name})` : ''); }).join(', '); }
const carried = i => { const a = S.at[i]; return a === 'inv' || a === 'worn' || (!!a && a.startsWith('in:') && carried(a.slice(3))); };
const npcHere = () => Object.keys(items).filter(i => items[i].on && items[i].on.talk && i !== 'biscuit' && vis(i));
function describe(full) {
  const r = rooms[S.room];
  if (r.dark && !lit()) { say('Darkness\nIt is pitch black. You are likely to be bitten by a zombie.', 'danger'); return; }
  say(r.name, 'room');
  if (full || S.verbose || !S.visited[S.room]) say(val(r.desc));
  S.visited[S.room] = 1;
  for (const [t, c] of hereLines()) say(t, c);
  const n = S.z[S.room] || 0;
  if (n) say(n === 1 ? 'A zombie lurches here, staring at you with milky eyes.' : `${n} zombies shamble here, turning toward you.`, 'danger');
}
function hereLines() {
  const l = [];
  for (const id of ids(S.room)) {
    const it = items[id], moved = S.f['m_' + id];
    if (it.lst === '' && !moved) continue;
    l.push([(it.always || !moved) && it.lst ? val(it.lst) : /^[Yy]our/.test(it.n) ? `${cap(it.n)} is here.` : `There is ${it.n} here.`, 'item']);
  }
  for (const id of ids(S.room)) if (items[id].cont && isOpen(id)) { const c = ids('in:' + id); if (c.length) l.push([`The ${bare(items[id].n)} contains: ${c.map(i => items[i].n).join(', ')}.`, 'item']); }
  return l;
}
function go(dir) {
  const r = rooms[S.room];
  let t = exitTo(dir);
  const no = (s, c) => { stop = true; say(s, c); };
  if (!t) return dir === 'out' ? leave() : no(`You can't go that way. Ways out: ${exitList()}.`);
  if (t.startsWith('END_')) return win(t);
  if (!rooms[t]) { S.f['k_' + S.room + dir] = 1; return no(t); }
  if (S.room === 'mine' && dir === 'n' && !lit()) { spent = true; return no('You feel your way north, meet a timber brace face first, and stumble back the way you came. You are not doing this without a light.', 'danger'); }
  if ((S.z[t] || 0) >= 3) { S.f['k_' + S.room + dir] = 1; return no(`A crowd of zombies packs ${rooms[t].name}, shoulder to shoulder. You would never get through. You need some way to draw them off.`, 'danger'); }
  S.back = S.room; S.room = t; S.zt = 0;
  if (S.f.dog) S.at.biscuit = t;
  describe(false);
}
function leave() { // LEAVE, EXIT, GET OUT: the OUT exit or the only way there is, otherwise say what the ways are
  if (exitTo('out')) return go('out');
  const open = offeredDirs().filter(d => rooms[exitTo(d)]);
  if (open.length === 1) return go(open[0]);
  stop = true; say(`Which way? ${cap(exitList())}.`);
}
// What you have seen, and where, so the game can remind you.
const INROOM = { bedroom: 'in your bedroom', hall: 'in the upstairs hall', bathroom: 'in the bathroom', living: 'in the living room', kitchen: 'in the kitchen', garage: 'in the garage', front_yard: 'in the front yard', maple: 'on Maple Street', porch: "on Mrs. Alvarez's porch", quik: 'at the Quik-Stop', stockroom: 'in the Quik-Stop stockroom',
  main_st: 'on Main Street', cafe: 'at the Brew Haha Cafe', hardware: "at Handy Hank's Hardware", square: 'in Town Square', pharmacy: 'at the pharmacy', police: 'at the police station', evidence: 'in the evidence room', hospital: 'in the hospital lobby', staff: "in the nurses' staff room", ward: 'in the hospital ward',
  mall: 'in the mall atrium', electronics: 'at Zap! Electronics', sports: 'at Sports Depot', foodcourt: 'in the food court', arcade: 'in the arcade', riverside: 'on the Riverside Walk', skate: 'at the skate park', harbor: 'on Harbor Road', pier_gate: 'at the Pier 9 gate', pier: 'on Pier 9', park: 'in Greenwood Park', pond: 'at the duck pond',
  trailhead: 'at the trailhead', switchback: 'on the switchback trail', lookout: 'at the lookout', ranger: 'in the Ranger Station', mine: 'in the mine tunnel', bunker_door: 'at the Halcyon Gate', ramp: 'on the Route 9 on-ramp', afgate: 'at the airfield gate', hangar: 'in Hangar 3', helipad: 'at the helipad' };
function remember() {
  if (!S.seen) S.seen = {};
  if (rooms[S.room].dark && !lit()) return;
  for (const id of Object.keys(items)) if (vis(id) && !carried(id)) S.seen[id] = S.room;
}
const whereIs = id => { let a = S.at[id]; while (a && a.startsWith('in:')) a = S.at[a.slice(3)]; return rooms[a] ? a : null; };
// An item you have come across that is now somewhere else.
function recall(w) {
  return Object.keys(items).find(id => { const al = items[id].al.split(' ').concat(words(items[id].n)); return S.seen && S.seen[id] && !vis(id) && whereIs(id) && w.every(x => al.includes(x)); });
}
const reminder = id => { const r = whereIs(id), n = bare(items[id].n); return items[id].on && items[id].on.talk ? `${cap(n)} is ${INROOM[r]}, not here.` : S.f['m_' + id] ? `You left that ${INROOM[r]}.` : `You saw ${n === 'Mrs. Alvarez' ? n : 'the ' + n} ${INROOM[r]}.`; };
let nouns; // every word that names something somewhere: anything else is not a noun we can "not see"
function isNoun(word) {
  if (!nouns) nouns = new Set([...ZW, 'mom', 'dani', 'kai', ...Object.values(items).flatMap(i => i.al.split(' ').concat(words(i.n))), ...[...Object.values(rooms).map(r => r.scn || {}), ...Object.values(MORE), GL].flatMap(t => Object.keys(t).join(' ').split(' ')), ...Object.values(NICK).join(' ').split(' ')]);
  return nouns.has(word) || nouns.has(word.replace(/s$/, ''));
}
function bite(who) {
  stop = true;
  const w = ids('worn').find(i => S.f['a_' + i] > 0);
  if (w) { S.f['a_' + w]--; return say(`${cap(who)} clamps onto your ${bare(items[w].n)} - and the fabric holds. ${S.f['a_' + w] ? 'For now.' : 'It is shredded, though. No more protection.'}`, 'danger'); }
  S.hp--;
  if (S.hp <= 0) return die(`${cap(who)} sinks its teeth into your neck.`);
  say(S.hp === 2 ? `${cap(who)} bites your arm! It burns, and you start to feel feverish.` : `${cap(who)} bites you again! Your vision swims. One more bite will do it.`, 'danger');
}
function spawn(room, n) {
  S.z[room] = (S.z[room] || 0) + n;
  if (S.room === room) { S.zt = 0; stop = true; say(n > 1 ? 'More zombies stagger in!' : 'A zombie staggers in from out of nowhere!', 'danger'); }
}
const EV = [
  [6, () => say(vis('phone') ? '\nYour phone shrieks an alarm tone it has never made before. EMERGENCY ALERT. (Try CHECK PHONE.)' : '\nFar off, from wherever you left it, your phone shrieks an alarm tone it has never made before.'), () => { S.f.alert = 1; buzz(); }],
  [10, () => buzz()],
  [12, () => say('\nOutside, sirens begin to wail, then too many at once. Somewhere a helicopter thuds past, low.')],
  [20, () => { spawn('pharmacy', 1); spawn('quik', 1); }],
  [30, () => { buzz(); if (S.f.barricade) say('\nSomething heavy slams the front door. The couch holds. After a while the thumping fades, and a slow shuffle moves off down the street.'); else { S.f.broken = 1; say('\nThe front door splinters inward!'); spawn('living', 1); } spawn('harbor', 4); }],
  [35, () => { spawn('maple', 1); spawn('main_st', 1); }],
  [45, () => { buzz(); S.f.power = 0; if (S.f.plugged && !rooms[S.f.plugged].gen) S.f.plugged = 0; say('\nThe lights flicker, die, and a fridge somewhere goes silent. The power is out. The wall outlets are dead.'); }],
  [50, () => { spawn('square', 2); spawn('cafe', 1); spawn('police', 2); spawn('park', 1); }],
  [65, () => { spawn('mall', 2); spawn('ramp', 1); spawn('riverside', 1); spawn('hardware', 1); }],
  [90, () => { spawn('main_st', 1); spawn('maple', 1); }]
];
function howCharge() {
  if (['bank', 'bank2'].some(i => carried(i) && !S.f[i + 'Used'])) return 'USE your power bank.';
  return S.f.power ? 'To charge: PLUG PHONE INTO CHARGER in a room with an outlet, then WAIT.' : "The guard's generator at the Pier 9 gate can still charge it, with your charger.";
}
// The harbor horde never moves on, so anything that lands among them gets kicked back where you can reach it.
function kickedOut() {
  if ((S.z.harbor || 0) < 3 || S.room === 'harbor') return;
  const lost = ids('harbor').filter(i => !items[i].fixed);
  for (const i of lost) { S.at[i] = 'riverside'; S.f['m_' + i] = 1; (S.seen || (S.seen = {}))[i] = 'riverside'; }
  if (lost.length) say('\n(Something skitters back out of the crowd on Harbor Road, onto the Riverside Walk.)', 'event');
}
function tick() {
  S.moves++;
  if (charging()) { if (S.bat < 100) { S.bat = Math.min(100, S.bat + 10); if (S.bat === 100) { say('(Your phone is fully charged.)', 'phone'); aw('charge', 3); } } }
  else if (S.f.phone_on && S.moves % 2 === 0 && S.bat > 0) { S.bat--; if (S.bat === 0) { S.f.phone_on = 0; say(`\nYour phone buzzes sadly and goes black. Battery dead. ${howCharge()}`, 'phone'); } else if ((S.bat === 10 || S.bat === 5) && vis('phone')) say(`\n(Your phone battery is at ${S.bat}%. ${howCharge()} TURN OFF PHONE saves what is left.)`, 'phone'); else if (S.bat === 20 && !S.f.power) say('\n(Your phone warns: 20% battery. The power is out everywhere - every percent counts now.)', 'phone'); }
  for (const e of EV) if (e[0] === S.moves) { const n = out.length; ctx = 'event'; e[1](); ctx = ''; if (e[2]) e[2](); if (out.length > n) stop = true; }
  if (S.moves % 9 === 0) {
    const zs = Object.keys(S.z).filter(r => S.z[r] > 2 && r !== 'harbor');
    if (zs.length) {
      const from = zs[S.rng % zs.length]; S.rng = (S.rng * 48271) % 2147483647;
      const opts = neighbours(from).filter(t => t !== 'pier' && t !== 'pier_gate' && (S.z[t] || 0) < 2);
      if (opts.length) {
        const to = opts[S.rng % opts.length]; S.rng = (S.rng * 48271) % 2147483647;
        S.z[from]--; S.z[to] = (S.z[to] || 0) + 1;
        if (to === S.room) { S.zt = 0; stop = true; say('\nA zombie shuffles in, drawn by the noise you are making.', 'danger'); }
      }
    }
  }
  const sp = S.at.speaker;
  if (S.f.spk && rooms[sp] && S.f.spk_t++ < 15) {
    for (const x of neighbours(sp)) if (S.z[x] > 0) { S.z[sp] = (S.z[sp] || 0) + S.z[x]; S.z[x] = 0; S.f.lured = 1; aw('lure', 6); say('\nThe zombies in earshot lift their heads as one, and shuffle off toward the thumping music.', 'event'); }
  } else if (S.f.spk && rooms[sp] && S.f.spk_t === 16) { S.f.spk = 0; say('\nThe BoomBlast wheezes out its last note. Silence.', 'event'); }
  kickedOut();
  const n = S.z[S.room] || 0, dark = rooms[S.room].dark && !lit();
  if (!S.over && (n || dark)) {
    S.zt++;
    if (S.zt === 2) { stop = true; say(n ? `\nThe zombie${n > 1 ? 's are' : ' is'} almost on you!` : '\nSomething moves in the dark, very close.', 'danger'); }
    else if (S.zt >= 3) bite(n ? 'a zombie' : 'something in the dark');
  }
}
// An exact alias wins; a longer phrase may also use the words of the item's own name ("evidence room door").
function lookup(w) {
  const blind = rooms[S.room].dark && !lit(), seen = id => vis(id) && !(blind && !carried(id) && !S.f['m_' + id]);
  const match = names => Object.keys(items).find(id => { if (!seen(id)) return false; const al = names(items[id]); return w.every(x => al.includes(x)); });
  return match(it => it.al.split(' ')) || (w.length > 1 ? match(it => it.al.split(' ').concat(words(it.n))) : undefined);
}
const GL = { 'sky': 'The sky is a flat, indifferent blue.', 'floor ground': 'Just floor.', 'wall walls': 'A wall.', 'ceiling': 'A ceiling.', 'room bathroom cafe square ward arcade': 'You take it all in.', 'me self myself yourself': 'You: Gen Z, on four hours of sleep.' };
function find(ph) {
  const w = ph.split(' ');
  if (w.some(x => ZW.has(x))) { if (S.z[S.room] > 0) return ZOMBIE; say('There are no zombies here.'); return null; }
  const id = lookup(w);
  if (id) return items[id];
  if (ph === 'me' && S.name) return { scn: `${fullName()}: Gen Z, on four hours of sleep.`, fixed: 1, name: ph, word: 'me' };
  const word = w[w.length - 1], r = rooms[S.room];
  const gone = recall(w);
  if (r.dark && !lit()) { say(gone ? reminder(gone) : 'It is too dark to see anything.'); return null; }
  for (const x of [word, word.replace(/s$/, '')]) for (const table of [r.scn, MORE[S.room], gone ? {} : GL]) for (const [k, v] of Object.entries(table || {})) if (k.split(' ').includes(x)) return { scn: val(v), fixed: 1, name: ph, word: x };
  if (gone) { say(reminder(gone)); return null; }
  if (!isNoun(word)) { say(`I am not sure what you mean by "${ph}". Try naming a thing you can see, or type HELP.`); return null; }
  say(word === 'mom' || word === 'dani' ? `${cap(word)} is not here. (You could try CALL ${word.toUpperCase()}.)` : `You can't see any ${ph} here.`); return null;
}
const wordFor = id => { const it = items[id], last = words(it.n).pop(); return [last, ...it.al.split(' ')].find(w => !ZW.has(w) && lookup([w]) === id); };

// ---------------------------------------------------------------- WHAT THE PAGE CAN OFFER
const DRINKS = ['drink', 'water', 'latte'];
function actionsFor(id, word, hasContainer) {
  const it = items[id], on = it.on || {}, at = S.at[id], mine = carried(id), a = [];
  const add = (label, cmd, extra) => a.push({ label, cmd: `${cmd} ${word}`, ...extra });
  const person = !!on.talk;
  if (person) {
    add('Talk', 'talk');
    if (id === 'biscuit') add('Pet', 'pet');
    else a.push({ label: 'Give or show...', cmd: `show ${word}`, pick: 'target', from: 'carried' });
  }
  if ((!mine || at.startsWith('in:')) && !it.fixed) add('Take', 'take'); // also lifts things out of the backpack
  if (it.read) add('Read', 'read');
  if (id === 'keypad') a.push({ label: 'Enter code', cmd: 'enter code', input: 'code' });
  if (it.wear) add(at === 'worn' ? 'Take off' : 'Wear', at === 'worn' ? 'remove' : 'wear');
  if (it.eat) add(DRINKS.includes(id) ? 'Drink' : 'Eat', DRINKS.includes(id) ? 'drink' : 'eat');
  if (it.cont && id !== 'backpack' || (it.cont && at !== 'inv')) add(isOpen(id) ? 'Close' : 'Open', isOpen(id) ? 'close' : 'open');
  else if (on.open && !person) add('Open', 'open');
  if (on.switchon) { const running = id === 'phone' ? S.f.phone_on : id === 'speaker' ? S.f.spk : 0; add(running ? 'Turn off' : 'Turn on', running ? 'turn off' : 'turn on'); if (id === 'tv') add('Turn off', 'turn off'); }
  if (on.listen) add('Listen', 'listen');
  if (it.go === 'END_DOCK') add('Enter', 'enter');
  if ((on.use || on.fire) && !on.switchon && !it.cont && id !== 'keypad') add('Use', 'use');
  add('Look at', 'examine');
  if (mine && !it.fixed) {
    if (npcHere().length) add('Give or show...', 'give', { pick: 'person', join: 'to' });
    add('Use with...', 'use', { pick: 'target', join: 'on' });
    if (hasContainer && !it.cont) add('Put in...', 'put', { pick: 'container', join: 'in' });
    add('Drop', 'drop');
    add('Throw...', 'throw', { pick: 'exit' });
  }
  return a.slice(0, 7);
}
// Phrases in the current room's text made only of one thing's words.
function runs(text, set) {
  const found = [];
  let run = [];
  for (const tok of text.toLowerCase().split(/([^a-z0-9']+)/)) {
    if (/^ *$|^-$/.test(tok)) continue;
    if (set.has(tok)) run.push(tok); else { if (run.length) found.push(run.join(' ')); run = []; }
  }
  if (run.length) found.push(run.join(' '));
  return found;
}
const NOHI = new Set('a an the of your some pair kitchen medicine arcade station can case blue screen change cell mobile roll length h'.split(' '));
// What a UI can offer right now. No spoilers: only what you can see or have already found out.
function context() {
  const over = !S || !!S.over, have = !!S && carried('phone');
  const base = { exits: [], items: [], scenery: [], things: [], zombies: 0, threat: false, blind: false, over, confirm: false, attackCmd: 'attack zombie', canUndo: undoStack.length > 0,
    hp: S ? S.hp : 0, battery: have ? S.bat : null, phoneOn: !!(have && S.f.phone_on), bagCount: S ? ids('inv').length : 0, bagMax: CARRY };
  if (over) return base;
  const r = rooms[S.room], blind = !!(r.dark && !lit());
  const seen = id => vis(id) && !(blind && !carried(id) && !S.f['m_' + id]);
  const visible = Object.keys(items).filter(seen);
  const containers = visible.filter(id => items[id].cont && isOpen(id));
  const list = visible.map(id => {
    const it = items[id], word = wordFor(id), on = it.on || {}, at = S.at[id];
    if (!word) return null;
    const inside = at.startsWith('in:') ? at.slice(3) : null;
    return { id, word, carried: carried(id), fixed: !!it.fixed, cont: !!it.cont, open: isOpen(id), read: !!it.read, npc: !!on.talk, openable: !!on.open, usable: !!(on.use || it.eat || it.wear),
      name: bare(it.n), where: inside ? 'in' : at === 'inv' || at === 'worn' ? at : 'here', inside, actions: actionsFor(id, word, containers.some(c => c !== id)) };
  }).filter(Boolean);
  const exits = offeredDirs().map(dir => {
    const t = destOf(S.room, dir), shut = !rooms[val(r.x[dir])] && !String(val(r.x[dir])).startsWith('END_');
    const known = S.f['k_' + S.room + dir], horde = !shut && (S.z[t] || 0) >= 3;
    return { dir, word: DNAME[dir], name: t && S.visited[t] ? rooms[t].name : null, blocked: shut ? !!(known || PLAIN_TO_SEE.includes(S.room)) : !!(horde && known) };
  });
  const scenery = [], things = [], taken = new Set();
  const text = blind ? '' : [val(r.desc), ...hereLines().map(l => l[0])].join(' \n ').replace(/['’]/g, '');
  const addThing = (phrase, id, word) => { if (!taken.has(phrase)) { taken.add(phrase); things.push({ phrase, id, word }); } };
  if (!blind) {
    for (const i of list) {
      const it = items[i.id], set = new Set(it.al.split(' ').concat(words(it.n)).filter(w => !NOHI.has(w)));
      for (const p of runs(text, set)) if (!(it.fixed && p === 'room')) addThing(p, i.id, i.word);
    }
    for (const k of Object.keys(r.scn || {})) {
      const keys = k.split(' ').filter(w => !lookup([w]));
      if (!keys.length) continue;
      const phrases = runs(text, new Set(keys));
      for (const p of phrases) addThing(p, null, p.split(' ').pop());
      const label = phrases.sort((a, b) => b.length - a.length)[0] || keys[0];
      scenery.push({ word: label.split(' ').pop(), label });
    }
  }
  things.sort((a, b) => b.phrase.length - a.phrase.length);
  const n = S.z[S.room] || 0;
  return { ...base, exits, items: list, scenery, things, zombies: n, threat: n > 0, blind, over: false, confirm: !!pending };
}
function mapData() {
  const here = S.room, shown = new Set(Object.keys(rooms).filter(id => S.visited[id])), links = new Map();
  shown.add(here);
  for (const a of [...shown]) for (const d of Object.keys(rooms[a].x)) {
    const b = destOf(a, d);
    if (!b) continue;
    shown.add(b); links.set([a, b].sort().join(), [a, b]);
  }
  return { here, rooms: [...shown].map(id => ({ id, name: S.visited[id] ? rooms[id].name : null, x: POS[id][0], y: POS[id][1], z: POS[id][2], visited: !!S.visited[id], here: id === here })), links: [...links.values()] };
}

// ---------------------------------------------------------------- PARSER
const V = Object.create(null);
const def = (names, fn, free) => names.split(' ').forEach(n => (V[n] = { fn, free })); // free: never costs a turn
const PH = [[/^(my name is|call me|change( my)? name to) (.+)/, 'name $3'], [/^(what is|whats) my name$/, 'whoami'], [/^(am|im|i m|feel) (.+)/, 'feel $2'], [/^(is|are|will|how is|wheres|where is) (mom|mum)\b.*/, 'mom'], [/^(check|examine) (under|behind) (.+)/, 'search $3'], [/^(look|check) (in|inside|into) (.+)/, 'peer $3'],
  [/^(block|blockade|bar) (.*door|entrance)$/, 'barricade door'], [/^(start|switchon|hotwire) (car|suv|jeep|engine|corolla)$/, 'drive'], [/^(lol|lmao|haha.*|hehe|omg|bruh)$/, 'lol'], [/^(flap|take off and fly|fly away)$/, 'fly'], [/^(get|find|grab|take|eat) something( to (eat|drink))?$/, 'snack'], [/^have (drink|water|latte|coffee)$/, 'drink $1'], [/^have (.+)/, 'eat $1'], [/^(do not|dont) (understand|know|get).*|^whats (going on|happening)$|^what (is|has) (going on|happening|happened)$/, 'hint'], [/^wtf.*|^what is this( game)?$|^huh$|^what$/, 'help'],
  [/^(what am i (carrying|holding)|what do i have|whats in my (pockets|hands))$/, 'inventory'], [/^(whats|what is|what can i see)( is)?( here| around( me)?| in here)?$/, 'look'], [/^what (is|was) (that )?(noise|sound)$|^whats that (noise|sound)$/, 'listen'],
  [/^(who are you|what would you like|what (does|do) (she|he|they) (want|need)|what do you (want|need))$/, 'hello'], [/^knock knock$/, 'knock'], [/^put (.+) on$/, 'wear $1'],
  [/^(go back|back|return|go back where i came from)$/, 'back'], [/^(go|walk|turn) (left|right|forward|forwards|straight|ahead|backwards?)$|^(forward|left|right)$/, 'compass'],
  [/^take me (back )?(to )?(.+)/, 'goto $3'], [/^(go|walk|get) out(?!.*\bbed\b)( of)?( .+)?$/, 'leave'], [/^(go|get|climb) (to|into|in) bed$/, 'sleep'], [/^(sit|lie|lay)( .*)?$/, 'sit'], [/^(wash|brush|shower|bathe)( .*)?$/, 'wash'],
  [/^(start again|start over|new game|restart game|start)$/, 'restart'], [/^save( my)? game$/, 'save'], [/^answer (phone|telephone)$/, 'answer'], [/^empty (.+)/, 'examine $1'], [/^((want|need) )?(help me|some help|a hint|clue)$|^(want|need) help$/, 'hint'], [/^(want|need) (.+)/, 'take $2'], [/^(what (do|should|can) (i|we) do.*|what to do|what now|now what|what next|(am )?(i )?(am )?stuck|im stuck|how (do|can) (i|we) (get out|leave|escape|win).*|where (do|should) (i|we) go.*)$/, 'hint'], [/^how (do|to|does).*(play|work).*|^what (can|do) (i|you) (say|type).*|^instructions$|^commands$/, 'help'],
  [/^(what time is it|what is time|whats time|time|check time)$/, 'time'], [/^(who am i|what am i)$/, 'whoami'],
  [/^say (thanks|thank you)( to .+)?$/, 'thanks'], [/^say (hello|hi|hey)$/, 'hello'], [/^(say (hello|hi|hey) to|greet|say (hello|hi|hey)) (.+)/, 'talk $4'], [/^say (\d{4})$/, 'code $1'],
  [/^(look for|where is|wheres|where are|find|search for|locate|where did i (leave|put|drop)) (.+)/, 'whereis $3'],
  [/^(leave|exit|go outside|get outside)( (room|house|here|building|shop|store|place))?$|^(get|climb|go|step) (out|off)( of)?( (room|house|here|building))?$/, 'leave'], [/^leave (.+)/, 'drop $1'],
  [/^ask (.+?) (about|for) (.+)/, 'askabout $1 about $3'],
  [/^pick up (.+)/, 'take $1'], [/^pick (.+) up$/, 'take $1'], [/^put down (.+)/, 'drop $1'], [/^put (.+) down$/, 'drop $1'],
  [/^(turn |switch )?(on |off )?(flashlight|torch|light)( on| off)?$/, (m, a, on, n, off) => ((on || off || '').trim() === 'off' ? 'switchoff phone' : 'flashlight')], [/^use (phone )?(flashlight|torch|light)$/, 'flashlight'],
  [/^(turn|switch|power) on (.+)/, 'switchon $2'], [/^(turn|switch|power) (.+) on$/, 'switchon $2'], [/^(turn|switch|power|shut) off (.+)/, 'switchoff $2'], [/^(turn|switch|power|shut) (.+) off$/, 'switchoff $2'],
  [/^watch (tv|television|news)$/, 'switchon tv'], [/^put on (.+)/, 'wear $1'], [/^take off (.+)/, 'remove $1'], [/^look around$/, 'look'],
  [/^(read|check|open|view) (my |phone )?(messages|message|texts|text|alerts?)$/, 'examine phone'],
  [/^(get )?dressed$|^get dress$/, 'dress'], [/^(get|climb|hop|roll) (out of|out from) bed$|^(get|wake) up$/, 'rise'],
  [/^where (am i|are we)$|^where$/, 'where'], [/^thank you.*|^thanks.*/, 'thanks'], [/^run away.*|^(flee|escape)$/, 'run'],
  [/^look (out|out of|through) (.+)/, 'examine $2'], [/^look (at) (.+)/, 'examine $2'], [/^look (in|inside|into|under|behind|on) (.+)/, 'search $2'],
  [/^go (back )?home$/, 'goto home'], [/^(go|walk|run|travel|head) (back )?to (.+)/, 'goto $3'],
  [/^(get|climb|go|hop|step) (in|into|on|onto|through) (.+)/, 'enter $3'],
  [/^(talk|speak|chat) (to|with) (.+)/, 'talk $3'], [/^ask (.+)/, 'talk $1'], [/^listen to (.+)/, 'listen $1'], [/^knock (on|at) (.+)/, 'knock $2'],
  [/^(fire|shoot|launch) (flare|signal|gun|flaregun)( gun)?( into air)?$/, 'fire flare gun'], [/^dial (911)$/, 'call 911'], [/^phone (.+)/, 'call $1'], [/^(enter|type|input|punch|press|dial|key|use) (in )?(code )?(\d+)$/, 'code $4'],
  [/^(swipe|scan|tap|insert) (.+)/, 'swipe $2'], [/^(connect|plug in|plug) (.+)/, 'plug $2'], [/^(\d{4})$/, 'code $1'], [/^(g)$/, 'again']];
const PREP = new Set('with using into in on to at from onto toward'.split(' '));
const NOFIND = new Set('name feel mom lol fly snack back compass answer sit wash cry die sorry please go walk run save help code call text goto make build drive whereis askabout say sing pray smell sniff scream yell shout jump dance hide sleep wait z leave exit time whoami hello hi hey yo thanks yes no hint'.split(' '));
const LISTS = new Set('put place insert stuff take get grab steal pickup drop discard examine x inspect check read eat drink wear remove'.split(' '));
const ALWAYS = new Set('wait z jump dance scream yell shout hide sleep'.split(' '));
const ATTACKS = new Set('attack kill hit fight stab swing punch kick stomp shoot'.split(' '));
let spent = false; // a deliberate act that changed nothing but still takes time
const isVerb = w => !!(V[w] || DIR[w] || /^(pick|put|turn|switch|look|get|go|shut|ask|knock|plug|launch|insert)$/.test(w));
function commands(line) { // "take phone, go east and look" -> three commands; "take phone and charger" stays whole
  const out = [];
  for (const piece of line.split(/[,.;]|\bthen\b|\band\b/).map(x => x.trim()).filter(Boolean)) {
    const w = piece.split(' ');
    if (out.length && (!isVerb(w[0]) || (w.length === 1 && lookup(w)))) out[out.length - 1] += ' and ' + piece; else out.push(piece);
  }
  return out;
}
function run(raw) {
  out = []; tags = []; sounds = [];
  const flush = () => out.join('\n');
  const line = raw.toLowerCase().replace(/['’]/g, '').replace(/\b(mrs|mr|st)\./g, '$1').replace(/[^a-z0-9\s,.;?]/g, ' ').replace(/(?!^)\?/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(undo|oops)$/.test(line)) { undo(); return flush(); }
  if (S.over) {
    if (line === 'restart') { init(); describeStart(); return flush(); }
    if (line === 'restore' || line === 'load') { V.restore.fn(); return flush(); }
    if (line === 'quit') { say('Thanks for playing. Close the tab, or type RESTART.'); return flush(); }
    say(S.over === 'dead' ? 'You are dead. Type UNDO, RESTART, RESTORE, or QUIT.' : 'The game is over. Type UNDO, RESTART or RESTORE.'); return flush();
  }
  if (pending) { const yes = pending; pending = null; if (/^(y|yes)$/.test(line)) yes(); else say('Okay, carrying on.', 'dim'); return flush(); }
  const list = commands(line);
  if (!list.length) { say('I beg your pardon?'); return flush(); }
  for (const c of list) {
    const room = S.room, z = S.z[S.room] || 0;
    stop = false;
    exec(c);
    if (stop || S.over || pending || (S.z[S.room] || 0) > (S.room === room ? z : 0)) break;
  }
  return flush();
}
function undo() {
  if (!undoStack.length) return say('There is nothing to undo.', 'dim');
  const snap = undoStack.pop();
  S = JSON.parse(snap); pending = null;
  say('Undone. (That never happened.)', 'hint');
  describe(false);
  if (S.zt >= 2 && (S.z[S.room] > 0 || (rooms[S.room].dark && !lit()))) say('You are still one move from being bitten. Get out, fight, or UNDO again.', 'danger');
  S = JSON.parse(snap);
}
function pronouns(t) {
  if (!/\b(it|them|him|her)\b/.test(t)) return t;
  const person = () => { const h = npcHere().filter(i => i !== 'biscuit'); return S.who && lookup(S.who.split(' ')) ? S.who : h.length === 1 ? wordFor(h[0]) : ''; };
  const it = S.z[S.room] > 0 && /^(attack|kill|hit|fight|stab|punch|shoot) /.test(t) ? 'zombie' : S.it;
  if (!(S.z[S.room] > 0)) t = t.replace(/^(attack|kill|hit|fight|stab|punch|shoot) it\b/, '$1');
  let lost = '';
  const open = S.it && lookup(S.it.split(' '));
  if (/^take it$/.test(t) && open && items[open].cont && S.them) t = 'take them';
  t = t.replace(/\b(it|them|him|her)\b/g, p => { const v = p === 'it' ? it : p === 'them' ? S.them || it : person(); if (!v) lost = p; return v || p; });
  if (lost) { say(/^(him|her)$/.test(lost) && !npcHere().length ? 'There is nobody here to do that with.' : `I am not sure what you mean by "${lost}". Name it for me.`); return null; }
  return t;
}
function exec(line) {
  const snap = JSON.stringify(S), moves = S.moves, game = S;
  act(line);
  if (S !== game) return; // a different game was loaded
  remember();
  if (S.moves !== moves || S.over) { undoStack.push(snap); if (undoStack.length > 20) undoStack.shift(); }
}
function act(line) {
  let t = line.replace(/\?/g, '').split(' ').filter(w => !['the', 'a', 'an', 'my', 'some', 'please'].includes(w)).join(' ') || (line.includes('?') ? 'help' : 'please');
  if (t === 'again' || t === 'g') { if (!S.last) return say('Again what?'); t = S.last; } else S.last = t;
  t = t.replace(/^((i want to|i wanna|i need to|i would like to|id like to|i am going to|im going to|i will|i|can i|can you|could i|let me|lets|try to|try and) )+/, '');
  t = t.replace(/^what time is it$/, 'time').replace(/\b(it|them) all$/, 'all').replace(/\b(north|south) (east|west)\b/g, '$1$2'); // that "it" is not a thing
  t = pronouns(t);
  if (t === null) { stop = true; return; }
  for (const [re, rep] of PH) t = t.replace(re, rep);
  const w = t.split(' '), verb = w[0], rest = w.slice(1);
  spent = false;
  const before = sig(), moves = S.moves;
  const finish = (v, a) => {
    if (v && v.free) return;
    if (!S.over && S.moves === moves && (spent || sig() !== before || ALWAYS.has(verb) || (ATTACKS.has(verb) && a && a.zombie))) tick();
  };
  if (DIR[verb] && !rest.length) { go(DIR[verb]); return finish(); }
  let v = V[verb];
  if (!v && lookup(w)) return act(`examine ${t}`); // a bare noun means "tell me about it"
  if (!v && !rest.length && isNoun(verb)) { stop = true; return say(`You can't see any ${verb} here.`); }
  if (!v && /^(is|are|am|im)$/.test(verb)) { stop = true; return say('Hard to say from here. LOOK shows what is around you, and HINT suggests what to do.'); }
  if (!v && /^(what|whats|who|whos|why|how|when|where|does|did|should|would|will)$/.test(verb)) { stop = true; return say('Good question. LOOK shows you what is here, HINT suggests what to do, and HELP lists what you can say.'); }
  if (!v) {
    stop = true;
    const noun = rest.map((x, i) => rest.slice(i)).map(x => lookup(x)).find(Boolean);
    return say(`I don't know the word "${verb}".` + (noun ? ` I do know the ${bare(items[noun].n)}, though: try EXAMINE ${wordFor(noun).toUpperCase()}, or HELP.` : ' Type HELP for things I do know.'));
  }
  if (ATTACKS.has(verb) && S.z[S.room] > 0 && (!rest.length || rest[0] === 'with')) rest.unshift('zombie'); // one threat: it is the target
  if (verb === 'board' && !rest.length && S.room === 'pier') rest.push('boat');
  let pi = rest.findIndex((x, i) => i > 0 && PREP.has(x));
  if (pi < 0) pi = rest.length;
  const P = { verb, n1: rest.slice(0, pi).join(' '), prep: rest[pi], n2: rest.slice(pi + 1).join(' ') };
  if (NOFIND.has(verb)) { P.n1 = rest.join(' '); P.n2 = ''; delete P.prep; }
  if (['throw', 'toss', 'chuck'].includes(verb) && !P.n2 && rest.length > 1 && DIR[rest[rest.length - 1]]) { P.n1 = rest.slice(0, -1).join(' '); P.n2 = rest[rest.length - 1]; }
  if (P.n1 === 'everything') P.n1 = 'all';
  // several things at once
  if (/^(all|everything)( (except|but) .+)?$/.test(P.n1) && /^(take|get|grab|drop|discard)$/.test(verb)) {
    const not = P.n1.replace(/^\w+( (except|but) )?/, '').split(' and ').filter(Boolean).map(x => lookup(x.split(' ')));
    V[verb].fn(null, null, { ...P, n1: 'all', not }); return finish(v);
  }
  if (/ and /.test(P.n1)) {
    const parts = P.n1.split(' and ');
    if (LISTS.has(verb)) {
      const got = parts.map(x => find(x)).filter(Boolean), into = P.n2 ? find(P.n2) : null;
      if (!got.length || (P.n2 && !into)) { stop = true; return; }
      S.them = parts.join(' and '); S.it = parts[0];
      for (const a of got) { const n = out.length; v.fn(a, into, { ...P, n1: a.id ? wordFor(a.id) : a.name }, 1); if (out.length > n && !/^(take|get|grab)$/.test(verb) && (got.length > 1)) out[n] = `${cap(bare(a.n || a.name))}: ${out[n]}`; if (S.over) break; }
      return finish(v);
    }
    P.n1 = parts[0]; if (!P.n2) P.n2 = parts.slice(1).join(' and ');
  }
  if (/^(give|show|hand|offer)$/.test(verb) && !P.n2) { // SHOW GUARD PHONE, GIVE MRS ALVAREZ PILLS
    const x = P.n1.split(' ');
    for (let i = 1; i < x.length && !lookup(x); i++) if (lookup(x.slice(0, i)) && lookup(x.slice(i))) { P.n1 = x.slice(0, i).join(' '); P.n2 = x.slice(i).join(' '); }
    if (!P.n2 && x.length > 1 && !lookup(x) && /^(mrs|alvarez|maya|reyes|officer|sam|hiker|guard)$/.test(x[0])) P.n1 = x[0]; // they are not here: say so about them
  }
  let a = null, b = null;
  if (P.n1 && P.n1 !== 'all' && !NOFIND.has(verb)) { a = find(P.n1); if (!a) { stop = true; return; } }
  if (P.n2) { if (DIR[P.n2]) P.dir = DIR[P.n2]; else { b = find(P.n2); if (!b) { stop = true; return; } } }
  if (a) { S.it = P.n1; if (a.on && a.on.talk && a.id !== 'biscuit') S.who = P.n1; }
  if (b && b.on && b.on.talk && b.id !== 'biscuit') S.who = P.n2;
  let hv = { move: 'push', shove: 'push', drag: 'push', barricade: 'push', show: 'give', hand: 'give', offer: 'give', get: 'take', grab: 'take', check: 'examine' }[verb] || verb;
  if (hv === 'give' && a) {
    if (a.on && a.on.give && b && b.id) { const x = a; a = b; b = x; } // SHOW GUARD PHONE
    if (!b) { const h = npcHere(); if (h.length === 1 && h[0] !== a.id) b = items[h[0]]; else if (!h.length) return say('There is nobody here to give it to.'); }
    if (b && a.id && a.id !== 'phone' && !a.fixed && !carried(a.id)) return say("You don't have that.");
  }
  if (hv === 'use' && a && b) { useOn(a, b); return finish(v, a); }
  if (a && a.scn && SCN[a.word] && SCN[a.word][hv]) { say(SCN[a.word][hv]); return finish(v, a); }
  const hk = hv === 'give' ? (b && b.on && b.on.give && (x => b.on.give(a))) : a && a.on && a.on[hv];
  if (hk && !S.over) { const r = hk(b); if (typeof r === 'string') say(r, ['talk', 'give', 'knock'].includes(hv) ? 'speech' : a && a.id === 'phone' ? 'phone' : ''); if (r !== undefined) return finish(v, a); }
  v.fn(a, b, P);
  finish(v, a);
}
const SCN = { burrito: { eat: 'You are hungry, but you are not stranger\'s-dashboard-burrito hungry. Yet.', take: 'You leave the burrito. Some things are between a person and their SUV.' }, water: { drink: 'You drink straight from the tap like a goblin. Cold, clean, and free.' } };
// USE X ON Y: hand it to whatever verb that pair really means.
const TOOLS = ['crowbar', 'rangerkey', 'cutters', 'keycard', 'knife', 'ducttape', 'pipe', 'coins', 'charger', 'bank', 'bank2', 'solar'];
function useOn(a, b) {
  if (b.zombie) return V.attack.fn(b, a, { verb: 'attack' });
  if (a.zombie || a.scn) { if (b.id) { const x = a; a = b; b = x; } else return say("You can't use that."); }
  else if (b.id && !TOOLS.includes(a.id) && TOOLS.includes(b.id)) { const x = a; a = b; b = x; }
  if (b.zombie) return V.attack.fn(b, a, { verb: 'attack' });
  if (b.scn) return /^(me|self|myself|yourself)$/.test(b.word) ? V.use.fn(a, null, { verb: 'use' }) : say(`You try ${a.n} on the ${b.name}. Nothing happens, but you committed to it.`);
  const i = a.id, j = b.id, has = (x, y) => (i === x && j === y) || (i === y && j === x);
  if (i === j) return say('That would be quite a trick.');
  if (has('phone', 'charger') || (['bank', 'bank2', 'solar'].includes(i) && (j === 'phone' || j === 'charger'))) return V.plug.fn(a, b, { verb: 'plug' });
  if (['knife', 'pipe', 'ducttape'].includes(i) && ['knife', 'pipe', 'ducttape'].includes(j)) return say(makeSpear());
  if (i === 'crowbar' && b.on && b.on.pry) return say(b.on.pry(a));
  if (i === 'cutters' && b.on && b.on.cut) return say(b.on.cut(a));
  if (i === 'rangerkey' && j === 'rdoor') return say(rangerDoor());
  if (i === 'keycard' && j === 'keypad') return say(swipe());
  if (i === 'coins' && j === 'machine') return say(playMachine());
  if (b.on && b.on.give) return carried(i) ? say(b.on.give(a), 'speech') : say("You don't have that.");
  if (b.cont && !a.fixed) return V.put.fn(a, b, { verb: 'put' });
  if (j === 'biscuit') return say('Biscuit sniffs it and decides it is not cheese.');
  say(`You try ${a.n} on ${b.n}. Nothing happens, but you committed to it.`);
}

// -- verbs
def('look l', () => describe(true));
def('inventory i inv', () => {
  const inv = ids('inv'), worn = ids('worn');
  if (!inv.length && !worn.length) return say('You are empty-handed. (Not even the phone? Bold.)');
  say('You are carrying:');
  for (const i of inv) { const c = ids('in:' + i); say('  ' + cap(items[i].n) + (items[i].cont && c.length ? ', containing: ' + c.map(x => items[x].n).join(', ') : ''), 'item'); }
  for (const i of worn) say('  ' + cap(items[i].n) + ' (being worn)', 'item');
  say(`(${inv.length}/${CARRY} items in hand)`);
});
def('examine x inspect check', (a, b, P) => {
  if (!P.n1) return describe(true);
  if (a.scn) return say(a.scn);
  if (a.zombie) return say('Gray, glassy-eyed, and walking like it has lost something important. It does not blink.');
  say(val(a.d), a.id === 'phone' ? 'phone' : '');
  if (a.cont && isOpen(a.id)) { const c = ids('in:' + a.id); say(c.length ? `It contains: ${c.map(i => items[i].n).join(', ')}.` : 'It is empty.'); }
});
def('take get grab steal pickup', (a, b, P, q) => {
  if (P.n1 === 'all') {
    if (rooms[S.room].dark && !lit()) return say('It is too dark to see anything.');
    const l = ids(S.room).filter(i => !items[i].fixed && !(items[i].lst === '' && !S.f['m_' + i]) && !(P.not || []).includes(i));
    if (!l.length) return say('There is nothing here to take.');
    l.forEach(i => V.take.fn(items[i], null, {}, 1)); return;
  }
  if (!a) return say('Take what?');
  if (a.zombie) return say('Absolutely not. Your mom raised you better.');
  if (a.scn || a.fixed) return say(a.scn ? "You can't take that." : (a.fixmsg || "You can't take that."));
  const at = S.at[a.id];
  if (at === 'inv') return say('You already have it.');
  if (at === 'worn') return say('You are wearing it.');
  if (ids('inv').length >= CARRY) return say(`${q ? cap(a.n) + ': ' : ''}You are carrying too much already. (Drop something, or PUT things in your backpack.)`);
  S.at[a.id] = 'inv'; S.f['m_' + a.id] = 1;
  if (S.f.plugged && (a.id === 'phone' || a.id === 'charger')) { S.f.plugged = 0; say('(You unplug it.)'); }
  if (a.pts) aw(a.pts[0], a.pts[1]);
  say(q ? `${cap(a.n)}: Taken.` : 'Taken.');
});
def('drop discard', (a, b, P) => {
  if (P.n1 === 'all') { const l = ids('inv').filter(i => !(P.not || []).includes(i)); if (!l.length) return say('You have nothing to drop.'); l.forEach(i => { S.at[i] = S.room; S.f['m_' + i] = 1; }); return say('Dropped.'); }
  if (!a) return say('Drop what?');
  if (a.scn || a.zombie || a.fixed) return say("You don't have that.");
  const at = S.at[a.id];
  if (at !== 'inv' && at !== 'worn' && !(at || '').startsWith('in:')) return say("You don't have that.");
  S.at[a.id] = S.room; S.f['m_' + a.id] = 1; say('Dropped.');
});
def('put place insert stuff', (a, b, P) => {
  if (!a) return say('Put what?');
  if (!b) return say('Put it where?');
  if (a.scn || a.fixed || a.zombie) return say("You can't move that.");
  if (!b.cont) return say("You can't put things in that.");
  if (!isOpen(b.id)) return say(`The ${bare(b.n)} is closed.`);
  if (a.id === b.id) return say('That would be quite a trick.');
  if (ids('in:' + b.id).length >= (b.id === 'backpack' ? PACK : 6)) return say("It's full.");
  S.at[a.id] = 'in:' + b.id; say('Done.');
});
def('open', (a, b, P) => {
  if (!a) return say('Open what?');
  if (a.scn || a.zombie || !a.cont) return say("You can't open that.");
  if (isOpen(a.id)) return say('It is already open.');
  S.f['o_' + a.id] = 1;
  const c = ids('in:' + a.id);
  if (c.length) { S.them = c.map(wordFor).join(' and '); if (c.length === 1) S.it = wordFor(c[0]); }
  say(c.length ? `Opening the ${bare(a.n)} reveals ${c.map(i => items[i].n).join(', ')}.` : 'Opened. It is empty.');
});
def('close shut', (a, b, P) => { if (!a || !a.cont) return say("You can't close that."); if (!isOpen(a.id)) return say('It is already closed.'); S.f['o_' + a.id] = 0; say('Closed.'); });
def('search', (a, b, P) => {
  if (!a) return say('Search what?');
  if (a.cont) { if (!isOpen(a.id)) return say("It's closed."); const c = ids('in:' + a.id); return say(c.length ? `It contains: ${c.map(i => items[i].n).join(', ')}.` : 'It is empty.'); }
  say('Nothing. Genuinely nothing.');
});
def('read', (a, b, P) => { if (!a) return say('Read what?'); if (a.scn) return say(a.scn); if (a.id === 'phone') return say(val(a.d), 'phone'); if (a.read) { say(val(a.d)); if (a.pts) aw(a.pts[0], a.pts[1]); return; } say('There is nothing to read there.'); });
def('wear', (a, b, P) => {
  if (!a) return say('Wear what?');
  if (!a.wear) return say("You can't wear that.");
  if (S.at[a.id] === 'worn') return say('You are already wearing it.');
  S.at[a.id] = 'worn'; S.f['m_' + a.id] = 1; if (a.pts) aw(a.pts[0], a.pts[1]); if (a.id === 'hoodie') aw('hoodie', 1); say(`You put on ${a.n}. ` + (a.armor ? 'It might just stop a bite.' : ''));
});
def('remove', (a, b, P) => { if (!a || S.at[a.id] !== 'worn') return say("You're not wearing that."); S.at[a.id] = 'inv'; say('Removed.'); });
def('eat drink', (a, b, P) => {
  if (!a) return say('Eat what?');
  if (a.zombie || a.scn || !a.eat) return say("That's not edible. Zombie apocalypse or not, there are limits.");
  if (S.at[a.id] === S.room || S.at[a.id].startsWith('in:')) S.f['m_' + a.id] = 1;
  S.at[a.id] = 'gone'; say(a.eat);
  if (a.heal && S.hp < 3) { S.hp++; say('(You feel a bit better.)'); }
});
def('use', (a, b, P) => {
  if (!a) return say('Use what?');
  if (a.wp) return say('Try ATTACK something with it.');
  if (a.zombie || a.scn) return say("You can't use that.");
  if (a.eat) return V.eat.fn(a, b, P);
  if (a.wear) return V.wear.fn(a, b, P);
  if (a.on && a.on.use) return say(a.on.use());
  say("You're not sure how to use that.");
});
def('switchon', (a, b, P) => { if (!a) return say('Turn on what?'); say("You can't turn that on."); });
def('switchoff', (a, b, P) => { if (!a) return say('Turn off what?'); say("You can't turn that off."); });
def('flashlight', () => {
  if (!vis('phone')) return say('Your flashlight is your phone, and your phone is not here.');
  if (S.bat <= 0) return say('Nothing. The battery is dead.');
  if (S.f.phone_on) return say('Your phone is on, so you have all the light it can give.');
  S.f.phone_on = 1; say('The screen lights up, and you have a flashlight.', 'phone');
});
def('unplug', (a) => {
  if (!a || (a.id !== 'phone' && a.id !== 'charger')) return say('There is nothing there to unplug.');
  if (!S.f.plugged) return say('It is not plugged in.');
  S.f.plugged = 0; say('You pull the plug. Charging stops.');
});
function signal(P, texting) {
  const who = P.n1.replace(/^(to )?/, '');
  if (!vis('phone')) return say('Your phone is not here. Calling out the window does not count.');
  if (S.bat <= 0) return say('Your phone is dead. Dead dead.', 'phone');
  if (!S.f.phone_on) return say('Your phone is off. (TURN ON PHONE.)', 'phone');
  if (!who) return say(texting ? 'Text who?' : 'Call who? Mom? Dani? The pizza place is closed.');
  const dark = !S.f.power, mom = /^(mom|mum)/.test(who), dani = /^dani/.test(who), help = /911|999|112|police|emergency|help/.test(who), them = /^(daughter|son|dad|friend|sister|brother|grandma|grandpa|wife|husband)/.test(who) ? `your ${who}` : who;
  if (dark) return say(texting ? 'You type it out, hit send, and watch it sit there. [Not Delivered]. No bars.' : 'No service. The bars are gone, and they are not coming back.', 'phone');
  if (help) return say(texting ? 'You text 911. An auto-reply: "All dispatchers are busy. Proceed to an evacuation site."' : 'All circuits are busy. A recording tells you to proceed to an evacuation site, then hangs up on you.', 'phone');
  if (mom) return say(texting ? 'You send "where r u". Delivered. No reply. She never charges that thing.' : 'Straight to voicemail. "Hi, it\'s M. Torres, I\'m probably on shift. Eat something." Beep. You say something brave and hang up.', 'phone');
  if (dani) return say(texting ? (S.moves >= 30 ? 'Dani: "still in the garage. if u die i get ur hoodie"' : 'Dani is typing... Dani is still typing... Dani stops typing.') : (S.moves >= 30 ? 'It rings once. A whisper: "DUDE. I am HIDING. Text me." Click.' : 'It rings and rings. Who calls people? Dani would rather face the zombies.'), 'phone');
  say(texting ? `You text ${them}. Delivered. Nothing back. Everyone has bigger problems.` : `You call ${them}. Nobody picks up. Nobody picked up before today, either.`, 'phone');
}
def('call', (a, b, P) => signal(P, false));
def('text message dm', (a, b, P) => signal(P, true));
def('phone', () => say(vis('phone') ? phoneScreen() : 'Your phone is not here. You feel it in your soul.', 'phone'));
def('push pull move shove drag barricade', (a, b, P) => {
  if (P.verb === 'barricade' && !a) return say(barricade());
  if (!a) return say('Push what?');
  say('You shove it. Nothing useful happens.');
});
def('knock', (a, b, P) => {
  if (!a && S.room === 'porch') return say(mrsTalk(), 'speech');
  if (!a && !['edoor', 'rdoor', 'keypad', 'frontdoor'].some(vis)) return say('Knock on what?');
  say('Nobody answers.');
});
def('talk', (a, b, P) => {
  if (!a) { const h = npcHere(); return h.length === 1 ? say(items[h[0]].on.talk(), 'speech') : say('Talk to whom?'); }
  if (a.zombie) return say('You say "hello". It groans. A great conversationalist it is not.');
  say('It does not have much to say.');
});
def('hello hi hey yo', () => { const h = npcHere(); if (h.length === 1) return say(items[h[0]].on.talk(), 'speech'); say(h.length ? 'Say hello to whom? (TALK followed by a name.)' : S.z[S.room] > 0 ? 'You say hi. The dead do not do small talk.' : 'You say hello to an empty room. It goes about as well as your group chat.'); });
def('thanks', () => say(npcHere().length ? 'They nod. Manners survive the apocalypse.' : 'You are welcome, you guess?'));
def('yes y no nope', () => say('Nobody asked you a yes or no question. Respect the confidence, though.'));
def('pet', (a, b, P) => { if (!a) return say('Pet what?'); say('You pat it. It does not appreciate it.'); });
def('listen', () => {
  const n = Object.values(S.z).reduce((s, x) => s + x, 0);
  say(S.moves < 12 ? 'Quiet. A distant dog barks. A car alarm somewhere.' : S.z[S.room] > 0 ? 'Moaning, loud and close.' : n > 8 ? 'Distant screaming and a lot of low, wet moaning.' : 'Sirens in the distance, and far-off groaning.');
});
def('wait z', () => say('You wait. Nothing. Not even a notification.'));
def('attack kill hit fight stab swing punch kick stomp', (a, b, P) => {
  if (!a) return say(S.z[S.room] > 0 ? 'Attack what?' : 'There is nothing here that needs hitting. Save your arm.');
  if (!a.zombie) return say(a.id === 'biscuit' ? 'You monster. Biscuit looks at you with betrayal.' : "Violence isn't the answer to this one.");
  if (rooms[S.room].dark && !lit()) return say('You swing wildly in the dark and hit nothing.');
  const w = b && b.wp ? b : b ? null : ids('inv').concat(ids('worn')).map(i => items[i]).find(i => i.wp);
  if (b && b.wp && !carried(b.id)) return say(`You aren't holding ${b.n}.`);
  if (b && !b.wp) return say(`Hitting a zombie with ${b.n} is a bold choice, but not an effective one.`);
  if (!w) { sfx('strike'); return say('You punch the zombie with your bare hand. Your knuckles hurt. The zombie is unimpressed.'); }
  S.z[S.room]--; sfx('strike'); aw('kill', 3);
  say((b ? '' : `(with ${w.n})\n`) + w.wp.msg);
  if (w.wp.risk) bite('the zombie');
  if (!S.z[S.room]) say('The room is still.');
});
def('throw toss chuck', (a, b, P) => {
  if (!a) return say('Throw what?');
  if (a.scn || a.fixed || a.zombie) return say("You can't throw that.");
  if (!carried(a.id)) return say("You don't have that.");
  if (P.dir) {
    const t = exitTo(P.dir);
    if (!rooms[t]) { S.at[a.id] = S.room; S.f['m_' + a.id] = 1; return say('It bounces off a wall and lands at your feet.'); }
    S.at[a.id] = t; S.f['m_' + a.id] = 1; (S.seen || (S.seen = {}))[a.id] = t; return say(`You hurl ${a.n} ${DNAME[P.dir]}. It clatters into ${rooms[t].name}.`);
  }
  S.at[a.id] = S.room; S.f['m_' + a.id] = 1; say(b ? `You throw ${a.n} at ${b.n || b.name}. It bounces off and lands nearby.` : 'You throw it. It clatters nearby.');
});
def('pry force break smash', (a, b, P) => { if (!a) return say('Pry what?'); say("That won't budge."); });
def('cut', (a, b, P) => { if (!a) return say('Cut what?'); say("You can't cut that."); });
def('tape', (a, b, P) => { if (!a) return say('Tape what?'); say("That doesn't need taping."); });
def('make build craft', (a, b, P) => say(/spear/.test(P.n1) ? makeSpear() : 'You are not that kind of crafty. A spear, maybe.'));
def('unlock', (a, b, P) => { if (!a) return say('Unlock what?'); say("It doesn't unlock."); });
def('plug charge', (a, b, P) => {
  const bank = [a, b].find(x => x && (x.id === 'bank' || x.id === 'bank2' || x.id === 'solar'));
  if (bank) return say(bank.id === 'solar' ? useSolar() : usePower(bank.id));
  if (!vis('phone')) return say('You have no phone here.');
  if (!vis('charger')) return say('You need a charger.');
  if (!rooms[S.room].outlet) return say('There is no outlet here.');
  if (!powered(S.room)) return say('The power is out. Nothing happens.');
  S.at.phone = S.at.charger = S.room; S.f.plugged = S.room; say(`You plug the charger into ${rooms[S.room].gen ? "the guard's generator" : 'the wall'} and set your phone down beside it. The charging icon glows. (+10% a turn. Pick up the phone or charger and it stops. The phone only charges while it stays here.)`);
});
def('swipe', () => say(swipe()));
def('code', (a, b, P) => {
  if (S.room !== 'bunker_door') return say('There is no keypad here.');
  const c = (P.n1 || '').replace(/\D/g, '');
  if (c.length !== 4) return say('The keypad wants a four-digit code.');
  if (c !== '6174') return say('The keypad buzzes angrily. Wrong code.');
  if (S.f.coded) return say('The keypad is already green.');
  S.f.coded = 1; aw('code', 2);
  say(S.f.swiped ? doorOpens() : 'The keypad chimes. A green light. The card slot is still waiting.');
});
def('fire shoot', (a, b, P) => { if (a && a.zombie) return V.attack.fn(a, b, P); if (!vis('flaregun')) return say('You have nothing to fire.'); say(fireFlare()); });
def('give show hand offer', (a, b, P) => { if (!a) return say('Give what?'); if (!b) return say('To whom?'); say('It does not seem interested.'); });
def('enter board', (a, b, P) => {
  if (!P.n1) return say('Enter what?');
  if (a && a.go) return a.go.startsWith('END_') ? win(a.go) : go(a.go);
  const t = roomNamed(P.n1), d = t && exitDirs().find(d => destOf(S.room, d) === t);
  if (d) return go(d);
  if (t && t !== S.room && !(a && a.id)) return V.goto.fn(a, b, P);
  say("You can't get in there.");
});
// "enter shop" must work although the shop is not an object, so ENTER looks its noun up itself.
NOFIND.add('enter'); NOFIND.add('board');
const enter = V.enter.fn;
V.enter.fn = V.board.fn = (a, b, P) => {
  if (P.n1) { const id = lookup(P.n1.split(' ')); a = id ? items[id] : null; if (!a && (!roomNamed(P.n1) || /^(boat|ferry)$/.test(P.n1))) { a = find(P.n1); if (!a) { stop = true; return; } } }
  enter(a, b, P);
};
def('go walk run', (a, b, P) => {
  const d = DIR[P.n1];
  if (d) return go(d);
  if (P.n1 && roomNamed(P.n1)) return V.goto.fn(a, b, P);
  if (!P.n1) return say(S.z[S.room] > 0 ? `Yes. Run. Pick a way out: ${exitList()}.` : `Go where? (${cap(exitList())}.)`);
  say("Which direction? (Try N, S, E, W, NE, NW, SE, SW, UP, DOWN, IN, OUT.)");
});
function roomNamed(ph) {
  const w = words(ph);
  const all = Object.keys(rooms).filter(id => { const set = words(rooms[id].name).concat(NICK[id].split(' ')); return w.every(x => set.includes(x)); });
  const near = exitDirs().map(d => destOf(S.room, d));
  return all.find(id => id !== S.room && near.includes(id)) || all.find(id => words(rooms[id].name).join(' ') === w.join(' ')) || all.find(id => S.visited[id]) || all[0];
}
function path(to) { // shortest way through rooms you know, as a list of directions
  const queue = [[S.room, []]], seen = new Set([S.room]);
  for (const [r, p] of queue) for (const d of Object.keys(rooms[r].x)) {
    const t = val(rooms[r].x[d]);
    if (!rooms[t] || seen.has(t) || !S.visited[t]) continue;
    if (t === to) return p.concat(d);
    seen.add(t); queue.push([t, p.concat(d)]);
  }
  return null;
}
def('goto', (a, b, P) => {
  const to = roomNamed(P.n1);
  if (!to) { const id = lookup(P.n1.split(' ')); return say(id ? `The ${bare(items[id].n)} is right here.` : 'You do not know any place by that name.'); }
  if (to === S.room) return say('You are already there.');
  const near = exitDirs().find(d => destOf(S.room, d) === to);
  if (near) return go(near);
  if (!S.visited[to]) return say(`You do not know the way there yet. Ways out from here: ${exitList()}.`);
  const p = path(to);
  if (!p) return say('You cannot find a way back there. Something is shut between here and there.');
  for (let i = 0; i < p.length; i++) {
    stop = false;
    const from = S.room;
    go(p[i]);
    if (S.room === from) { if (spent) tick(); return; }
    tick();
    if (i < p.length - 1 && (stop || S.over || S.z[S.room] > 0)) { say('(You stop there.)', 'dim'); stop = true; return; }
  }
});
def('leave exit', () => leave());
def('time', () => say(vis('phone') && lit() ? `Your phone says ${phoneTime()}.` : 'No clock in reach. Judging by the vibes, it is apocalypse o\'clock.', 'phone'), 1);
def('whoami', () => say(find('me').scn), 1);
def('name', (a, b, P) => { setName(P.n1); say(S.name ? `All right. You are ${fullName()}.` : 'MY NAME IS, and then your name.'); }, 1);
def('say', (a, b, P) => say(P.n1 ? `You say "${P.n1}" out loud. It lands about as well as you would expect.` : 'Say what?'));
def('sing', () => say('You sing the chorus of something. Your voice cracks. Nobody claps, which is for the best.'));
def('pray', () => say('You put in a quick word with whoever is listening. Read receipts are off.'));
def('smell sniff', () => say(S.z[S.room] > 0 ? 'Something sweet and very wrong. That would be the company.' : 'Smoke, far off.'));
def('hug kiss cuddle', (a, b, P) => {
  if (!a) return say(cap(P.verb) + ' who?');
  if (a.zombie) return say('Absolutely not. That is how this whole thing spreads.');
  if (a.id === 'biscuit') return say('You squish Biscuit. He allows it. Morale restored.');
  if (a.on && a.on.talk) return say(`${cap(bare(a.n))} is not really in a ${P.verb} mood. Fair. Maybe just TALK.`);
  say('It does not love you back.');
});
def('whereis', (a, b, P) => {
  const w = P.n1.split(' ').filter(x => x !== 'my'), id = lookup(w);
  const place = !id && !recall(w) && roomNamed(w.join(' '));
  if (place) return say(place === S.room ? 'You are standing in it.' : S.visited[place] ? `You have been there. GO TO ${w.join(' ').toUpperCase()} walks you back.` : `You have not found it yet. Ways out from here: ${exitList()}.`);
  if (id) return say(carried(id) ? 'You have it on you.' : 'It is right here.');
  const gone = recall(w);
  if (gone) return say(reminder(gone));
  say(w.length && isNoun(w[w.length - 1]) ? 'You have not come across that yet, or it is used up.' : 'I am not sure what you are looking for. LOOK shows what is here.');
});
// ASK <person> ABOUT <topic>: a few short answers each, otherwise the usual talk line.
const TOPICS = {
  mrs: [[/key|station|ranger/, () => S.f.pillsGiven ? '"The brass one, mi amor. KESTREL STN. It opens the Ranger Station up the mountain."' : '"Hector\'s key? My pills first, mi amor. Then we talk."'],
    [/pill|medicine|heart/, () => S.f.pillsGiven ? '"I took one already. You are a good child."' : '"At the pharmacy, west of the square. A paper bag with my name on it."'],
    [/hector|husband/, () => S.f.s_log ? '"He is all right? You are sure? Ay, that man. Thank you."' : '"Thirty years a ranger. He retired in spring. Last night the phone rang, and he put his hat on and went. I have not heard from him since."'],
    [/biscuit|dog|corgi/, () => S.f.dog ? '"No cheese. He will tell you he is allowed cheese. He is lying."' : '"My Biscuit. He is round and he is brave, mostly round."'],
    [/zombie|monster|dead|things|outside/, () => '"I saw the mailman. I closed the curtain. I am not opening it."']],
  maya: [[/food|hungry|eat/, () => S.f.maya ? '"I am good now. Truly. Thank you."' : '"Anything. Chips, pad thai, a single crouton. Please."'],
    [/zombie|monster|dead/, () => '"They come through the atrium in groups. When I hear them I get in the cold room."'],
    [/power|bank|charger|battery|phone/, () => S.f.maya ? '"You have my best one. Treat it well."' : '"I might have something for your phone. I also might be too hungry to remember where."'],
    [/pier|boat|evac|escape/, () => '"Pier 9, down by the river. Show them your pass. That is what the alert said."']],
  reyes: [[/delgado|partner|badge/, () => S.f.reyesDone ? '"He was the best of us."' : '"St. Brigid\'s, the ward. Bring me his badge if you cannot bring me him."'],
    [/zombie|monster|dead/, () => '"Do not let them get close. Hit the head, or do not hit at all."'],
    [/evidence|flare|gun|crowbar|door/, () => S.f.evid ? '"I did not see you open that."' : '"Evidence is locked and I lost the key. If you happen to force it, I will be looking the other way."']],
  sam: [[/ankle|leg|hurt/, () => S.f.samDone ? '"Strapped up and vibing."' : '"Fat as a grapefruit. Bandages or a first-aid kit would save me."'],
    [/trail|mountain|station|ranger|bunker/, () => '"Ranger Station is at the top of the switchback. Locked. Past it there is an old mine."'],
    [/zombie|monster|dead/, () => '"None up here yet. They are not big on cardio."'],
    [/solar|charger|phone/, () => S.f.samDone ? '"Keep it in the sun. It is shy indoors."' : '"I have a solar charger I never use. Get me walking and it is yours."']],
  guard: [[/pass|ticket|phone/, () => '"On your phone. It comes with the emergency alert. Keep the battery alive."'],
    [/boat|ferry|haven|island|pier/, () => '"Sea Haven. Leaves when she is full."'],
    [/zombie|monster|dead/, () => '"Not past this gate. Not on my shift."'],
    [/dog|biscuit|corgi/, () => '"Dogs are allowed. I did not say that."']]
};
def('askabout', (a, b, P) => {
  const [who, ...rest] = P.n1.split(' about '), topic = rest.join(' ');
  const p = find(who);
  if (!p) return;
  if (!p.on || !p.on.talk) return say('It is not much of a talker.');
  S.who = who;
  const hit = (TOPICS[p.id] || []).find(x => x[0].test(topic));
  say(hit ? hit[1]() : p.on.talk(), 'speech');
});
def('back', () => { const d = exitDirs().find(d => destOf(S.room, d) === S.back); if (d) return go(d); say(`Back where? Ways out: ${exitList()}.`); });
def('compass', () => say(`No left or right out here, only compass directions. Ways out: ${exitList()}.`), 1);
def('answer', () => say('Nobody is calling. People your age only text.'));
def('sit', () => say('You sit for a moment. It is lovely, and it is a terrible idea. You get up.'));
def('wash', () => say('Hygiene can wait. The apocalypse will not.'));
def('cry', () => say('You let out one small, dignified sob. All right. Back to it.'));
def('die', () => say('Not on purpose. Your mom would be furious.'));
def('sorry', () => say('Apology accepted. Now move.'));
def('please', () => say('Since you asked nicely: HINT tells you what to try, HELP lists what you can say.'), 1);
def('snack', () => { const f = Object.keys(items).filter(i => items[i].eat && vis(i)); say(f.length ? `You could have ${f.map(i => items[i].n).join(' or ')}. (EAT it, or TAKE it for later.)` : 'Nothing to eat in sight. Kitchens and shops are good for that.'); }, 1);
def('climb', (a) => {
  if (!a) return say('There is nothing to climb here.');
  if (/stair/.test(a.name || '') && exitTo('u')) return go('u');
  if (S.room === 'afgate') return say('Barbed wire runs along the top. Absolutely not. There has to be another way through this gate.');
  say('You get one foot up, picture the landing, and think better of it.');
});
def('peer', (a, b, P) => { if (a && a.scn) return say(a.scn); V.search.fn(a, b, P); });
def('lol', () => say('Glad someone is having fun. HINT if it runs out.'), 1);
def('fly', () => say('You flap once. Nothing. A helicopter would work better.'));
def('mom', () => say(S.f.s_mom ? 'Her note said she was going to Pier 9 with the convoy, for the boat. Hold on to that.' : 'No way to know yet. She went in early to St. Brigid\'s. Her locker there might tell you more.'), 1);
def('feel', (a, b, P) => {
  const m = P.n1;
  if (/stuck|lost|confused/.test(m)) return V.hint.fn();
  if (/scared|afraid|frightened|worried|anxious|sad|alone|lonely/.test(m)) return say('That is fair. Breathe. One thing at a time: LOOK around, and ask for a HINT whenever you like. Looking costs no time at all.');
  if (/hungry|starving|thirsty/.test(m)) return V.snack.fn();
  if (/hurt|bitten|dying|sick|bleeding/.test(m)) return V.diagnose.fn();
  if (/tired|bored|sleepy/.test(m)) return say('The apocalypse does not care, which is the one thing it has in common with school.');
  say('Noted. The apocalypse is not taking feedback, but HINT will tell you what to try.');
}, 1);
def('out', () => go('out'));
def('hide', () => say('You crouch behind whatever is nearby. It is not enough, but it feels better.'));
def('jump', () => say('You jump. Main character energy, zero effect.'));
def('sleep', () => say('Sleep is for people who aren\'t being hunted.'));
def('rise', () => say('You are up. Vertical, anyway. Allegedly awake.'));
def('dress', () => {
  if (S.at.hoodie === 'worn') return say('You are dressed. Hoodie and all. This is peak fashion.');
  if (!vis('hoodie')) return say('You slept in your clothes. Time management.');
  V.wear.fn(items.hoodie, null, {});
});
def('drive', () => say(['maple', 'garage', 'ramp', 'hangar'].includes(S.room) ? 'Not a chance. Whatever has wheels around here is dead, stuck, or boxed in. You are walking.' : 'There is nothing here to drive.'));
def('dance', () => say('You dance. It is cringe. Even the zombies are embarrassed for you.'));
def('scream yell shout', () => say(S.z[S.room] > 0 ? 'You scream. The zombie does not even flinch. That was a mistake.' : 'You scream. Somewhere far off, something screams back. That was a mistake.'));
def('xyzzy plugh', () => say('A hollow voice says "Fool." This is not that kind of game.'));
def('swear curse damn shit fuck', () => say('Such language! Your mom would hear about this.'));
def('ride', () => say('You cannot ride that.'));
def('exits', () => say(`Ways out: ${exitList()}.`), 1);
def('where', () => say(rooms[S.room].dark && !lit() ? 'Somewhere very dark. Feel your way back the way you came.' : `You are at ${rooms[S.room].name}. Ways out: ${exitList()}.`), 1);
def('map', () => {
  const seen = Object.keys(rooms).filter(id => S.visited[id]);
  say(`MAP\nYou are at: ${rooms[S.room].name}\nWays out: ${exitList()}\nPlaces you know: ${seen.map(id => rooms[id].name).join(', ')}.\n(GO TO <place> walks you there.)`);
}, 1);
def('score', () => say(`Your score is ${S.score} (out of ${MAX}), in ${S.moves} moves.\nThis gives you the rank of ${rank(S.score)}.`), 1);
def('diagnose', () => {
  const t = ['You are dead.', 'You are badly hurt and feverish. One more bite will finish you.', 'You have a bite wound and a fever. You are still standing.', 'You are in perfect health.'][S.hp];
  const arm = ids('worn').filter(i => S.f['a_' + i] > 0).map(i => `Your ${bare(items[i].n)} can still absorb ${S.f['a_' + i]} bite${S.f['a_' + i] > 1 ? 's' : ''}.`);
  say([t, ...arm].join('\n'));
}, 1);
def('verbose', () => { S.verbose = 1; say('Verbose mode. Full room descriptions every time.'); }, 1);
def('brief', () => { S.verbose = 0; say('Brief mode. Full descriptions only the first time.'); }, 1);
def('save', () => { try { localStorage.setItem('zgen', JSON.stringify(S)); say('Saved.'); } catch (e) { say('Saving failed (browser storage unavailable).'); } }, 1);
def('restore load', () => { try { const s = localStorage.getItem('zgen'); if (!s) return say('No saved game found.'); load(s); say('Restored.'); describe(true); } catch (e) { say('Restore failed.'); } }, 1);
def('continue', () => { try { const s = localStorage.getItem('zgen-auto'); if (!s) return say('No autosaved game found.'); load(s); say('Resuming your game.\n'); describe(true); } catch (e) { say('Could not resume.'); } }, 1);
def('restart', () => ask('Restart from the beginning? Your current game will be lost unless you SAVE first. (Y/N)', () => { init(); describeStart(); }), 1);
def('quit q', () => ask('Are you sure you want to quit? Unsaved progress will be lost. (Y/N)', () => { say(`Your score is ${S.score} (out of ${MAX}), in ${S.moves} moves.\nThis gives you the rank of ${rank(S.score)}.\nType RESTART to play again.`); S.over = 'quit'; }), 1);
def('help ?', () => say([
  'ZGEN is a text adventure.',
  'Type what you want to do.',
  '',
  'MOVE',
  'N, S, E, W, NE, NW, SE, SW,',
  'UP, DOWN, IN, OUT.',
  'GO TO a place you know.',
  'MAP shows where you are.',
  '',
  'LOOK',
  'LOOK, EXAMINE, READ, SEARCH.',
  '',
  'THINGS',
  'TAKE, DROP, OPEN, CLOSE,',
  'WEAR, EAT. USE one thing ON',
  'another. PUT it IN something.',
  '',
  'PEOPLE',
  'TALK, ASK about something,',
  'GIVE, SHOW.',
  '',
  'PHONE',
  'CHECK PHONE. TURN ON or OFF.',
  'PLUG PHONE INTO CHARGER.',
  'CALL someone.',
  '',
  'TROUBLE',
  'ATTACK ZOMBIE, or leave.',
  'UNDO takes back a move.',
  'HINT says what to try.',
  '',
  'ALSO',
  'INVENTORY, SCORE, SAVE,',
  'RESTORE, RESTART, QUIT.',
  '',
  'Looking is free. Time passes',
  'only when you do something.',
  'Zombies give you one free move.',
  'Your phone is your only light.',
  'Watch the battery.'
].join('\n')), 1);

// -- hints: the threat here, then what is in the way here, then the nearest useful goal. Ask twice for the plain answer.
function hintFor() {
  const has = carried, z = S.z[S.room] || 0, here = S.room, phone = has('phone');
  const wp = Object.keys(items).find(i => items[i].wp && has(i));
  const heal = ['firstaid', 'bandage'].find(has), food = Object.keys(items).find(i => items[i].eat && has(i));
  const bank = ['bank', 'bank2', 'solar'].find(i => has(i) && !S.f[i + 'Used']);
  const horde = (S.z.harbor || 0) >= 3;
  if (z) {
    const way = exitDirs().find(d => rooms[exitTo(d)] && !S.z[exitTo(d)]) || exitDirs()[0];
    return wp ? ['fight', 'You have something heavy in your hands.', `ATTACK ZOMBIE: you have ${items[wp].n}. Or leave.`] : ['flee', 'You are not armed. Do not linger.', `Leave now: go ${DNAME[way]}.`];
  }
  if (rooms[here].dark && !lit()) return ['dark', 'You need light.', phone && S.bat > 0 ? 'TURN ON PHONE.' : phone && bank ? `Your phone is dead. USE ${wordFor(bank).toUpperCase()}.` : 'Go back the way you came, and return with a charged phone.'];
  if (S.hp < 3 && heal) return ['heal', 'You are bitten, and you are carrying something for that.', `USE ${wordFor(heal).toUpperCase()}.`];
  if (phone && S.bat <= 10 && bank) return ['bank', 'Your battery is dying, and you have a way to feed it.', `USE ${wordFor(bank).toUpperCase()}.`];
  // what is in the way here
  if (exitDirs().some(d => (S.z[destOf(S.room, d)] || 0) >= 3)) return has('speaker') ? ['p2', 'You have a noisemaker. Put it somewhere they can follow.', here === 'riverside' ? 'TURN ON SPEAKER, then THROW SPEAKER NORTH.' : 'Take it to the Riverside Walk, TURN ON SPEAKER, then THROW SPEAKER NORTH.'] : ['p1', 'That road is packed. Noise moves a crowd.', 'Get the Bluetooth speaker from Zap! Electronics in the mall, southwest of the square.'];
  if (here === 'police') {
    if (has('badge') && !S.f.reyesDone) return ['reyes', 'The officer asked about something you are carrying.', 'GIVE BADGE TO OFFICER.'];
    if (!S.f.evid) return ['evid', 'That evidence door will not open politely.', vis('crowbar') ? 'USE CROWBAR ON DOOR.' : 'You need a crowbar (there is one in the garage toolbox), then pry the door.'];
    if (!S.f.s_flare) return ['flare', 'Something downstairs could call for help.', 'Go DOWN with a lit phone and TAKE FLARE GUN.'];
  }
  if (here === 'evidence' && S.at.flaregun === 'evidence') return ['flare2', 'That orange thing is not just evidence.', 'TAKE FLARE GUN.'];
  if (here === 'switchback' && !S.f.ranger) return ['door', 'The station door is locked, but locks have keys. And crowbars.', has('rangerkey') ? 'UNLOCK DOOR WITH KEY.' : vis('crowbar') ? 'PRY DOOR WITH CROWBAR.' : 'Mrs. Alvarez, west of Maple Street, has the key. She needs her heart pills.'];
  if (here === 'ranger' && !S.f.s_log) return ['log', 'Rangers write things down.', 'READ LOGBOOK.'];
  if (here === 'ranger' && !has('keycard') && S.at.keycard === 'ranger') return ['card', 'Check the desk.', 'TAKE KEYCARD.'];
  if (here === 'bunker_door') {
    if (!S.f.swiped) return ['swipe', 'The slot wants a card.', has('keycard') ? 'SWIPE KEYCARD.' : 'The staff keycard is at the Ranger Station. Go back for it.'];
    if (!S.f.coded) return ['code', 'The keypad wants four digits.', S.f.s_log ? 'ENTER CODE 6174.' : 'The code is in the logbook at the Ranger Station.'];
    return ['in', 'It is open.', 'Go north.'];
  }
  if (here === 'afgate' && !S.f.chain) return ['chain', 'A padlock is strong. A chain, less so.', vis('cutters') ? 'CUT CHAIN WITH BOLT CUTTERS.' : 'You need bolt cutters. Handy Hank\'s Hardware, off Main Street, has a pair.'];
  if (here === 'helipad') return has('flaregun') ? ['air', 'Helicopters need to see you.', 'FIRE FLARE GUN.'] : ['air2', 'Helicopters need to see you.', 'You need the flare gun from the police evidence room.'];
  if (here === 'pier_gate') {
    if (S.f.gate) return ['gate2', 'The way is open.', 'Go east.'];
    if (!S.f.alert) return ['gate0', 'You need a boarding pass, and it has not arrived yet.', 'WAIT for the emergency alert on your phone.'];
    if (phone && S.f.phone_on && S.bat > 0) return ['gate', 'He wants to see a pass, and you have one.', 'SHOW PHONE TO GUARD.'];
    return ['gate1', 'A black screen is not a pass. But listen: something here is still running.', !phone ? 'Bring your phone.' : S.bat > 0 ? 'TURN ON PHONE, then SHOW PHONE TO GUARD.' : vis('charger') ? 'PLUG PHONE INTO CHARGER: the guard\'s generator has an outlet.' : bank ? `USE ${wordFor(bank).toUpperCase()}.` : 'Bring your charger here and plug your phone into the guard\'s generator.'];
  }
  if (phone && S.bat <= 0) return ['flat', 'Your phone is dead, but it can be fed.', S.f.power ? 'PLUG PHONE INTO CHARGER in a room with an outlet, WAIT, then TURN ON PHONE.' : 'Take your charger to the Pier 9 gate and plug your phone into the guard\'s generator.'];
  if (S.moves < 15 && !S.f.s_note) return ['note', 'Mom would not leave without telling you something.', 'READ the note on the fridge in the kitchen.'];
  if (!phone && rooms[S.at.phone]) return ['phone', 'Gen Z without a phone? It is your only light, and the alerts come to it.', `Take your phone. It is ${INROOM[S.at.phone]}.`];
  if (S.f.alert && !S.f.pass && phone && S.f.phone_on) return ['alert', 'Your phone has something urgent to say.', 'CHECK PHONE and read the emergency alert.'];
  if (here === 'pier') return ['board', 'Your ride is waiting.', 'BOARD BOAT.'];
  if (here === 'porch' && !S.f.pillsGiven) return has('pills') ? ['pills2', 'You have what she needs.', 'GIVE PILLS TO MRS ALVAREZ.'] : ['pills1', 'Someone behind that door needs help. KNOCK.', 'Her heart pills are at the pharmacy, west of the square. Bring them to her.'];
  if (here === 'foodcourt' && !S.f.maya) return ['maya', 'She looks hungry.', food ? `GIVE ${wordFor(food).toUpperCase()} TO MAYA.` : 'Bring her something to eat. The Quik-Stop has snacks.'];
  if (here === 'lookout' && !S.f.samDone) return ['sam', 'That ankle needs more than sympathy.', heal ? `GIVE ${wordFor(heal).toUpperCase()} TO HIKER.` : 'Bandages from the pharmacy would do it.'];
  if (here === 'staff' && !S.f.s_mom) return ['locker', 'One of these lockers is family.', 'OPEN LOCKER, then READ MOM NOTE.'];
  // the nearest useful goal
  if (!wp) return ['weapon', 'You will want something to hit things with.', 'Look in the garage, east of the kitchen. The hardware and sports stores work too.'];
  if (phone && S.f.power && !S.f.s_charge && S.moves < 35) return ['charge', 'The power will not last. Think about your battery.', 'PLUG PHONE INTO CHARGER somewhere with an outlet, and WAIT a while.'];
  if (!S.f.alert) return ['wait', 'Something is about to happen to your phone.', 'WAIT a few turns.'];
  const bunker = (S.f.pillsGiven ? 2 : 0) + (S.f.ranger ? 2 : 0) + (S.f.s_log || 0) + (has('keycard') ? 1 : 0);
  const air = (has('cutters') ? 1 : 0) + (S.f.chain ? 1 : 0) + (S.f.evid || 0) + (has('flaregun') ? 2 : 0);
  const pier = (has('speaker') ? 1 : 0) + (S.f.lured ? 2 : 0) + (S.f.gate ? 3 : 0);
  if (bunker > air && bunker > pier) {
    if (!S.f.ranger) return ['b1', 'The mountain shelter starts at the Ranger Station.', has('rangerkey') ? 'Take the key up the trail: northwest from the square, then north. UNLOCK DOOR WITH KEY.' : 'Go up the trail, northwest from the square and then north, and pry the station door.'];
    if (!S.f.s_log || !has('keycard')) return ['b2', 'The Ranger Station has what you need to get in.', 'At the Ranger Station, READ LOGBOOK and TAKE KEYCARD.'];
    return ['b3', 'Down the tunnel, with a light.', 'Go north from the Ranger Station with your phone on. SWIPE KEYCARD and ENTER CODE 6174.'];
  }
  if (air > pier) {
    if (!has('cutters') && !S.f.chain) return ['a1', 'The airfield is chained shut.', 'Get bolt cutters at Handy Hank\'s, east of Main Street.'];
    if (!has('flaregun')) return ['a2', 'The helicopter needs a signal.', S.f.evid ? 'TAKE FLARE GUN in the police evidence room.' : 'The flare gun is in the police evidence room. Pry the door with the crowbar from the garage.'];
    return ['a3', 'You have your signal. Get to the pad.', 'Go northeast from the square, east through the gate, and on to the helipad. FIRE FLARE GUN.'];
  }
  if (horde && !has('speaker')) return ['p1', 'Harbor Road is packed. Noise moves a crowd.', 'Get the Bluetooth speaker from Zap! Electronics in the mall, southwest of the square.'];
  if (horde) return ['p2', 'You have a noisemaker. Put it somewhere they can follow.', 'At Riverside Walk, TURN ON SPEAKER, then THROW SPEAKER NORTH.'];
  return ['p3', 'Three ways out: the boat at Pier 9, the shelter in the mountain, or a helicopter at Fort Marrow. The boat is closest.', 'Go southeast from the square, then east to Pier 9, and SHOW PHONE TO GUARD.'];
}
def('hint', () => {
  const [key, nudge, plain] = hintFor();
  say(S.hint === key ? plain : nudge + ' (HINT again for the answer.)', 'hint');
  S.hint = key;
}, 1);

function describeStart() {
  say('ZGEN: When Gen Z meets the Zombie Apocalypse', 'room');
  say('An Interactive Survival Fiction\nCopyright (c) 2026 Gammolore\nAny resemblance to your snapchat is purely coincidental.\nRelease 2 / Serial number 261226\n\n(Type HELP if you are new to this.)\n', 'dim');
  say(`${S.name ? `You are ${fullName()}. ` : ''}You wake up in an empty house. Your mom, a nurse at St. Brigid's, was called in to work before dawn, and your phone has been buzzing ever since. Something is wrong in Millbrook. Find out what, find out where she is, and get somewhere safe.\n`);
  describe(true);
}
function status() { const r = rooms[S.room]; return { room: r.dark && !lit() ? 'Darkness' : r.name, score: S.score, moves: S.moves, max: MAX }; }
function start() { init(); out = []; tags = []; sounds = []; describeStart(); remember(); return out.join('\n'); }
function saveInfo(key) { // what is in a saved game, without loading it: { room, score, moves } or null
  try { const v = JSON.parse(localStorage.getItem(key)); return v && rooms[v.room] ? { room: rooms[v.room].name, score: v.score, moves: v.moves } : null; } catch (e) { return null; }
}
function sfxList() { return sounds.slice(); } // sounds to play for the last output, in order
function chunks() { return out.map((t, i) => [t, tags[i]]); } // the last output, with a style label for each piece
if (typeof module !== 'undefined') module.exports = { start, run, setName, status, context, mapData, chunks, sfxList, saveInfo, get S() { return S; } };
