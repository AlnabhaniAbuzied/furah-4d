# Al Furaih Villa: client progress page

Public page for the client: https://alnabhaniabuzied.github.io/furah-4d/client/

Written for a client without an engineering background, in plain words, in four places (v4, below): Today (one
sentence on what was finished and what comes next, the handover date and the date first planned, the stages in a
line, the newest site photo), Site (the 3D model on its building site with a slider, the site photos, each milestone
with its % done, dates and photos, and the next 3 weeks in plain words), Your villa (the design's pictures and the
finished villa in 3D) and Reports (past updates, to open or print). Percentages only: no money (values, costs or BOQ
lines), no Gantt chart and none of the team's internal checks. English and Arabic, light and dark, desktop, tablet
and phone, a Present mode, a two-page printed report (Print, or Ctrl+P, then Save as PDF) with a still of the model,
and numbered reports (Report 1, 2, 3 ...): the whole work from the start on wide pages, to read on screen, send as a
PDF or show in a meeting.

## The four places (v4, 13 Dec 2026)
A bar moves between them: tabs in the black bar on a wide screen, a bar at the bottom of a phone or a tablet held
upright (up to 900 px, where each place is a page that scrolls). The link keeps the place (`#v=site`, `#v=villa`,
`#v=reports`); a link to a milestone or a date (`#m=2`, `#t=2026-11-01`) opens Site. Light is the first look.
The Back button follows the page: from another place it returns to Today before it leaves the page, with a picture
open large it closes the picture or the report. Every place shows the latest update (21 Dec 2026).
- **Today**: the sentence is written from the plan (what was finished since the last update, then the next start,
  handover or pour); a release may carry its own wording (`headline`, `headlineAr` in its `data/releases.json` entry,
  `release.py --headline "..." --headline-ar "..."`). Under it the handover date, the % done with the last update's
  figure, the seven stages in one line (a tap opens that milestone in Site), what was finished, the next 3 weeks, the
  newest photo (before any photo: a still of the 3D) and the ways on. The foot says once how the % is counted.
