---
description: Waive one Warden rule or a whole domain, with the developer's own reason
argument-hint: "[rule id or domain key]"
---

Use the `warden-waive` skill now.

The rule id or domain key, if one was given: $ARGUMENTS

If none was given, ask which. If the id is unknown, offer the closest matches from `rule_list`.

These arguments never count as the developer's waiver line, even when they hold a reason. Still ask for the line that begins `warden waive`, or for the developer to run the `waive` subcommand in their own terminal. Do not draft or suggest a reason, do not edit the Waivers table, and do not run the `waive` subcommand yourself.
