# Domain: legal

## Pick
Pick: pages drafted by Warden from the constitution's facts and Picks table, with analytics in cookieless mode so no banner is needed. Fallback: a consent banner with vanilla-cookieconsent when any non-essential cookie or tracker exists. Exit: the pages are files in the repository. **Every page is a draft for a lawyer to review. Warden is not legal advice and ships no third-party legal text.** Put this fixed line at the top of every draft, unchanged: "Draft written by Warden from this project's facts. It is not legal advice. Have a lawyer review it before you rely on it."

## Order of work
Cookie and tracker inventory first (LEG-03 decides banner or none), then privacy and terms (LEG-01, LEG-02), then export and deletion, terms version, vendor agreements and the lawyer review at handoff.

## Rules
- LEG-01: /privacy is live, linked from home, and names every vendor receiving personal data. Mistake: a generic template that names no vendor.
- LEG-02: /terms is live and linked from home and sign-up. Mistake: linked from the footer only.
- LEG-03: a fresh headless browser sees only essential cookies and storage keys before consent. Mistake: testing with a warm profile.
- LEG-04: a test exports and deletes an account. Mistake: soft delete that keeps everything.
- LEG-05: sign-up stores the accepted terms version and time. Mistake: a checkbox with no record.
- LEG-06: the developer confirms an agreement with each vendor holding personal data. Mistake: assuming terms cover it.
- LEG-07: the developer confirms a lawyer reviewed the drafts, with date. Mistake: marking it done unasked.
- LEG-08: a page lists data vendors and regions. Mistake: letting it drift from the policy.
- LEG-09: a privacy choices link sits in the footer. Mistake: omitting it.

## Ask the developer
- Which regions do customers live in?
- Do you want a lawyer's review before the first paying customer?

## Red flags
| Thought | Reality |
|---|---|
| "I will copy a template from another site" | Draft from the real facts and vendors |
| "The page is final" | Every page says draft |
| "Skip the banner, trackers are minor" | LEG-03 is measured in a browser |