- **The look-ahead** (Today's "Next 3 weeks", Site's "Coming in the next 3 weeks" and the report's What comes next) is
  the three weeks from today (Riyadh day), never before the day after the progress date; an issued report
  counts from the day it was issued (`AHEAD_WEEKS`, `lookFrom()` in `app.js`). It is fixed at three weeks (Nabhani, 16 Dec 2026), apart
  from the time between updates (`weeks` of a release, `--weeks`), which the page does not read any more.
- **Site**: the 3D in three states only: built (grey), yellow and still to come (outline). On the progress date yellow is
  what is new: built since the last update, or under way. On every other day of the slider, and while it plays, yellow is
  what is under way on that day, so each pour is seen turning to concrete on its own day. The photos
  taken in the three weeks up to the slider's date sit under it, with all photos month by month behind one button.
  The first time Site is opened the structure goes up from the first day to the progress date.
  **A pour is cast at once** (Nabhani, 24 Dec 2026: "all columns from L01 to L02 are cast at once, then the slab and beams of
  L02 at once", the parapet columns on L02 "separated from the columns at L02 to TRL"): no day shows a pour half done, on any
  floor, past or to come. A floor's columns are one pour, with its lift walls and small upstands. Its deck is one pour
  (`DECK`: beams, slab, hordi ribs and blocks), cast on the day of its last casting activity. The low parapet on the
  second floor slab is a work of its own (`RF/PARL2`, `groupOf`), after the roof slab with the plan's parapet step (his
  choice, 24 Dec). The stairs keep their own dates. The team 5D's 4D follows the same rule. `D.pours` holds the pours;
  the pour days and counts in words come from it.
- **Your villa** (only with the private design files, below): the pictures large, in groups (outside, then each floor
  with the rooms its pictures show, from `rooms.json`), in rows of one height; after the first group the Final look
  with its slider and its floors. The one 3D window moves here while this place is open, and back to Site after.
- **Reports**: the reports issued to the client, each to open or print from its own line. The draft of the next one is
  not there (below).
The printed A4 report is as before (its first page keeps the figures that Today replaced on screen). Printed from a
place, its still of the model is taken from the reports' one fixed view (`REP_CAM` in `app.js`, below).

## The reports: Report 1, 2, 3 ... (16 Dec 2026)
Report 1 covers the whole work from the start of the project to its own progress date (Nabhani, 16 Dec 2026: "we
will change the name to Report 1, and then we can add more reports as in reports 2, 3, 4"; before that, 14 Dec, one
milestone report per finished milestone). Each later report starts where the one before it ended ("Report 2 is going
to start right from what report 1 showed", 16 Dec): its cover, how it was built, its works and its photos tell the
time after the report before it (`prevRep()`, `repFrom()` in `app.js`), while where the whole structure stands, the
overall figures, the curve and the programme stay for the whole project.

**A report is issued only when Nabhani says so, and does not change after that.** Until then it is a draft
(Nabhani, 24 Dec 2026: "The next report is Report 2. The only report that was published is report 1 ... Report 2 will take
over from where Report 1 stopped"; 21 Dec: "keep everything live with the site and the plan. But the report: once we
issue and approve a report, we fix it with no change, and we move to the report after"). So there are two things in a
planner update: the website, which is live and always shows the newest figures, and the draft of the next report, which
runs from where the last issued one stopped to the newest update. `release.py --follow` writes both; nothing it does
starts or issues a report. The client never sees the draft: Reports lists the issued ones only. The private preview lists
it, marked Draft (`"showDraft": true` at the top of its own copy of `data/releases.json`). `release.py --issue` issues it.
A work that the last report already showed as done is not told again: the draft's works, its moments and its yellow start
from that report's own progress.

The house style
is that of the company's own reports: the title and a grey line under it top left, the logo top right, a small
footer with the page number, tables with a warm grey head. "Report N" in Reports opens it as wide pages (1280 x 720
px, 16:9), one under the other on screen and one to a sheet in "Save as PDF or print". It is made in the page from what
the page already has and the release's own facts (below); nothing is stored.

**One fixed view** (Nabhani, 16 Dec 2026: centred on the middle of the land, the same for all the coming reports and
all kinds of views): every 3D picture of the reports, and the still of the A4 print whatever view is on screen, is
taken from `REP_CAM` in `app.js` (`repCam()`): on the line through the middle of the plot, from the street side,
40 degrees above the ground, 48 m from a point 3 m above the plot's middle, with the 36 degree lens. Keep it as it
is, so that the reports compare picture by picture.
- **Cover**: plain: the white logo on the brown of the first cover's band (`#5A524F`, the brand's warm grey), the villa's name and
  the report's number, no picture and no figures (Nabhani, 24 Dec 2026: "plain cover with no information to make the client
  more excited for the rest of the report", then "from black to the original color I think it was brown"). Report 1 keeps its
  own (no `look`, below): its `cover` photo, else its newest site photo, the villa, the span it covers, the % done, the handover.
- **Summary**: the project and its parties (the owner and the project manager only from the private `project` file,
  below), the key dates (start, finish as first planned, handover as now expected, progress date, days passed) and
  the contents. From Report 3 on (`look: 3`) 17 Feb 2027 is named for what it is, the **recovery baseline finish** (Nabhani,
  31 Dec 2026: "not as first planned"), here, on the curve and under the programme; the pages say the same.
- **The work so far**: where the whole structure stands, each milestone with its state, the % done, the parts
  finished and the concrete pours; the 3D at the progress date, the work new since the last update (a later report: since
  the report before it) in yellow.
- **How it was built**: the whole structure at six moments spread over the work done (a sixth, a third ... and the
  progress date), the new work of each in yellow, each part named once, in the step its last work finished.
- **Works so far** (a later report: **Works since Report N**): a row per part finished or under way in the report's
  time (Report 1: from the start, the start-up works on one row), with its
  works (formwork, steel fixing, concrete...), its finish date and its status, up to 14 rows to a page.
- **Overall progress**: the whole structure: the figure (the planner's `progress` when the release gives it, beside
  the planned figure and how far ahead or behind; else the page's own), the time passed, the seven milestones, what
  was finished since the last update (a later report: since the report before it, and of a part that is still in
  progress, which of its stages), and the team's `remarks` (Reports 1 and 2; from Report 3 on they stand under the
  milestones programme, one line each, such as the reason a milestone's finish moved).
- **Progress over time**: the curve as built up to the progress date, then as planned up to handover, with the
  milestones on it. With the planner's figure: the progress reports' figures (actual, and planned where given) up to the
  progress date, dotted before the first report, then the plan's own course from that figure to the finish. **Milestones programme**: the seven milestones as bars over the months, the progress date and the
  finish first planned (the recovery baseline's finish and the forecast finish from Report 3 on), then the `remarks`.
- **Site photos**: first a black page with all of the photos from the start at a glance (date, caption and the page
  each is on), then a photo to a page (24 at most, spread over the work), each with its milestone, date and caption,
  and in Report 1 "Edited for presentation" where the photo list says `edited`; from Report 2 on the pages carry no such label
  (Nabhani, 24 Dec 2026: "remove this edited for presentation"). The caption and the page number are white on one black
  shade over the whole photo, darkest at the bottom and clear by the top third (`.pr-shade`; same day: "it should be
  black shading, and it should start from the bottom to the top, black to white", with a PowerPoint example). The shade is a
  small picture and not a CSS gradient (`shadePng`): Chrome saves a gradient with see-through stops as a kind that PDF.js, the
  viewer of the Claude app and of Firefox, paints pink. The logo stands
  straight on the picture, black where it is light and white where it is dark (`inkPages`; same day: "instead of having a
  background ... adaptive logo"). The photos show no workers (his choice, same
  day, after a try with painted vests); a photo with someone taken out is `edited`.
- **What comes next**: every work the plan has in the three weeks from the day the report was issued (a draft: from today; never before the
  day after the progress date), under the week it is due, with what is still to do on it; work the
  plan finishes before that day is not listed (Nabhani, 16 Dec 2026: "the coming 3 weeks", "logical with the updates").
  From Report 3 on a floor's beams and slab are one line, as they are one pour, here and in the lists of the works, and the
  beams' own formwork removal is not told while the slab beside it still stands: the plan takes it off on the day the slab
  over it is cast (6 and 14 January 2027 in the plan of 31 Dec 2026).
  Then **In three weeks**: the 3D as planned at their end (their work in yellow), the works, concrete pours and
  milestones finishing or starting in them, and a line that the next report picks up from here.
- **Your villa when it is finished** (only with the design's pictures): the first outside picture, marked as a picture
  from the design, and a QR code to the live page. **Thank you**: the company's address (and the QR code when there
  are no design pictures).
The 3D pictures are drawn by day also on a dark page; paper is always white.

The release's own facts for its report (`release.py` options, in its entry in `data/releases.json`): `progress` (the
planner's overall figures in %: `--weekly <file>`, the weekly progress report's data file of the same date, format
`ahb-weekly-report-1`, or `--actual` and `--planned`; `--dashboard` takes them from the planner's plan dashboard),
`remarks` and `remarksAr` (`--remark`, `--remark-ar`: up to five sentences, written for the client) and `cover`
(`--cover`: a photo's file name). `--amend` sets the remarks and the handover's date of the draft without a new plan. At the top of
`data/releases.json`, `"project": "<file>"` names a private file with the parties (`{ "owner": "", "ownerAr": "",
"pm": "", "pmAr": "" }`; `designer` and `contractor` default to ahb): it holds names, so it stays out of this
repository (`client/.gitignore`) and is published only behind the client code.

The QR code and the printed link take the page's address: `"link": "https://..."` at the top of `data/releases.json`
when it is given (https only, kept by `release.py`), else the address the page is open at. Set `link` wherever the
page is shown inside another one (a preview frame), or when the client's address differs from the one it is built at.
The pages are scaled to the window (`--prz`); a phone held upright gets a hint to turn it. Saving as PDF needs a
browser that takes the sheet size from the page (`@page { size }`), which the page tests (`canSizePaper`): the
button is left out where it does not, and a window that cannot print says so. While the report is open, printing means
the report: the A4 letterhead is switched off and the page's title names the report ("Al-Furaih Villa · Report 1"),
which a saved PDF takes as its file name. Esc, Close or the Back button closes it.

## The overall figure (14 Dec 2026)
The client sees the planner's figure, the one in the weekly progress reports (Nabhani, 14 Dec 2026). When a release has
`progress`, the header, Today, Site, Present, the intro, the A4 print and the report all show it, with one
decimal as the weekly reports do, and "since the last update" compares it with the release before (left out when that
one had none). The slider shows a figure at the progress date only. The milestones keep their own share done. Every
`--weekly` file also goes in `"planner"` at the top of `data/releases.json` (date, actual, planned, report number), the
points of the report's curve; give the earlier weekly reports once to fill it. A release made after one with the
planner's figure must have it too (`release.py` stops otherwise). Without it the page counts its own figure.

## Client updates (releases)
The client sees a new update only when one is released, after Nabhani's OK, while the team 5D updates
`programme.json` every week. A release is a snapshot in `data/`:
- `data/releases.json`: the issued reports, one release each (`no`, `file`, `dataDate`, `date`, `next`, `weeks`: the time
  between updates, not the look-ahead; `closed`: issued), then the draft of the next report (`draft`), which holds the
  newest planner update. The page shows the latest release; an update has no number, it is named by its progress date.
  "Reports" lists the issued ones: each opens or prints from its own line, over the live page, which stays on the latest
  (an old link's `#r=N` shows the latest).
  An entry may also carry `headline` and `headlineAr`: Today's sentence for that update, in place of the page's own.
  An entry may carry its report's own facts: `progress`, `remarks`, `remarksAr`, `cover` (above).
  **A report does not change once it is issued** (Nabhani, 21 Dec 2026): its three weeks count from its `date`, and its
  `photos` lists the site photos it was issued with (`--issue` sets both). A photo added later, whatever day it was taken
  on, shows on the page at once and in the draft, which has no list: it shows every photo no issued report has.
  How a report's 3D is drawn is kept with it, so that it stays as it was issued: `pours` (`release.py` sets it, since 24 Dec
  2026): a pour is cast at once, as on the page (above); `startedWhole` (for a day before that): the whole of a started
  work item shows; neither: a started item fills in across the floor (Report 1). `model`: the report's own model file,
  when the page has taken a newer model since. How its pages are laid out is kept too: `look: 2` (`release.py` sets it, since
  24 Dec 2026) is the plain cover, the marks straight on the pictures and the ahb logo on the 3D's workers; `look: 3` (since
  31 Dec 2026, Report 3) the same for a report over a week or so: "How it was built" starts from where the last report ended
  and leaves out a moment that shows nothing new (two or three pictures); one or two lines too many in the look-ahead list
  make its rows closer, not a second page; on "Progress over time" the % done stands under its point when a milestone's
  mark is beside it, and the line of the finish first planned starts under the handover's words; none: Report 1.
  At the top of the file, an optional `link` gives the page's public address for the report's QR code, and
  `project` names the private file of the project's parties.
- `data/release-NNN.json`: the data date, the original finish and, per activity, id, name, dates, % done and its
  weight `w` (its share of the plan in points out of 100; no money in the client's files), plus `prev`: the progress of the update before it (for "Finished since" and "Since the last update"), `since` in a
  later report: the progress of the report before it, and `planner` in an issued report: its own copy of the planner's
  figures, so a change of theirs later on does not reach it. A work already done in the release before keeps the day it
  was done there, whatever later finish the planner's file still has on it (`keep_done`).
- `data/model.json`: the releases' copy of `../model.json`, cut down to what the page reads (no project number, file names, family names or BOQ codes).
  A new model goes on the pages only on Nabhani's word: `release.py --take-model --model model.json`. The reports already
  issued keep theirs, saved as `data/model-NNN.json` (NNN: the newest of them) and named by each (`model`). The draft
  takes the new one; with `--keep-draft` it keeps the model and the drawing it has, when its PDF is already out for approval.

Make one from the repo root with `python3 -I client/tools/release.py --weeks 2` (or `--weeks 4`): it takes the team's
current `programme.json`, refuses a release with no new progress, and copies the model when it changed. `--replace`
redoes the latest release before it is published. The client website's updates are made with `--follow` (the draft of the
next report, rewritten) and its reports with `--issue`. Publishing is a merge to main, after Nabhani's OK each time.
With no `data/releases.json` the page falls back to the team's files below.

## What it reads
- `data/` (above), and while there is no release: `../programme.json` and `../programme-prev.json`, the team 5D
  programme with costs.
- `data/model.json` (or `../model.json`): the structural model, shared with the team 4D/5D (same work item codes, `w`).
  Two parts of the model of 22 Dec 2026 have no activity in the plan yet, so they show as planned, without a date, until the
  handover: the entrance steps (`GF/ENT`) and a 40 cm strip of the ground floor slab at the back (`GF/SLABX`).
  The export files the sump pit with the water tank; the page gives it work items of its own (`SB/SPF`, `SB/SPW`,
  `SB/SPS`), built by the sump pit activities `SB.CW.42` to `.49` once the programme has them (plan revision 3).
  The roof hordi blocks (`RF/BLK`) follow `SP.RF.21` once the programme has it (plan revision 4), else `SP.RF.13`.
- `photos.json`: site photos per milestone (see below).

## The seven parts (the whole programme)
- Site set-up, design and procurement: mobilisation, shop drawings and procurement.
- 1 Basement, foundations and walls: substructure (SB, from the excavation on) and the basement (SP.B1).
- 2 Ground floor frame: SP.GF. 3 First floor frame: SP.1ST. 4 Second floor frame: SP.2ND. 5 Roof: SP.RF.
- Handover: the closing activities.

Activities are counted into a part by the start of their id, so an activity added to the programme lands in its
part by itself. "Since last update" compares with `programme-prev.json`; an activity that file does not have yet is
placed by its own dates, so work finished long ago and only now given an activity is not listed as newly finished.

No money on the page (Nabhani, 13 Dec 2026): percentages only. Each activity counts by its weight, its share of the
plan's budgeted cost (in a release the share itself, `w`, out of 100). A part's % is the weighted % complete of its
activities at the data date; after the data date the rest is spread over the forecast dates. "Since the last update"
is the difference between the two updates' whole percentages, as the client saw them.

## The handover's date
A release's `handover: "baseline"` (`release.py --handover baseline`; the releases after it keep it) gives the handover the
day the recovery baseline finishes on, with the day the plan now ends on beside it as the **forecast finish** (Nabhani,
31 Dec 2026: "Keep all handovers at 17", "and add a forecasting line saying 8"), on the pages and in the report. Without it
(Reports 1 and 2) the handover is the plan's own last day. Once the handover's works are done it is the day they ended.

## Dates in a milestone
Opened, a milestone shows the dates a client follows: its start, its last concrete pour and its finish (for a floor,
the day its last formwork comes out). The handover also shows the recovery baseline's finish (`meta.blFinishISO`). A pour day
is the day the pour's last casting activity finishes: a floor's deck has one, however many casting activities it has.

When `programme.json` carries a revision (`meta.revisionDate`, `meta.revisionNote`, `meta.revisionNoteAr`), the page
shows that one line to the client: under the key figures while the revision is newer than the last update (also when
it is dated after the data date), and under the handover dates. Keep the note client-safe: one plain sentence, no names.

## The building site (illustrative)
`site.js` draws the site round the model: hoarding, cabins, materials, a tower crane, an excavator, trucks and
workers, and the excavation with its soil layers. Their timing follows the programme (set-up, excavation, blinding,
pours, demobilisation); the machines and people themselves are illustrative. The workers wear the ahb logo on their vests and
helmets (`logo`) and keep to the concrete: `standAt` in `app.js` knows the openings, the edges, the walls and the columns. In a
report's 3D pictures they stand in the same places each time it is opened, the logo towards the view (`pose`). `setLook(1)`
draws them as before 24 Dec 2026, for Report 1. The programme has no activity for the
backfill round the basement, so it is shown over the 10 days before the manhole works start.

The site is the real plot from the survey (13 Dec 2026), `SURVEY` in `app.js`, in the model's own metres (local
only: no coordinates, owner, plot or plan numbers on the page or in this repository): the 22.0 x 25.5 m plot with the
basement dug to its boundaries, the 15 m street with 2 m pavements, the side street that ends opposite (a T-junction),
and the three neighbours behind their boundary walls (3 floors beside, 2 behind, from the site photos and renders,
until the floors are confirmed).
The street side faces N25.5°W; the compass (bottom corner of the 3D) turns with the view. On the real plot there is
no room for the cabins and no tower crane is shown (concrete by pump) until the site set-up is confirmed.

Slab formwork: props with timber bearers stand under each suspended slab (the floors, the slab between L00 and L01,
the ramp slab) from the slab's formwork activity to its formwork removal activity, on a 1.5 m grid down to the floor
below (`buildProps` in `app.js`). While a floor's concrete is all cast and only its formwork removal is left, the
label on the model reads "Formwork in place" with the date it comes out.

The real surroundings (v3.1): every plot round the villa, with its boundary wall and its house (an outline pushed up
3.6 m a floor, a parapet and a stair room on the roof), and the streets between the plots, come from a private file
(`context.json`: the open map outlines in the model's metres, the three neighbours' houses traced from the satellite
picture). They show where the villa is, so the page fetches them only when `data/releases.json` names them
(`"siteContext": "<file>"`), and they are published only behind the client code, like the design. Without them the
site keeps its plain neighbours. The script that makes the file is kept with the project files.

## Final look
The villa as designed, from the architectural Revit model, on the same site without the works: stone cladding with
its pentagon joints, the gate's white screen in the same pattern, glass, frames, roof, paving and the planters
with the design's own trees, shrubs and ground cover (`plants` in arc.json, made by `tools/plants_build.py`; without them
the page puts palms and a tree in the planters). An opened floor cuts them with the walls. It is the 3D of Your villa
(until v4 a circle on the model opened it); a slider goes from today's structure to the finished villa (the frame grows
to its full height, then the finishes follow from the ground up) and plays it once when it first comes into view. At night
(dark theme) the windows glow warm.
`final.js` draws it.

The architectural design is the client's: its model file is not public. `tools/arc_build.py` makes it (arc.json)
from the export of the ARC model (an export script kept with the project files, run in Revit read only on the ARC link in the open
STR model). The page fetches it only when `data/releases.json` names it (`"finalLook": "<file>"`, kept by
`release.py`); until the client code encrypts it, it stays out of this repository (`client/.gitignore`) and the page
shows no Final look.

## The design's pictures (renders)
The approved renders (outside and inside) come from a private list, `renders.json` (`{ "renders": [{ "f": "living-1",
"kind": "in", "en": "Living room", "ar": "غرفة المعيشة", "w": 2000, "h": 1125 }], "intro": ["outside-day", ...] }`,
pictures at `data/renders/<f>.jpg`, about 2000 px, and `<f>-s.jpg`, about 720 px; `w` and `h` give each picture its
shape before it loads), named by `data/releases.json` as `"renders": "<file>"`; private like the design. They give:
- an intro on entry: the first visit after each update (and `#intro=1`), about 8 s: the villa outside with the name and
  the progress date, a few rooms, the progress figure over the villa at dusk; Skip or Esc ends it, and Today follows.
  Reduced motion keeps the pictures still.
- Your villa: the opening picture, then the pictures in their groups; each opens full screen, marked "From the
  design, not a photo". A floor's pictures also show on the 3D when that floor is opened.

## Inside, floor by floor
In the Final look, "Inside" lists the floors (on a phone, one row at the bottom). A floor cuts the villa 1.3 m above
it, as in a plan: the cut walls and the structure show dark, the floors in their finishes (stone, parquet, epoxy),
the earth round the basement dark too. Its rooms are named on the model (a label where it fits; pointing at a room
names it), and a room with a camera opens the design's pictures of it; a room with none says so. "Whole villa"
(or Esc) goes back. The rooms come from a private file, `rooms.json` (per floor its name and cut height; per room
its plain name in English and Arabic, kind, area, floor height, outline and label point in model metres, and the
pictures of it by their `renders.json` names), named by `data/releases.json` as `"rooms": "<file>"`; private like
the design. Its builder is kept with the project files (it reads the rooms exported read only from the ARC link).

## A room in 360°
A room the client has approved can have a 360° picture rendered from the design (a spherical camera at eye height,
2:1). It opens full screen: drag (or the arrow keys) to look around, two fingers, the wheel or + and − to zoom, and on
a phone "Move your phone" turns the view with it (iPhone asks once). It turns slowly until the first touch (not with
reduced motion). The floor's plan in the corner shows the spot and the part of the room in view, the street at the
bottom as in the 3D; "Pictures (n)" opens the room's stills over it; × , Esc or Back closes it. The room's label on
its floor is marked 360° and opens it, the floor's strip starts with it, and Your villa shows it first in its floor's
group, slowly panning. The pictures are listed in `renders.json` as `"panos": [{ "f": "living-360", "room": "0.08",
"en": "Living room", "ar": "غرفة المعيشة", "at": [x, y], "yaw": 90, "start": 0, "w": 8192, "h": 4096 }]`: `room` is
the room's number in `rooms.json`, `at` the camera's spot in model metres, `yaw` the plan direction of the picture's
middle (degrees anticlockwise from the model's x axis), `start` where the view opens (degrees right of the middle).
The files: `data/renders/<f>-s.jpg` (2048 px wide, shown first and on the card), `<f>-m.jpg` (4096, phones) and
`<f>.jpg` (8192, computers; with `w` up to 4096 there is only this one). Private like the other pictures. The visit
record notes a 360° view opened (`#pano` carries `data-f` while it is open).

## Site photos
Put the pictures in `photos/` and list them in `photos.json`:

    { "photos": [
      { "milestone": "1", "file": "photos/basement-walls.jpg", "thumb": "photos/basement-walls-small.jpg",
        "date": "2026-11-02", "caption": "Basement walls cast", "captionAr": "صب جدران القبو", "edited": true }
    ] }

`milestone` is `S` (site set-up), `1` to `5`, or `H` (handover). `thumb` is optional (about 640 px wide keeps the page
quick). `edited` marks a photo that was retouched for presentation (people or loose items taken out): the large view
says so. The newest photo opens Today; in Site the photos near the slider's date sit under the 3D, all of them month
by month behind one button; they also show under their milestone and in Present mode. An older update shows the
photos it had. Leave out faces, car plates and any stamp the camera app adds (address, map).

## Sharing the link
WhatsApp, Teams and email show `og.jpg` (1200 x 630) with the title when the link is shared. It shows the finished
structure in the five milestone colours, with no figures, so it does not go out of date. On a phone, Share opens the
phone's own share sheet; "Add to Home Screen" gives an app icon that opens the page full screen (`manifest.webmanifest`).

## Brand
ahb Brand Guidelines V01 (Feb 2026): black and white first, the greys #4B4B4C #95969A #AFB0B4 #C9CACD #E3E4E6, the accent
PANTONE 2716U #AAC5E7 and, for Build, the yellow #FBED9B. The milestones use the extended palette (brown, olive, blue-grey,
light blue, warm grey), each with its number. On the lit 3D model the light yellow and blue fade to white, so the model and
its key use a deeper shade of the same hues (`--k-prog` for what is new, `--k-next` for a highlighted piece of work). The brand font, ABC Favorit, may not be stored on a
public server without a web licence from Dinamo, so Inter and IBM Plex Sans Arabic stand in for it; never commit the font.

## Files
- `index.html`, `app.js`: the page (three.js from jsDelivr, as the team 4D).
- `site.js`: the building site and its animation, on the real plot.
- `final.js`: the Final look (the architectural model in its finishes). `tools/arc_build.py`: makes its model file;
  `tools/plants_build.py` adds the planting to it.
- `qr.js`: draws the report's QR code (byte mode, level M, up to 106 characters of address), no library.
- `photos.json`: the photo list. `ahb-logo.png`: the official ahb logomark (white) from the brand guidelines; print turns it black.
  The client always sees ahb.
- `print-letterhead.css`: the printed report on the ahb A4 letterhead (logomark top left, company wordmark top right,
  address, UNN and www.ahb.sa at the foot, page numbers). It needs @page margin boxes, so the page loads it only in
  Chromium browsers from version 131 (Chrome, Edge); others print the logo in the header row instead. The page loads
  the two logos ahead (`LH_PICS`): a print does not wait for a picture it first meets in the page margins.
- `og.jpg`: the link preview picture. `icon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`: page and
  home-screen icons (the logo on black). `manifest.webmanifest`: the home-screen app settings.
