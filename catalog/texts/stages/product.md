# Step 8 of 12: building your first feature

I’ll build the first thing people need to do in your app so they can try it.

**Read:** `product.md` for the day-one feature, audience and launch payment decision; `warden.md`; the `deploy` checkpoint.

**Do, in this order:** design tokens and the component library; auth; transactional email; payments; integrations; analytics and the activation event; feature flags. Fetch the procedures `ui`, `auth`, `email`, `payments`, `integrations`, `analytics` and `ship` when the work reaches them. Payment rules apply only when something is sold. Build the day-one feature described in `product.md` and check the full path a user takes to do it.

**Ask:** propose what counts as a successful first use based on the day-one feature. Ask only if the answer is unclear. Ask separately for each test-mode purchase.

**Role review:** start the `warden-security` role agent with its brief. It attacks auth, payments and webhooks.

**Prove:** the 21 MUST rules due in this stage, each through `warden-prove`.

**Hand on:** a working day-one feature, with payments if agreed for launch.
