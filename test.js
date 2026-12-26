// Walks all three endings. Run: node test.js
const g = require('./game.js');
const assert = require('assert');
function play(cmds, expect) {
  g.start();
  let last = '';
  for (const c of cmds.split(';').map(x => x.trim()).filter(Boolean)) last = g.run(c);
  assert(last.includes(expect), `expected "${expect}" but last output was:\n${last}`);
  console.log(expect, '- score', g.S.score, 'moves', g.S.moves);
}
const start = 'wait;wait;wait;wait;wait;wait;wait;wait;wait;take phone;take charger;take hoodie;wear hoodie;take backpack;put charger in backpack;e;e;take kit;put kit in backpack;w;d;turn on tv;e;read note;e;take bat;open toolbox;take crowbar;put crowbar in backpack;sw;open mailbox;take leaflet;put leaflet in backpack;s;listen suv';
const pills = ';s;s;w;attack zombie;take pills;e;n;n;w;give pills to mrs;e';
// Dock: pills quest, speaker from mall, lure horde, show pass
play(start + pills + ';s;s;sw;e;take speaker;turn on speaker;w;ne;se;throw speaker north;e;e;show phone to guard;e;board boat', 'HAVEN ISLAND');
// Bunker: ranger key from Mrs. Alvarez, logbook, keycard, dark mine
play(start + pills + ';s;s;nw;n;n;unlock door with key;n;read logbook;take keycard;turn on phone;n;attack zombie;n;swipe keycard;enter code 6174;n', 'HALCYON');
// Airfield: bolt cutters, flare gun from evidence, hangar fight
play(start + ';s;e;take cutters;w;s;e;pry door with crowbar;d;take flare gun;u;w;ne;e;cut chain with bolt cutters;e;attack zombie;attack zombie;e;fire flare gun', 'EVACUATED');

// -- failure paths ------------------------------------------------------
// three zombie bites in the hospital lobby kill you
play('e;d;e;e;sw;s;s;s;s;wait;wait;wait;wait', 'walking dead');
// the barricade holds when the horde arrives at move 30
play('e;d;push couch;' + 'wait;'.repeat(27), 'The couch holds');
// a dead phone gets you nowhere with the pier guard
play('turn off phone;take phone;e;d;e;e;sw;s;s;s;se;e;e;show phone to guard', 'Turn it on');
// the harbor horde (4 zombies) blocks the road to the pier
play('e;d;push couch;' + 'wait;'.repeat(27) + ';e;e;sw;s;s;s;se;e', 'draw them off');

// -- new side content ---------------------------------------------------
// Maya: give her food, get the ChargePod power bank
play('e;d;e;e;sw;s;e;take chips;w;s;s;sw;s;give chips to maya', 'ChargePod acquired');
// Reyes: bring Delgado's badge back from the hospital ward
play('e;d;e;e;take bat;sw;s;s;s;s;w;attack zombie;take badge;e;n;e;give badge to reyes', 'bringing him home');
// Sam: bandage his ankle, get the solar charger, and it works outdoors
play('e;d;e;e;sw;s;s;s;w;take bandage;e;nw;n;n;e;give bandage to sam', 'Solar charger acquired');
play('e;d;e;e;sw;s;s;s;w;take bandage;e;nw;n;n;e;give bandage to sam;use solar charger', 'phone reads');
// knife + duct tape = spear
play('e;d;e;take knife;e;sw;s;s;e;take duct tape;tape knife', 'absolutely a spear');
// fountain pennies feed the arcade machine
play('e;d;e;e;sw;s;s;s;sw;take coins;s;w;put coins in machine', 'GALAXY WARP');
// spear needs a pipe and tape, not just a knife
play('e;d;e;take knife;tape knife', 'still need: a length of pipe and duct tape');
// small parser gaps
play('turn off phone;take phone;take charger;use charger', 'charging icon glows');
play('e;d;e;e;sw;s;s;s;sw;e;take speaker;use speaker', 'blasts a slowed');
play('go upstairs', "can't go that way"); // no stairs in the bedroom, but the word must parse
// cannot attack with a weapon lying on the floor
g.start(); g.S.room = 'pharmacy'; g.S.z.pharmacy = 1; g.S.at.bat = 'pharmacy';
assert(g.run('attack zombie with bat').includes("aren't holding"), 'weapon on the floor should not count');
// a bare 4-digit number works at the keypad
g.start(); g.S.room = 'bunker_door'; assert(g.run('6174').includes('green light'), 'bare code should parse');
// the pitch-black rule: nothing in a dark room can be taken without light
g.start(); g.S.room = 'evidence'; g.S.f.phone_on = 0; assert(g.run('take flare gun').includes('too dark'), 'blind take must fail');
// blackout: TV and arcade stop working
g.start(); g.S.room = 'living'; g.S.f.power = 0; assert(g.run('turn on tv').includes('power is out'), 'TV needs power');
console.log('parser/continuity checks ok');

// -- the perfect run: every quest, every side quest, then the airfield ending, for the full 125 points.
// "fight" means: keep attacking until the room is clear (what a player would do).
{
  g.start();
  const steps = [
    'take backpack;take hoodie;wear hoodie;e;e;take kit;put kit in backpack;w;d;turn on tv;push couch;e;read note;take knife;put knife in backpack;e;take bat;open toolbox;take crowbar;put crowbar in backpack;w;w;u;w;take phone',
    'e;d;e;e;sw;open mailbox;read leaflet;s;listen suv',
    's;s;sw;take coins;s;w;put coins in machine;e;n;e;take speaker;put speaker in backpack;w;ne', // arcade needs power: before the move-45 blackout
    'w;fight;take pills;take bandage;put bandage in backpack;e;n;n;w;give pills to mrs;e;e;fight;n;take bank;put bank in backpack;s;take chips;put chips in backpack;w;s;e;fight;take cutters;tape knife',
    'put cutters in backpack;put key in backpack;w;s;s;fight;w;fight;take badge;e;e;open locker;read mom note;w;n;e;fight;give badge to reyes;pry door with crowbar;d;take flare gun;u;w',
    'sw;fight;s;give chips to maya;n;ne',
    'use chargepod;drop chargepod;se;fight;take speaker;turn on speaker;throw speaker north;e;e;show phone to guard;w;w;nw',
    'use first aid kit;nw;fight;n;n;e;give bandage to sam;use solar;drop solar;w;unlock door with key;n;read logbook;take keycard;n;fight;n;swipe keycard;enter code 6174',
    's;s;s;s;s;se;ne;fight;e;cut chain with bolt cutters;e;fight;take vest;wear vest;e;fire flare gun'
  ].join(';').split(';');
  let last = '';
  for (const c of steps) {
    if (c === 'fight') { for (let n = 0; g.S.z[g.S.room] > 0 && n < 8; n++) g.run('attack zombie'); continue; }
    last = g.run(c);
  }
  assert(last.includes('EVACUATED'), 'perfect run should end at the airfield:\n' + last);
  assert.strictEqual(g.S.score, 125, 'perfect run should score every point, got ' + g.S.score);
  console.log('perfect run - score', g.S.score, 'moves', g.S.moves);
}
// throwing works on things in your backpack too
g.start(); g.S.room = 'riverside'; g.S.at.backpack = 'inv'; g.S.at.speaker = 'in:backpack';
assert(g.run('throw speaker north').includes('clatters into'), 'throw from the backpack');
console.log('throw-from-backpack ok');

