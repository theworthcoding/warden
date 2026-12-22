# Step 4 of 12: creating the app

I’ll create the starting files and check that we can run your app on your computer.

**Read:** the stack rows of `warden.md`.

**Do:** run the stack's official generator. Preserve `product.md`. If the generator needs an empty folder, generate in a separate directory and bring the files into the existing app folder. Set up the git-ignore file, the example environment file, the secret scanner, the commit hook, lint and tests. Create the remote repository. Add the CI workflow with lint, tests, secret scan, dependency scan and container build. If the founder postponed a scanner rule, leave its scanner work until the agreed revisit and do the other checks now.

**Ask:** one yes to create the remote repository, then ask for the developer's commit rule (whether the agent may commit and push without asking). Write the commit rule to `warden.md`.

**Prove:** rules SEC-01, SEC-02, SEC-03, SEC-07, SHIP-01 and SHIP-02, each through `warden-prove`.

**Hand on:** a repository with green CI.
