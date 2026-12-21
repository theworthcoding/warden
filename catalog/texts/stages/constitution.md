# Stage 3 of 12: constitution

**Read:** the product brief and the stack (the `interview` and `stack` checkpoints).

**Do:** call `pick_resolve`, which computes one pick per domain from the facts. Draft `warden.md` from the brief, the stack, the manifests, the readme and existing agent instruction files; leave a row out rather than guess. Show each pick with its cost now, its first paid step, its growth trigger and its exit path. Before any question that involves money, have the researcher read the vendor's pricing page again and show the price, the address and the date.

**Role review:** start the `warden-cto` role agent with its brief. It reviews the stack, the picks and the exit paths before the developer sees the draft.

**Ask:** one approval for the file, and one yes per pick that carries a cost or a fee. The developer may replace any pick; store the replacement as off-catalog with their reason.

**Prove:** `warden.md` exists and parses, every identity row the local server reads is present, and every cost-bearing pick has an acceptance date. The local server checks this at `stage_complete`.

**Hand on:** the constitution.

Write only the board, `warden.md`, `.warden/evidence/`, `.warden/gotchas/` and agent instruction files. This stage ends at a developer stop.
