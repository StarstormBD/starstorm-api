---
name: StarStorm
description: GitHub Trend Radar, the Kafka and Spark pipeline drawn as a midnight transit network
colors:
  enamel: "#0b1230"
  enamel-raised: "#0f1840"
  enamel-hover: "#17225a"
  enamel-deep: "#070c22"
  porcelain: "#f4f1ea"
  ink-2: "#b4bbd6"
  ink-3: "#8790b6"
  hair: "rgb(244 241 234 / 0.13)"
  hair-2: "rgb(244 241 234 / 0.3)"
  hair-3: "rgb(244 241 234 / 0.62)"
  scarlet: "#e21d2d"
  cobalt: "#1e5bff"
  amber: "#ffc20e"
  green: "#22b14c"
  scarlet-ink: "#ff6b70"
  cobalt-ink: "#7fa2ff"
  amber-ink: "#ffd35a"
  green-ink: "#57d980"
  day-ground: "#f3f0e8"
  day-raised: "#ffffff"
  day-hover: "#e7e3d7"
  day-deep: "#e9e5da"
  day-ink-2: "#39426a"
  day-ink-3: "#5a628a"
  day-amber: "#f0b000"
  day-scarlet-ink: "#c0141f"
  day-cobalt-ink: "#1747d6"
  day-amber-ink: "#8a5a00"
  day-green-ink: "#137a35"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(2.25rem, 3.4vw, 3.5rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "0.1em"
  title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "0.08em"
  numeral:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.1
    fontFeature: "tnum"
  body:
    fontFamily: "Barlow, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.12em"
rounded:
  bar: "3px"
  key: "4px"
  sm: "6px"
  control: "8px"
  field: "10px"
  board: "12px"
  overlay: "14px"
  pill: "999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  xxl: "2.5rem"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "0.6rem 1.1rem"
  button-hover:
    backgroundColor: "{colors.enamel-hover}"
  button-primary:
    backgroundColor: "{colors.scarlet}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "0.6rem 1.1rem"
  button-search:
    backgroundColor: "{colors.green}"
    textColor: "{colors.enamel}"
    rounded: "{rounded.control}"
    padding: "0.6rem 1.5rem"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0.2rem 0.6rem"
  chip-line-amber:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.enamel}"
    rounded: "{rounded.pill}"
  board:
    backgroundColor: "transparent"
    rounded: "{rounded.board}"
    padding: "1.25rem 1.5rem 1.5rem"
  station-sign:
    backgroundColor: "{colors.porcelain}"
    textColor: "{colors.enamel}"
    rounded: "{rounded.board}"
    padding: "1.5rem 1.75rem 1.25rem"
  planner-input:
    backgroundColor: "transparent"
    textColor: "{colors.porcelain}"
    rounded: "{rounded.field}"
    padding: "0.9rem 1.1rem"
  where-to:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
    padding: "0.55rem 0.75rem 0.55rem 1rem"
  rail:
    backgroundColor: "{colors.enamel-deep}"
    width: "264px"
---

# Design System: StarStorm

## Overview

**Creative North Star: "Midnight Transit Diagram"**

StarStorm draws its own data pipeline as a city transit network on midnight-blue enamel. Each Kafka topic is a coloured line, each Spark job or service is a station, MongoDB is the central interchange, and every page of the web app is a station you can ride to. The left rail is a vertical line diagram of the pages, the Network page is an octilinear transit map of the pipeline with trains moving at the measured event rate, the Rising now page is a departures board, a repository's page opens with a porcelain station sign, and search answers are routed as lines from "you are here" on a map of meaning.

The surface is dense but calm: porcelain hairline frames on a dark enamel ground, condensed uppercase signage for names and numbers, and colour reserved for meaning. Nothing is decorated for its own sake; if a mark has colour, the colour tells you which part of the pipeline produced it. A day service theme (porcelain ground, enamel ink) exists for projectors in lit rooms and keeps every meaning.

The system was built to refuse the dark card-grid observability dashboard: no KPI tiles over chart cards. Frames hold one thing each and are drawn as hairlines, not filled cards.

**Key Characteristics:**
- Midnight enamel ground, porcelain ink, four line inks plus a dashed porcelain batch line.
- One ink, one meaning, on every page, chart, chip and map.
- Lines bend only at 45 and 90 degrees; stations are porcelain ticks, interchanges are rings.
- Barlow Condensed uppercase for every sign and numeral; Barlow for reading text.
- Hairline frames, flat surfaces; shadows only on things that float above the page.
- Motion is the trains, the departure-board flaps and the route draw-in, and all of it stops under reduced motion.

