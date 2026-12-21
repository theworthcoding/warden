# Google Search Console

| Field | Value |
|---|---|
| Vendor | Google Search Console |
| Key | google-search-console |
| Names | `google-site-verification` |
| Hosts | `search.google.com` |
| Files | `robots.txt`, `sitemap.xml` |

## google-search-console-1 Data for half the site

| Field | Value |
|---|---|
| What it looks like | Reports miss the www or non-www pages |
| Why it happens | An address-prefix property covers only its exact scheme and host; a domain property covers all of them but needs a DNS record |
| Rule to follow | Use a domain property, verified by DNS |
| How to check | The property type is domain |
| Source | support.google.com/webmasters/answer/34592 read 2026-12-22 |
| Date | 2026-12-22 |

## google-search-console-2 Verification lost months later

| Field | Value |
|---|---|
| What it looks like | The site drops out of Search Console |
| Why it happens | Removing the verification record, file or tag, for example in a DNS clean-up, ends the site's verification after a grace period |
| Rule to follow | Keep the verification record and name it in the runbook's vendor contacts |
| How to check | A TXT lookup on the domain shows the verification record |
| Source | support.google.com/webmasters/answer/9008080 read 2026-12-22 |
| Date | 2026-12-22 |

## google-search-console-3 Submitted taken as indexed

| Field | Value |
|---|---|
| What it looks like | GRO-04 is done but pages do not show in search |
| Why it happens | Submitting a sitemap only says where pages are; indexing takes days and can be refused |
| Rule to follow | Check the pages report a week after submitting |
| How to check | The sitemap's status reads success and its discovered page count matches the sitemap |
| Source | model knowledge, Jun 2026 |
| Date | 2026-12-22 |