// -- phone support: the tap buttons rely on context() and on "use" doing the obvious thing
{
  g.start(); g.S.at.phone = 'inv'; // a lit phone, so dark rooms are not blind
  const lone = Object.keys(g.S.at).filter(id => g.S.at[id] !== 'inv' && g.S.at[id] !== 'worn' && !String(g.S.at[id]).startsWith('in:') && g.S.at[id] !== 'nowhere' && id !== 'phone');
  for (const id of lone) {
    g.S.room = g.S.at[id];
    const entry = g.context().items.find(i => i.id === id);
    assert(entry, `context() offers no button word for "${id}" in ${g.S.room}`);
    assert(!g.run('examine ' + entry.word).includes("can't see"), `button word "${entry.word}" for "${id}" is not understood`);
    g.S.at.phone = 'inv'; g.S.room = g.S.at[id];
  }
  assert.strictEqual(lone.length > 30, true, 'expected to check dozens of items');
  console.log('context() words ok for', lone.length, 'items');

  g.start(); assert.deepStrictEqual(g.context().exits.map(e => e.dir), ['e'], 'bedroom has one exit');
  g.S.room = 'police'; g.S.at.crowbar = 'inv'; assert(g.run('use crowbar').includes('lock shrieks'), 'use crowbar should pry the evidence door');
  g.S.room = 'afgate'; g.S.at.cutters = 'inv'; assert(g.run('use bolt cutters').includes('CLANG'), 'use cutters should cut the chain');
  g.S.room = 'living'; assert(g.run('use couch').includes('shove the couch'), 'use couch should barricade');
  g.S.at.drink = 'inv'; assert(g.run('use energy drink').includes('heart does a drum solo'), 'use on food should eat it');
  g.S.room = 'pier'; assert(g.run('use ferry').includes('HAVEN ISLAND'), 'use ferry should board it');
  // autosave resume
  const store = {}; global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
  g.start(); assert(g.run('continue').includes('No autosaved'), 'nothing to resume yet');
  g.run('e'); store['zgen-auto'] = JSON.stringify(g.S); g.start(); assert(g.run('continue').includes('Resuming') && g.S.room === 'hall', 'continue should restore the saved room');
  delete global.localStorage;
  console.log('phone-support checks ok');
}

// -- colours: the engine labels each piece of output; the text itself must be unchanged
{
  g.start();
  const labels = () => g.chunks().map(c => c[1]);
  assert.strictEqual(labels()[0], 'room', 'the title is a room-style line');
  assert(labels().includes('item'), 'items are labelled');
  const text = g.run('take phone'); assert.strictEqual(g.chunks().map(c => c[0]).join('\n'), text, 'chunks join back to the exact output');
  assert(labels().includes('dim'), 'Taken. is dim');
  g.run('check phone'); assert(labels().includes('phone'), 'phone screen is labelled');
  g.S.room = 'porch'; g.run('knock door'); assert(labels().includes('speech'), 'NPC talk is speech');
  g.run('hint'); assert(labels().includes('hint'), 'hints are labelled');
  g.S.room = 'hospital'; g.S.zt = 0; g.run('look'); assert(labels().includes('danger'), 'zombies are danger');
  g.S.moves = 11; g.run('wait'); assert(labels().includes('event'), 'timed events are labelled');
  console.log('colour labels ok');
}

// -- quit and restart ask first
{
  g.start(); g.run('e');
  assert(g.run('quit').includes('Are you sure'), 'quit should ask');
  assert.strictEqual(g.S.over, 0, 'still playing while the question is open');
  assert.strictEqual(g.context().confirm, true, 'the UI is told a question is waiting');
  assert(g.run('n').includes('carrying on'), 'No cancels');
  assert.strictEqual(g.context().confirm, false);
  assert.strictEqual(g.S.room, 'hall', 'game untouched after cancelling');
  g.run('quit'); assert(g.run('something else').includes('carrying on'), 'anything but yes cancels');
  g.run('quit'); g.run('yes'); assert.strictEqual(g.S.over, 'quit', 'yes quits');
  g.start(); g.run('e'); g.run('wait');
  assert(g.run('restart').includes('lost unless you SAVE'), 'restart should warn');
  g.run('no'); assert.strictEqual(g.S.moves, 2, 'declined restart keeps the game');
  g.run('restart'); g.run('y'); assert.strictEqual(g.S.moves, 0, 'confirmed restart starts again');
  assert.strictEqual(g.S.room, 'bedroom');
  // once the game is over, no question is needed
  g.S.over = 'dead'; assert(g.run('restart').includes('ZGEN'), 'restart after death is immediate');
  console.log('quit/restart confirmation ok');
}

// -- saved games can be described for the start menu
{
  const store = {}; global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
  g.start(); assert.strictEqual(g.saveInfo('zgen'), null, 'no save yet');
  g.run('e'); g.run('save');
  const info = g.saveInfo('zgen'); assert.deepStrictEqual(info, { room: 'Upstairs Hall', score: 0, moves: 1 }, JSON.stringify(info));
  g.start(); assert(g.run('restore').includes('Restored'), 'load works'); assert.strictEqual(g.S.room, 'hall');
  store.zgen = '{broken'; assert.strictEqual(g.saveInfo('zgen'), null, 'a damaged save is ignored, not a crash');
  delete global.localStorage;
  console.log('save info ok');
}

// -- the rank ladder uses current Gen Z slang, and every boundary lands on the right rung
{
  const expect = [[0, 'Cooked'], [9, 'Cooked'], [10, 'NPC'], [24, 'NPC'], [25, 'Background Character'], [44, 'Background Character'], [45, 'Mid'], [64, 'Mid'], [65, 'Locked In'], [84, 'Locked In'], [85, 'Main Character'], [99, 'Main Character'], [100, 'GOATED'], [125, 'GOATED']];
  g.start();
  for (const [score, rank] of expect) { g.S.score = score; assert(g.run('score').includes('rank of ' + rank + '.'), `score ${score} should be "${rank}"`); }
  console.log('rank ladder ok');
}

// -- voice: American spelling, the five flavor lines, and a phone that fills up as the morning goes on
{
  const fs = require('fs');
  // no British spellings in player-facing text. Skipped on purpose: the vest alias and the pond noun (the parser accepts both spellings).
  const bad = /\b(armour|aluminium|tyres?|colours?|flavour|labelled|organised|stylised|cosy|grey|trolley)\b/i;
  const offenders = fs.readFileSync(__dirname + '/game.js', 'utf8').split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => bad.test(l) && !l.includes("al: 'vest") && !l.includes("'trolley cart'"));
  assert.deepStrictEqual(offenders.map(o => o[0]), [], 'British spelling on game.js line(s) ' + offenders.map(o => o[0]));
  // typing either spelling still works for the two parser nouns
  g.start(); g.S.room = 'hangar'; assert(!g.run('examine vest').includes("can't see"), 'vest');
  g.S.room = 'pond'; assert(!g.run('examine trolley').includes("can't see") && !g.run('examine cart').includes("can't see"), 'trolley and cart both work');

  g.start(); g.S.at.phone = 'inv'; g.S.f.phone_on = 1;
  assert(g.run('wait').includes('Not even a notification') && g.chunks()[0][1] === 'dim', 'wait is still a quiet routine line');
  assert(g.run('jump').includes('Main character energy'), 'jump');
  assert(g.run('sleep').includes("aren't being hunted"), 'sleep');
  g.S.room = 'kitchen'; assert(g.run('search sink').includes('Genuinely nothing'), 'search');
  g.S.hp = 1; g.S.zt = 5; g.S.room = 'hospital'; g.S.z.hospital = 2; assert(g.run('wait').includes("You're cooked. You have joined the walking dead."), 'death headline');

  // the phone: later moves add messages, nothing disappears, and no message is timestamped after the phone's own clock
  const phone = moves => { g.start(); g.S.at.phone = 'inv'; g.S.f.phone_on = 1; g.S.bat = 90; g.S.moves = moves; return g.run('examine phone'); };
  const has = (t, s) => assert(t.includes(s), `phone at move ${moves_} should show "${s}"`);
  let moves_ = 0; let t = phone(moves_); has(t, 'completely cooked'); assert(!t.includes('mailman'), 'move 0: only the first text');
  moves_ = 12; t = phone(moves_); has(t, 'completely cooked'); has(t, 'mailman'); has(t, 'why is everyone walking');
  moves_ = 35; t = phone(moves_); has(t, 'mailman'); has(t, "uncles garage"); has(t, '212 unread'); assert(!t.includes('wifi'), 'not yet');
  moves_ = 50; t = phone(moves_); has(t, 'uncles garage'); has(t, 'wifi down'); has(t, '[Not Delivered]'); assert(!t.includes('almost an hour'), 'not yet');
  moves_ = 75; t = phone(moves_); has(t, 'wifi down'); has(t, 'almost an hour');
  for (const m of [0, 10, 30, 45, 70, 120]) {
    const clock = 400 + m * 2, txt = phone(m);
    for (const [, h, mm] of txt.matchAll(/\((\d+):(\d\d) AM\)/g)) if (!(+h === 5)) assert(+h * 60 + +mm <= clock, `move ${m}: a text is stamped ${h}:${mm}, after the phone clock`);
  }
  console.log('voice and phone texts ok');
}

