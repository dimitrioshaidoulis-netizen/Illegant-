# Business Execution — reference

Phase 3 module («Εκτέλεση & Έργα»). Logic: `src/execution/progress.ts` (pure functions, tested in
`src/execution/execution.test.ts`). UI: `src/modules/execution/`.

## The chain

```
Objective (why)  ──<  Project (what, by when, with what budget)  ──<  Tasks / Milestones (how)
       │                    │   ├── expenses from Finance (projectId)
  key results               │   ├── decisions (projectId)
                            └── may start from an Opportunity ("Δημιουργία έργου")
Weekly review ── snapshot of the week's facts ── focus lines → Command Center priorities
```

Everything can also stand alone: tasks without a project, projects without an objective.

## Project progress

```
progress = done tasks ÷ all tasks                       if the project has tasks
         = reached milestones ÷ all milestones          else, if it has milestones
         = 100 % if the project is marked done, otherwise unknown (—)
```
A project marked «Ολοκληρώθηκε» is always 100 %. Progress counts items, not effort — split large
pieces of work into several tasks if you want the bar to reflect effort.

## Schedule health

With a start date and a due date, the plan is assumed linear:
```
expected = (today − start) ÷ (due − start), clamped to 0…100 %
done / cancelled                     → Ολοκληρώθηκε / Κλειστό
today > due (not done)               → Εκπρόθεσμο
progress < expected − 20 points      → Σε κίνδυνο
otherwise                            → Εντός πλάνου
missing a date                       → Χωρίς ημερομηνίες (only "overdue" can be judged)
dates but no tasks/milestones        → Χωρίς εργασίες
```
The thin vertical mark on progress bars is the expected progress.
Example (tested end-to-end): 20-day project, 10 days in (expected 50 %): 1/4 tasks (25 %) →
at risk; 2/4 (50 %) → on track.

## Objectives and key results

```
key-result progress = (current − start) ÷ (target − start), clamped to 0…100 %
objective progress  = mean of its key results
                    = else mean of the measurable progress of its (non-cancelled) projects
                    = else 100 % if marked achieved, otherwise unknown
```
Decreasing targets work: cost 1.000 → 600 with current 800 = 50 %. If target equals start, the
key result is complete once current reaches it. Current values are updated inline on the objective page.

## Project budget

```
spent     = Σ expense transactions linked to the project, in the project's currency
remaining = budget − spent
used      = spent ÷ budget
```
Transactions in another currency are converted with your rates via the base currency
(base → project currency uses 1 ÷ rate). Anything without a rate is excluded and counted.
Income linked to a project is shown separately and does not reduce spending.

## Task lists

Open tasks are grouped: **overdue** (due before today) · **today** · **in progress** (no closer
date) · **next 7 days** · **later** · **no due date**. Within a group: due date, then priority
(high first), then creation order. Completing a task records `doneAt`; reopening clears it.
Quick add: type and press Enter (on the Command Center a quick task is due today).

## Decision journal

A decision moves through: **pending** (context, options, *expected outcome* written before
deciding, deadline) → **decided** (what was decided, when, and a *review date* — 1/3/6 months
shortcuts) → **reviewed** (what actually happened / lessons). Writing the expectation first and
comparing it later is the point: it guards against hindsight bias. Decisions due for review show
in the Command Center and on the Execution overview; completing the review clears the date.
Decisions can be linked to a project and/or a deal and appear on those pages.

## Weekly review

The week runs Monday–Sunday (local time). Opening a review computes, from your data:

| Fact | Counted as |
|---|---|
| Tasks completed | `doneAt` within the week (local calendar date) |
| Overdue tasks | open tasks due before the end of the week (or before today, if earlier) |
| Milestones reached, decisions made, follow-ups done | their completion timestamp within the week |
| Income, expense, net | transactions dated within the week, in base currency (unconvertible ones counted separately) |
| Interactions, new opportunities, new insights | dated / created within the week |

Saving stores these numbers as a **snapshot**, so past reviews stay as they were even if data
changes later. You add a 1–5 rating, wins, challenges, lessons and next week's focus; each focus
line can become a «Εβδομάδα» priority in the Command Center. If you have done reviews before and
skipped last week, the Command Center offers last week's review first.

## Deletion rules (added to `core/references.ts`)

| Deleting | Effect |
|---|---|
| Project | its tasks and milestones are deleted; decisions and transactions keep existing without the link |
| Objective | projects keep existing without an objective |
| Opportunity / deal | projects / decisions keep existing without the link |

## Phone navigation

With seven modules the phone tab bar shows **four modules you choose** (Settings → «Γραμμή
καρτελών») plus «Περισσότερα», which lists every module, Settings and the Roadmap.
