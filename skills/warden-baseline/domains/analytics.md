# Domain: analytics

## Pick
Pick: PostHog Cloud, in the data region of the constitution. Reason: one account gives events, funnels, flags and a cookieless mode. Fallback: Mixpanel when the developer already uses it or refuses PostHog. Exit: PostHog is open source and exports events through its API; Mixpanel exports raw events.

## Order of work
Name the events and the activation event first (ANA-03, GRO-03), then send them from the server (ANA-01), then check what they carry (ANA-02), then filter, dashboard, replay and account id.

## Rules
- ANA-01: sign-up, activation and first payment are sent from the server and a query finds each for the test user. Mistake: browser-only events.
- ANA-02: events carry the internal user id and no email, name, phone or free text. Mistake: sending the whole user object as properties.
- ANA-03: event names are object then past-tense verb, kept in one file, and a test rejects others. Mistake: a list nothing enforces.
- ANA-04: an internal-user filter exists and matches the test user. Mistake: counting the developer's own visits.
- ANA-05: one dashboard shows weekly sign-ups, activation rate and paying conversions. Mistake: charts made but never saved to a dashboard.
- ANA-06: replay is on with every input masked. Mistake: masking only password fields.
- ANA-07: events carry an account id. Mistake: adding it to some events only.

## Ask the developer
- What is the activation event, in one sentence?
- Which data region should analytics use?

## Red flags
| Thought | Reality |
|---|---|
| "The event fires in the browser, that counts" | ANA-01 needs the server side and a query |
| "I will add the email to the event, it is handy" | ANA-02 forbids it. Use the internal id |
| "I know the SDK" | Fetch the PostHog sheet before the code |
