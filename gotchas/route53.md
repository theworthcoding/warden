# Amazon Route 53

| Field | Value |
|---|---|
| Vendor | Amazon Route 53 |
| Key | route53 |
| Packages | `@aws-sdk/client-route-53` |
| Names | `Route53Client`, `route53`, `ChangeResourceRecordSets`, `aws_route53_record` |
| Hosts | `route53.amazonaws.com` |

## route53-1 Removing one value from a record set

| Field | Value |
|---|---|
| What it looks like | Deleting one address or TXT value fails, or the code deletes the whole set and the other values are gone |
| Why it happens | A delete must give all the same values the record set was created with: name, type, TTL and every value |
| Rule to follow | To remove one value from a set that holds several, read the current set and rewrite it with the values that remain (an upsert). Delete only when removing the last value, with the exact current set |
| How to check | Every delete in the code is built from a freshly read set; a test removes one value from a three-value set and two remain |
| Source | docs.aws.amazon.com/Route53/latest/APIReference/API_ChangeResourceRecordSets.html read 2026-12-22 |
| Date | 2026-12-22 |

## route53-2 Adding one value wipes the others

| Field | Value |
|---|---|
| What it looks like | After adding a TXT or address value, the earlier values are gone |
| Why it happens | An upsert of an existing record set updates it with the values in the request, so a value left out is gone |
| Rule to follow | Read the current set, add the value, and write the full set |
| How to check | Every upsert is built from the current values; a test adds a value to a two-value set and three remain |
| Source | docs.aws.amazon.com/Route53/latest/APIReference/API_ChangeResourceRecordSets.html read 2026-12-22 |
| Date | 2026-12-22 |

## route53-3 CNAME at the bare domain refused

| Field | Value |
|---|---|
| What it looks like | Creating a CNAME for the apex fails |
| Why it happens | Route 53 refuses a CNAME at the zone apex, and an alias record can point only to an AWS resource or to another record of the same type in the same hosted zone |
| Rule to follow | For a host outside AWS, use the address records the host gives, or serve the app on `www` and redirect the apex |
| How to check | An address lookup on the apex returns records; the zone has no apex CNAME |
| Source | docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html read 2026-12-22 |
| Date | 2026-12-22 |

## route53-4 Long TXT values rejected or cut

| Field | Value |
|---|---|
| What it looks like | A DKIM record fails to save or fails verification |
| Why it happens | Each TXT string is at most 255 characters and must be quoted; longer values must be split into several quoted strings in one value |
| Rule to follow | Split long values into quoted strings of at most 255 characters within one record value |
| How to check | A TXT lookup on the DKIM name returns the full key; the EML-01 probe passes |
| Source | docs.aws.amazon.com/Route53/latest/DeveloperGuide/ResourceRecordTypes.html read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | EML-01 |

## route53-5 Change accepted but not live

| Field | Value |
|---|---|
| What it looks like | A check right after the change still sees the old record |
| Why it happens | A change is first pending and only later in sync, and resolvers keep the old answer for its TTL |
| Rule to follow | Wait for the change to be in sync before checking; lower the TTL before a planned change |
| How to check | The proof waits for the in-sync status before the DNS probe |
| Source | docs.aws.amazon.com/Route53/latest/APIReference/API_ChangeInfo.html read 2026-12-22 |
| Not confirmed | that resolvers keep the old answer for its TTL, which is the reason to lower the TTL first |
| Date | 2026-12-22 |
