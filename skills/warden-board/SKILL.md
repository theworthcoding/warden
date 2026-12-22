---
name: warden-board
description: Use when the developer mentions a feature, bug, chore or idea to do now or later, asks what is next or what is in progress, when work on an item starts or finishes, or when a request for product work arrives while the Warden bootstrap is still running.
---

# Warden board

A small project board in markdown, holding the developer's product work. One file, one optional folder, no database and no server tool that writes it.

## Files

- `BOARD.md` at the repository root: four lists under four fixed headings: Now, Next, Later, Done.
- `board/`: one file per item that needs it, named by item id, holding goal, "done when" checks and notes.

Both are committed. The local server reads `BOARD.md` to count items (`doctor` and the session-start text show the counts and the Now lines) and never writes it.

An item is one list line under its heading, starting `- ` and containing its id, for example `- B-3 | feature | Add CSV export | developer`. The server counts only such lines (a `-` or `*` bullet with `B-<number>` under a Now, Next, Later or Done heading of level 1 to 3); a table row or a line without an id is not counted. The fields are: id (`B-` and a number, never reused), type (`feature`, `bug` or `chore`), title (at most 80 characters, starting with a verb), optional source (the developer, a role agent's key or a rule id), optional detail path, and in Done a check (the command or test that showed it done, and the date).

| List | Holds | Limit |
|---|---|---|
| Now | Items in progress | Three |
| Next | Ready to start, in order; the top is next | None |
| Later | Everything else, unordered | None |
| Done | Finished items with their check | The 20 newest |

A detail file is required before a feature or bug enters Now: the goal in one sentence, one to five observable "done when" checks, notes.

## Hard gates

- Nothing enters Now while the bootstrap tier is live. Requests go to Later, or Next if the developer says so, and the session returns to the tier.
- Now holds three items. A fourth means one goes back to Next first, by the developer's choice.
- Done needs a check, run in this session.
- The board is not the owed list. Open rules and waivers stay with the local server and are never copied here.

## Steps

- **Add:** write one line in Later with the next id, a type and a title. Say the id back in one line. Do not start the work.
- **Order:** show Now and the top three of Next. Reorder Next only on the developer's word.
- **Start:** move the item to Now, write its detail file, and show the checks to the developer for a yes. If the title touches a baseline domain, use `warden-baseline` for the work.
- **Finish:** run each check, move the line to Done with the check and date, trim Done to 20.
- **Park:** a new idea raised mid-task goes to Later in one line, and work continues.
- **Seed at handoff:** add planned work from `product.md` that is not already on the board, keep parked requests and add role agent concerns that matched no rule. Find those concerns in the checkpoints' raw lines and use the role as the source.

## Red flags

| Thought | Reality |
|---|---|
| "It is a tiny feature, I will just build it" | During the tier it goes on the board. After, it still gets a line and a check |
| "The checks are obvious, no need to write them" | Unwritten checks are the ones that get skipped |
| "I will mark it done, the tests probably pass" | Run them. Done needs the check's output |
| "This open rule should be a board item" | The server already nags it. One list per kind of debt |
| "Start the referral feature too, I will juggle" | Now holds three. Ask which goes back |

Terminal state: `BOARD.md` is updated and the change shown in at most ten lines. Next: the skill that was running, usually `warden-stage`; after the tier, the work on the item.
