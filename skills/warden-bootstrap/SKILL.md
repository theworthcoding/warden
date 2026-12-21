---
name: warden-bootstrap
description: Use when the developer starts a new app or SaaS, asks to set up, bootstrap, harden or make production-ready a new product, or when the repository is empty or holds only a fresh framework scaffold and no Warden tier has been started.
---

# Warden bootstrap

Decides whether the bootstrap tier fits, recommends it, confirms the pace and starts it. It does no baseline work.

## Hard gate

Do not run a scaffold command, an install, a file write or an account request here. All of that belongs to a served stage. Work done before `tier_start` has no stage, no write scope and no evidence.

## Steps

1. Call `state`.
   - A tier is live: say where it stands in one line and use `warden-stage`.
   - The tier is complete: show the owed list and the board's Next list, then stop.
2. Judge whether the repository is new: empty, or a framework scaffold with no product feature. Read only the top-level file list and manifests, never source contents.
   - It holds product code: say that this version covers new apps and that the audit entry point is on the roadmap. Ask whether to run the bootstrap anyway, treating the existing code as the scaffold, with a real decline option. Recommend against it when there is production traffic.
3. `tier_start` refuses unless `git`, `node` and `git_host` are reported `ok` (and, like every tool but `doctor` and `init`, outside a git work tree). If `doctor` has findings for them, or they were never reported, use `warden-doctor` first.
4. Recommend the tier in one or two sentences: twelve stages, seven stops that need the developer, accounts to create at the `provision` stage, and a running app on the internet at stage 7.
5. Ask for the pace through the question interface. Recommended: autonomous, which stops only at the seven developer stops and at blockers. The other option is step, which stops after every stage. An optional pace word from the command preselects an option; the developer still confirms.
6. Call `tier_start` with `tier` `bootstrap`, the `pace` (`autonomous` or `step`) and `confirmed` true, only after the developer confirmed both. It refuses without `confirmed`, and when a tier is already live or complete.
7. Use `warden-stage`.

If the developer asks something else while the pace question is open, answer it, then ask the pace again.

## Red flags

| Thought | Reality |
|---|---|
| "They only want a quick prototype, I will skip the heavy parts" | Say what the tier costs and let them decline it. A partial bootstrap is not offered |
| "I will scaffold first so they see something" | The scaffold is stage 4 and comes within the first session anyway |
| "They did not answer the pace question, autonomous is the default" | No answer means no tier yet |
| "The deadline is close, I will start the framework generator now" | Nothing is written before `tier_start`. Offer the tier or a decline |
| "The code already exists, so I will just run it over that" | That is the product-code branch. Ask, with a decline |

Terminal state: the tier is live with `interview` current; or the developer declined and no tier exists (say once that the `warden-bootstrap` command starts it later). Next: `warden-stage` when live.