// -- sound cues: the engine says which sound belongs to an event; the page plays it
{
  const fresh = () => { g.start(); g.S.at.phone = 'inv'; g.S.f.phone_on = 1; g.S.bat = 90; };
  fresh(); g.S.room = 'pharmacy'; g.S.z.pharmacy = 1; g.S.at.bat = 'inv';
  g.run('attack zombie'); assert(g.sfxList().includes('strike'), 'hitting a zombie plays strike');
  g.S.z.pharmacy = 1; g.S.at.bat = 'bedroom'; g.run('attack zombie'); assert(g.sfxList().includes('strike'), 'punching plays strike too');
  g.S.z.pharmacy = 0; g.run('attack zombie'); assert.deepStrictEqual(g.sfxList(), [], 'no zombie, no sound');
  g.run('look'); assert.deepStrictEqual(g.sfxList(), [], 'ordinary commands are silent');
  fresh(); g.S.room = 'bedroom'; g.S.at.backpack = 'bedroom'; g.run('take backpack'); assert(g.sfxList().includes('ding2'), 'earning points plays ding2');
  g.run('drop backpack'); g.run('take backpack'); assert(!g.sfxList().includes('ding2'), 'points are only awarded once, so no repeat sound');
  // the phone rings when the alert and the texts arrive, but only if the phone is with you and on
  for (const [move, label] of [[5, 'alert'], [9, 'first texts'], [29, 'garage text'], [44, 'blackout texts']]) {
    fresh(); g.S.moves = move; g.run('wait'); assert(g.sfxList().includes('ding'), `${label}: phone notification expected`);
    fresh(); g.S.moves = move; g.S.at.phone = 'garage'; g.run('wait'); assert(!g.sfxList().includes('ding'), `${label}: phone is in another room, so no ding`);
    fresh(); g.S.moves = move; g.S.f.phone_on = 0; g.run('wait'); assert(!g.sfxList().includes('ding'), `${label}: phone is off, so no ding`);
  }
  fresh(); g.S.moves = 12; g.run('wait'); assert(!g.sfxList().includes('ding'), 'no notification at an ordinary moment');
  console.log('sound cues ok');
}

// -- turns: looking is free, doing costs
{
  const cost = (c, setup) => { g.start(); setup && setup(g.S); const m = g.S.moves; g.run(c); return g.S.moves - m; };
  for (const c of ['look', 'inventory', 'examine phone', 'read phone', 'listen', 'examine bed', 'n', 'take bed', 'frobnicate', 'call mom', 'exits', 'where am i', 'map', 'hint', 'attack zombie', 'open bed']) assert.strictEqual(cost(c), 0, c + ' should be free');
  for (const c of ['wait', 'jump', 'dance', 'scream', 'hide', 'sleep', 'e', 'take phone', 'unplug phone']) assert.strictEqual(cost(c), 1, c + ' should cost a turn');
  assert.strictEqual(cost('read note', s => { s.room = 'kitchen'; }), 0, 'reading for points is free');
  assert.strictEqual(g.S.score, 2);
  assert.strictEqual(cost('take phone and charger'), 1, 'a list is one turn');
  console.log('turns ok');
}

// -- undo
{
  g.start(); assert(g.run('undo').includes('nothing to undo') && !g.context().canUndo);
  const before = JSON.stringify(g.S); g.run('take phone'); assert(g.context().canUndo); g.run('oops'); assert.strictEqual(JSON.stringify(g.S), before);
  g.run('look'); assert(!g.context().canUndo, 'free commands are not on the stack');
  g.S.room = 'hospital'; g.S.zt = 2; g.S.hp = 1; const alive = JSON.stringify(g.S);
  assert(g.run('wait').includes('UNDO')); assert(g.context().over && g.context().canUndo); g.run('undo'); assert.strictEqual(JSON.stringify(g.S), alive);
  g.S.room = 'helipad'; g.S.at.flaregun = 'inv'; g.S.zt = 0; g.run('fire flare gun'); assert.strictEqual(g.S.over, 'won'); g.run('undo'); assert.strictEqual(g.S.over, 0);
  g.start(); for (let i = 0; i < 30; i++) g.run('jump'); let n = 0; while (g.context().canUndo) { g.run('undo'); n++; } assert.strictEqual(n, 20);
  g.run('jump'); g.run('restart'); g.run('y'); assert(!g.context().canUndo, 'restart clears undo');
  console.log('undo ok');
}

