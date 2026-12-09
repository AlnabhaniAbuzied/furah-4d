# Al Furaih Villa: client progress page

Public page for the client: https://alnabhaniabuzied.github.io/furah-4d/client/

A short, presentable page for the client meeting: how much of the works is delivered (value and %), where the job
stands against the programme, each milestone with its total, dates and site photos, what comes in the next three
weeks, and the 3D model on its building site. Totals only: no BOQ lines, no activity costs, no Gantt chart and none
of the team's internal checks. English and Arabic, dark and light, desktop and phone, a Present mode, and a
two-page printed report (Print, or Ctrl+P, then Save as PDF) with a still of the model as it is on screen.

## What it reads
- `../programme.json` (and `../programme-prev.json` for "since last update"): the team 5D programme with costs.
  The page follows it by itself; there is no file of its own to rebuild each week.
- `../model.json`: the structural model, shared with the team 4D/5D (same work item codes, `w`).
  The export files the sump pit with the water tank; the page gives it work items of its own (`SB/SPF`, `SB/SPW`,
  `SB/SPS`), built by the sump pit activities `SB.CW.42` to `.49` once the programme has them (plan revision 3).
  The roof hordi blocks (`RF/BLK`) follow `SP.RF.21` once the programme has it (plan revision 4), else `SP.RF.13`.
- `photos.json`: site photos per milestone (see below).

## The seven parts (the whole programme, SAR 1,974,341)
- Site set-up, design and procurement: mobilisation, shop drawings and procurement.
- 1 Basement, foundations and walls: substructure (SB, from the excavation on) and the basement (SP.B1).
- 2 Ground floor frame: SP.GF. 3 First floor frame: SP.1ST. 4 Second floor frame: SP.2ND. 5 Roof: SP.RF.
- Handover: the closing activities.

Activities are counted into a part by the start of their id, so an activity added to the programme lands in its
part by itself. "Since last update" compares with `programme-prev.json`; an activity that file does not have yet is
placed by its own dates, so work finished long ago and only now given an activity is not listed as newly finished.

A part's total is the sum of its activities' budgeted cost. "Delivered" is each activity's cost times its % complete
at the data date; after the data date the rest is spread over the forecast dates. The plan line is the issued
programme of 26 Nov 2026.

## Dates in a milestone
Opened, a milestone shows the dates a client follows: its start, its last concrete pour and its finish (for a floor,
the day its last formwork comes out). A date that is still ahead is set against the programme as issued ("13 days
earlier", "1 day later"); the handover is set against the original programme date (`meta.blFinishISO`). A pour day is
the day a casting activity finishes.

When `programme.json` carries a revision (`meta.revisionDate`, `meta.revisionNote`, `meta.revisionNoteAr`), the page
shows that one line to the client: under the key figures while the revision is newer than the last update (also when
it is dated after the data date), and under the handover dates. Keep the note client-safe: one plain sentence, no names.

## The building site (illustrative)
`site.js` draws the site round the model: hoarding, cabins, materials, a tower crane, an excavator, trucks and
workers, and the excavation with its soil layers. Their timing follows the programme (set-up, excavation, blinding,
pours, demobilisation); the machines and people themselves are illustrative. The programme has no activity for the
backfill round the basement, so it is shown over the 10 days before the manhole works start.

Slab formwork: props with timber bearers stand under each suspended slab (the floors, the slab between L00 and L01,
the ramp slab) from the slab's formwork activity to its formwork removal activity, on a 1.5 m grid down to the floor
below (`buildProps` in `app.js`). While a floor's concrete is all cast and only its formwork removal is left, the
label on the model reads "Formwork in place" with the date it comes out.

## Site photos
Put the pictures in `photos/` and list them in `photos.json`:

    { "photos": [
      { "milestone": "1", "file": "photos/basement-walls.jpg", "thumb": "photos/basement-walls-small.jpg",
        "date": "2026-11-02", "caption": "Basement walls cast", "captionAr": "صب جدران القبو" }
    ] }

`milestone` is `S` (site set-up), `1` to `5`, or `H` (handover). `thumb` is optional (about 480 px wide keeps the page
quick). Photos show under their milestone and in Present mode. Leave out faces and car plates.

## Sharing the link
WhatsApp, Teams and email show `og.jpg` (1200 x 630) with the title when the link is shared. It shows the finished
structure in the five milestone colours, with no figures, so it does not go out of date. On a phone, Share opens the
phone's own share sheet; "Add to Home Screen" gives an app icon that opens the page full screen (`manifest.webmanifest`).

## Files
- `index.html`, `app.js`: the page (three.js from jsDelivr, as the team 4D).
- `site.js`: the building site and its animation.
- `photos.json`: the photo list. `ahc-logo.png`: the logo from the client deck.
- `og.jpg`: the link preview picture. `icon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`: page and
  home-screen icons (the logo on black). `manifest.webmanifest`: the home-screen app settings.