Where it lives: tokens in `web/src/styles.css` (`:root` for night, `:root[data-theme="light"]` for day service); line meanings in `web/src/lib/lines.ts`; fonts loaded in `web/src/main.tsx` through `@fontsource/barlow` and `@fontsource/barlow-condensed`.

## Colors

A midnight enamel field with porcelain ink, where only four saturated inks exist and each one names a part of the pipeline.

### Primary (the line inks)
- **Signal Scarlet** (scarlet): the Alert line, Kafka topic `trend-alerts`, query Q2. Alert counts, Gantt bars on the disruption timeline, the live alert dot, the hot station count, the primary button, alert toasts. Text uses its lighter partner Scarlet Ink (scarlet-ink) so it reads on enamel.
- **Window Cobalt** (cobalt): the Window line, topic `repo-windows`, query Q1, and therefore stars and forks (what Q1 counts). Attention bars on the departures board, the busiest-today service patterns, the peak-hours heatmap, and WatchEvent and ForkEvent in the event mix (`EVENT_COLORS` uses cobalt and cobalt-ink). Text partner Cobalt Ink (cobalt-ink).
- **Sketch Amber** (amber): approximate answers, the probabilistic structures (HyperLogLog++, Count-Min Sketch, Bloom filter, LSH). Sketch chips on the map, the accuracy page, star-farm "suspicious" alerts and the farm bar. Amber is also the focus colour (focus ring, selected station ring, tour spotlight), which never carries data. Text partner Amber Ink (amber-ink); amber chips carry enamel text.
- **Enrich Green** (green): the Enrich line, topic `repos-to-enrich`, the enricher, embeddings and search. The search button and field focus, similarity scores, LSH candidates on the meaning map, the service-OK dot. Text partner Green Ink (green-ink).

### Neutral
- **Midnight Enamel** (enamel): the page ground in night service.
- **Raised Enamel** (enamel-raised): tooltips, palette, toasts, station card.
- **Hover Enamel** (enamel-hover): hover rows and buttons.
- **Deep Enamel** (enamel-deep): the rail and the meaning-map field.
- **Porcelain** (porcelain): primary ink, station ticks, and the Event line trunk (`github-events`) and neutral steps of the event mix (porcelain mixed into the ground at 85, 60, 40 and 22 percent).
- **Faded Porcelain** (ink-2, ink-3): secondary text and column labels.
- **Hairlines** (hair, hair-2, hair-3): porcelain at 13, 30 and 62 percent for dividers, frames and strong control borders.
- **Day service** (day-*): the same roles with enamel ink on porcelain ground; line inks keep their hue, text inks deepen for contrast, and the trunk becomes enamel.

### Named Rules
**The One Ink, One Meaning Rule.** Scarlet is alerts (Q2), cobalt is windows (Q1) and stars and forks, amber is probabilistic sketches, green is enrichment and search, porcelain is the github-events trunk and neutral steps, and dashed porcelain is the Spark SQL batch line. A new chart or chip takes the ink of the line that produced its data, or porcelain if none did. Source: `LINES` and `EVENT_COLORS` in `web/src/lib/lines.ts`; the `.c-scarlet`, `.c-cobalt`, `.c-amber`, `.c-green`, `.c-trunk`, `.c-batch` classes in `styles.css` set `--c` (line ink) and `--ci` (text ink) for any component.

**The Text-Ink Rule.** Saturated line inks fill strokes, bars and chips; text in a line's colour always uses its `-ink` partner, which is tuned per theme for contrast.

## Typography

**Display Font:** Barlow Condensed (with Arial Narrow)
**Body Font:** Barlow (with Segoe UI)

**Character:** A condensed wayfinding sans for everything that is a sign (station names, headings, labels, buttons, numbers) and its regular-width sibling for everything you read. Signs are uppercase and letterspaced; reading text never is.

### Hierarchy
- **Display** (700, clamp(2.25rem, 3.4vw, 3.5rem), 1.05, uppercase): page titles, always preceded by the page's line roundel. The station sign uses the same face at clamp(2rem, 3.6vw, 3.5rem), mixed case, owner at 500.
- **Headline** (600, 1.25rem, 0.1em, uppercase): board and chart titles, led by a line bullet or roundel.
- **Title** (600, 1.0625rem, 0.08em, uppercase): rail station names, line names, buttons (1rem, 0.1em).
- **Numerals** (600, 1.5rem to 2.75rem, tabular figures): figure values, the departures attention number (1.75rem), the rail clock (500, 2.75rem), window time (2.5rem), facts (2rem).
- **Body** (400, 1rem, 1.55): reading text; ledes at 1.0625rem capped at 68ch, prose at 70 to 82ch.
- **Label** (600, 0.75rem to 0.8125rem, 0.1em to 0.16em, uppercase, ink-3): table column heads, figure labels, legends.