// -- parser
{
  const at = (setup, cmd, expect) => { g.start(); g.S.at.phone = 'inv'; setup && setup(g.S); const o = g.run(cmd); assert(o.includes(expect), `"${cmd}" should say "${expect}", said:\n${o}`); return o; };
  const room = (r, more) => s => { s.room = r; more && more(s); };
  at(null, 'take everything', 'oversized hoodie: Taken'); assert.strictEqual(g.S.at.backpack, 'inv');
  at(null, 'drop everything', 'Dropped');
  at(null, 'take all except hoodie', 'backpack: Taken'); assert.strictEqual(g.S.at.hoodie, 'bedroom');
  at(s => { s.at.phone = 'bedroom'; }, 'take phone and charger', 'charger: Taken');
  at(null, 'take hoodie, wear it then go east', 'Upstairs Hall'); assert.strictEqual(g.S.at.hoodie, 'worn');
  at(null, 'take backpack and take hoodie and put them in backpack', 'Done'); assert.strictEqual(g.S.at.hoodie, 'in:backpack');
  at(room('pharmacy', s => { s.z.pharmacy = 1; s.at.bat = 'inv'; }), 'hit zombie with bat', 'goes down'); at(room('pharmacy', s => { s.z.pharmacy = 1; s.at.bat = 'inv'; }), 'kill it', 'goes down');
  at(room('porch'), 'talk to her', 'heart pills');
  at(room('hospital', s => { s.z.hospital = 0; s.z.ward = 0; }), 'w, n', "can't go"); assert.strictEqual(g.S.room, 'ward', 'a failed step ends the chain');
  at(room('square'), 's, take gurney', 'shamble'); assert(!g.chunks().some(c => c[0].includes("can't take")), 'zombies interrupt a chain');
  at(s => { s.at.phone = 'bedroom'; }, 'unplug charger', 'Charging stops');
  for (const [c, e] of [['call mom', 'voicemail'], ['text dani', 'Dani'], ['call 911', 'circuits'], ['dial 911', 'circuits'], ['phone kai', 'Nobody'], ['phone', 'Lock screen'], ['read messages', 'MESSAGES'], ['turn on light', 'light'], ['use flashlight', 'light'], ['x me', 'Gen Z'], ['yes', 'Nobody asked'], ['hello', 'empty room'], ['thanks', 'welcome'], ['exits', 'east'], ['where am i', 'Your Bedroom'], ['get dressed', 'put on'], ['get out of bed', 'up'], ['look out window', 'Maple Street'], ['run', 'Go where'], ['frobnicate the phone', 'I do know the phone']]) at(null, c, e);
  at(s => { s.f.phone_on = 0; }, 'call mom', 'off'); at(s => { s.bat = 0; }, 'call mom', 'dead'); at(s => { s.at.phone = 'garage'; }, 'call mom', 'not here'); at(s => { s.f.power = 0; }, 'call mom', 'No service');
  at(room('porch'), 'knock', 'heart pills'); at(room('porch'), 'open door', 'chained'); at(room('porch'), 'ask alvarez for key', 'pills first');
  at(room('porch', s => { s.at.pills = 'inv'; }), 'show alvarez pills', 'mail slot');
  at(room('pier_gate', s => { s.f.alert = 1; }), 'show pass', 'unlatches'); at(room('pier_gate', s => { s.f.alert = 1; }), 'show pass to guard', 'unlatches'); at(room('pier_gate', s => { s.f.alert = 1; }), 'show guard phone', 'unlatches');
  at(room('kitchen', s => { s.at.pipe = s.at.ducttape = 'inv'; }), 'make spear', 'absolutely a spear'); at(room('kitchen', s => { s.at.pipe = s.at.ducttape = 'inv'; }), 'use knife on pipe', 'absolutely a spear');
  at(room('maple'), 'eat burrito', 'dashboard'); at(room('maple'), 'take burrito', 'burrito'); at(room('maple'), 'drive suv', 'walking');
  at(room('police'), 'open evidence room door', 'locked');
  at(room('police', s => { s.at.crowbar = 'inv'; }), 'use crowbar on door', 'lock shrieks');
  at(room('switchback', s => { s.at.rangerkey = 'inv'; }), 'use key on door', 'brass key');
  at(room('afgate', s => { s.at.cutters = 'inv'; }), 'use cutters on gate', 'CLANG');
  at(room('bunker_door', s => { s.at.keycard = 'inv'; }), 'use keycard on slot', 'green');
  at(room('arcade', s => { s.at.coins = 'inv'; }), 'use coins on machine', 'GALAXY WARP');
  at(room('foodcourt', s => { s.at.chips = 'inv'; }), 'use chips on maya', 'ChargePod');
  at(room('living', s => { s.at.bat = 'inv'; }), 'use bat on couch', 'Nothing happens');
  console.log('parser extras ok');
}

// -- every noun a room's text mentions can be examined
{
  const NOUNS = {
    bedroom: 'room clothes floor light desk bed poster band doorway hall window street nightstand chair corner', hall: 'hallway photos bedroom bathroom stairs', bathroom: 'bathroom mirror tub curtain avocados shelf medicine hall',
    living: 'couch table remotes remote tv wall door kitchen stairs', kitchen: 'kitchen fridge magnets rack sink room door garage note', garage: 'garage corolla light workbench wall door daylight kitchen toolbox',
    front_yard: 'lawn door garage street mailbox', maple: 'street houses lawn house porch stop corner suv door road radio burrito', porch: 'porch mat plants door window street',
    quik: 'store chips coffee machine rack drinks counter door stockroom street', stockroom: 'stockroom cases soda ceiling shelf', main_st: 'street storefronts shop bank banners fair cafe hardware square',
    cafe: 'cafe chairs menu chalkboard sign wifi drinks tables door', hardware: 'aisles paint fittings bins screws pegboard tools wall door washers', square: 'square fountain statue cone sign street pharmacy police station hospital roads river mall park ramp',
    pharmacy: 'shelves medicine cards candy counter square bags', police: 'station lobby chairs desk board notices stairwell room square cabinet', evidence: 'room shelves bags boxes fireworks stairs',
    hospital: 'lobby doors gurneys clipboards stains floor sign staff ward square', staff: 'room fridge corkboard lockers locker lobby', ward: 'ward beds curtains charts rails stand lights lobby floor',
    mall: 'mall atrium skylights escalator fountain pennies stroller electronics depot court exit square', electronics: 'walls tvs faces table gadgets atrium', sports: 'aisles jerseys treadmills gear wall sticks bats atrium counter',
    foodcourt: 'court stalls counter bar smoothie trays chairs atrium arcade ladle', arcade: 'arcade cabinets coin tickets waterfall machine court', riverside: 'path river gulls road docks park square',
    skate: 'park bowls rails pipe graffiti path gap fence road', harbor: 'road containers shacks fence smell path gap park gate', pier_gate: 'gate wire pier guard vest barrier clipboard rifle generator outlet ferry road',
    pier: 'pier water ferry survivors bags deckhand gangway gate people', park: 'park playground tables pond trail mount road square', pond: 'pond bench cart water ducks park',
    trailhead: 'lot signboard trail mountain rock pine park', switchback: 'trail pines building station sign door platform slope lookout trailhead', lookout: 'platform treeline telescope view river mall smoke trail',
    ranger: 'cabin woodstove map rack desk window doorway tunnel door trail', mine: 'tunnel timber rails floor air stone', bunker_door: 'tunnel wall door logo keypad slot',
    ramp: 'cars ramp sign sedan trunk airfield square', afgate: 'gate wire chain padlock airfield hangar helipad ramp', hangar: 'hangar ceiling crates equipment jeep door doors helipad gate', helipad: 'pad fence fields sky hangar'
  };
  const bad = [];
  for (const [room, list] of Object.entries(NOUNS)) {
    g.start(); g.S.at.phone = 'inv'; g.S.room = room;
    const scn = g.context().scenery.map(s => s.word);
    for (const n of new Set([...list.split(' '), ...scn])) if (g.run('examine ' + n).includes("can't see")) bad.push(room + ':' + n);
  }
  assert.deepStrictEqual(bad, []);
  console.log('room nouns ok');
}

// -- go to
{
  g.start(); assert(g.run('go to town square').includes('do not know the way'));
  assert(g.run('go to hall').includes('Upstairs Hall'), 'adjacent');
  g.run('d'); g.run('e'); g.run('e'); g.run('sw'); g.run('s'); g.run('s'); g.run('s'); assert.strictEqual(g.S.room, 'square');
  g.S.z = {}; g.S.moves = 100; let m = g.S.moves; g.run('go to bedroom'); assert.strictEqual(g.S.room, 'bedroom'); assert.strictEqual(g.S.moves, m + 6, 'one turn a step, by the shortest way');
  assert.strictEqual((g.run('undo'), g.S.room), 'square', 'a walk undoes in one go');
  g.S.z.quik = 0; g.S.z.maple = 1; g.run('go to bedroom'); assert.strictEqual(g.S.room, 'maple', 'stops at zombies');
  console.log('go to ok');
}

