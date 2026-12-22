---
name: warden-bootstrap
description: Use when the developer starts a new app or SaaS, asks to set up, bootstrap, harden or make production-ready a new product, or when the repository is empty or holds only a fresh framework scaffold and no Warden tier has been started.
---

# Warden bootstrap

Collects the founder's idea and starts or resumes first-time app setup. Follow the founder communication rules in `using-warden`.

## Hard gate

Before `tier_start`, write no project files, including `product.md`, and do no setup work beyond the required machine checks, approved repairs for those checks, and reporting their results. In particular, do not create app files, plan accounts for later steps or install their tools. Asking questions is allowed.

## Steps

1. Silently check for an existing Warden setup. If one is live, resume with `warden-stage`. If complete, show the outstanding work in plain words and stop. In a new folder go straight to the idea, even if the folder is not yet ready to track changes.
2. Start with “I’ll help you turn your idea into an app people can use.” Then use the picker described in `using-warden` to ask “What is your app called?” Offer “No name yet, pick one later” and “Help me choose a name,” with a way to type a working name. In a separate picker, ask “What will your app do, and who is it for?” Offer two or three starting points and invite a sentence or two as their own answer. Use any answers the founder already gave.
3. Repeat the name and the idea in two plain lines, then ask “Did I get that right?” Resolve corrections before asking anything about setup.
4. Ask once, “Have you built and launched an app before?” Accept “never,” “a little,” or “yes, I’m a developer,” or their own words. Keep the answer for the interview to write under “Who is building it” in `product.md`.
5. Read the top-level file list and manifests to see whether this is a new app. If it already has product code, explain that this setup is designed for new apps and recommend declining if people already use this one. Briefly explain the plan to work from the idea through launch. Ask if the founder wants to go ahead. If they decline, stop.
6. Use `doctor` and, if needed, `warden-doctor` for only the three requirements of `tier_start`: `git`, `node` and `git_host`. Ask before `git init`, explaining that it lets the folder track changes. Confirm any required install or sign-in separately. Wait for the stage that needs any other tool, including gitleaks and browsers. Keep machine findings internal unless the founder needs to act.
7. Use the pace from the command if supplied. Otherwise ask “Should I stop after each part so you can look, or only when I need a decision from you?” Map the answer to `step` or `autonomous` respectively. The chosen command argument counts as the answer to this question.
8. Call `tier_start` with `tier` `bootstrap`, the selected pace and `confirmed` true after the founder has agreed to start. Use `warden-stage` and carry over the confirmed idea, experience and any other answers from this conversation.

## Red flags

| Thought | Reality |
|---|---|
| "They only want a quick prototype, I will skip the heavy parts" | Say what the tier costs and let them decline it. A partial bootstrap is not offered |
| "I will scaffold first so they see something" | The scaffold is stage 4 and comes within the first session anyway |
| "They did not answer the pace question, autonomous is the default" | No answer means no tier yet |
| "The deadline is close, I will start the framework generator now" | Project files wait for `tier_start`. Offer the setup or a decline |
| "The code already exists, so I will just run it over that" | That is the product-code branch. Ask, with a decline |

Terminal state: the tier is live with `interview` current, or the founder declined and no tier exists (say once that `/warden:start` starts it later). Next: `warden-stage` when live.
