# Al Furaih Villa: client milestone page

Public page for the client: https://alnabhaniabuzied.github.io/furah-4d/client/

It shows the structural model coloured by milestone (built, in progress, coming next, later), each milestone's
total and target date, a timeline with play, and the amount delivered so far. Milestone totals only: no BOQ lines,
no activity costs, no Gantt chart and none of the team's internal checks. English and Arabic, desktop and phone.

## Files
- `index.html`, `app.js`: the page (three.js from jsDelivr, as the team 4D).
- `milestones.json`: milestone totals, dates, value curve by day and the casting date of each model work item.
  Made from the P6 programme; holds no activity names or costs.
- `ahc-logo.png`: the logo from the client deck.
- `../model.json`: the structural model, shared with the team 4D (same work item codes, `w`).

## Milestones (structural works only)
1. Basement, foundations and walls: all substructure (SB) and half basement (SP.B1) activities
2. Ground floor frame: SP.GF
3. First floor frame: SP.1ST
4. Second floor frame: SP.2ND
5. Roof slab and parapet: SP.RF

A milestone's total is the sum of its activities' budgeted cost in P6. "Delivered so far" is each activity's cost
times its % complete at the data date. After the data date the remaining cost is spread over the planned dates.

## Weekly update
Run with the newest XER (in its own folder), then push:

    python3 -I tools/build_milestones.py "<programme>.xer" milestones.json

The data date, totals, dates and colours all follow from that one file.
