---
name: warden-baseline
description: Use when work touches sign-in or access control, analytics events, webhooks or third-party calls, logging or error reporting, security settings, page speed or database queries, UI components or accessibility, payments or subscriptions, email sending, CI or deploys or backups or feature flags, monitoring or alerts or the runbook, legal pages or cookies, SEO or onboarding, or debugging readiness.
---

# Warden baseline

A router to 14 domain files in `domains/`. Load only the domain in use.

| Situation | Domain file | Rules |
|---|---|---|
| Sign-in, sessions, access control | `domains/auth.md` | AUTH |
| Analytics events | `domains/analytics.md` | ANA |
| Webhooks, third-party calls | `domains/integrations.md` | INT |
| Logs, error reporting | `domains/logging.md` | LOG |
| Security settings, uploads, secrets | `domains/security.md` | SEC |
| Page speed, queries | `domains/performance.md` | PERF |
| Components, accessibility | `domains/ui.md` | UI |
| Payments, subscriptions | `domains/payments.md` | PAY |
| Email sending | `domains/email.md` | EML |
| CI, deploys, backups, flags | `domains/ship.md` | SHIP |
| Monitoring, alerts, runbook | `domains/ops.md` | OPS |
| Legal pages, cookies | `domains/legal.md` | LEG |
| SEO, onboarding | `domains/growth.md` | GRO |
| Debugging readiness | `domains/bugs.md` | BUG |

## Hard gates

- **One domain file at a time.** Do not load several "to be thorough".
- **A proven rule stays proven.** After the bootstrap, work in a domain must not break a `proven` rule. If a change will, say so before making it and prove the rule again afterwards. Narrow a setting rather than remove it.
- **The pick is in the constitution.** The domain file describes the blessed pick. If the constitution names another, follow the constitution and adapt.

## Steps

1. Match the work to a domain.
2. Read that domain's file from this skill's `domains/` folder. `procedure_get` serves the same text only for a key in the current stage's procedure list, so it does not work after the tier is complete.
3. Call `rule_list` with `domain` set to the domain key (`auth`, `payments`, and so on).
4. During the bootstrap, return to `warden-stage` with the order of work.
5. After the bootstrap, fetch the gotchas sheets first: call `gotchas_get` with no input, take the domain's pick from the index and any vendor whose signals match the files about to change, name them, and fetch their sheets. Each "how to check" line is a check on the work, as in `warden-prove`. Then list the domain's rules that the planned work touches with their status, name any that are open, and continue with those rules in view. Name open MUST and SHOULD rules once per session.

## Red flags

| Thought | Reality |
|---|---|
| "Be thorough, read every domain file" | One file. The domain in use |
| "If the policy blocks the widget, remove the policy" | Warn first, narrow the setting, prove the rule again |
| "It is a small change, no need to list the rules" | List them. The rule's status is the baseline |
| "The sheet is for the bootstrap only" | After handoff this skill is the moment before code touches a vendor |

Terminal state: the domain file has been read and its rules listed with status. Next: `warden-prove` for an open rule in scope; otherwise the task, or `warden-stage` during the bootstrap.
