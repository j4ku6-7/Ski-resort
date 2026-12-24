# Ski Resort

A 3D ski-resort builder on real mountains, built with Three.js (vendored, no build step).

**Run:** open `index.html` in a browser. Everything is loaded with plain script tags, so double-clicking the file works. Firefox installed as a Flatpak or Snap may not read other folders than Downloads, so there use the online address below, or let it read this one: `flatpak override --user --filesystem=/path/to/Ski-resort:ro org.mozilla.firefox`, then restart Firefox.

## The app (Android and computers)
Served from an https address the game installs as an app: from GitHub Pages it is `https://j4ku6-7.github.io/Ski-resort/`. Open it in Chrome and press **⬇ Install the app** in the menu (or *Install app* in Chrome's own menu). It gets its own icon, opens full screen and works without a network.

It keeps itself up to date. At every start, when you come back to it and every five minutes it looks for a new version and fetches the changed files only. In the menu it switches over by itself; in a running game a **⟳ New version** button appears, which saves first. Progress stays on the device; move it with a save file.

**On a touch screen** one finger moves the map, two zoom, turn and tilt it. A tap on a lift, run or restaurant opens its options. Where building costs money, a tap only shows the plan and its price, and the button at the bottom builds it. With the tools that draw (ski run, cut trees, terraform) one finger draws and two move the map. A tap on a panel's title folds it away, and **⋯** in the top bar shows the rest of the figures and buttons.

**After changing the game** run `node tools/app.js`: it lists the files and their hashes in `sw.js`, which is how installed apps notice the new version. A test fails if it was forgotten.

## Resorts
Each card in the menu shows the resort's level, its vertical drop, how much of the map is gentle enough for blue runs, and how much is cliff.

**Terrain data.** Every map is a 10 m grid of real elevations (`tools/fetch_dem.py` bakes them). Titlis comes from swisstopo's swissALTI3D (2 m survey), and Grands Montets and La Grave from IGN's RGE ALTI (1 m lidar), averaged into each 10 m point, so their crags, gullies and cliffs are the real ones. The other resorts use the global AWS Terrain Tiles, which are smoother (about 10 m in Austria, 25–30 m elsewhere). A save made before its map got sharper terrain is refitted once when loaded: hand-placed pylons that now clip the ground are raised a few metres, or the lift gets automatic pylons, and a message says which.

**Easy**
- **Jasná – Chopok** (Nízke Tatry)
- **Tatranská Lomnica** (Vysoké Tatry)

**Hard**
- **Hintertuxer Gletscher** (Zillertal, Tirol): valley station at 1 500 m, up to Olperer 3 476 m
- **Mölltaler Gletscher** (Hohe Tauern): skiers arrive at 2 200 m by the underground Gletscher Express from Innerfragant
- **Ankogel – Mallnitz** (Hohe Tauern): from the Ankogelbahn valley station at 1 280 m

**Expert**: steep, big mountains with little gentle ground. Expect to build in stages and to grade your blues.
- **Chamonix – Grands Montets** (Mont Blanc massif): from Argentière at 1 250 m under the Aiguille Verte (4 122 m), with Lognan at 1 970 m and the Aiguille des Grands Montets at 3 295 m. Glaciers and 3 000 m of vertical.
- **Engelberg – Titlis** (Uri Alps): from Engelberg at 1 000 m, via Trübsee and Stand, to Klein Titlis at 3 028 m under the Titlis (3 238 m). A second base at Brunni across the valley.
- **St. Anton – Valluga** (Arlberg): bases in St. Anton, Nasserein and St. Christoph, with Galzig, Kapall, Rendl and the Valluga (2 811 m) above them. Almost no flat ground and few trees above 1 900 m.
- **La Grave – La Meije** (Écrins): one base in La Grave at 1 460 m and 2 400 m of steep ground up to the Girose glacier below La Meije (3 983 m).

Each map has its own treeline (about 1 550 m in the Tatras, 1 850–2 100 m in the Alps), and glaciers get an icy tint. The streams of all maps and the positions of the Alpine lift stations and peaks come from OpenStreetMap (© OpenStreetMap contributors, ODbL). How much water a stream carries in winter is worked out from the land that drains to it (`tools/water.py`).

The terrain is real elevation data (AWS Terrain Tiles), sampled every 10 m and baked into `data/<resort>.js` by `tools/fetch_dem.py`. Saves made when the maps had 20 m cells load as before: the forest is laid out on the same 20 m grid, so felled trees stay felled. Where a hand-placed pylon line now touches a bump the old map smoothed over, those pylons are raised by up to 4 m, free of charge.

## Saving and playing on another computer
Progress saves automatically in your browser every 20 seconds, after every change you build, at the end of each day and when you close the tab. The top bar shows when it last saved. Guests on the mountain are not kept: when you load a save made during the day, they have gone home, as happy as they were.

### Player ID and the save server
With the save server running, progress is also stored on the server under your **player ID**, so you can continue on any phone or computer that can reach it.
1. Start the server on one computer: `node server.js` (Node 18 or newer, no install needed). It prints the addresses to open, for example `http://localhost:8642/` on that computer and `http://192.168.1.20:8642/` for other computers on the same network. Saves are kept in the `saves/` folder (or wherever `SAVES_DIR` points; `PORT` changes the port).
2. Open the game from that address. The menu shows your player ID, for example `K7QM4-XPA2B`, with a Copy button.
3. On the other device, open the same address, type the ID under **Load progress** and confirm. It then uses the same ID and loads your resorts. Resorts that were only played there are added to the ID. For a resort played in both places the card shows both versions, and you pick which to keep.

From then on the devices stay in step on their own. The game uploads when you leave it and while you play (at most every 15 seconds on the server's own computer, every minute over a network), and loads the newest progress when the menu opens. A resort left open on one device and played on the other goes on from there when you come back to it. If it went on in both places, the game asks. If the server can't be reached, the game keeps saving in the browser and uploads once the server is back.

**The installed app** keeps its saves on the device until you link it to a server: enter the server's address and the player ID in its menu, or open a link that does both, like `https://j4ku6-7.github.io/Ski-resort/#sync=K7QM4XPA2B&server=192.168.1.20:8642`. Chrome asks once whether the game may reach your local network: allow it. Firefox lets the app only reach a server on the same computer (`server=localhost:8642`), because the server has no https.

**Over Tailscale** use the computer's Tailscale address (`100.…`) as the server, and it works from anywhere. `HOST=127.0.0.1,100.x.y.z node server.js` answers only that computer and your tailnet, not every Wi-Fi the computer joins. To have it always running on Linux, save this as `~/.config/systemd/user/ski-resort.service` and run `systemctl --user enable --now ski-resort`:
```ini
[Service]
Environment=HOST=127.0.0.1,100.x.y.z
ExecStart=/usr/bin/node /path/to/Ski-resort/server.js
Restart=on-failure
RestartSec=10

[Install]
WantedBy=default.target
```

If you open `index.html` as a file instead, the game finds a server running on the same computer by itself; for a server on another computer, enter its address in the menu. The browser keeps saves separately for the file and for each server address, so each has its own player ID: progress made in the file version uploads under the ID that the file version's menu shows.

Anyone who knows a player ID can load and overwrite its progress, so share it only with yourself. To reach the server from outside your home network, run `server.js` on any machine that runs Node and is reachable from both devices.

### Save files
To move a save without the server:
1. In the game, press **💾 Save file**. A small `.json` file goes to your downloads.
2. Copy the game folder and that file to the other computer, for example on a USB stick or by cloning this repository.
3. Open `index.html` there, click **📂 Import save file** in the menu, and pick the file.

## Tests
`node --test` checks the save server, and loads and saves a real resort without a browser.

## Weather
Every day has its weather, shown in the top bar (hover it for details and tomorrow's forecast); it comes in spells, so a snowy day is often followed by more.
- **Sunny** days bring 15% more visitors, **cloudy** ones the usual, **snowy** ones 15% fewer and a **storm** half. Open chairs feel colder in bad weather.
- **Snowy and drier resorts:** St. Anton lies where the north-western storms run into the Alps and gets 40% more snow than usual, Titlis and the Grands Montets 20% more, La Grave, Jasná and Lomnický štít somewhat less. The more snow a resort gets, the steeper the ground it covers and the more its trees carry.
- **Fresh powder:** snow that fell overnight (deepest after snow or a storm, and a sunny day after a storm is a powder day) brings more visitors and many more freeriders: their share grows from 8% up to 45% with the untracked snow, and fresh tracks in powder make them happier. They track it out during the day; the top bar shows how much is left.
- **Wind** comes from one of eight directions, mostly from the west, builds towards midday and gusts. It flows over each mountain like a fluid: fast over the crests, calm behind them, turned along by the valleys (see *Wind and drifting snow* below). A lift stops while the gusts at its windiest pylon or station are over its limit, and starts again when they ease; guests waiting for it give up and lose a little happiness. Limits (km/h): chairlifts 55–70 (the bubble chair 70), T-bars 75, Pomas 70, gondolas 70–80, the aerial tramway 90, the group tramway 80, the funitel 110 and the 3S 120. A stopped lift says so, and where it blows too hard, on its label, in its tooltip and in its panel.
- It snows on screen when it snows, and the sky and haze follow the weather.

## How to play
1. **Lift**: pick a type, then click the bottom station and the top. The list folds away once you have picked; a click on its title opens it again. An end joins the lodge (⌂), station or run end it is put on or beside (a finger's width on the screen, 25 m at most). A line may be as short and as flat as you like, as long as its two stations don't stand in each other. Towers are placed automatically wherever the rope would touch the snow, or would hang too high above it for chairs, and each tower costs money.

   | Type | Capacity | Speed | Notes |
   |---|---|---|---|
   | Magic carpet | 1 600/h | 0.9 m/s | ≤ 220 m and ≤ 25% grade, for the beginner area |
   | T-bar | 1 600/h | 3 m/s | surface lift, up to 3 km, ≤ 60% grade, beginners hate it |
   | Poma (button lift) | 1 000/h | 3 m/s | one skier per platter, up to 3 km, ≤ 55% grade, a bit easier for beginners than a T-bar; its line can bend |
   | Dual Poma | 2 000/h | 3 m/s | two Poma lines side by side on shared pylons, one platter on each, up to 3 km |
   | Double chair | 1 300/h | 2.3 m/s | fixed grip, cheap, long rides get cold |
   | Detachable quad | 2 400/h | 5 m/s | the workhorse |
   | 6-seat bubble chair | 4 000/h | 5 m/s | weather bubbles keep riders warm |
   | 6-person gondola | 2 400/h | 5 m/s | compact, cheaper gondola |
   | 8-person gondola | 2 880/h | 6 m/s | enclosed, up to 6 km |
   | 10-person gondola | 3 600/h | 6 m/s | panoramic cabins |
   | Funitel | 4 800/h | 7 m/s | wide cabins on twin ropes, very stable |
   | 3S tricable gondola | 4 800/h | 7.5 m/s | spans of several km, only a few huge pylons (see below) |
   | Aerial tramway | about 800/h | 10 m/s | two shuttling cabins taking turns (one leaves the valley as the other leaves the top), very few towers, spans cliffs |
   | Group tramway | about 800/h (2 cabins) or 1 200/h (3) | 10 m/s | like the Ankogelbahn: a group of 2 or 3 smaller cabins (28 people each) on each track, shuttling like a tramway (see below) |
   | Single-cabin tramway | about 90/h | 8 m/s | like the one up Lomnický štít: one small cabin for 15 on one track, no pylons, so only where it can cross in one free span. Its top station stands up to 40 m higher if the cabin needs that to clear the ridge. On the Tatranská Lomnica map the real line fits: from beside Skalnaté pleso to the summit |

   **Pylons:** tick *Place pylons myself* in the lift picker, or press *Edit pylons* in a lift's panel. Click the lift line to add a pylon, drag pylons along the line, use `+`/`−` to change their height (Shift = 5 m steps) and `Del` to remove one. Taller pylons cost more. The rope is coloured by the safety check: green is fine, orange is tight, red means carriers hit the snow, and yellow means chairs hang too high above the ground to evacuate. Spans that are too long are flagged as well. A lift that fails inspection stays closed. Press Done to pay for the changes (removed pylons are refunded at 50%), or Cancel to revert. The editor flies the camera to a side view of the lift and opens a **side-view profile** along the bottom of the screen, with the vertical scale stretched so every pylon is visible. Click it to add a pylon at that height, drag a pylon left/right to move it or up/down to change its height, and right-click to remove it.

   **Automatic pylons:** the automatic layout (and *Auto-place* in the editor) is planned roughly like a real line calculation, in simplified form. It works out what the rope does to each pylon from its tension, its bend and the weight of the spans beside it, and picks the places and heights where:
   - the rope clearly pushes down on the wheels or clearly pulls up against them, both loaded and empty, so it can't lift off (the track ropes of 3S gondolas and tramways must always push down);
   - carriers clear the snow, and spans, heights and wheel loads stay within the limits;
   - the rope comes into the stations as level as the ground allows, and foundations keep off very steep ground.

   Each pylon then leans along the rope's combined pull (up to 20°, or 12° on 3S gondolas and tramways), so the force runs down the mast instead of bending it. The low pylons at the stations stay upright. On cliffs and deep gorges there may be no layout that passes; the least bad one is used. The editor shows how many tonnes the rope pushes or pulls on the selected pylon, loaded and empty.

   **Sheave trains:** on every pylon the rope runs over a curved train of wheels that turns it gradually from the incoming angle to the outgoing one, and the carriers follow that curve. In the pylon editor you can set, per pylon:
   - the number of wheels (2–16, or automatic), with each wheel allowed to bend the rope by at most 4.5°;
   - where the wheels go: bottom (support), top (hold-down) or both.

   Inspection fails a pylon whose rope bends too much per wheel, a rope that would lift off support-only wheels, and a rope that presses down on top-only wheels. Extra wheels cost money. The side view draws every wheel and marks a failing pylon in red.

   **No overlapping buildings:** if a new station would overlap a lodge or another station, it is placed on the nearest free ground beside it (sideways first) and joined to the original spot by a footpath. Skiers walk the footpath freely, so lifts and runs at either end are all reachable.

   **Moving a lift:** press **⇄ Move this lift** in its panel. The whole line then becomes a draft you can change in any order, while the lift stays as it is:
   - **drag a white point** to move a station; put on a piste, a lodge or another station (or beside it, 25 m away at most) it joins that, otherwise a footpath (up to 220 m) joins it to where it was;
   - **drag ✥** to move the whole lift;
   - **↶ Undo** takes back the last change, and **Move it** builds the line as drafted. Esc or *Cancel* leaves the lift as it was.

   The draft is green where it works, orange where it is too steep, and red, with the reason beside it, where something has to change first; until then it can't be built. You pay only for extra length, new curve pylons and trees. A moved drag lift opens again once its track is graded. Automatic placement avoids crossing other lift lines when it can.

   **3S rope layout:** each direction has two track ropes that the cabin's 8-wheel carriage rolls on, with the haul rope centred between them and a little lower, held by the grip. The pylons are galvanised tube lattice towers with a box-truss head: the track ropes rest on box girders that follow the bend, the haul rope runs on spring-mounted sheaves between them, and above the ropes stands a lattice gantry: a lattice post on the inner side of each track carries a box-truss top beam with a railed deck that reaches out over both tracks, with hoist brackets over the ropes. It sits well above the carriages, and nothing reaches down into their path; the hangers swing round outside the head. Pylons can also hold the **haul rope** down with rollers from above (the grips pass under them); automatic pylons within 300 m of a station get them, and in the pylon editor you can choose *Saddles only* or *Saddles + haul rope hold-down*. The **track ropes** can never be held down, since the carriage wheels roll on top of them: a pylon that sits lower than the line between its neighbours fails inspection, and the fix is to make it taller.

   **Group tramway (Gruppenpendelbahn):** after the Ankogelbahn in Mallnitz (section I runs 2 cabins of 29 in each group, section II 3 of 27). It is bicable (2S): on each track one track rope carries the cabins, with the haul rope just under it. Each cabin has its own short carriage of four rollers, with clamps reaching down on the outer side to the haul rope, and a hanger curving out round the haul rope to the roof. The cabins of a group run close together, and the two groups take turns like a tramway's cabins. *Cabins per group* in the lift panel switches between 2 and 3: the third cabin on both tracks costs €120 000 and a little more to run, and taking them off again sells them for half. On the pylons the track rope lies on a grooved shoe held from the inner side by a deep web, so the clamps and hangers pass on the outer side, and the haul rope runs on sheaves below it. At every station, mid-stations too, the track runs on level for the length of a three-cabin group out in front of the node, and the group docks there along the platform, so at a mid-station each section has its own berth in its own wing.

   **Tramway carriages** tilt with the track ropes, so the rollers stay on the rope on a steep span, while the cabin hangs plumb from the pivot underneath.

   **Ropes sag under the cabins:** on both tramways the span a cabin (or group) is crossing sags under it, deepest when it is mid-span (up to 40% more than the rope's own sag; a group by its weight), and the haul rope, clamped to the carriage, sags with the track ropes. The cabins ride on the sagging rope. On the pylons the haul rope's spring-mounted sheaves give: a carriage rolling over them pushes them down (the rope stays up in its clamps), and when a cabin is in the span beside a pylon the rope pulls down harder there, so the sheaves at that end of the train dip and the rope follows them. Automatic pylons and the safety inspection allow for the sag, so a loaded cabin never reaches the snow.

   **Inside the stations:** the carriers of a detachable lift (detachable chairs, gondolas, funitel, 3S) let go of the rope at the station's mouth. A row of tyres on a beam, each turning a little slower than the one before, brakes them to walking pace; they go round behind the bullwheel to the other track, and tyres bring them back up to rope speed, so that each one is back on the rope exactly in its place. In the turn some makers use tyres all the way (hood, UNI-G, D-Line, building, open hall), others a chain running in a ring, with dogs that push the carriers along (Leitner, Tatralift, glass wedge, the small gondola). At a mid-station the carriers crawl straight on to the next section. On chairs people sit down and get up inside, where the turn begins. Fixed double chairs and T-bars stay on the rope and go round the bullwheel at full speed.

   **The rope in the stations** drops away from the open grips, after technical drawings. On chairs and gondolas (Doppelmayr, [EP 0 355 084 A1](https://data.epo.org/publication-server/rest/v1.2/patents/EP0355084NWA1/document.pdf), fig. 1) it runs over a train of four rollers behind the mouth, slopes down under the carriers' rail, passes under four more and goes level round the bullwheel, which lies 0.85 m lower and is narrower than the track. The grip (fig. 2) hooks over the rope from above and the outer side, so nothing hangs under it: the rope can drop out, and the grip passes the pylons' wheels. Its running wheels roll on a rail, the tyres roll on the plate on top of it, and a red cam over the mouth presses its lever down to open it. A funitel's four ropes run over big upright wheels beside the cabins and straight down to the machines in the basement ([US 5,060,576](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5060576), Verbier); its cabins roll on two rails in the floor. A 3S's haul rope leaves sideways, level, to a bullwheel round a concrete disc on a column ([EP 1 227 022 A2](https://data.epo.org/publication-server/rest/v1.2/patents/EP1227022NWA2/document.pdf)). At a mid-station the two sections' bullwheels stand back to back under the carriers' way.

   **Rocking sheaves:** on chairlifts and gondolas the whole sheave train hangs from the crossarm on a pivot, and rocks on it: the end a grip is on goes down and the other end comes up, levelling out as the grip passes the middle. Inside it, each pair of wheels is a bogie on its own pin and tips the same way as the grip rolls over one wheel and then the other. The rope over the train and the carrier on it follow the wheels. (Linked batteries and funitel trains, which hang from several pylons or a girder, only rock their wheel pairs.)

   **Swinging carriers:** cabins and chairs swing along the line like pendulums from the grip whenever their horizontal speed changes: over a pylon, where the rope changes slope, they swing a few degrees and settle again over the next 50 m or so. Tramway cabins start and brake smoothly at the stations (0.8 m/s²), lean forward as they brake and swing back and forth after they stop, and swing as they cross the pylons. The swinging shows at the Real and Slow speeds; at 1× and faster it would only flicker, so it fades out.

   **Funitel carriage:** after Jasná, each rope carries its own short bar with a grip at each end (four grips in all), lying along the rope's slope. Under each bar's middle, close to the rope, is a joint, and from it an arm drops to the roof and splits into two feet, front and back, so the cabin hangs from four mounts and stays plumb while the bars follow the ropes.

   **The big tramway's haul rope** is held up under the track ropes by **V riders** (Seilreiter) about every 120 m. They are clamped to the track ropes and stay at their places: the carriage rolls over each one, its clamps lifting the haul rope off the rider's little sheave, and behind it the rope drops back into the V. The two tracks' riders are set a little apart, so the ropes don't swing in step. The haul rope hangs from rider to rider: it droops while the cabins stand in the stations, and pulls nearly straight while the drive is hauling them, easing between the two as the cabins start and stop.

   **Ropes on the sheaves:** every rope is drawn through each point of its line, so on a pylon it lies on top of the support wheels (or under the hold-down wheels) all the way along the train, even over a big bend.

   **Bending a Poma:** a Poma line can turn round **curve pylons**, up to 35° at each, with no station there. Riders stay on through the curve, and the wind stops the line as a whole. Nobody can get on or off there, and runs and other lifts can't start or end on one.
   - Press **⇄ Move or bend this lift** in the Poma's panel. In the draft you can also **drag the line** itself to pull a new bend out of it, and drag its curve pylons. **Click a curve pylon**, then *Remove this bend*, to take only that one out (or right-click it). Each curve pylon shows how much the line turns there. A new bend costs €9 000.
   - **Steep slopes:** surface lifts and carpets can be built on any slope. A lift steeper than its limit fails inspection and stays closed. For a Poma, bend the line across the slope (a traverse): every section gets longer and gentler, and once none is too steep it passes. The build preview warns you first.
   - Or press **⤴ Build the next section from the top station** and pick Poma: the new section continues the line round a curve pylon.
   - **A bent Poma is one lift.** Its panel, tooltip and plans list show the whole line: total length and climb, all its pylons, the ride time over every stretch and one running cost (one crew). Remove deletes all of it, colour and pylon style apply to all of it, and it opens, closes and is built in one go. The pylon editor works on one stretch between curve pylons at a time; ◀ ▶ at the top of it go to the next stretch.
   - **Straighten the line** in the panel starts such a draft without any bends.
   - **Curve pylon** in the panel chooses what the curve pylons look like, for the whole line and free of charge. There are six types, described below.

   **The riders' track (T-bars, Pomas):** riders are pulled up the snow on a track under the uphill rope, drawn on the ground: grey-blue where it's fine, orange where it leans sideways, red at bumps and steps. A drag lift's track must be graded: it may lean at most 15% side to side, and its slope may change by at most 15% over 10 m. A rough track fails inspection and the lift stays closed; it opens by itself once the track passes. **🚜 Grade the track** in the lift panel does it in one go: a strip just wide enough for the riders and the pylons is cut and filled to a smoothed copy of the track's own profile, level side to side and with rounded banks, easing pitches steeper than the lift allows where the ends' heights leave room (€0.50 per m³). Or do it by hand with the Terraform tool's **Ramp** and **Smooth** brushes. The build preview warns how much of a new line needs grading. Drag lifts from saves made before this rule are exempt.

   **Poma platters:** a Poma is detachable. Its platters wait in the bottom station's magazine and one is launched onto the rope only when a rider takes it; it lets go at the top and comes back down the return rope into the magazine. The **Platters in the fleet** slider sets how many there are (more cost more to run). With a full fleet a steady stream is fine, but a rush can empty the magazine, and then the riders wait for platters to come back. The panel shows how many are in the magazine.

   **Connections:** the **Connections** box in a lift's panel lists what each station is joined to: pistes that start or end there, other lifts, the lodge or village, and footpaths. **🥾 Add a footpath** joins the station to any piste point, lodge or station within 220 m. **✕** removes a footpath, and **unhook** cuts a piste 30 m out from the station so it no longer starts or ends there (join it elsewhere with a footpath).

   **Pistes join back up:** a lift station, footpath, restaurant or another run attached to the middle of a piste cuts it in two at a junction. When the last of them is removed, the two halves become one run again (also when a save loads).

   **Mid-stations and angle stations** (detachable chairs, gondolas, 3S, aerial tramways and group tramways):
   - *Add a station on this line* in the lift panel, then click the line, places an intermediate station where skiers can get on and off, or stay on and ride through.
   - Its hall is level, so on a slope it stands on a tall substructure, high enough for the carriers to clear the hill above it. The hint says how high; level the ground first with the Terraform tool for a lower one.
   - Starting a new lift of the same type at the top of an existing one, or ending one at its bottom, continues the line through an **angle station**, which can turn it by up to 90°. The shared building saves 40% of a terminal.
   - The station is built as two wings, each lined up with its own section, meeting where the line turns. The lower section's bullwheel sits on a tensioning carriage, and the upper's has the drive motor and gearbox. On a straight line the two rope loops overlap; where the line bends, each ends just short of the turn. The rope runs level through both wings, with a pylon at each mouth (it belongs to the station: it costs nothing extra and can't be moved). The station can be removed again from the panel.
   - On an **aerial tramway** a station splits the line into two tramways, each with its own pair of shuttling cabins and its own berths in its own wing. Skiers change cabins there. Each section is shorter, so its cabins make more trips and the line carries more people per hour.
   - The easiest way: press **⤴ Build the next section from the top station** in a lift's panel, then click where the new section should end. Keep the same type for a shared station that skiers can ride through. Pick another type for a **transfer station**: the new lift gets its own station beside the top station, joined by a footpath, and skiers change lifts there.

   **How many sheaves:** a pylon's sheaves carry the rope and carriers hanging in the spans either side (half of each), at most 40 m of it per wheel, and the rope may turn at most 4.5° on each wheel; the automatic layout gives a pylon whichever needs more wheels (even, up to 16 on one pylon). So pylons between long spans get long sheave trains: a gondola pylon between 200 m spans gets 6, a funitel's between 330 m spans 10. A pylon where you set the number of wheels yourself fails inspection if each would carry more than 50 m (the message says how many it needs); older saves get the missing wheels added when loaded.

   **Linked sheaves, lean and Y-pylons:**
   - Tick **🔗 Link sheaves with next pylon** to join up to 4 pylons (at most 45 m apart) into one long, evenly curved wheel battery, which spreads a big bend over all their wheels. The battery reaches out past the first and last pylon, further for bigger bends, and the rope runs onto and off it without a kink, so all of the bend goes to the wheels. The heads of linked pylons follow the rope curve. The automatic layout does this by itself at sharp crests.
   - Pylons can **lean** up to ±30° along the line, and **Align with rope** leans one along the combined pull of its ropes. A leaning pylon leans as one piece: its concrete footings tilt with it (reaching into the ground on the low side), and its sheave train hangs from the middle of its balancer beam, right under the head, with the wheels evenly either side.
   - A **twin-leg compression pylon** (chosen per pylon) has two tapered box legs one behind the other along the line, flared into one long platform head on lattice anchor frames, with long sheave trains, wide grated walkways and a trapezoidal gantry over the ropes at each end. Spread 12–40 m.
   - A **Y-pylon** (chosen per pylon) is two standard pylons branching from one foundation along the line, each with its own head sitting square on top of its branch (tilting with it); the two heads share one sheave battery, for big bends. Adjust the spread between the heads (8–30 m). A Y can lean as a whole (±30°, or Align with rope): the trunk tilts and both heads shift along the line.

   **Modern MGD tube** (default for detachable chairs and gondolas, based on modern 8-person gondola pylons): a conical galvanised tube on a flange plate, a crossarm out to the sheave trains with a lifting gantry above it (a top beam over the ropes on struts that flare outwards, knee brackets, posts and railing hoops), walkways inside the sheave trains that follow their curve, sheave trains of paired-wheel bogies on balancer beams, catwalks with railings, a caged ladder and a maintenance gantry.

   **Other pylon styles:** classic tube (cheapest; on chairlifts and gondolas it gets the same crossarm and gantry as the lattice truss), lattice truss (×1.5 cost, up to 1.6× taller), portal frame (×1.3 cost: two legs and a cross beam straddling the ropes; on gondolas, 3S, the tramway and T-bars) and lattice portal (×1.7 cost, up to 1.6× taller: two four-legged lattice towers under a box-truss girder; T-bars only). Portals stand outside the cabins or the T-bar riders, with their beam over the ropes and the sheave trains hanging from it beside each rope (on a funitel or tramway, outside each pair of ropes, so the carriage that grips both passes between them), so the carriers and T-bar rods pass underneath (on the 3S the saddles still sit on the beam). On aerial lifts the lower tie only goes in where the carriers clear it; T-bar portals have none and are built much lighter. **Surface lifts:** the T-bar has a tube pylon with a crossarm out to both ropes. Poma lifts are modelled on photos and on how they work:
   - **Standard pylon:** a round mast with a ladder, blue padding and a yellow number plate stands between the ropes. A triangular bracket reaches out to each rope, and the return rope's bracket is 3 m higher than the uphill rope's. On each bracket a rocker carries two big spoked wheels along the rope: the rope runs over the lower one and under the upper one, which presses it down. There are grated platforms and U-shaped rope catchers.
   - **Terrain pylon:** a shorter pylon with one wheel holding the uphill rope down where the slope changes, so the rope follows the ground and the poles needn't reach as far. The return rope spans straight past it. The automatic layout puts them where the uphill rope would float too high, and in the pylon editor you can make any pylon a terrain pylon.
   - **Curve pylons** (six types, all after photos). On each of them a big flat wheel on the inside of the turn, tilted with the slope, turns each rope round the corner, and small upright wheels beside it take up the change of slope. The platters go round with the rope.
     - **Single mast, tube arm** (the default): one thick galvanised mast with a ladder. A tube arm on a brace carries one wheel far out, a short bracket the other close to the mast. Railed platforms.
     - **Poma mast, lattice arm** (Val Cenis): a painted mast, slimmer above a collar, with a triangular lattice arm and curved roller guides over the wheels.
     - **Mast with a prop** (Valmeinier): a dark mast held by a slanted tube, with orange crash mats round both feet.
     - **Two posts, wheel in a cage** (Valmeinier): a short thick post with a tapered box arm carries one wheel in a round cage, the tall mast behind it the other.
     - **Two-mast gate** (Montagner): two galvanised masts under a box beam, with a sloping gangway and a wheel on each mast.
     - **White trestle** (Doppelmayr): white columns on raking legs, slanting beams between them, and disc wheels with holes.
   - **Bottom station:** a Tatrapoma H, after photos. Two tall masts with rows of holes carry a beam that falls to the front, with the spoked bullwheel, its gearbox, motor and a small jib crane at the rear end. The free platters hang from a rail under the beam (the magazine): as many as aren't out on the line, plus a few spare ones. Black guide tubes behind the bullwheel lead the returning ones in, an upright wheel turns each rope into the line's slope, and a railed walkway runs over the rail. Beside it are signs, a boarding mat, a striped start gate and a wooden hut. The rope is about 11 m high at Poma stations, and the clearance check allows for that.
   - **Top station:** one mast leaning back from the pull, with the return bullwheel floating in front of it on cables that run over its head to a counterweight between two rails. The modern type has an A-tower with a concrete counterweight.
   - Each carrier is a small clamp on the rope with a hooked arm, a black spring tube, a light pole and a platter in the lift's colour, almost 4 m long together.
   - **Dual Poma pylon**, after a photo: a round mast that steps in two thirds of the way up, with a ladder, a conduit and a box, under a long box beam on two Y struts. The uphill ropes run either side of the mast, 3.2 m out, each with a post down from the beam to a rocker with two big wheels. The return ropes run at the same height at the beam ends, 7.2 m out, each on one big wheel that carries it. Each wheel set has a rope-catcher frame. Its terrain pylon has a short beam over the uphill ropes only, with one hold-down wheel each. Each line has its own drive, launch rail and return bullwheel.

   Each hanger's spring box pulls its rod out down to the rider on the way up and reels it in on the way back. Riders are drawn at the same size as chairlift riders, and the rope stays above their heads. Choose a style for the whole lift in its panel, or for a single pylon in the pylon editor. Each pylon carries sheave trains tilted to the rope angle, with more wheels where the rope bends more, and hold-down wheels above the rope where it bends upward over a pylon in a dip. At the stations the rope runs in level and wraps half way round each bullwheel. Stations have concrete plinths, glass walls, gabled roofs in the lift's accent colour, a visible bullwheel and a boarding deck, and the bottom station has a machine house. Chairs and cabins can be painted in nine colours.

   **Drawing scale:** chairs, cabins, T-bars and platters are drawn 2.5× real size, and people 3× (about 5 m tall), so they read on the map. Riders on a lift are drawn to its carriers' scale. Stations take the rope in a little lower than the line, so the carriers reach the boarding deck.

   **Funitel geometry:** each track has two ropes, and the cabin hangs *between* them, not under a beam: a grip on each rope, a carriage frame spanning between them, and arms on both sides that bow outward from the grips down to the cabin roof. Like every carrier, the cabin is drawn 2.5× real size, so the rope pair is spread to match: about 6.2 m apart as drawn (the real 3.2 m gauge, scaled with the cabin). The ropes come into the stations at 12 m, so the cabins arrive at the platform.

   **Funitel towers**, each after a photo. All have a wide beam over the four ropes. Each sheave train is built like the ones in the Jasná photo: a girder just above it, outside its pair of ropes (so the carriage that grips both passes between them), following its curve and hung from the beam on two short box posts (braced out to the ends on long trains), with a post down to every rocker. There are four such sheave clusters, an inboard and an outboard one on each track, 3.2 m apart; under each one a railed maintenance platform runs from just outside the rope outward (the cabin's arms pass inside):
   - **Tube mast on splayed feet** (Palisades Tahoe): a round mast on four splayed struts under a box-truss beam with a railed deck.
   - **Tube mast, flared head** (Jasná, matched to the photo; the default): a plain round mast with flange joints and a ladder, flaring into a wedge head about 4 m wide under a grey box beam. On the beam, front and back, a deep truss: posts at the ends and a double post over the mast, one big inverted V of flat plates in each half, railings along the deck inside it and red markers on the top chord's ends. Each sheave train hangs on two short box posts close under the beam.
   - **Lattice tower** (Val Thorens): a white four-legged lattice tower, wide at the foot and narrow at the top, with a railed platform part way up and a ladder. Can be built tallest.
   - **Four-tube tower** (Val Thorens): four thick round tubes, one at each corner, spread wide at the foot and parallel for the top 10 m whatever the height; X-braced on every face low down, tied with a diagonal in each bay up the shaft, a splice collar where they turn upright, a ladder inside.
   - **Box-leg A tower** (Val Thorens): two box legs leaning together across the line, X-braced low down, joined by a centre panel and a head box under a deep truss beam; each sheave train hangs in a cage frame.

   **Morning and evening:** detachable lifts (detachable chairs, gondolas, the funitel and the 3S) keep their carriers in the bottom station overnight. In the morning they are launched one by one at their spacing, so the line fills over one round trip (guests riding down wait until the first carrier reaches the top). Towards closing the lift stops launching and takes carriers off as they come back, so the line is empty at 16:30; uphill boarding stops when that begins.

   **Aerial tramway:** each cabin rides on two track ropes per direction, which rest on saddle girders on the pylons and are anchored in the stations, and is pulled by a haul rope 2 m below them, which runs on its own sheaves on the pylons and round the haul bullwheels in both stations. The cabin hangs from a long carriage rolling on the track ropes on rows of rollers and clamped to the haul rope at both ends; a tall hanger carries the cabin, wider at the top with walls leaning in to the floor, a deep window band with mullions, sliding doors in its long sides, a railed roof platform and a dark skirt.

   **Turning wheels:** the sheaves on the pylons, the bullwheels in the stations and the Poma wheels turn with the rope as it moves (the tramway's with its cabins). At the faster game speeds they are shown turning slower than the rope, or they would seem to stand still.

   **Leaving the station:** on chairlifts, gondolas and the funitel the rope leaves each station level with the ground, at the station's height, over two low exit pylons 24 m and 46 m out, and only then climbs to the line. A rope's sag grows with the square of its span, so short spans like these hang almost straight; full sag from about 150 m.

   **Type** (in the lift panel): most lifts can be built as one of several real-life types. The choice applies to the whole line, is saved with it, costs nothing and can be changed at any time.
   - **Poma, dual Poma:** *Tatrapoma H* (platters wait in a magazine), *Older Tatrapoma H* (a steeper beam on a raking leg, timber rails, a cabin with a sloping roof), *Modern fixed platters* (platters stay on the rope all the way round, a closed drive housing on one column, no magazine to run out of).
   - **T-bar:** *Doppelmayr* (round spring boxes, closed drive housing on a column), *Old lattice T-bar* (square boxes, the drive in an open lattice tower, a wooden hut), *Tatrapoma* (a plain tube frame), and four after photos of real stations: *Concrete mast, red drive* (a galvanised head on one tapered concrete column, a ring that guides the hangers, orange poles), *Ringed wheel, shaft from a hut* (1970s: two box beams, the wheel driven by a long shaft from the wooden hut), *Old green diesel station* (a sheet-metal engine house on a deck above the wheel, leaning legs with tie rods, a fuel tank) and *Green platform drive, A-frames* (motor and gears on a deck, ladder-like trestles with red sheave trains, a cabin on a post). In these four the wheel stands back from the boarding place, and the station's own sheaves hold the rope where it starts to climb. Lattice pylons are a separate choice under *Pylons*.
   - **Detachable chairs, gondolas, funitel, 3S:** the four station styles below, or a maker's station cover: *Doppelmayr D-Line* (a black box frame round a panoramic window, ribbed glass sides, concrete columns), *Doppelmayr UNI-G* (a white shell with dark curved glass and white end frames), *Leitner / Poma* (a black glass arch with solar cells on top, in a frame of the lift's colour), *Tatrapoma* (a bronze-clad band on a white belly, under a glass vault).
   - **3S:** also *Austrian glacier 3S* (after the Eisgrat: black glass cabins in a broad coloured frame, a dark hall on concrete) and *Zermatt 3S* (after the Matterhorn Glacier Ride: black cabins with a slim coloured line, a folded hall of solar panels lined with timber).
   - **Aerial tramway:** *Classic* (glass hall), *Large Austrian* (after the Dachstein: sheet-metal hall with white control rooms beside the portal), *Klein Matterhorn* (a bare concrete wedge).
   - **Magic carpet:** *Open belt beside a fence* or *Covered belt* (a glazed tunnel).

   **Station styles** (detachable chairs and gondolas):
   - **Modern canopy**, the default for gondolas: a long, rounded glass hood with a red outline over the station girder, on central columns, with a raised boarding deck and stairs.
   - **Station building** (after the Jasná funitel station; the funitel's default): a stone ground floor with windows and a door under a canopy, up to the deck; above it the hall, its lower half one long window band with mullions and transoms, its upper half clad in the lift's colour in panels. The end where the line leaves leans out over it on leaning corner posts under a lintel; a dark flat roof with a coloured fascia; a railed gallery along one side at deck level; and at the back a darker control block standing above the roof with its antennas.
   - **The line end** of a station building, glass wedge or classic hall is closed by a wall (leaning with the building where it leans) with a framed cutout over each track: as wide as the carriers (a funitel's pair of ropes) with room to spare, from the deck up past the rope and the grips. Mid-stations get one at each end. The modern canopy stays open.
   - **Glass wedge** (after a modern gondola station): a concrete podium with garage doors and stone panels up to the deck, and above it a glass hall with mullions under one big roof plane that rises towards the line and overhangs it, the glass end leaning out on concrete fins; low at the back, with a stair up to the deck.
   - **Classic hall**, the default for chairlifts.

   Mid-stations take the same style.

   **Riding down:** guests can ride gondolas, funitels, 3S and tramways down as well as up. They do it when they're tired and riding is the quickest way home, to get to or from a restaurant, or when there's nothing they can ski from where they are. The lift panel shows how many rode down today.

   Click a lift in View mode to rename it, change its line speed and how many carriers run, open or close it, upgrade it to another type (half the old lift's value is credited), or remove it. The carriers keep their spacing on the rope, so a slower line carries fewer people per hour and costs less to run. On a line with mid- or angle stations, the carriers ride through, so all its sections share one speed and carrier count (each section of an aerial tramway is its own tramway and keeps its own speed).
2. **Ski run**: pick a colour, click where the piste starts (a lift top) and point at where it should end. The game finds the way down that skis best for that colour and shows it finished: the piste, the shaped ground, its profile and its price. Click to go there, and on to the next place if you like; a lift bottom, a lodge or another piste ends it, and so does `Enter`. Then change what you don't like: drag a white point, or the line itself for a new point, right-click a point to remove it. **Build it** (or `Enter`) builds it. To draw a piece by hand, hold the button and drag; the wobbles are taken out.
   Click a run in View mode for its profile, length, steepness and skiers. **Change line, ends, width, colour** lays it anew. Drag its start or end onto another lift, a lodge or another piste to join it there, and the game finds the way; a green end is joined to something, an orange one to nothing yet. You pay only for what is added and the digging.
   **Connecting pistes:** start a run in the middle of an existing piste to *branch off*, or end it on another piste to *join* it (a shortcut or merge). A cyan ring shows where it will connect. The piste is split there, keeping its number, and skiers choose which way to go at the junction. Lift stations can be placed on a piste the same way.
   Difficulty comes from the steepest 50 m of the run: Blue ≤ 25 %, Red ≤ 40 %, Black > 40 %.
   **Why is it red?** The panel of a red or black run lists every place that is too steep for the next easier colour, and they are painted and marked ▲ on the mountain; press one to go there. "Another part" means the place lies beyond a junction: a piste has one colour from top to bottom. While you draw or change a run, the same marks show where it is too steep for the colour you picked.
3. Skiers arrive at lodges and buy a day pass (€38):
   - Beginners ski only blue runs.
   - Intermediates ski blue and red runs.
   - Experts ski all runs.
   - Freeriders (about 1 in 12) ride the lifts and then ski their own off-piste lines down the real mountain, up to 45°, to a lift bottom or a lodge. They pick the biggest lines from each lift top, and they'll also ski red and black runs. A lift whose top has no run but does have a freeride line down still gets freeriders.

   Nobody takes a lift or a run to a place they can't get home from, not even for lunch or a view. If a blue run ends where only a black one goes on, beginners stay off it, and off the lift that leads to it.

   **Villages and viewpoints.** Each map has a few real villages (🏘) and viewpoints (🔭):
   - Some guests stay in a **village**. While no lift or run reaches it, they come by bus to a lodge. Join it to your lifts (start a lift there, or end a run there), and they start the day from their doorstep and ski home in the evening, which they enjoy. Each joined village also brings more visitors (up to +40 % in all). Villages have cafés with 200 seats, and their houses are decoration, so you can build between them.
   - A **viewpoint** is reached from any lift station, run end or restaurant within 250 m. Guests walk over, stay a few minutes and come back happier. While you build, a yellow ring shows that range, and the label says *no lift within 250 m* until something is close enough.

   **Views.** Every spot on the map has a view rating (★ to ★★★★★), worked out from the real terrain: how open the horizon is all round, how far you can see, how deep the valley below is, and how big the faces across it are. Summits and ridges score highest and valley floors lowest. The rating shows in the hint while you place a restaurant or platform, and in their panels and tooltips. The better the view, the more guests enjoy a viewpoint, a platform or a meal there. Cloud and falling snow hide it (a storm almost completely), so on those days fewer guests go looking for a view and those who do get less out of it.

   **Viewing platforms** (🔭, in the 🍽 tool under *Lookouts*, €140 000, €250/day): a steel deck cantilevered out over the drop with a glass balustrade and coin telescopes (€2 from about half the visitors). It is placed like a restaurant: near a station, piste or lodge, joined by a footpath. Guests who want a view go to a platform as well as to the map's viewpoints, and pick the better views more often. A good platform also makes the resort better known: platforms and restaurants with good views add up to +25 % visitors.

   **Guests who come for something.** About a third of guests come for one thing in particular, picked by how famous it is: a viewpoint or platform with a good view, lunch at a restaurant with a view, or the top of the highest open lift. Only places they can actually get to count. They head for a view or the summit first thing, have lunch at their restaurant even when another place is nearer, and enjoy it more than a passing guest would. If they can't get there, they're disappointed, and the reputation panel lists them under *Got to what they came for* and *missed chances*. A restaurant's panel shows how many of today's guests came for it.

   **Trips.** Guests don't only ski whatever comes next. Partway through their day they may decide to:
   - ski over to another part of the mountain they haven't been to today (experts most often, beginners least);
   - visit a viewpoint or a viewing platform (fewer on cloudy days);
   - at the end of the day, ski home to their village.

   They plan the quickest way there over lifts, runs, footpaths and rides down, and give up if it takes over 80 minutes. The reputation panel lists **missed chances**: guests who wanted a view no lift goes near, who came by bus from a village, or who found nowhere new to ski to.

   Guests spread out. They choose the lift with the shorter queue, and a piste by how crowded it is and how long the queue is at the lift it leads to, so a busy lift or a packed funnel sends them a different way when there is one. On arrival they pick the base area with the shortest queues. Everyone does this, but better skiers care most: beginners put up with a queue, while experts and freeriders go out of their way to avoid one. A piste feels crowded above about 6 skiers per 100 m.

   **Queues.** Guests wait in files, one for every seat abreast, between nets that lead up to the pass gates. Behind them stands a looser crowd that gets wider towards the back and bends round buildings, pylons and the next lift's queue; no trees stand in its way. Where a station's floor is above the snow, they come up a snow ramp (chairlifts), planks (a double chair) or a stair (cabins, with their skis off). Old stations have wooden rails instead of nets. The line shuffles up as the lift takes people away.
4. **Food:** guests want a coffee mid-morning, lunch around midday, and a coffee in the afternoon. When it's time, they take the quickest way to a place to eat, counting skiing, lift queues, footpaths and the wait for a table, and pay there. A place with a view counts as nearer: they go up to 10 minutes further for the best panorama (less when cloud hides it), enjoy the meal more, and pay up to 80 % more for the same meal. A hut in the valley charges the usual price. If a place is full, they go on to another one when that's quicker than waiting, also after waiting there a few minutes. The base lodges have 300 seats. With the **🍽 Food & views** tool (key `6`) you can build:
   - a **Mountain hut** (90 seats);
   - a **Panorama restaurant** (260 seats);
   - a **Viewing platform** (no food, see *Views* above).

   Each sits within 160 m of a lift station, a piste or a lodge, but never on a piste itself, joined by a footpath, with its terrace facing downhill. Click a restaurant or hut to open its panel: its view and what that adds to prices, how many guests are eating there, today's sales, its running cost, and its **connections**. **🥾 Add a footpath** joins it to any piste point, lodge, lift station or other restaurant within 220 m, **✕** removes a footpath (with none left, nobody can get there), and you can demolish it from the panel too. Restaurants earn food and drink sales but cost money to run every day. A full restaurant makes guests wait, and guests who can't get to food in time get unhappy.
5. Skiers lose happiness from long queues, from dead ends (they have to walk back), and from having nothing they can ski. Happiness drives reputation, and reputation drives visitor numbers.

   **Why is my reputation low?** Click **Reputation ⓘ** in the top bar. The panel shows:
   - whether the reputation is rising or falling today, and how happy guests are when they arrive and when they leave (the reputation drifts toward that);
   - how many runs they got in, compared with how many they came for;
   - what cost and what added happiness, in points per guest, with the lifts, pistes or restaurants behind each one and what to do about it;
   - how happy each kind of guest (beginners, intermediates, experts, freeriders) was when they left.

   Switch between today and yesterday. The end-of-day summary lists the three biggest losses.

**Planning:** switch on **📐 Plan only** in the toolbar, and new lifts, runs and reservoirs (with their streams) become blueprints, drawn as blue ghosts. Plans are free: they cut no trees, move no earth, and skiers ignore them. You can still change a planned lift's type, edit its pylons, or delete the plan. The **📐 Plans** panel in the top bar lists every plan with its current price and any inspection problems, and builds them one at a time or all at once. Building pays the real cost at that moment, then fells the trees and does the earthworks. Plans are saved.

**Camera:** drag to rotate, right-drag to pan, and scroll to zoom toward the cursor. WASD or the arrow keys move, Q/E turn, and double-click (in View mode) flies there.

Keys: `1`–`8` pick tools, `H` toggles height lines (a thin line every 50 m, bold every 250 m), `Esc` cancels, `Enter` ends a run and builds it, `Backspace` takes back the last click of a run, `[` `]` change the tree brush size, `Space` pauses, `T` switches to real time and back.

Speed: **Real** runs the game clock at real time (one second per second), so the cable cars, gondolas and sheaves move as they really would; **Slow** is 5 times real time; **1×** is 30 times real time, **2×** and **4×** faster still.

**Laying a run** (the run tool's panel):
- **Blue, Red, Black** set how steep it may get: 23 %, 36 % and 60 %. The tinted ground is easy to shape for that colour, purple ground is too steep to groom. Blue goes round by hairpins where red goes straight.
- **Width:** 16 to 60 m. A wider piste costs more to build and to groom, and feels less crowded.
- **Find the way for me** (on by default) looks for the best way between two clicks: never uphill, no steeper than the colour allows, round cliffs, buildings and other pistes, and across the hill as little as it can. If there is no such way, it says so. Off, the line goes straight from click to click.
- **Shape the ground** (on by default): bulldozers cut and fill along the piste so it is smooth, nowhere steeper than its colour allows, and leans no more than 12 % sideways (it eases into the hill's own lie at both ends). Where it crosses another piste it stays at that piste's height, as far as its colour's steepness allows. The banks beside it are rounded and rise or fall at up to 48° until they meet the hill, up to 60 m out. It costs €0.50 per m³. A line too short for its drop can't be made gentle by digging, so take a longer way. Off, the run follows the natural ground and takes the colour of that; if it leans more than about 17° across the hill, skiers dislike it.
- **The profile** shows the hill in grey and the piste in the colours of its steepness. Point at it to read any place and see it on the mountain. On the mountain, orange ground will be dug away and green ground filled up.
- A run's colour always follows the ground: when earthworks change the slope under it, it is measured again and recoloured (a message tells you). A piste that is split by junctions has one colour, that of its steepest pitch. Earthworks are saved and replayed on load. The **⛏ Earthworks** button in the top bar shows everything you've reshaped compared with the original mountain.

**Bridges for runs** (*Bridges over gorges* in the run tool panel, on by default): draw a run straight across a gorge and a bridge carries it from rim to rim. One is built where the dip is 12 m deep or more; shallower gullies are filled up, which costs far less. With *Shape the ground* off, there is one wherever skiers would have to climb 6 m or more.
- A bridge can be up to 320 m long and always runs slightly downhill, so the far side has to be a little lower than the near one. The panel shows its length and price while you draw: €2 000 per metre, plus €800 per metre of pier.
- Trees under a high deck stay, the digging stops at the abutments, and no run can branch off on the bridge itself. A bridge can't be built where an existing lift is in the way.

**Grooming** (🚜, key `8`): every guest cuts a piste up a little, steep and narrow ones soonest, and new snow falls on top. Cut-up snow turns into bumps, which beginners hate, intermediates and experts mind and freeriders like. After closing time your groomers drive out and lay the pistes smooth again.
- A new resort starts with one old Prinoth P15. Buy more in the panel: seven real types from the 1960s to today, faster ones for more money. Selling brings half the price back. By day they stand by your busiest lodge.
- Each works up to 7 hours a night, up to three side by side, and costs €220 for every hour it is out. New snow means more work: 40 cm doubles it, and what the wind drifts onto a piste counts too. The panel says how many pistes they get done tonight, by when, and what is missing.
- Black pistes need a groomer with a winch. It hangs on a taut steel cable, up to 1 000 m long, from a post beside the top of the piste. Round a bend, or further down, the next post takes over. Other pistes it grooms without the cable.
- The panel lists your pistes with their snow (fresh corduroy, smooth, cut up, bumpy, moguls). Take the tick off one to leave it to the bumps. The same switch is in a piste's own panel.
- When a day is over, **Watch the groomers at work** lets you stay for the night. Snow that is not groomed yet looks dull and cut up, bright corduroy lies behind each machine, and every piste shows on the map how much of it is done. **Next** goes along with the next team, **Send** takes the one you look at to a piste you tap, **Next day** ends the night.
- **Drive** puts a groomer in your hands: the stick on the screen or the arrow keys steer it, and dragging looks around. Driving forward on a piste grooms it, and on a buried one the blade clears the snow. Trees, buildings and pylons stop it, and without a winch it can't climb steep ground. What you groom counts in the morning, and the others leave it out.
- Resorts from before there were groomers get as many as their pistes need, free of charge.

**Wind and drifting snow** (🌬️, key `0`): streaks show how the air flows over the ground, blue where chairlifts can run, orange and red where they and then gondolas stop. The longer a streak, the faster the air.
- Pick a direction to see how a storm from there would blow, and tap the ground for its gusts and its snow. Below are your lifts, the windiest first, with how much of the opening hours the wind stops each; a tap flies to its windiest place. While you plan a lift, its line says the same, so it pays to stay out of the wind.
- **The snow moves with the air.** Wind takes loose snow from where it blows hard, carries it along and drops it where it slows down: crests are blown off, and lee slopes fill up. None gets lost, and forest keeps its snow. In strong wind you see it blow off the crests, and the ground shows where it is gone and where it lies deep. It decides which slopes get dangerous (a slope's panel says which storms load it) and how much new snow lies on each piste.
- **How it is worked out:** `tools/wind.js` solves the equations of an incompressible fluid (Navier–Stokes) once for every map and direction, in cells of 100 × 100 × 50 m up to 1 km above the highest peak, and `data/wind.js` keeps the wind 30 m above the ground. It takes about half an hour for all maps on six cores, and only has to run again when a map changes; earthworks count for the snow, but not for the flow. The snow follows [Tabler's formula](https://snowcontroltools.umn.edu/research/climatology/moreinfo) (what the air can carry grows with the wind speed to the power of 3.8), from 7 m/s on ([5 to 9 m/s measured](https://research-groups.usask.ca/hydrology/documents/pubs/papers/pomeroy_1989.pdf)). In a usual storm steep lee slopes near the crests of the Ankogel map get about twice as much snow as the windward ones, as was [measured on a ridge above Davos](https://www.cambridge.org/core/journals/annals-of-glaciology/article/distribution-of-snow-drifts-on-ridge-slopes-measurements-and-theoretical-approximations/36FCDF2DA3CEDD8A782ACC7E91B7727D).
- **Estimates:** how often the wind comes from each side, how strong the free wind is in each kind of weather, the wind more than 30 m above the ground, and what a fence keeps. Not in it: warm and cold air, so there is no foehn and no valley breeze.

**Avalanches** (❄, key `9`, or the danger number in the top bar): open slopes of about 35 to 50° let their snow go after heavy snowfall, and the wind blows even more onto those in its lee. The game finds the slopes whose slides can reach your pistes, lifts or huts, and works out from the ground which way the snow runs. The more new snow, the more comes down, the faster and further it runs, and the harder it hits: ground friction and turbulence slow it as in real avalanche models, and its speed gives the pressure on what stands in its way. The top bar shows today's danger from 1 (low) to 5 (very high), as on the European scale. What lies below a loaded slope stays closed until its snow is down. Forest holds the snow, so felling trees above a piste has its price.

- **Exploders** (Gazex, O'Bellx, Wyssen tower) stand where you put them, spot by spot. After a snowy night the day starts at 6:00 with the loaded slopes, one group after the other: **Detonate** them, watch the snow come down and send groomers to what it buried, or leave them. You can also let the exploders shoot by themselves, each time so many centimetres lie loose: more shots, but small slides.
- **Chain reactions:** a slide takes the loaded slopes below it along. A big one also shakes loose others further away, the more easily the closer their snow is to going by itself.
- **Buried pistes** stay closed until you send groomers: in the morning, in the panel or in the piste's own panel. They drive there, clear the snow from the top down and go on at night if they have to. Until then they are missing from the night's grooming. Bigger machines clear more, and every hour costs €220.
- **Buried guests:** you can keep pistes open below a loaded slope at your own risk. Everyone who is buried is dug out alive, but costs you €25 000, and one accident takes 12 to 40% of your reputation.
- **Ski patrol:** one team is free and brings down one slope after another where no exploder reaches, 25 minutes each. Further teams cost €600 a day. Slopes that wait may slide by themselves.
- **Barriers** hold the snow, so nothing has to close: steel snow bridges up to 170 cm of new snow, snow nets 150 cm, timber rakes 60 cm. **Drift fences** go on the crest that the wind blows over, or on the ground before it, and keep about 70% of the snow that passes: fewer dangerous days, not none. While you place them, the map shows the storm that loads the slope most, and the panel how much less it would drift in.
- A slide that hits a hut or a lift hard enough breaks it. You pay the repairs, and it stays shut that day.
- On the map, red slopes have no protection, blue ones are shot down, green ones are held; orange is how far the snow would run now. Removing protection pays back half.
- **Taking protection away:** piece by piece in a slope's panel, or everything at once above the list of slopes. You get half of what you paid back, and pieces that were free can be placed again.
- Older resorts keep the exploders they have and get the pieces they still need free of charge, for you to place.

**Snow and snowmaking** (🌨️, key `M`): how much snow lies on a piste depends on its height. Above about 2 000 m there is plenty. In the valley it rains now and then, the snow melts, and the guests scrape some of it off. Below 20 cm stones come through and guests grumble, and below 10 cm the piste closes. While the tool is open, the pistes show their snow in colours, and the panel lists them, the thinnest first. You buy, place and pay for everything yourself:
- **1. Dig a reservoir** (8 000, 30 000 or 90 000 m³). The flatter the ground, the less earth has to be moved and the less it costs.
- **2. Connect it to a stream.** They run where the real ones do. The panel shows how many litres a second a stream carries and how long the filling takes: 30 l/s at most for each intake, and never more than half of a small stream. A reservoir can have several.
- **3. Place machines beside your pistes.** Fan guns (DemacLenko Titan 4.0, TechnoAlpin TR10, or the TT10 on a tower) throw far and start at −1.5 °C on a wet thermometer, which shows less than the air: in dry weather that is still above zero. Lances (EOS, TL8) are cheap and use little power, but want colder air and lose more to the wind. The Snowfactory makes ice flakes even when it thaws: little of it, for a lot of power, and without a reservoir. The pipes are included.
- **4. Switch on "make snow"** for the pistes you want, and set how deep the snow should get. The machines then run by themselves in the hours that are cold enough, at night and, if you allow it, during the day. They stop at that depth or when the water runs out. A switch lets them start by themselves on every piste they reach that has less than 20 cm. One m³ of water gives about 2.5 m³ of snow, and one pump brings enough for about three fan guns in very cold air.
- At night the groomers spread the made snow along the piste, so a machine every 100 to 150 m is enough.
- Every machine costs upkeep, and snow costs power for the fans and for pumping the water uphill. Taking something away pays back half. Fan guns on wheels can be moved.

**Looks:** people, trees, buildings, groomers, stations and carriers are built in code (`js/looks.js`, `js/lifts.js`), with shadows and snow on roofs. Pistes (`js/piste.js`) lie on the snow itself, groomed in lanes with fine ribs close up, edged in their colour and marked with poles, the right-hand ones topped in orange. Carriers and people further than about 200 m away are drawn as plainer models, which look the same from there. If the game stays slow (under about 22 frames a second), shadows switch themselves off.

**Seeing the ground:** **◐ Relief** (key `R`, on by default) shades the terrain as if lit from the north-west, whatever way you look, tints shady slopes cool blue and gives the snow a fine grain, so slopes and hollows read even on white snow. **≋ Height lines** (key `H`) draws contours every 10 m, every 5 m close up, stronger every 50 m and bold every 250 m; the finer lines fade in as you zoom in.

**Terraform** (key `7`) has seven modes, picked in its panel. While you drag, the mountain already shows the result, with the volume and price; let go to build it.
- **Raise, Lower:** click or drag to pile the ground up in a soft mound or dig a soft hollow, by 1 to 20 m.
- **Level:** drag to level the ground to the height where you start, or click to level one spot to the height under the cursor.
- **Ramp:** drag along a line: the ground becomes one even ramp from the height where you start to the height where you let go. Use it for a drag lift's track.
- **Smooth:** drag or click over bumps and steps to shave them off and fill them in. The hill keeps its overall slope; go over it again to smooth more.
- **Put back:** drag or click over ground you changed to get the original mountain back.
- **🚜 Lift track:** point at a T-bar or Poma (the earthworks are previewed, with the price) and click: its whole riders' track is graded in one go, the same as **Grade the track** in its panel. Works on planned lifts too. If the new ground comes too close under hand-placed pylons, they are raised (up to 4 m) to keep the rope clear.

**Level** and **Ramp** make the middle of the brush flat, with the same 42° banks round it (reaching further out for big brushes), so on a steep hill even a small brush moves a lot of earth. Earthworks in older saves keep the shape they had. Where a bank or an edge is too fine for the 10 m grid, the ground follows it on a 2.5 m one, so banks are smooth whichever way they run.

The brush goes from 8 m to 120 m: use the slider in the Terraform panel or `[` `]`. Small brushes (8–15 m) suit a lift track. It costs €0.50 per m³ plus €150 per tree in the way. Stations, runs and lifts on the ground follow the new surface, and the work is saved with the other earthworks.

**Trees:** felling costs €150 per tree, and runs and lifts through forest include that cost. Clear more than 10% of the forest and the views suffer, so fewer visitors come. Use the Cut trees tool to clear areas by hand.
