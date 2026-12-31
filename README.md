# Al-Furaih Villa 5D

A 5D view of the villa's structure that opens in any browser, on a computer or a phone, with nothing to install. Each element of the Revit structural model is coloured from the plan dashboard (the planner's weekly update, read live): what is built, what is in progress, what is planned for the coming weeks, and what it costs.

**Live link:** https://alnabhaniabuzied.github.io/furah-4d/ (published from this repository by GitHub Pages).

## v23, 31 Dec 2026: the plan of 31 Dec and the latest design models

- **The new plan shows by itself.** The 5D reads the plan dashboard each time it opens and every 15 minutes, so the update of 31 Dec (88.28% done against 87.18% planned, forecast finish 8 Feb 2027) needed no release. This version renews what is saved beside the 5D, and what the new dates had made stale.
- **The saved copies are those of 31 and 24 Dec** (`dashboard.json` and `dashboard-prev.json`; they were 10 and 3 Dec). A phone or a network that cannot reach the dashboard shows them, and **Last week** compares with them.
- **The latest design models**: the structure saved on 31 Dec, drainage 31 Dec, power and low current 30 Dec, HVAC and water supply 28 Dec (the 5D had those of 21 and 22 Dec). Little has moved. The structure keeps its 902 elements and its concrete; at L02 the rib beam RB02 and the hordi slab beside it are cut around a sleeve. Two floor trap sleeves at L02 have moved, 2ND-23 by 43 mm and 2ND-25 by 20 mm; all 152 sleeves keep their tags. The services have 7,632 elements (were 7,619): HVAC and water supply rerouted under the roof slab, two drainage fittings added on the ground floor, a low current conduit removed.
- **Only work is listed.** Entries of the plan outside its work breakdown that carry no cost are left out of the search and of the list of what sets the finish date. Progress, cost and totals are the same.
- **Slab formwork.** The reminder "A second set is needed by ..." turns into "Two sets are in use" once the formwork of the next floor has started, and names the floor that waits for the first set: on this plan the roof, from 12 Jan, a day after the L01 formwork is out.
- **On a phone** the box over the model covered L02 and the roof, where the work of the next 3 weeks now is. In Site now, Next week, Next 3 weeks and Last week it keeps only its title, date and colour key, and in every view the model and its numbers stay clear of it.
- **The 4D timeline** opens on the first day of work, 7 Jun 2026.

## v22, 24 Dec 2026: work is cast at once

- **A work item changes colour as a whole.** The 4D timeline, Cost (5D) and the views around them coloured a part-done work item element by element from the north side, so a floor's columns were cast a few at a time. Now all the columns from L01 to L02 take each stage together: formwork from 23 Dec, steel from 23 Dec to 28 Dec, cast on 28 and 29 Dec. It is the same on every floor.
- **A floor's slab and beams are one pour.** On the 4D timeline each part (beams, solid slabs, hordi slab, Siporex blocks) shows its own formwork, blocks and steel on the plan's dates, then waits, and the whole floor is cast on the last of its casting dates: L02 on 11 and 12 Jan 2027, the roof on 19 and 20 Jan. The plan itself casts them on different days (L02: beams 3 Jan, solid slabs 6 Jan, hordi slab 11 Jan): this is listed under **Problems → For the planner**. Next week, Next 3 weeks, Key dates and the sleeves keep the plan's own dates, and no plan date changes.
- **The parapet at L02 is a step of its own.** The short columns on the L02 slab, the beams on top of them and the low walls (58 elements, 9.7 m³) were with the columns from L02 to the roof and with the L02 beams. They have no activity in the plan, so they now go with its parapet (SP.RF.17 to 20), cast on 25 and 26 Jan, after the roof slab.
- **An activity is under way from its first day and done from the day after its last**, and nothing shows formwork removal before it is cast. Work the plan reports as cast shows as cast.
- **What moves in the figures:** progress, cost and totals are the same. With the L02 parapet later, the next 3 weeks need 17.7 t of steel (was 18.9) and 102 m³ of concrete (was 108). Rebar tracking and the Site warehouse still count the steel by its steel fixing %.
- **On a phone** the 4D timeline takes the height of the screen, so the model is no longer hidden behind the boxes.

## v21, 24 Dec 2026: Site now shows the whole of a started floor

- With the plan of 24 Dec, the columns from L01 to L02 are at 60% formwork and 60% steel fixing, none cast. **Site now** coloured the first 60% of them from the north side and left the south side as **Not started**, so 16 of the 32 columns and walls looked missing. The plan gives one % for the whole work item and does not say which of its elements are done.
- **Site now** now shows every element of a work item as **Not built (not cast yet)** once its work has started, until it is cast. Tap an element for its work item's % by stage. A part-cast work item still turns green across the floor in step with its casting %.
- The 4D timeline, Cost (5D) and Rebar tracking still fill in across the floor. No figure changes, and no data file changes.

## v20, 23 Dec 2026: the design models of 21 and 22 Dec