// -- hints follow you, escalate, and drop what is solved
{
  const hint = setup => { g.start(); setup(g.S); return g.run('hint'); };
  const late = s => { s.moves = 60; s.at.phone = 'inv'; s.at.bat = 'inv'; Object.assign(s.f, { power: 0, s_weapon: 1, alert: 1, pass: 1 }); };
  for (const r of Object.keys({ ranger: 1, afgate: 1, pier_gate: 1, square: 1, switchback: 1, bunker_door: 1, police: 1 })) assert(!/Alvarez/.test(hint(s => { late(s); s.room = r; s.f.pillsGiven = 1; })), r);
  const first = hint(s => { late(s); s.room = 'afgate'; }); assert(first.includes('HINT again'));
  assert(g.run('hint').includes('bolt cutters'), 'second ask is plain');
  g.S.at.cutters = 'inv'; g.run('hint'); assert(g.run('hint').includes('CUT CHAIN'), 'progress changes it');
  g.S.f.chain = 1; assert(!g.run('hint').includes('chain'), 'solved hints go');
  assert(hint(s => { s.room = 'hospital'; }).includes('not armed'), 'threat first');
  console.log('hints ok');
}

// -- the mine and the guard's generator
{
  g.start(); g.S.room = 'mine'; g.S.z.mine = 0; g.S.f.phone_on = 0;
  assert(g.run('n').includes('stumble back')); assert.strictEqual(g.S.room, 'mine'); g.run('s'); assert.strictEqual(g.S.room, 'ranger');
  g.start(); Object.assign(g.S, { room: 'pier_gate', moves: 60, bat: 0 }); Object.assign(g.S.f, { power: 0, plugged: 0, phone_on: 0, alert: 1 }); g.S.at.phone = g.S.at.charger = 'inv';
  assert(g.run('plug phone into charger').includes('generator')); g.run('wait'); assert.strictEqual(g.S.bat, 20);
  g.run('turn on phone'); assert(g.run('show phone to guard').includes('unlatches'));
  g.start(); Object.assign(g.S, { room: 'pier_gate', moves: 44 }); g.S.at.phone = g.S.at.charger = 'pier_gate'; g.S.f.plugged = 'pier_gate'; g.run('wait'); assert.strictEqual(g.S.f.plugged, 'pier_gate', 'blackout leaves the generator plugged');
  console.log('mine and generator ok');
}

// -- saves from the old version still load
{
  const store = {}; global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
  g.start(); const old = { room: 'hall', moves: 5, score: 1, hp: 2, bat: 9, over: 0, visited: { hall: 1 }, f: { phone_on: 1 }, at: { phone: 'inv' }, z: { ward: 0 } };
  store.zgen = JSON.stringify(old); assert(g.run('restore').includes('Restored'));
  assert(g.S.at.bat === 'garage' && g.S.at.phone === 'inv' && g.S.z.ward === 0 && g.S.z.hangar === 2 && g.S.rng);
  g.run('wait'); g.run('hint'); g.context(); g.mapData(); assert(!g.context().items.some(i => !i.name));
  delete global.localStorage;
  console.log('old saves ok');
}

// -- the UI contract
{
  g.start(); let c = g.context();
  assert.deepStrictEqual(c.exits, [{ dir: 'e', word: 'east', name: null, blocked: false }]);
  assert(c.battery === null && c.bagCount === 0 && c.bagMax === 6 && c.hp === 3 && !c.threat && c.attackCmd === 'attack zombie');
  assert(c.things.some(t => t.phrase === 'backpack' && t.id === 'backpack') && c.scenery.some(s => s.word === 'window'));
  assert(c.things.every((t, i) => !i || c.things[i - 1].phrase.length >= t.phrase.length), 'longest first');
  g.S.room = 'garage'; assert(g.context().things.some(t => t.phrase === 'baseball bat'));
  g.S.room = 'police'; assert.strictEqual(g.context().exits.find(e => e.dir === 'd').blocked, false, 'not discovered yet'); g.run('d'); assert.strictEqual(g.context().exits.find(e => e.dir === 'd').blocked, true);
  g.S.room = 'afgate'; assert.strictEqual(g.context().exits.find(e => e.dir === 'e').blocked, true, 'a chained gate is in plain sight');
  for (const id of Object.keys(g.S.at)) { g.start(); g.S.at.phone = 'inv'; if (g.S.at[id] === 'nowhere') g.S.at[id] = 'inv'; else if (/^in:/.test(g.S.at[id])) { g.S.f['o_' + g.S.at[id].slice(3)] = 1; g.S.room = g.S.at[g.S.at[id].slice(3)]; } else if (g.S.at[id] !== 'inv') g.S.room = g.S.at[id];
    const e = g.context().items.find(i => i.id === id); assert(e && e.actions.length && e.actions.length <= 7, id); const snap = JSON.stringify(g.S);
    for (const a of e.actions) if (!a.pick && !a.input) assert(Object.assign(g.S, JSON.parse(snap)) && !/can't see|don't know the word/.test((g.run(a.cmd), g.chunks().map(x => x[0]).join(' '))), `${id}: ${a.cmd}`);
  }
  g.start(); g.S.visited = Object.fromEntries('bedroom hall bathroom living kitchen garage front_yard maple porch quik stockroom main_st cafe hardware square pharmacy police evidence hospital staff ward mall electronics sports foodcourt arcade riverside skate harbor pier_gate pier park pond trailhead switchback lookout ranger mine bunker_door ramp afgate hangar helipad'.split(' ').map(r => [r, 1]));
  const map = g.mapData(); assert.strictEqual(map.rooms.length, 43); assert.strictEqual(new Set(map.rooms.map(r => [r.x, r.y, r.z] + '')).size, 43, 'no two rooms share a square');
  const pos = Object.fromEntries(map.rooms.map(r => [r.id, r])), STEP = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1] };
  for (const r of map.rooms) { g.S.room = r.id; for (const x of g.context().exits) { const to = map.rooms.find(m => m.name === x.name); if (to && STEP[x.dir]) STEP[x.dir].forEach((d, i) => { const got = Math.sign([to.x - r.x, to.y - r.y][i]); assert(got === d, `${r.id} ${x.dir} ${to.id}`); }); } }
  g.start(); assert.strictEqual(g.mapData().rooms.find(r => r.id === 'hall').name, null); assert(g.run('map').includes('Your Bedroom'));
  console.log('context and map ok');
}

