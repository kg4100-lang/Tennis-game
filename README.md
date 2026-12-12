# Courtside

Courtside is a tennis game that runs in the browser. You don't steer your player. You **choose every shot before the ball reaches you**, and the game handles the footwork. Each decision is a small tactical bet. You weigh power against safety and decide where to aim, how fast you react, and whether to attack the net or stay back.

The game is plain HTML, CSS and JavaScript. It has no build step, no libraries and no image or sound files. Everything, including the players, the stadium and the crowd noise, is drawn or synthesised live in code.

---

## Running the game

You only need a web browser.

- **Easiest:** open `index.html` directly in a browser.
- **Or serve the folder locally**, which some browsers need for saving:

  ```bash
  python3 -m http.server 8765
  ```

  Then go to <http://localhost:8765>.

Browsers only allow audio after you click, so the crowd sound starts once you press a button.

---

## Game modes

### Quick match
A single match against the CPU. You pick:

| Setting | Options |
|---|---|
| **Difficulty** | Easy, Medium or Hard. This changes how much time you have to choose a shot and how good the CPU is. |
| **Court** | Hard, Clay or Grass (see [Surfaces](#surfaces)) |
| **Length** | Quick set (first to 4 games), 1 set (to 6), or best of 3 sets |
| **Crowd sound** | On / Off |

### Career mode
Create your own player and play through a full, realistic ATP season, year after year. See [Career mode](#career-mode) below.

---

## Controls

You can use the on-screen buttons or the keyboard.

### Serving
| Key | Serve | What it does |
|---|---|---|
| `1` | Flat serve | Big pace, often an ace, but faults the most |
| `2` | Slice serve | Swings wide; medium risk |
| `3` | Kick serve | High and safe; puts little pressure on the returner |

The aim arrows choose **wide**, **body/middle** or **down the T**. A missed first serve gives you a second serve. Two misses is a double fault.

### Rally shots
| Key | Shot | When to use it |
|---|---|---|
| `1` / `F` | Forehand | Attacking drive, the most power |
| `2` / `B` | Backhand | A solid drive with a bit less pace |
| `3` / `S` | Slice | Safe and low; resets the rally |
| `4` / `D` | Drop shot | Soft, short winner attempt; risky |
| `5` / `M` | **Smash** | Only when a lob comes to you at the net; huge pace |
| `6` / `L` | **Lob** | Only when your opponent is at the net; goes over their head |

Forehand and backhand are enabled for whichever side the ball comes to. The game tells you which: "Ball coming to your FOREHAND".

### Other keys
| Key | Action |
|---|---|
| `←` `↑` `→` | Aim left, straight (middle) or right |
| `C` | Challenge the last line call (Hawk-Eye style review) |
| `Space` / `Enter` | Skip a changeover at the benches |

---

## How a point plays out

1. **The ball comes to you.** An *Incoming* meter shows how much pressure the shot puts on you: *Soft*, *Medium* or *Heavy*. It also warns you about a *Drop!*, a *Lob* or a *SMASH*.
2. **You pick a shot** before the timer bar runs out. Choosing early gives *great preparation*, which means more power and fewer errors. A rushed choice is riskier, and not choosing at all means the ball goes past you.
3. **The outcome is decided** by the shot you chose, how early you chose it, the incoming pressure, your aim, the surface and (in career mode) your skills. Your shot can be a winner, force an error, keep the rally going, or miss: into the net, long or wide.
4. Aiming at the lines adds pressure but also adds risk. Hitting into the open court, away from the opponent, adds even more pressure.

### Net play
- After a big attacking drive you will often **follow the ball in to the net**. You also end up at the net after running in for a drop shot.
- At the net, balls are taken **out of the air as volleys**.
- When you're at the net the CPU may **lob you**. That's your chance to **smash**: a 170–190 km/h overhead that is almost never returned.
- The CPU comes to the net too. When it does, you can **lob it deep** over its head, **pass** it with a drive, or **drop** the ball short. A good lob wins the point or forces the CPU to scramble back. A short lob gets smashed.
- A CPU waiting at the net will **smash your soft, floating replies**, and sometimes plays a **drop volley** to drag you forward.

### Drop shots
A drop shot lands just over the net and makes the other player sprint in. Even a perfect drop shot gives the other player **a 50-50 chance** of reaching it. The game flashes **"WHAT A DROP!"** when you hit one.

### Surfaces
| Court | Pace | How it plays |
|---|---|---|
| **Hard** | Medium | True, predictable bounce. No style is favoured. |
| **Clay** | Slow | The ball grips, slows and kicks up high. Long rallies, few aces, and drop shots work well. Ball marks stay on the court. |
| **Grass** | Fast | The ball skids through low and fast. Big serves and low slices are deadly; rallies are short. |

### Line calls and challenges
- Line judges and the umpire call close balls, and **they sometimes get it wrong**.
- Each player has **3 challenges per game**. A correct challenge doesn't use one up.
- When you challenge, the ball's mark is shown up close with the exact distance from the line in millimetres. The call is then upheld or overturned, and the score is corrected.
- The CPU challenges too, especially on tight calls.

### Scoring and the match clock
- Standard tennis scoring, with deuce, advantage and tiebreaks. The umpire announces the score.
- A **courtside board** on the green next to the court shows the **match time** and the latest **serve speed**, or **smash speed**, in km/h and mph.

### Changeovers
As on the pro tour, players **walk to their benches** after the 1st, 3rd, 5th... game of each set, and after **every set**. They sit down, lay their rackets at their feet and drink from a water bottle. The umpire calls "Time." and they walk back out. The camera **follows both players** the whole way. Press `Space` to skip.

---

## Presentation

### Broadcast camera
The camera works like TV coverage:
- it zooms in on the server through the ball toss
- it pulls back wide for the rally
- it closes in on whoever won the point
- it follows players to the benches
- it frames the handshake and the trophy ceremony

### Players
- **Realistic figures** with a running stride, an athletic ready stance and a body lean when sprinting.
- **Real stroke motions**:
  - a topspin forehand with a full take-back and wrap-around follow-through
  - a two-handed backhand
  - a slice and a drop shot
  - an overhead smash with the off hand pointing up at the ball
  - an open-faced lob
- **A real service motion**: ball toss, trophy position, racket drop, then contact and follow-through.
- **Faces** with eyes, nose, mouth and expressions that change: shouting, smiling, disappointed.
- **Branded rackets** with a grip, open throat, strings, stencil and brand name. There are 13 frames from Wilson, Babolat, Head and Yonex.

### Celebrations
| Moment | Reaction |
|---|---|
| Point | A clenched fist at chest height |
| Game | A quiet fist and a nod |
| Set | A jump, the racket raised to the sky, and a roar |
| Career match on the way to the final | One big "YESSS!!", then arms spread to the crowd |
| Match | A big celebration on the feet |
| A final | Down on the knees, arms to the sky, racket dropped on the court |

After every match, both players **meet at the net and shake hands**. Titles end with a **trophy ceremony** and confetti. Medals are awarded at the Olympics.

### Crowd sound
The crowd is synthesised from scratch with the Web Audio API:
- **Claps** from dozens of individual people. Each has their own hand sound, rhythm, distance and seat, reacts a moment late and stops at a different time.
- **Voices**: men and women shouting "yeah!", "hey!" and "woo!", and a falling "ohhh" after a miss.
- A breathy **crowd murmur** underneath, all played through a **stadium reverb**.
- **Big moments are louder.** A set brings two waves of cheering with screams, and a match win brings three building waves. The crowd also gets **louder as the match nears its end**.
- The home crowd backs you, but it still applauds good CPU winners.

---

## Career mode

Create a player and work your way from Challengers up to Grand Slam titles and world #1. **Progress is saved automatically in your browser** (`localStorage`).

### Creating your player
- Choose a **name, age, look** (skin, hair, kit colours, headband, wristbands) and **racket model**.
- Pick a **playing style**. Each style sets your starting skills:

| Style | Strengths |
|---|---|
| All-rounder | Solid at everything |
| Big server | Huge serve and power, weaker defence |
| Aggressive baseliner | Heavy groundstrokes from the back of the court |
| Counter-puncher | Fast and steady; gets everything back |
| Touch artist | Slices, drop shots and clever angles |

- Match settings: **quick sets (to 4)** or **full sets (to 6)**. Grand Slams can be **best of 5** (like the real thing) or best of 3.

### Skills
Five skills, each from 0 to 99:

| Skill | Effect |
|---|---|
| **Power** | Harder drives that put more pressure on your opponent; better smashes |
| **Control** | Fewer errors on every shot |
| **Speed** | Better footwork, so more time to choose each shot |
| **Touch** | Better slices, drop shots and lobs |
| **Serve** | Fewer faults, more aces, faster serves |

You earn **skill points** from every match: +2 for a win, +1 for a loss, and +3 bonus for a title. Spend them in the career hub. Players age each season, and speed starts to fade after 31.

### The season
The calendar follows the real ATP tour, week by week, from the Brisbane International in January to the ATP Finals in Turin in November.

| Event | Notes |
|---|---|
| **Challenger 125** | Anyone can enter; the way up from the bottom |
| **ATP 250 / ATP 500** | Need a ranking to get in |
| **Masters 1000** | Indian Wells, Miami, Monte-Carlo, Madrid, Rome, Canada, Cincinnati, Shanghai, Paris |
| **Grand Slams** | Australian Open, Roland Garros, Wimbledon, US Open |
| **ATP Finals** | Top 8 only. Round robin, then semifinals and the final. |
| **Olympics** | Every four years (Los Angeles 2028, Brisbane 2032), with gold, silver and bronze medals |

- Each week you choose which event to enter, or rest for the week.
- Every match is played on that event's surface. You can **play** a match yourself or **simulate** it to get a quick result based on your skills.
- **Ranking points and prize money** match the real tour. Rankings are a **rolling 52 weeks** against a field of 500 fictional players, and opponents have their own ranking and favourite surface.

### Sponsorship deals
Your **status** grows with your best ranking and your titles, and each status unlocks bigger brands:

| Status | How to reach it |
|---|---|
| Newcomer | Starting level |
| Rising player | Top 300, or any title |
| Tour regular | Top 100, an ATP 250 title, or 3 titles |
| Contender | Top 30, an ATP 500 title, or 5 titles |
| Star | Top 10, a Masters 1000 title, or an Olympic medal |
| Superstar | A Grand Slam, the ATP Finals, Olympic gold, or world #1 |

- There are six deal slots: **racket, clothing, shoes, watch, drinks and car**. Brands range from Head, Lotto and K-Swiss at the start up to Nike, Uniqlo, Rolex, Red Bull and Lexus.
- Deals last **two seasons** and **pay every week**. You also get a **title bonus** each time you win an event.
- **Sponsors show up in the game:**
  - your clothing sponsor's name is on your shirt
  - your shoe sponsor's colour is on your shoes
  - a racket deal switches you to that brand's frames
  - your drinks sponsor's colour is on your bottle at changeovers
- Top-ranked opponents wear sponsors too.

---

## Project structure

| File | What's in it |
|---|---|
| `index.html` | Page layout: scoreboard, court canvas, shot buttons, menus |
| `styles.css` | All styling, including the mobile layout |
| `game.js` | The match engine, which covers: <ul><li>scoring and the rally simulation</li><li>serves, shots, net play, line calls and challenges</li><li>changeovers and the broadcast camera</li><li>court and stadium drawing</li><li>players, animation and celebrations</li><li>the trophy ceremony and crowd sound</li></ul> |
| `looks.js` | Player appearance: faces, hair, kit, portraits, racket models and colours |
| `career.js` | Career mode, which covers: <ul><li>the player creator and styles</li><li>the ATP calendar, events, rankings and prize money</li><li>skill points</li><li>sponsorship deals</li><li>saving and loading</li></ul> |

### Technical notes
- **Rendering:** pseudo-3D on a 2D `<canvas>`. Court positions in metres are projected to the screen with perspective. Players, the net, benches and officials are drawn far-to-near (painter's order).
- **Ball flight:** each shot is a sequence of segments (hit → bounce → contact), each with an arc height. Surfaces change the timing and the bounce height.
- **Animation:** strokes, serves and celebrations are keyframed poses (hand positions, racket angle, crouch, jump) blended smoothly over time.
- **Audio:** fully procedural Web Audio, with noise-burst claps, sawtooth voices through vowel formant filters, pink-noise murmur, and a generated convolution reverb, all fed into a compressor.
- **Saving:** career progress is stored in `localStorage` under `courtside-career-v1`. The crowd sound setting is stored too.

---

*Brand names (racket makers and sponsors) are used only to make the game feel like the real tour. Career opponents are fictional players.*