- **Structure** from `25008-AHB-ZZZ-XXX-CD-STR-00.rvt` saved on 22 Dec 2026 (the 5D had the export of 25 Nov): 902 elements, 8 new, 2 removed and about 100 resized or moved. Element ids are kept, so the links to the plan, the rebar and the WIRs stay. Concrete 809.6 m³ (was 805.1); some elements already cast are smaller in the new model, so the concrete cast is 561.6 m³ (was 562.6) on the same plan.
- **Two new pieces with no activity in the plan yet**, shown as "not in the programme" and listed under **Problems → For the planner**: the entrance steps from street level to the ground floor (0.42 m³; their BOQ group would have put them with the stair from L00 to L01) and a 40 cm ground floor slab extension along the north side (2.4 m³). Once the planner gives them activities, or says which finished work they were built with, they are linked like the rest.
- **Sleeves**: 152 round sleeves (was 126): 118 kept, 34 new, 8 removed; 8 rectangular openings not included yet (was 9). Tags now stay from one export to the next (GF-07 stays GF-07); a new sleeve gets the next free number on its floor, and the tags of removed sleeves are not used again. A sleeve that is new in a model saved after its pour was cast shows as **Check** (red) until a line in `sleeves.csv` marks it: 10 on 23 Dec, in the slab on grade, the water tank walls and slab, and the ground floor beams.
- **MEP**: the five models saved on 21 Dec 2026, rerouted on every floor: drainage 2,143 elements (was 2,088), water supply 1,914 (1,863), HVAC 2,409 (2,332), power and lighting 1,063 (1,075), low current 90 (90). They were not yet linked in the structural model, so each uploaded file was opened in Revit as a detached copy, read and closed without saving.
- **Rebar**: the shop drawing model is the same; `rebar.json` is rebuilt on the new structure (19 of 9,235 bar sets, 109 kg, now sit on the element that replaced theirs).

## v19, 17 Dec 2026: rebar tracking, and the site warehouse with the WIRs