// -- every ending with nothing but taps: exits, item actions and their picks
const LABEL = { T: 'Take', D: 'Drop', W: 'Wear', O: 'Open', R: 'Read', N: 'Turn on', U: 'Use', L: 'Listen', E: 'Enter', C: 'Enter code', P: 'Put in...', G: 'Give or show...', X: 'Use with...', H: 'Throw...' };
const picks = (c, a, self) => ({ exit: c.exits, person: c.items.filter(i => i.npc), container: c.items.filter(i => i.cont && i.open && i.id !== self), target: c.items.filter(i => i.id !== self && (a.from !== 'carried' || i.carried)) })[a.pick];
function tap(step) {
  const c = g.context();
  if (step === 'wait') return g.run('wait');
  if (step === 'fight') { for (let n = 0; g.context().threat && n < 8; n++) g.run(g.context().attackCmd); return ''; }
  if (/^[nsewud]{1,2}$/.test(step)) { assert(c.exits.some(e => e.dir === step), `no exit ${step} in ${g.S.room}`); return g.run(step); }
  const [k, id, to] = step.split(':'), item = c.items.find(i => i.id === id);
  assert(item, `${step}: nothing to tap in ${g.S.room}`);
  const a = item.actions.find(x => x.label === LABEL[k]);
  assert(a, `${step}: offered only ${item.actions.map(x => x.label)}`);
  if (a.input) return g.run(a.cmd + ' 6174');
  if (!a.pick) return g.run(a.cmd);
  const o = picks(c, a, id).find(o => (a.pick === 'exit' ? o.dir === to : o.id === to));
  assert(o, `${step}: ${to} is not an option`);
  return g.run([a.cmd, a.join, o.word].filter(Boolean).join(' '));
}
function taps(name, steps, expect) {
  g.start(); let last = '';
  for (const s of steps.trim().split(/\s+/)) last = tap(s) || last;
  assert(last.includes(expect), `${name}: ${last}`);
  console.log('taps:', name, '- score', g.S.score, 'moves', g.S.moves);
}
const T0 = 'wait wait wait wait wait wait wait wait wait T:phone T:charger T:hoodie W:hoodie T:backpack P:charger:backpack e e T:firstaid P:firstaid:backpack w d N:tv e R:note e T:bat O:toolbox T:crowbar P:crowbar:backpack sw O:mailbox T:leaflet P:leaflet:backpack s L:suvradio';
const PILLS = 's s w fight T:pills e n n w G:pills:mrs e';
taps('dock', `${T0} ${PILLS} s s sw e T:speaker N:speaker w ne se H:speaker:n e e G:phone:guard e E:boat`, 'HAVEN ISLAND');
taps('bunker', `${T0} ${PILLS} s s nw n n X:rangerkey:rdoor n R:logbook T:keycard n fight n U:keycard C:keypad n`, 'HALCYON');
taps('airfield', `${T0} s e T:cutters w s e X:crowbar:edoor d T:flaregun u w ne e X:cutters:chain e fight e U:flaregun`, 'EVACUATED');
taps('125 points', `T:backpack T:hoodie W:hoodie e e T:firstaid P:firstaid:backpack w d N:tv U:couch e R:note T:knife P:knife:backpack e T:bat O:toolbox T:crowbar P:crowbar:backpack w w u w T:phone
  e d e e sw O:mailbox R:leaflet s L:suvradio s s sw T:coins s w U:coins e n e T:speaker P:speaker:backpack w ne
  w fight T:pills T:bandage P:bandage:backpack e n n w G:pills:mrs e e fight n T:bank P:bank:backpack s T:chips P:chips:backpack w s e fight T:cutters U:ducttape
  P:cutters:backpack P:rangerkey:backpack w s s fight w fight T:badge e e O:locker R:momnote w n e fight G:badge:reyes X:crowbar:edoor d T:flaregun u w
  sw fight s G:chips:maya n ne U:bank2 D:bank2 se fight T:speaker N:speaker H:speaker:n e e G:phone:guard w w nw
  U:firstaid nw fight n n e G:bandage:sam U:solar D:solar w X:rangerkey:rdoor n R:logbook T:keycard n fight n U:keycard C:keypad
  s s s s s se ne fight e X:cutters:chain e fight T:vest W:vest e U:flaregun`, 'EVACUATED');
assert.strictEqual(g.S.score, 125, 'tap run score ' + g.S.score);

// -- fuzz: 20,000 seeded taps and odd typing. Nothing throws, nothing leaks, undo is exact.
{
  const store = {}; global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => delete store[k] };
  let seed = 1234567, undone = 0; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, one = l => l[rnd(l.length)];
  const TYPED = ['look', 'inventory', 'hint', 'map', 'wait', 'save', 'restore', 'continue', 'restart', 'y', 'no', 'undo', 'take all', 'drop all', 'take it', 'kill it', 'talk to him', 'use them', 'take all except phone', 'go to square', 'go to bedroom', 'go to ranger station', 'go to pier', 'call mom', 'text dani', 'phone', 'unplug charger', 'knock', 'run', 'again', 'put it in backpack', 'n then e, take all and look', 'give phone', 'show pass', 'code 6174', 'sdfg', '', '?', 'constructor', 'examine constructor', '__proto__', 'go to constructor', 'toString it'];
  g.start();
  const clean = (o, c) => assert(!/undefined|\[object|NaN/.test(o), `leak after "${c}": ${o}`);
  for (let i = 0; i < 20000; i++) {
    const c = g.context(); let cmd;
    if (c.over) cmd = one(['undo', 'undo', 'restart', 'look']);
    else if (rnd(100) < 8) cmd = one(TYPED);
    else if (c.confirm) cmd = one(['y', 'n']);
    else if (c.threat && rnd(2)) cmd = c.attackCmd;
    else if (rnd(100) < 45 && c.exits.length) cmd = one(c.exits).dir;
    else if (c.items.length) { const it = one(c.items), a = one(it.actions), o = a.pick ? picks(c, a, it.id) : []; cmd = a.input ? `${a.cmd} ${rnd(2) ? 6174 : 1111}` : a.pick && o.length ? [a.cmd, a.join, one(o).word].filter(Boolean).join(' ') : a.cmd; if (c.scenery.length && rnd(10) === 0) cmd = 'examine ' + one(c.scenery).word; }
    else cmd = 'wait';
    const snap = JSON.stringify(g.S), moves = g.S.moves, over = g.S.over;
    let o;
    try { o = g.run(cmd); clean(o, cmd); clean(JSON.stringify([g.context(), g.mapData(), g.status()]), cmd); } catch (e) { console.error('fuzz step', i, cmd, g.S.room); throw e; }
    if (!over && g.S.moves === moves + 1 && !/[,.]| and | then |^(y|yes|restore|continue|load)$/.test(cmd) && rnd(4) === 0) { g.run('undo'); assert.strictEqual(JSON.stringify(g.S), snap, 'undo after ' + cmd); undone++; }
    if (i % 1500 === 1499) { g.start(); }
  }
  assert(undone > 500, 'undo exercised ' + undone);
  delete global.localStorage;
  console.log('fuzz ok - undo checked', undone, 'times');
}

