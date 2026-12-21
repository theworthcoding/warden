# Domain: growth

## Pick
Pick: the stack's own meta tags, sitemap and robots file, Google Search Console, and a PostHog funnel. Reason: being findable and measuring the first-run path are free. Fallback: Bing Webmaster Tools beside Search Console when the main market uses Bing-backed search. Exit: standard files.

## Order of work
Activation event named (GRO-03), then page tags, robots and sitemap (GRO-01, GRO-02), then server-rendered content and structured data, then Search Console and the funnel.

## Rules
- GRO-01: public pages carry title, description, canonical link and Open Graph title, description, image. Mistake: tags added by script after load.
- GRO-02: robots.txt and sitemap.xml answer 200 and the sitemap lists the home page. Mistake: a sitemap with localhost addresses.
- GRO-03: the activation event is named in the constitution and captured for the test user. Mistake: an event defined but never fired.
- GRO-04: the developer confirms Search Console verification and sitemap submission. Mistake: claiming it from DNS alone.
- GRO-05: a new user reaches activation in five steps or fewer, counted by an end-to-end test. Mistake: counting screens, not steps.
- GRO-06: a funnel from visit to payment exists. Mistake: a funnel with missing steps.
- GRO-07: public pages show the main heading without scripts. Mistake: client-only rendering.
- GRO-08: pages carry structured data for product and organisation. Mistake: invalid markup.
- GRO-09 to GRO-11: changelog, welcome messages, referral. Mistake: building them before activation works.

## Ask the developer
- What is the moment a user first gets value?
- Do you own the domain's Search Console property?

## Red flags
| Thought | Reality |
|---|---|
| "Meta tags can be injected by script" | Crawlers and link previews often read the raw markup |
| "The sitemap can wait" | GRO-02 is a MUST rule |
| "Search Console is optional, mark it done" | The developer confirms it |