### Named Rules
**The Signs Are Condensed Rule.** Every name, label, button and number is Barlow Condensed; every sentence is Barlow. Charts follow it too: Recharts tick text is set to the display face in `styles.css`, and axis colours come from `web/src/lib/chartStyle.ts`.

**The Tabular Figures Rule.** Every number that can change sits in tabular figures so live counts do not jitter.

## Layout

A fixed 264px rail on the left (the vertical line diagram of pages, live counts, service status and clock at its foot) and a main field with a sticky blurred topbar (read-only source badge, "Where to?" search with Ctrl K, tour and theme buttons). Content runs to a 1560px max width with clamp(1.25rem, 3vw, 2.5rem) side padding and a 2rem gap between sections; boards inside a section sit 1.5rem apart in two-column, three-column or main-plus-side (1.55fr to 1fr) grids.

At 1180px the multi-column grids collapse to one column. At 900px the rail turns into a horizontal sticky strip: the line runs sideways through the stations, it scrolls with snap and fades its right edge, the rail foot hides, "Where to?" becomes a 44px icon button, and the network map keeps a 920px drawing that scrolls sideways.

Spacing steps are 0.5, 0.75, 1, 1.5, 2 and 2.5rem.

## Elevation & Depth

Flat by default. Depth comes from tone (deep rail, enamel ground, raised enamel for overlays) and from hairlines, not shadows. Only elements that float over the page cast a long, soft, downward shadow.

### Shadow Vocabulary
- **Floating card** (`box-shadow: 0 18px 40px -12px rgb(0 0 0 / 0.55)`): the station card over the network map.
- **Sign** (`box-shadow: 0 16px 40px -18px rgb(0 0 0 / 0.6)`): the repo station sign.
- **Tooltip** (`box-shadow: 0 12px 28px -10px rgb(0 0 0 / 0.55)`): chart and meaning-map tooltips.
- **Toast** (`box-shadow: 0 16px 40px -14px rgb(0 0 0 / 0.7)`): live alert toasts.
- **Announcement** (`box-shadow: 0 24px 60px -18px rgb(0 0 0 / 0.75)`): the tour bar.
- **Dialog** (`box-shadow: 0 30px 80px -20px rgb(0 0 0 / 0.7)`): the command palette.

### Named Rules
**The Hairline Frame Rule.** Boards, panels, charts, the network and the meaning map are 1px hair-2 frames with no fill and no shadow. A shadow means "this is above the page".

## Shapes

Squared frames with slightly rounded corners: 12px for boards and maps, 14px for the palette and tour, 8px for controls, 6px for segments and stations, 3 to 5px for bars, pills (999px) for chips and counts. Lines are 4 to 7px strokes with round joins. Stations are porcelain ticks (14px circles with a ground-coloured border); interchanges and the current page are rings (a ground-filled circle with a thick ink stroke). The Kafka station is a capsule-shaped interchange.

### Named Rules
**The Octilinear Rule.** Lines bend only at 45 and 90 degrees: on the network map (`SEGMENTS` in `web/src/components/NetworkMap.tsx`, built from H, V and 45-degree L moves) and on the meaning map, where each search result is routed horizontal or vertical first, then at 45 degrees (`web/src/components/MeaningMap.tsx`).

**The Halo Rule.** Any label on a map gets a halo in the ground colour, so it stays readable where a line passes behind it: SVG labels use `paint-order: stroke` with a 5px ground-coloured stroke (`.net-label`, `.net-sub`, `.net-count`), and the canvas meaning map draws `haloText` with the ground colour.

## Components

### Buttons
- **Shape:** gently rounded (8px), 1px hair-3 border, transparent fill.
- **Default:** Barlow Condensed 600 uppercase, 0.1em tracking, padding 0.6rem 1.1rem.
- **Hover / Active:** fills with hover enamel; presses down 1px. Disabled at 45% opacity.
- **Primary:** scarlet fill, white text. On the Search page the primary button is green with enamel text, because search rides the Enrich line.
- **Icon button:** 42px square, same border and hover.

### Chips
- **Style:** pill, 1px hair-2 border, condensed uppercase label in ink-2.
- **Line chip:** filled with its line ink and white text (amber takes enamel text); used for sketch names on the map.
- **State:** active is scarlet, warning is an amber border with amber-ink text, muted is a dashed border.