// -- round 2: one button per destination, plain-English phrases, topics, hints, death and lost things
{
  const go = (room, cmd, setup) => { g.start(); g.S.at.phone = 'inv'; g.S.room = room; setup && setup(g.S); return g.run(cmd); };
  const says = (room, cmd, expect, setup) => { const o = go(room, cmd, setup); assert(o.includes(expect), `${room}: "${cmd}" should say "${expect}", said:\n${o}`); };
  // exits
  for (const r of ['garage', 'quik', 'cafe', 'hardware', 'pharmacy', 'police', 'staff', 'mall', 'living', 'front_yard']) {
    g.start(); g.S.room = r; const ex = g.context().exits.map(e => e.dir);
    assert(!(ex.includes('out') || ex.includes('in')), r + ' offers a duplicate ' + ex);
  }
  says('quik', 'out', 'Maple Street'); says('garage', 'out', 'Front Yard'); says('front_yard', 'in', 'Living Room'); says('garage', 'exits', 'southwest'); assert(!/(: |, )out\b/.test(g.run('exits')));
  // phrases
  for (const [c, e] of [['what do i do', 'HINT again'], ['what now', 'HINT again'], ['how do i play', 'text adventure'], ['i want to leave', 'Upstairs Hall'], ['can i go east', 'Upstairs Hall'], ['let me take the backpack', 'Taken'], ['leave', 'Upstairs Hall'], ['exit', 'Upstairs Hall'], ['get out', 'Upstairs Hall'], ['what time is it', '6:40'], ['who am i', 'Gen Z'], ['scream for help', 'scream'], ['say hello', 'empty room'], ['smell', 'Smoke'], ['pray', 'listening'], ['sing', 'chorus'], ['where is phone', 'on you'], ['look for my hoodie', 'right here'], ['hug hoodie', 'love you back'], ['jump up and down', 'jump'], ['i want pizza', 'see any pizza'], ['want', 'don\'t know the word']]) says('bedroom', c, e);
  says('square', 'leave', 'Which way'); says('square', 'what time is it', 'apocalypse', s => { s.f.phone_on = 0; });
  const z = s => { s.z.pharmacy = 1; s.at.bat = 'inv'; };
  for (const c of ['kick zombie', 'shoot zombie', 'attack', 'attack with bat', 'kick', 'i want to hit the zombie']) says('pharmacy', c, 'goes down', z);
  says('pier', 'board', 'HAVEN ISLAND'); says('porch', 'hug mrs alvarez', 'mood');
  says('porch', 'say hello to mrs alvarez', 'heart pills'); says('porch', 'kiss zombie', 'no zombies');
  for (const bad of ['i want to', 'i want a sandwich', 'do you want to dance', 'give me want', 'take want', 'examine the want']) { g.start(); assert(!/can't see any want/.test(g.run(bad)), bad); }
  // you left it there
  g.start(); g.run('e'); says2('take hoodie', 'You saw the oversized hoodie in your bedroom'); assert(!g.run('take crowbar').includes('saw that'), 'only things you have seen');
  g.start(); g.run('take hoodie'); g.run('drop hoodie'); g.run('e'); says2('take hoodie', 'You left that in your bedroom'); says2('where is my hoodie', 'You left that in your bedroom');
  function says2(c, e) { const o = g.run(c); assert(o.includes(e), `"${c}" said: ${o}`); }
  // topics and second talk
  for (const [r, who, topics] of [['porch', 'alvarez', ['key', 'pills', 'hector', 'biscuit', 'zombies']], ['foodcourt', 'maya', ['food', 'zombies', 'pier']], ['police', 'reyes', ['delgado', 'zombies', 'evidence']], ['lookout', 'sam', ['ankle', 'trail', 'zombies']], ['pier_gate', 'guard', ['pass', 'boat']]]) {
    g.start(); g.S.room = r; g.S.z = {}; const m = g.S.moves;
    const first = g.run('talk ' + who), second = g.run('talk ' + who), third = g.run('talk ' + who);
    assert(second.length < first.length && second === third && second.length < 120, `${who} second talk: ${second}`);
    const replies = topics.map(t => g.run(`ask ${who} about ${t}`));
    assert.strictEqual(new Set(replies).size, topics.length, who + ' topics differ'); assert(replies.every(x => x.length < 200 && x !== second), who);
    assert.strictEqual(g.run(`ask ${who} about taxes`), second); assert.strictEqual(g.S.moves, m, 'talk is free');
  }
  // hints: what is in the way here comes before fetching the phone
  const hint = (room, setup) => { g.start(); g.S.room = room; setup && setup(g.S); g.run('hint'); return g.run('hint'); };
  const late = s => { s.moves = 40; s.z.harbor = 4; };
  assert(hint('riverside', late).includes('speaker')); assert(hint('switchback', late).includes('pills'));
  assert(hint('afgate', late).includes('bolt cutters')); assert(hint('police', late).includes('crowbar'));
  assert(hint('square', s => { s.moves = 40; }).includes('It is in your bedroom'));
  // death and undo
  g.start(); g.S.room = 'hospital'; g.S.zt = 2; g.S.hp = 1; assert(g.run('wait').includes('UNDO again')); assert(g.run('undo').includes('UNDO again'), 'warns that death is still one move away');
  console.log('round 2 ok');
}

// -- round 2, from typed play: questions, bare nouns, going back, places
{
  const says = (cmd, expect, room, setup) => { g.start(); g.S.at.phone = 'inv'; g.S.room = room || 'bedroom'; setup && setup(g.S); const o = g.run(cmd); assert(o.includes(expect), `"${cmd}" should say "${expect}", said:\n${o}`); };
  for (const [c, e] of [['whats going on', 'HINT'], ['wtf is this', 'text adventure'], ['what am i carrying', 'You are carrying'], ['whats around', 'Your Bedroom'], ['what is that noise', 'Quiet'], ['why is this happening', 'Good question'], ['backpack', 'enamel pins'], ['mailbox', "can't see any mailbox"], ['please', 'nicely'], ['get my hoodie and put it on', 'You put on'], ['take everything please', 'Taken'], ['go left', 'compass'], ['walk north west', 'Ways out: east'], ['go to bed', 'Sleep'], ['sit down', 'sit'], ['start again', 'Restart'], ['answer the phone', 'only text'], ['wheres the kitchen', 'not found it'], ['go into the kitchen', 'do not know the way'], ['get on the boat', "can't see any boat"], ['phone my mum', 'voicemail'], ['call my daughter', 'your daughter'], ['where is my telephone', 'on you'], ['show guard my phone', "can't see any guard"]]) says(c, e);
  says('go outside', 'Front Yard', 'garage'); says('go back', 'Ways out', 'garage');
  g.start(); g.run('e'); assert(g.run('go back').includes('Your Bedroom'));
  console.log('typed-play checks ok');
}
{
  const says = (cmd, expect) => { g.start(); const o = g.run(cmd); assert(o.includes(expect), `"${cmd}" said:\n${o}`); };
  says('go out of the bedroom', 'Upstairs Hall'); says('get out of bed', 'You are up'); says('get something to eat', 'Nothing to eat'); says('turn on the lamp', "can't turn that on");
  g.start(); g.run('take phone'); g.run('drop phone'); assert(g.run('look').includes('Your phone is here.'));
  console.log('typed-play fixes ok');
}
{
  g.start(); g.run('grab my phone and charger'); assert(g.S.at.charger === 'inv' && g.S.at.phone === 'inv', 'grab takes a list');
  assert(g.run('hit it with the bat').includes('nothing here that needs') || g.run('kill it').includes('nothing here that needs'), 'it, with no zombie');
  console.log('grab ok');
}

// -- round 3: last phrases and help
{
  const says = (cmd, expect, room, setup) => { g.start(); g.S.at.phone = 'inv'; g.S.room = room || 'bedroom'; setup && setup(g.S); const o = g.run(cmd); assert(o.includes(expect), `"${cmd}" should say "${expect}", said:\n${o}`); };
  says('look in mirror', 'Dark circles', 'bathroom'); says('look at mirror', 'Dark circles', 'bathroom'); says('check under the bed', 'Genuinely nothing'); says('look into the river', 'Slow and brown', 'riverside'); says('look in the fridge', 'energy drink', 'kitchen', s => { s.f.o_fridge = 1; });
  says('block the door', 'shove the couch', 'living'); says('start car', 'walking', 'garage'); says('fly', 'helicopter'); says('lol', 'having fun'); says('i am scared', 'Breathe'); says('im hungry', 'Nothing to eat'); says('i am a legend', 'Noted');
  says('is mom ok', 'St. Brigid'); says('where is mom', 'St. Brigid'); says('is this real', 'Hard to say'); says('climb fence', 'Barbed wire', 'afgate'); says('climb stairs', 'Upstairs Hall', 'living');
  g.start(); const help = g.run('help'); for (const w of ['UNDO', 'MAP', 'GO TO', 'HINT']) assert(help.includes(w), w);
  assert(help.split('\n').every(l => l.length <= 32 && !/\S {2,}/.test(l)), 'help lines are short and unaligned');
  console.log('round 3 phrases ok');
}

// -- the page and the engine share one global scope: a repeated top-level name stops the page loading
{
  const fs = require('fs'), vm = require('vm');
  const engine = fs.readFileSync(__dirname + '/game.js', 'utf8'), page = fs.readFileSync(__dirname + '/index.html', 'utf8');
  const inline = [...page.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n;\n');
  assert(inline.length > 1000, 'found the page script');
  new vm.Script(engine + '\n;\n' + inline); // let, const and class clashes are syntax errors
  const functions = src => [...src.replace(/\r/g, '').matchAll(/^(?: {2})?(?:async )?function\*? (\w+)/gm)].map(m => m[1]);
  const mine = new Set(functions(engine)); // functions would silently overwrite each other instead
  assert.deepStrictEqual(functions(inline).filter(n => mine.has(n)), [], 'page and engine both define these');
  console.log('page and engine share a scope without clashes');
}

// -- balance: a slow player gets warned, and can always get power back
{
  g.start(); g.run('take phone'); g.run('take charger');
  let log = ''; for (let i = 0; i < 30; i++) log += g.run('wait') + '\n';
  for (const s of ['at 10%', 'at 5%', 'Battery dead']) assert(new RegExp(s + '[^\\n]*PLUG PHONE').test(log), 'warning with a way out: ' + s);
  g.run('hint'); assert(/PLUG|power bank/i.test(g.run('hint')), 'the hint says how to charge');
  g.run('plug phone into charger'); g.run('wait'); g.run('turn on phone'); assert(g.S.bat > 0 && g.S.f.phone_on, 'wall outlet, before the blackout');
  // the worst case: blackout over, phone flat, banks and solar spent, horde on Harbor Road
  g.start(); Object.assign(g.S, { room: 'mall', moves: 100, bat: 0, z: { harbor: 4 } }); Object.assign(g.S.f, { power: 0, plugged: 0, phone_on: 0, alert: 1, bankUsed: 1, bank2Used: 1, solarUsed: 1 }); g.S.at.phone = g.S.at.charger = 'inv';
  for (const c of ['e', 'take speaker', 'w', 'ne', 'se', 'turn on speaker', 'throw speaker north', 'e', 'e', 'plug phone into charger', 'wait', 'wait', 'turn on phone', 'show phone to guard', 'e', 'board boat']) g.run(c);
  assert.strictEqual(g.S.over, 'won', 'the generator rescues a flat phone');
  console.log('balance ok');
}

// -- no dead ends: nothing you need can be dropped or thrown out of reach, and no room traps you
{
  const ROOMS = 'bedroom hall bathroom living kitchen garage front_yard maple porch quik stockroom main_st cafe hardware square pharmacy police evidence hospital staff ward mall electronics sports foodcourt arcade riverside skate harbor pier_gate pier park pond trailhead switchback lookout ranger mine bunker_door ramp afgate hangar helipad'.split(' ');
  const KEY = { phone: 'phone', charger: 'charger', speaker: 'speaker', cutters: 'cutters', crowbar: 'crowbar', flaregun: 'flare gun', keycard: 'keycard', rangerkey: 'key', pills: 'pills' };
  const late = room => { g.start(); Object.assign(g.S, { room, moves: 100, z: { harbor: 4 } }); Object.assign(g.S.f, { power: 0, plugged: 0, phone_on: 0, evid: 1, ranger: 1, chain: 1, gate: 1 }); };
  const landed = new Set(); let tries = 0;
  for (const [id, noun] of Object.entries(KEY)) for (const room of ROOMS.filter(r => r !== 'harbor')) {
    late(room);
    const ways = ['drop ' + noun, ...g.context().exits.map(e => `throw ${noun} ${e.word}`)];
    for (const way of ways) {
      late(room); g.S.at[id] = 'inv'; g.run(way); tries++;
      const at = g.S.at[id];
      assert(at !== 'harbor', `${way} from ${room} strands the ${id} behind the horde`);
      if (g.S.over) continue;
      assert(!["inv", "worn"].includes(at) && !at.startsWith("in:"), `"${way}" from ${room} did nothing: ${g.chunks().map(c => c[0]).join(" ")}`);
      landed.add(at); g.S.room = at; g.S.z = {}; g.S.zt = 0; g.run('take ' + noun); // in the dark too, with the phone off
      assert.strictEqual(g.S.at[id], 'inv', `${id} in ${at} after "${way}" from ${room} cannot be picked up`);
    }
  }
  for (const from of ROOMS) { // every room can be walked out of to every way of escape, once doors are open
    const seen = new Set([from]);
    for (const r of seen) { late(r); for (const e of g.context().exits) { late(r); g.S.z = {}; g.S.f.phone_on = 1; g.S.at.phone = 'inv'; g.run(e.dir); if (!g.S.over) seen.add(g.S.room); } }
    assert(['square', 'pier_gate', 'helipad', 'bunker_door'].every(r => seen.has(r)), 'trapped in ' + from);
  }
  console.log('no dead ends:', tries, 'drops and throws over', landed.size, 'landing rooms');
}

// -- the name, and text that has to agree with the state of the world
{
  const name = n => { g.start(); g.setName(n); return g.S.name; };
  assert.deepStrictEqual(['alex', '  JO  ', "my name is o'neil", 'Zoë', '<b>x</b>', '', '!!!', 'mary-jane'].map(name), ['Alex', 'JO', "O'neil", 'Zoë', 'Bxb', '', '', 'Mary-Jane']);
  assert(name('a'.repeat(40)).length <= 16, 'long names are cut');
  const end = (room, cmd, n, f = {}, at = {}) => { g.start(); g.setName(n); g.S.room = room; g.S.z = {}; g.S.at.phone = 'inv'; g.S.at.flaregun = 'inv'; Object.assign(g.S.f, f); Object.assign(g.S.at, at); return g.run(cmd); };
  assert(g.start().includes('You wake up') && !g.start().includes('undefined'), 'the opening says what is going on');
  g.setName('alex'); assert(g.start().includes('You are Alex Torres.'), 'the opening uses the name');
  g.run('restart'); assert(g.run('y').includes('Alex Torres'), 'RESTART keeps the name');
  assert(g.run('my name is sam').includes('Sam Torres') && g.run('who am i').includes('Sam Torres') && g.S.moves === 0, 'the name can be changed for free');
  assert(end('pier', 'board boat', 'Alex').includes('"Alex Torres."') && end('pier', 'board boat', '').includes('"Torres."'), 'ferry, with and without a name');
  assert(end('pier', 'board boat', '', { s_mom: 1 }).includes('...Kiddo?') && !end('pier', 'board boat', '').includes('...Kiddo?'));
  assert(end('pier', 'board boat', '').includes('14% battery') && !end('pier', 'board boat', '', { phone_on: 0 }).includes('% battery'), 'the battery in the ending is the real one');
  assert(end('helipad', 'fire flare gun', '').includes('your shirt') && end('helipad', 'fire flare gun', '', {}, { hoodie: 'worn' }).includes('your hoodie'));
  for (const [room, cmd] of [['helipad', 'fire flare gun'], ['bunker_door', 'n']]) for (const s_mom of [0, 1]) assert.strictEqual(/Kiddo|My mom/.test(end(room, cmd, '', { s_mom, swiped: 1, coded: 1 })), !!s_mom, room + ' ending remembers Mom');
  assert(end('bunker_door', 'n', '', { swiped: 1, coded: 1, s_log: 1, pillsGiven: 1 }).includes('Rosa has her pills'));
  g.start(); assert(g.run('look').includes('6:40')); g.S.moves = 60; assert(!g.run('look').includes('6:40'), 'it is not 6:40 forever');
  for (const room of ['quik', 'foodcourt', 'arcade', 'electronics', 'kitchen']) { g.start(); g.S.room = room; g.S.z = {}; g.S.f.power = 0; assert(!/brightly lit|glows|blinks|hums/.test(g.run('look')), room + ' is dark after the blackout'); }
  const src = require('fs').readFileSync(__dirname + '/game.js', 'utf8');
  assert(!/\b(mija|mijo)\b/i.test(src), 'nobody assumes the player is a boy or a girl');
  g.S.name = ''; console.log('name and story checks ok');
}