- **Rebar tracking** (under **More views**, in place of v18's virtual warehouse; old `#view=virtual` links still open it): the steel and the concrete of the building, from the Revit models (the 3D rebar shop drawing model and the structural model), against the plan dashboard and the WIRs. Four states: **used, approved by a WIR** (green), **used, no approved WIR** on file (amber: fixed or cast by the plan, but no WIR in the register approves that steel), **next 3 weeks** (blue) and **later** (grey). On the key over the model, as in Coordination, the two layers (**Rebar** and **Concrete**) and the four states switch on and off, each with its tonnes and cubic metres. The side panel gives the steel by diameter and the concrete by floor, the steel used with no approved WIR (with the WIR that left it out, where there is one), the WIRs for the steel with the pours the plan has before their WIR, and what the next 3 weeks fix and cast. An element's card gives its steel, its WIR (a red cross where that WIR did not approve this element) and its concrete.
- **Site warehouse**, improved: from the delivery notes and the WIRs, **on site now** = delivered less used less damaged, **used** = the steel approved by WIRs and the steel the plan has fixed with no approved WIR (shown apart), **still to come** on the orders, and **to order** = what the rest of the building takes beyond what is on site and still to come (net weights, no cutting waste). Four layers switch on and off over the model, as in Coordination: **On site now** (the stacks in the yard), **Used** (the building: green where a WIR approved the steel, amber where none did), **Still to come** (dashed outlines) and **To order** (purple dashed stacks). Drainage, earthing and electrical groups list their WIRs; those WIRs carry no quantities, so what is left of them needs a stock count.
- `warehouse.json` now carries the register's new **WIRs** sheet: 23 WIRs to 6 Dec 2026, each with its result (A, B, C, D or for record) and the plan activities it approves or leaves out.

## v18, 17 Dec 2026: two warehouses, the site warehouse and the virtual warehouse

- **Virtual warehouse** (new, under **More views**): the steel the building takes, from the 3D rebar shop drawing model `25008-AHB-ZZZ-XXX-SD-STR-00` (IFC STR-02, 11 Nov 2026: 39,770 bars, 122.4 t net), against the plan dashboard. Every bar is drawn in 3D in the colour of its element: **fixed** by the plan (green), to fix in the **next 3 weeks** (blue), or **later** (grey). The side panel gives the steel by diameter (building, fixed, next 3 weeks, later) against the orders (delivered and still to come), the diameters the orders do not cover, and the work items that need steel in the next 3 weeks. Tap a diameter to see only its bars; tap an element for its steel, its steel fixing activity and its bars by partition and shape. It reads `rebar.json` (the sets, linked to the elements of `model.json`) and `rebar-bars.json` (the bars' centre lines, loaded when the view first opens). Without `rebar.json` the view stays hidden and the site warehouse works as in v17.
- An element's steel counts as fixed as the plan's steel fixing activity for its work item sweeps across it, the same way the concrete fills in; where a work item has no steel fixing activity, its pour is used. Weights are the bar bending schedules' net weights: cutting waste comes on top.
- **Site warehouse** (v17's **Warehouse**, renamed): the store on site. For steel, what the plan has fixed (from the rebar model) has left the yard until a stock count says otherwise, so the yard shows the steel that should be there: blue bundles are the yard's steel that the next 3 weeks need, a red outline is what the next 3 weeks need that is not in the yard yet. A table gives each diameter in the yard, the next 3 weeks, what is still to come and what is left after 3 weeks. Drainage pipes and fittings and the earthing materials (delivered with no purchase order in the register) are on a pipe rack, in bins on shelves and on pallets beside the steel yard. The side panel lists the 23 delivery notes, with the handwritten ones to confirm.


- **Warehouse**, under **More views**, shows everything ordered for the site as stacks in a 3D site store beside the building: the steel in rows by diameter (bundles of 2 t), the waterstop rolls on pallets, the electrical materials on shelves in a 20 ft container, and the signboard. It reads `warehouse.json`, made from the Excel register (see **Virtual warehouse** below). Without that file the view stays hidden.
- **What the stacks show.** Solid: delivered (not counted on site yet). Dashed outline: still to come on the order. Faint: ordered, with no delivery note yet. Red: damaged. Used material leaves the store. On 16 Dec 2026 the store holds the 6 purchase orders (18 items, 22 lines) and procurement's remaining quantity of steel; the delivery notes come later from the site team.
- **Tap a stack** (or an item in the side panel) for its orders, deliveries, use, damage and counts, and **Show where it goes on the model**: the work it goes into, green where it is built and blue where it is still to build.
- **Record a delivery, use, damage or count** in the side panel. Each line goes into the store on that device at once; **Copy lines for Excel** puts them on the clipboard to paste at the first empty row of the register's Movements sheet, or **Copy as a message** to send them.
- The public page shows quantities and dates only: no PO rates, amounts or suppliers.

## v16, 14 Dec 2026: back on the plan dashboard

- **The 5D reads the plan dashboard again** for progress, dates and cost (Nabhani, 14 Dec 2026: "we have to stick to this plan"): https://engahmedkhodier-hash.github.io/ahb-dashboard/furah.html, every time the page opens and every 15 minutes, as v11 did. On 14 Dec that is the update of 10 Dec 2026: 178 activities, SAR 1,974,341, 76.97% done against 77.46% planned, forecast finish 17 Feb 2027 (on the contract date).
- **The planner's column naming.** In the plan a floor's columns are the columns under its slab: the ground floor columns run from the raft (B00) up to the ground floor slab (L00), the first floor columns from L00 to L01, the second floor columns from L01 to L02 and the roof columns from L02 to the roof. The basement columns (SP.B1.01 to 04) are the ramp columns. The model's groups follow the BOQ (a floor's columns stand on its slab), so the page regroups the elements by the level they stand on; `model.json` itself is unchanged.
- **Where the rest goes.** The main stair from B00 to L00 goes with SP.GF.18 and each stair above with the floor it reaches (L00 to L01 with SP.1ST.18, L01 to L02 with SP.2ND.18); the side stair stays with SP.B1.17. The beams and slab between L00 and L01 have no activity of their own: they go with the L01 beams (SP.1ST.05 to 08). The lift walls above the roof go with the parapet (SP.RF.17 to 20). The sump pit goes back with the water tank (SB.CW.26 to 37) and the roof Siporex blocks with the roof hordi formwork (SP.RF.13), as there are no activities for them in the plan. The basement walls and lift core from B00 to L00 stay with SP.B1.09 to 12.
- **The ramp columns** are the 10 basement columns along both sides of the ramp until Nabhani confirms them (a numbered plan was sent to him on 14 Dec).
- **Cost** is each activity's cost in the dashboard, spread over the elements of its work items by volume. The planned cost line follows the dashboard's S-curve, and the earned line its actual S-curve, which are both weighted by cost; the dashboard has no issued dates per activity.
- **Key dates** name every pour still to come on a level (the plan casts the beams, the solid slabs and the hordi slab of a level on different days).
- **If the dashboard cannot be read**, the page shows the last good copy on that device or `dashboard.json`, the copy saved with the 5D, and says so. **Last week** compares with the dashboard of the week before: this device's copy, `dashboard.json` or `dashboard-prev.json` when one of them is a week older, else the dashboard's history on GitHub.
- `programme.json` and `programme-prev.json` (our floor-order programme, v12 to v15) stay here unchanged: the client page reads them. v15 is kept at https://alnabhaniabuzied.github.io/furah-4d/v15/.

## v15, 9 Dec 2026: revision 4 of the plan

- Runs on revision 4 of the floor-order plan (approved by Nabhani on 9 Dec): forecast finish 23 Feb 2027, 4 working days after the 17 Feb contract finish (revision 2: 24 Feb).
- The sump pit has its own activities now: its raft and walls follow SB.CW.42 to 45 and its cover slab SB.CW.46 to 49 (all finished Sep to Oct 2026). Their cost (SAR 9,187) moved out of the water tank activities SB.CW.26 to 37 by model volume; the total is unchanged.
- The roof hordi Siporex blocks follow their own activity, SP.RF.21 (24 Jan 2027), not the roof hordi formwork.
- Last week's file (3 Dec) holds the sump pit activities at 100% with the same costs, so What changed this week compares like with like.
- Handover: the test records now run alongside demobilization (GE.HND.06 20 Feb); the ramp formwork removals move to 12 and 13 Dec.

## v14, 8 Dec 2026: revision 2 of the plan, and what sets the finish date

- **The 5D now runs on revision 2 of the floor-order plan** (data date 8 Dec 2026). Nabhani, 8 Dec 2026: the slab formwork stays in 14 working days after each pour, on every slab. The forecast finish is **24 Feb 2027**, 7 days (5 working days) after the contract finish of 17 Feb; v13 showed 14 Feb. Pours are 2 to 3 days earlier than in v13: beams and slab between L00 and L01 on 19 Dec, L01 on 29 Dec, L02 on 14 Jan, the roof on 27 Jan. Slab formwork removals are later: 5 Jan between L00 and L01, 16 to 19 Jan at L01, 1 to 3 Feb at L02 and 14 to 15 Feb at the roof. Handover runs 16 to 24 Feb. Progress, cost (SAR 1,974,341) and the plan % are unchanged.
- **Problems → Finish forecast late** now says why, and **Show** marks the work that sets the date. On 8 Dec the date is the plan's own finish (the card says so, and names revision 2; once work slips it will say by how many days the forecast is later than the plan's finish). What sets it is 43 activities in a row with no spare days, from the ground floor up to the roof slab (cast 27 Jan), its formwork (out 14 to 15 Feb) and the handover. On the model these are red, other work still to come is blue. The card lists the chain floor by floor. Before, Show opened Top delays, which lists work behind the plan (the manhole, the ramp) and not what sets the finish.
- **Coming up → Slab formwork stays in after the pour.** Lists the slabs whose formwork is in place now or goes in with a pour of the next 3 weeks, each with the day it can come out (L00 from 12 and 17 Dec; between L00 and L01 cast 19 Dec, out from 5 Jan; L01 cast 29 Dec, out from 16 Jan). It also says when two floors are in slab formwork at once: a second set of slab formwork and props is needed by 6 Jan, when the L02 formwork starts and the L01 formwork stays in to 19 Jan. **Show** puts them on the model.
- **Progress → Key dates.** The slab pours still to come with their concrete volume, the last slab formwork out and the programme finish, each against last week's programme. Tap a date to see the model on that day in the 4D timeline.
- **A stair's pour day is its last day.** "Reinforced concrete for stairs" is one activity for formwork, steel and pour (12 to 14 Dec for the stair L00 to L01): the lists and the concrete to pour now give 14 Dec, not 12 Dec.
- **What changed this week** and **Copy weekly summary** say when the plan was revised and how.
- `programme.json` is built from the revision 2 XER itself, which already holds SP.GF.19 to 22 and the 8 Dec progress; the plan to measure against (Plan %, planned cost) still comes from the programme as issued on 26 Nov. Its `meta` now carries the revision (number, date, note, and the revised plan's own finish). `programme-prev.json` is unchanged (3 Dec).

## v13.2, 8 Dec 2026: clearer colours and figures (site audit)

- **Next week:** work due before the week that is not past its date yet is now amber, "Due before 16 Dec" (on 8 Dec, for example, the manhole steel fixing, due 14 Dec). Red is kept for work past its date and not reported done ("Overdue"). The list and **Copy list** split the two the same way.
- **Plan vs actual:** days late are now exact: each work item's forecast finish against its finish in the programme as issued (the manhole steel fixing was due 2 Dec and is forecast for 14 Dec: 12 days late). Before, the figure was estimated from the plan % ("about" or "at least"), and the text wrongly said it compared with the contract finish.
- **Numbers on the model** no longer sit on top of each other: a number that would cover another moves to the nearest free place, with a short line back to the point it marks.
- **Summary tiles:** the forecast finish says how many days it is ahead of the contract finish (3 days on 8 Dec). The figures wrap between their parts, never in the middle of a date or after a dot. The Arabic forecast finish says "contract" (العقد) where it said "plan".
- **Phones:** bigger tap areas for the colour key, the folded sections, the floor rows and the links, and the colour key fades at its edge when there is more to scroll. The faint grey text has more contrast in both light and dark mode.

## v13.1, 8 Dec 2026: the coming sleeves on their own

- **Coming up → Show** now opens the MEP sleeves view with only the sleeves to fix before the pours of the next 3 weeks (7 on 8 Dec: 2 in the manhole, pour 15 Dec, and 5 in the beams and slab between L00 and L01, pour 21 Dec). The pours they go in are drawn solid, the rest of the structure see-through, and the other sleeves are hidden. Nabhani, 8 Dec 2026: the reminder named the coming sleeves but Show opened all 126.
- In the sleeves view, **Only the coming pours** and **Show all sleeves** switch between the two; **Copy list** copies what is shown. A link with `view=sleeves&soon=1` opens the coming sleeves.

## v13, 8 Dec 2026: site progress, full programme cost, a clearer cost view

- **Ground floor columns cast on 8 Dec; four activities added.** Nabhani, 8 Dec 2026: the ground floor columns L00 to L01 are cast today; the beams and slab between L00 and L01 (the 28 beams at +2.1 to +2.8 and the 180 mm slab at +2.45) are not done and will be done before the L01 slab and beams. `programme.json` now has them as SP.GF.19 to SP.GF.22 (formwork 3 days, steel 3 days, casting 1 day, formwork removal 2 days), after the column formwork removal (GF.04) and before the L01 beam formwork (1ST.05). Their cost, SAR 15,881, is moved by volume out of the ground floor beam and slab activities (the same BOQ items, 3.4.4 and 3.4.2), so the total stays SAR 1,974,341. The stair L00 to L01 (GF.18) is taken as not done either. Data date 8 Dec 2026, forecast finish 14 Feb 2027 (contract 17 Feb). The changes are in `edits/2026-12-08.json` in the build folder; the planner should add the four activities in P6.
- **Cost is the whole programme, SAR 1,974,341**, as in the plan: structure on the model SAR 1,587,980; structure with no element in the model SAR 178,221 (excavation, waterproofing, termite treatment and the second floor stair); other programme work SAR 208,139 (shop drawings, procurement, site set-up, handover). The three cost figures in the Summary are for the whole programme.
- **Cost (5D) view, rebuilt.** A totals bar (earned, plan to date, budget); where the programme cost is; each floor, folded, with its work items (elements, m³, cost, % earned, built / under way / next 3 weeks / later). Tap a work item: it shows on the model with a cost card (cost, earned, plan to date, next 3 weeks and its activities with their cost). Then the next 3 weeks, week by week, with the work items behind each amount; the planned and earned curve; and the work beside the model, by package. In the cost view an element's card starts with its cost and each activity's share of it.
- **Problems: none.** Sleeves to fix before the coming pours are listed under **Coming up**, not as a problem. Model groups put right: the 180 mm slab at +2.45 goes with the beams between L00 and L01; the two beams under the stair landings go with their stairs; the planter membranes at L02 (floor and walls) are one group, a finish outside the structural programme; the roof siporex blocks go with the roof hordi formwork (RF.13). SB.THE.04's actual start, 24-Dec-26, is after the data date and is taken as 24-Nov-26. Sleeves follow their host's group, so the 5 sleeves in the 180 mm slab are now due before its pour (21 Dec).
- `programme-prev.json` is now the 3 Dec progress on the same logic (ground floor columns not cast yet), for **Last week**. The plan (Plan %, planned cost) is the issued programme's dates inside `programme.json` (tStart, tFinish); the four new activities take the issued dates of the activities their cost came from, so the planned cost curve is unchanged.

## v12, 8 Dec 2026: from 4D to 5D

- **Our programme, not the plan dashboard.** Dates, logic and costs come from the floor-order P6 programme (project `FUR.BL.261126.D-FLOOR`: per level, slab and beam formwork, steel, one pour; then the columns; then the next level). It is built into `programme.json` beside the page, in the same shape as the dashboard's data (meta, weeks, scurve, activities). The page no longer reads the dashboard.
- **Progress** at the 3 Dec 2026 data date is the planner's 3 Dec update, re-scheduled on our floor-order logic (P6-style forward and backward pass). After that, progress comes from `site-updates.csv` until the next programme update. `programme-prev.json` is the programme as issued (26 Nov 2026 data date), used for **Last week** and as **the plan** to measure against (Plan %, Plan vs actual, planned cost).
- **Cost (5D).** Each structural activity's budgeted cost (from the P6 file, SAR 1,766,202 for the structure) is linked to its work items, the groups such as "ground floor columns", and spread over their elements by volume. Tap an element: the card shows its share, the group's cost and what is earned. The Summary has a second row: **Cost earned**, **Planned to date** and **Next 3 weeks**, each opening **Cost (5D)** under **More views**: the model coloured built / under way / next 3 weeks / later, the planned and earned cost curve, the cost of each of the next 3 weeks, and cost by floor (budget, earned, plan, next 3 weeks). **Copy weekly summary** adds a cost line.
- Earned = cost x actual %. Planned = cost x the % the programme as issued had planned by that day. Structure only: substructure (SB) and superstructure (SP) activities. SAR 178,221 sits in activities with no element in the model (excavation, waterproofing and similar): it counts in the totals, not on the model.
- To update: when the planner sends a new XER, Claude runs `build_programme.py` (in the project's `4d-viewer/build/programme/` folder) with our floor-order links and puts the new `programme.json` here, moving the old one to `programme-prev.json`.

**Earlier versions** are kept as they were, in case they are needed again: v15 (9 Dec 2026, the last version on our floor-order programme, revision 4, forecast finish 23 Feb 2027) at https://alnabhaniabuzied.github.io/furah-4d/v15/, v13.2 (8 Dec 2026, on the plan before revision 2, forecast finish 14 Feb 2027) at https://alnabhaniabuzied.github.io/furah-4d/v13/, v12 (8 Dec 2026, the first 5D, before the site progress of 8 Dec and the new cost view) at https://alnabhaniabuzied.github.io/furah-4d/v12/, v11 (3 Dec 2026, the last version that read the plan dashboard) at https://alnabhaniabuzied.github.io/furah-4d/v11/, v10.1 (2 Dec 2026, before the simpler first screen, the Problems box and the end of the site order) at https://alnabhaniabuzied.github.io/furah-4d/v10/, v9 (2 Dec 2026, before the three-colour site status key and the floor views in Coordination) at https://alnabhaniabuzied.github.io/furah-4d/v9/, and v8 (29 Nov 2026, before the Coordination tab) at https://alnabhaniabuzied.github.io/furah-4d/v8/.

The notes below were written for v11, when the page also read the plan dashboard, so they hold again since v16 (where they say 4D, read 5D).

It is written for three kinds of reader:

- **Management and the client** get one picture when the 4D opens, **Next 3 weeks**: what is built in green, the work of the next three weeks in blue (one shade per week), anything overdue in red and everything else faded. Beside it, the **Summary** has three figures (whole project % done against plan, structure cast, forecast finish) and **Problems** (see below). The **Progress** tab has the progress curve (S-curve) and **What changed this week**, with a **Copy weekly summary** button that gives a short update to paste into an email or chat.
- **The site team** gets **Site now** (what is built today), **Next week** (only next week's work, numbered) and **Next 3 weeks** at the top of the model. **More views** holds **Last week**, **MEP sleeves** (sleeves still to provide before each pour), **Plan vs actual**, the **4D timeline** and **Coordination**.
- **The designer** can tap any element for its activities, dates, progress and linked WIR, MIR and photos, and **Coordination** (under **More views**) shows the structure with the MEP models (see "Coordination" below).

The side panel has three tabs, so the first view stays short: **Summary** (the three figures, Problems and the list for the view on the model), **Progress** (the S-curve, what changed this week and concrete cast by floor) and **Details** (data and model, the colour list, view options, site updates, search, how the link stays up to date and how the model is linked to the dashboard). A colour key sits on the model itself in every view; tap a colour to show only those elements. In **Site now** the key has three colours: **Built (cast)**, **Not built (not cast yet)** for work started on site (formwork, blocks or steel) whose concrete is not cast, and **Not started**. Since v21 a work item that has started shows as a whole.

**Problems**, in the Summary, puts what needs looking at in plain words, the most urgent first. **Act now** (red) is for overdue work, a late forecast finish, sleeves to check in concrete already cast, or a programme that cannot be read. **To check** (amber) is for site records ahead of the programme, missing activities and file mistakes. **Coming up** (since v13) lists the sleeves to fix before the pours of the next 3 weeks: a reminder, not a problem; its **Show** opens the sleeves view with only those sleeves (v13.1). **Show** puts each one on the model, or opens its view. Under them, **For the planner** (folded) lists the programme's own points, such as a floor's columns planned before the slab they stand on, with ways to fix them in P6, and **Other checks: all fine** lists the checks that passed.

It looks like the AHB Projects Dashboard: a black bar with the ahb mark, figures in a monospaced font, and the same pale-yellow main button. Next to the title, **Project files on SharePoint** opens the project folder (drawings, models, inspections and site reports) in a new tab; people need access to that folder to open it. The black bar also holds the data date, where the data came from, and three buttons:

- **العربية / English** switches language (right-to-left layout in Arabic; the exported A4 sheet stays in English).
- **Light mode / Dark mode** switches the colours. It starts dark, like the dashboard, and each phone or computer remembers its choice.
- **Refresh now** reads the dashboard again at once (on computers; on phones, reload the page).

First-time visitors get a 4-step **Quick tour**; it can be opened again from **Quick tour** in the **Details** tab.

## Put it online (once, about 3 minutes)

It is online now at the live link above. To put a copy next to the dashboard instead, whoever publishes the dashboard can do this:

1. Sign in to GitHub and open the **ahb-dashboard** repository.
2. Click **Add file**, then **Upload files**. Drag this whole **furah-4d** folder onto the page and click **Commit changes**.
3. After a minute or two, open **https://engahmedkhodier-hash.github.io/ahb-dashboard/furah-4d/** and share that link.

If you cannot upload to ahb-dashboard, any GitHub repository with Pages turned on works: upload the files, then open **Settings**, **Pages**, choose **Deploy from a branch**, branch `main`, and **Save**. The 4D still reads the dashboard live.

## Every week (about 10 minutes)

The same steps are in the 4D itself: press **How to update** in the **Details** tab.

1. **Update the dashboard** as usual and press **Publish to live link**. The 4D reads it by itself. Open the 4D and check that the data date at the top is the new one, marked **Live**.
2. **Add site notes** for work seen on site after the data date (see "Site updates" below).
3. **Link inspections and photos** (optional): add lines to `documents.csv` (see "Inspections, photos and documents" below).
4. **Look at Problems** in the **Summary**. Red needs action now and amber needs a check; **Show** puts each one on the model.
5. **Mark MEP sleeves** once they are fixed, before each pour: add lines to `sleeves.csv` (see "MEP sleeves" below).
6. **Send the weekly update**: in the **Progress** tab, under **What changed this week**, press **Copy weekly summary** and paste it into the email or chat. For pictures: press **Next 3 weeks** or **Next week** at the top of the model, then **Share** and **Download PDF**. For work done: **Last week**, under **More views**. For delays: **Plan vs actual**, under **More views**, then **Show only these in 3D** and **Share**.

## What updates by itself

- **Progress and dates** come from the dashboard on every visit, and every 15 minutes while the page stays open. Allow up to 10 minutes after the dashboard is published.
- **This week, next week and the 3-week look-ahead** move forward with the calendar. Weeks run Friday to Thursday, like the dashboard.
- **The progress summary and What changed this week** compare the dashboard with its own weekly history on GitHub, so they follow each new publish.
- **Sleeves** turn from "to provide" to "cast in" by themselves once the dashboard (or a site update) shows their pour as cast.
- **If the dashboard cannot be read** (no signal, or its format changes), the 4D keeps showing the last good copy saved on that phone or computer, puts a "Showing data from ..." note at the top, and tries again every 15 minutes. **Problems** says what went wrong.

## The programme's dates

The 5D follows the dashboard's dates as they are, so it always matches the dashboard. Since v16 it also follows the planner's naming, where a floor's columns are the ones under its slab (see v16 above), so each floor's columns come before the slab they carry and after the slab they stand on. Where the programme has columns before the slab they stand on, or beams before the columns under them, it is listed under **Problems**, **For the planner**, with ways to fix it in P6.

## How the colours change

The plan gives one % for each stage of a work item (for example, formwork of the beams at L02). It does not say which of the item's elements are done, and on site an item is cast at once. So since v22 a work item changes colour as a whole; only the steel in Rebar tracking and the Site warehouse still follows the steel fixing %.

- **Site now**: once work has started on a work item, all of its elements show as **Not built (not cast yet)**. They turn green once all of its concrete is reported cast. Tap an element for the work item's % by stage.
- **4D timeline**: an activity is under way from its first day and done from the day after its last. The slab and beams of a floor are one pour: each part shows its own formwork, blocks and steel, and the whole floor is cast on the last of its casting dates in the plan. A part the plan reports as cast shows as cast. Tap an element for the stage, its dates and the pour it belongs to.
- **Rebar tracking** and the **Site warehouse** count steel by the steel fixing % of each work item, element by element from north to south, since steel is fixed over several days; which elements are done on site may differ. Concrete changes with its pour, a whole work item at a time.

## Site updates (when site is ahead of the dashboard)

The easy way: in the 4D, open **Add a site update** (or tap an element, then **Update progress**), fill it in and press **Show it in the 4D**. Your screen shows it straight away, and the page gives you the line to add to the file.

To share it with everyone:

1. On GitHub, open **furah-4d/site-updates.csv** and click the pencil icon (**Edit**).
2. Paste the line at the end and click **Commit changes**. Everyone sees it within about 10 minutes.

The file is a simple table with one line per activity:

```
date,activity,percent,by,note
2026-11-25,SP.GF.06,100,Nabhani,GF beam steel fixed
```

- **date**: the day the work was seen on site, written 2026-11-25 or 25/11/2026.
- **activity**: the dashboard activity ID, for example SP.GF.06 (FUR.M.C. can be left out).
- **percent**: 0 to 100, or `done`.
- A line only counts while its date is after the dashboard's data date. Once the dashboard is updated past that date, the dashboard's own figures take over, so old lines can stay in the file.
- If a line has a mistake, the 4D lists it under Site updates with its line number.
- The file also opens in Excel. Save it as CSV again when you are done.

## Inspections, photos and documents

Tap any element to open its card. The card lists the WIR, MIR, photos and other documents linked to its activities, each with an **Open** button. They come from `furah-4d/documents.csv`, one line per document:

```
date,activity,type,ref,status,link,note
2026-11-24,SP.GF.06,WIR,25008-WIR-STR-016,A,https://your-sharepoint-link,GF beams steel fixing
2026-11-25,SP.GF.05 SP.GF.06,Photo,,,https://your-sharepoint-link,GF beams before casting
```

- **activity**: one or more dashboard activity IDs, separated by spaces.
- **type**: WIR, MIR, RFI, NCR, Photo, Drawing or anything else.
- **status**: A, B, C or D (approval code), or leave it empty.
- **link**: a SharePoint or OneDrive share link to the file or folder. People need access to that link to open it.
- Lines starting with `#` are ignored, so the examples in the file do nothing until you add your own lines.

## MEP sleeves (builder work)

**MEP sleeves**, under **More views**, shows the 152 round sleeves drawn in the structural model (sleeve families cut through slabs, beams and walls), drawn larger than real size so they can be seen. Everything else is greyed out. Numbers mark the pours that still have sleeves to provide, the soonest pour first, and the side panel lists them with their sizes and tags (for example GF-07). Tap a sleeve to see its size, pour and status, and to copy the line that marks it. **Only the coming pours** keeps just the sleeves for the pours of the next 3 weeks, with those pours drawn solid; **Coming up → Show** in Problems opens it that way, and **Show all sleeves** brings back the rest.

Each sleeve is:

- **To provide before the pour** (orange) until it is marked, while its pour is not cast yet.
- **Provided** (green) once a line in `sleeves.csv` says so.
- **In concrete already cast** (grey) when its pour is cast and nobody marked it.
- **Check** (red) if the pour is cast while `sleeves.csv` still says pending, or if the sleeve is new in a model saved after its pour was cast (since v20): check on site that it is there, then add a line for it.

`sleeves.csv` is the site register, one line per sleeve, pour or floor. The last line for a sleeve wins:

```
date,sleeve,status,by,note
2026-12-02,GF/BEAM,provided,Nabhani,all 12 fixed and checked before the WIR
2026-12-02,GF-07,not needed,Nabhani,drain moved; confirmed by MEP
```

- **sleeve**: a tag from the 4D (GF-07), a whole pour (GF/BEAM, GF/SLAB, GF/HRD, 1ST/BEAM ...) or a floor (SB, GF, 1ST, 2ND, RF).
- **status**: provided, pending or not needed.
- Lines starting with `#` are ignored. Mistakes are listed under the sleeves list and in Problems.
- The 8 rectangular openings in the model are not included yet.
- Tags stay from one export of the model to the next (`stable_sleeves.py` in the build tools matches each sleeve with the last file's by position). A new sleeve gets the next free number on its floor and the date of the model it first appears in; the tags of removed sleeves are not used again, so an old line in `sleeves.csv` never lands on another sleeve.

## Site warehouse and rebar tracking

**Site warehouse**, under **More views**, reads `warehouse.json`. The master is the Excel register `Virtual warehouse register.xlsx` in Nabhani's project folder (Desktop\4D\Virtual warehouse): sheets **Items** (one code per material), **Purchase orders** (one line per PO line), **Movements** (one line per delivery, use, damage, return, stock count or procurement balance) and **Stock** (worked out, do not type in it). After the register changes, `build_warehouse.py` (in the Tools folder beside it) makes `warehouse.json` again; `--no-prices` leaves out rates, amounts and suppliers, which is how the file here is made. A stock count every two weeks is enough to show what was used: what was delivered and is neither on site nor damaged counts as used. Procurement's remaining quantity counts as at the start of its date. Since v18 the steel used is what the plan has fixed (from `rebar.json`) until a stock count, and the delivery notes are listed from the register's **Delivery notes** sheet. Since v19 the register's **WIRs** sheet (one line per WIR: number, revision, date, result, what it covers, the plan activities it approves, those it leaves out, and its comments) splits the steel used into approved by a WIR and fixed by the plan with no approved WIR; keep people's and subcontractors' names out of it.

**Rebar tracking** (v18's virtual warehouse), under **More views**, reads `rebar.json` and `rebar-bars.json`, made by `build_rebar.py` (in the same Tools folder) from an export of the rebar shop drawing model in Revit, with the concrete from `model.json` and the WIRs from `warehouse.json`. Export again only when a new issue of the shop drawings comes.

## Coordination (structure and MEP)

**Coordination**, under **More views**, shows the structure in concrete grey with the MEP models in their Revit system colours, like a Revit 3D view. MEP has no programme yet, so this view has no dates or progress.

- **Press a floor** (Foundations, Ground, First, Second, Roof) to look down on that floor's slab, see-through, with the MEP in the storey under it (about 2.2 m) and the sleeves in that slab and its beams in yellow, like a Revit section box cut just above the slab. **Basement** shows the basement from above, up to the underside of the ground floor slab, with its MEP. Everything above the cut is hidden.
- **The Sleeves chip** hides or shows the sleeves. Tap a sleeve for its size, pour and status, as in the Sleeves view.
- **The chips on the model** turn each MEP model on or off. **Structure** switches the structure between solid and see-through, to follow pipes in walls and slabs.
- **Tap a pipe, fitting or fixture** for its discipline, system, size, length, level and Revit ID. **Show this system only** hides the rest.
- **The Summary tab** lists each model with the date its file was saved, and a table of elements per floor; tap a floor there to go to it.
- **Copy link** and **Share** keep the floor, the models that are on and whether the sleeves are shown.

In the 4D now: all five MEP models, drainage (MDR), water supply (MWS), HVAC (MHV), power and lighting (ELP) and low current (ELC), from the models saved between 28 and 31 Dec 2026.

The MEP comes from the Revit models through `mep.json`, made by a script run in Revit on the office PC. The script reads the MEP models already linked into the open structural model, and never opens, saves or syncs anything. It is run again when the MEP models change (they are updated every Monday). On 31 Dec 2026 all five were linked at the versions sent (checked by file size, SHA-256 and number of saves), so nothing had to be opened. Where a model is not linked yet, as on 23 Dec 2026, the script opens a detached copy of the file, reads it and closes it without saving. The structure in this view is the same export as the rest of the 4D (31 Dec 2026).

## Sharing a view and weekly reports

- **Last week** shows what was built since the previous weekly dashboard update, numbered on the model.
- **Next week** greys out everything except next week's work and numbers it on the model: work starting in the week in blue, work in progress in orange, work due before the week in amber, and work past its date in red.
- **Next 3 weeks** shows the work of the next three weeks, each piece coloured by the week its concrete is cast (or the week it starts), with what is built in green and anything overdue in red.
- **MEP sleeves** shows the sleeves still to provide, numbered by pour.
- **Copy weekly summary** (in What changed this week) gives a short text update: progress against plan, the week's change, the forecast finish, the pours of the next 3 weeks and the sleeves to provide, with the link.
- **Plan vs actual** lists the **Top delays**: work behind the plan, the most days late first. Days late compare each work item's forecast finish with its finish in the programme as issued.
- **Share**, at the top of the model, saves the current view as an A4 PDF or a picture with the AHB title block (project, view, data date, issue date), ready for the weekly report. **Copy link** gives a link that opens exactly what you see: the colours, floor, week, date, language and camera angle.
- **Reset** brings the whole building and the default view back.

## What does not update by itself

- **The 3D model.** It is an export of `25008-AHB-ZZZ-XXX-CD-STR-00.rvt` (saved on 31 Dec 2026) taken the same day; the one before was taken on 23 Dec 2026. When the structural model changes (elements added, removed or moved), the export is run again and `model.json` and `sleeves.json` are replaced. Progress colours do not need this.
- **The MEP models** (`mep.json`, in the Coordination tab only). They are exported from Revit again when the models change. Once the MEP has a programme, it can be linked to dates like the structure.
- **The link between elements and activities.** It goes by the model's BOQ SUBSECTION code (for example 3.4.1 is ground floor columns). If structural activities in the dashboard are renamed, split or added, the link may need an update. The page's "How the model is linked to the dashboard" section shows the full table.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The page |
| `logos.js` | The AHB logos for exported sheets |
| `model.json` | The 3D structure, exported from Revit |
| `dashboard.json` | A saved copy of the dashboard data (data date 31 Dec 2026, only what the 5D reads), used when the dashboard cannot be reached, and for **Last week** once the dashboard moves on |
| `dashboard-prev.json` | The dashboard data of the week before (24 Dec 2026), for **Last week** |
| `programme.json`, `programme-prev.json` | Our floor-order programme (v12 to v15), kept for the client page (`client/`), which reads them |
| `site-updates.csv` | Site progress seen after the dashboard's data date |
| `documents.csv` | Links to WIR, MIR, photos and documents, shown on the element cards |
| `sleeves.json` | The round MEP sleeves read from the structural model: tag, size, pour and position |
| `sleeves.csv` | The site register of sleeves provided, pending or not needed |
| `mep.json` | The MEP models for the Coordination tab: centre lines, sizes and systems of pipes, fittings and fixtures, read from Revit |
| `warehouse.json` | The site warehouse (since v17): items, purchase order lines, movements, delivery notes and (since v19) WIRs from the Excel register, without prices or suppliers |
| `rebar.json`, `rebar-bars.json` | Rebar tracking (since v18, then called the virtual warehouse): every rebar set of the shop drawing model with its element, diameter, number, weight, partition and shape; and the bars' centre lines |
| `v8/`, `v9/`, `v10/` | Copies of versions 8 (29 Nov 2026), 9 and 10.1 (2 Dec 2026), kept as they were |
| `v11/`, `v12/`, `v13/`, `v15/` | Copies of versions 11 (3 Dec 2026), 12, 13.2 (8 Dec 2026) and 15 (9 Dec 2026), each with its own data, kept as they were |
