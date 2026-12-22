# Step 3 of 12: writing the plan

Let’s write down how we’ll build and run your app so you can review the choices and costs.

**Read:** `product.md` for confirmed product facts and the `stack` checkpoint for the tools.

**Do:** explain that `warden.md` records the app's setup decisions. Call `pick_resolve` with the confirmed product facts, stack and data region. Propose a data region (where the app keeps its data) from the user locations and applicable requirements. For payments use the country of the person or business selling the product, separate from the buyers' countries and the data region. Confirm any uncertain eligibility before recommending a provider. For a zero budget or a founder wary of payments, offer “No billing in v1. Choose payments later.” first. If the founder chooses a free launch, record `nothing yet` as what v1 sells and put choosing payments on the owed list. Confirm which sales are postponed if the product itself and its customers could both take payments.

Draft `warden.md` from `product.md`, the stack, manifests, readme and existing agent instructions. Leave a row out rather than guess. Record each pick's cost now, first paid step, growth trigger and exit path. Before asking about a new cost, have the researcher fetch the vendor's pricing for the founder's country. Show the verified amount, page and date. If the page only shows another country's price, leave the fee unconfirmed. Keep the acceptance date for any unchanged cost the founder already accepted.

**Role review:** start the `warden-cto` role agent with its brief. It reviews the stack, the picks and the exit paths before the developer sees the draft.

**Ask:** one decision per message. Get approval for the file and a separate yes for each new verified cost or fee. The founder may replace a pick. Record their replacement as off-catalog with their reason. They may put a choice off by recording `deferred` in `Kind` with their reason. If they want to keep a pick with an unverified fee, start `Cost now` with `Unconfirmed fee`, leave `Cost accepted on` blank and agree on a date in `Revisit` (YYYY-MM-DD). Both choices let setup continue. Revisit the cost before taking any action that incurs it.

**Prove:** `warden.md` exists and parses, every identity row the server reads is present, and each pick that carries a fee has an acceptance date, is deferred, or has an unconfirmed fee with a revisit date. The server checks this at `stage_complete`.

**Hand on:** the constitution.

Write only `product.md`, the board, `warden.md`, `.warden/evidence/`, `.warden/gotchas/` and agent instruction files. This stage ends at a developer stop.