### Cards / Containers (Boards)
- **Corner Style:** 12px.
- **Background:** none; the ground shows through.
- **Shadow Strategy:** none (see Elevation).
- **Border:** 1px hair-2. A dashed border means "waiting for batch" (`.batch-waiting`, `.notice`).
- **Internal Padding:** 1.25rem 1.5rem 1.5rem.
- **Title:** condensed uppercase headline led by a line bullet (a 22 by 5px bar in the line's ink) or a roundel.

### Inputs / Fields
- **Journey planner:** 10px radius, hair-3 border, Barlow Condensed 1.375rem. Focus turns the border green with a 3px green ring at 30%.
- **Where to?:** the topbar search trigger, 8px radius, hair-2 border, opens the command palette.
- **Segmented control:** hair-2 frame with 3px inset; the checked option fills with ink and takes ground-coloured text.
- **Focus everywhere:** 2px amber outline, 2px offset.

### Navigation (the rail)
A vertical line diagram: a 4px line in each page's ink runs through the stations (dashed for Insights, the batch page), each station a porcelain tick, the current page a 24px ring. Names are condensed uppercase with a Barlow subline; live counts sit in pills, scarlet when alerts are active. The foot holds service status (green, amber or scarlet dot) and the GitHub-time clock. On mobile it becomes a horizontal strip.

### Roundel and BrandMark
`web/src/components/Roundel.tsx`. The roundel is a ring with the line passing through it, in that line's ink (dashed for batch); it leads every page title and the station sign. The BrandMark is four line inks crossing at one interchange ring.

### Network map
`web/src/components/NetworkMap.tsx`. The pipeline drawn octilinearly: GH Archive, Producer, the Kafka capsule, Q1, Q2, Q3, the MongoDB interchange, the API and "you are here", with the enricher and explainer on branches and the dashed batch line underneath. Trains run along each topic at the measured rate; amber sketch chips mark where probabilistic structures sit; selecting a station opens the floating station card.

### Departures board and service patterns
`web/src/pages/RisingNowPage.tsx`. A timetable with large condensed rank numbers, cobalt attention bars and numbers that flap in when a new window lands. Busiest today shows each repo's day as a 288-cell cobalt strip with a porcelain "now" tick.

### Disruption timeline
`web/src/components/DisruptionTimeline.tsx`. Every alert as a scarlet bar across 24 hours (closed alerts faded into the ground, suspicious ones amber, active ones ending in a scarlet ring) with a porcelain NOW line.

### Station sign
The repo page opens with a porcelain sign (enamel sign in day service) carrying the roundel, owner and name, and a 10px strip of the four line inks plus the dashed batch line along its bottom edge.

### Meaning map
`web/src/components/MeaningMap.tsx`. A canvas of repositories on deep enamel: cobalt dots for repos with stars or forks today, porcelain for new repos, green for LSH candidates, rings for the top 10. The query lands as a scarlet "you are here" and green octilinear routes draw in to each result.

### Batch runs
`web/src/components/LiveAccuracy.tsx` and `web/src/pages/AccuracyPage.tsx`. A dashed porcelain batch line running through ring stops, one per Spark job, inside a dashed frame while batch has not run.

### Overlays
Command palette (`CommandPalette.tsx`, raised enamel, 14px), guided tour (`Tour.tsx`, a porcelain announcement bar that rides the rail one station per step and outlines its target in amber), live toasts (`LiveToasts.tsx`, raised enamel with a scarlet border, amber for suspicious alerts).

## Do's and Don'ts

### Do:
- **Do** give every new mark the ink of the line whose data it shows, through the `.c-*` classes or `LINES` in `lines.ts`; use porcelain when no line owns it.
- **Do** bend every drawn line at 45 or 90 degrees only.
- **Do** put a ground-coloured halo behind every label drawn on a map.
- **Do** set signs and numerals in Barlow Condensed (uppercase, tracked, tabular figures) and text in Barlow.
- **Do** frame content in 1px hairline boards with 12px corners, and keep shadows for floating elements.
- **Do** check `prefers-reduced-motion`: trains (`NetworkMap.tsx`) and the route draw-in (`MeaningMap.tsx`) do not start, and the global rule at the end of `styles.css` cuts the departure flaps and every other animation and transition to 1ms.
- **Do** keep both themes: every colour comes from a variable that the day service overrides.

### Don't:
- **Don't** reuse a line ink for a second meaning, or for decoration.
- **Don't** put an eyebrow or kicker line above a heading; a heading is led only by its roundel or bullet.
- **Don't** use gradient text.
- **Don't** use side-stripe borders as accents on rows, cards or alerts.
- **Don't** build KPI tiles over chart cards; this is a transit network, not an observability dashboard.
- **Don't** fill boards with a card colour or give them shadows.
