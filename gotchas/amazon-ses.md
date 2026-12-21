# Amazon SES

| Field | Value |
|---|---|
| Vendor | Amazon SES |
| Key | amazon-ses |
| Packages | `@aws-sdk/client-ses`, `@aws-sdk/client-sesv2` |
| Names | `SESClient`, `SESv2Client`, `SesClient` |
| Hosts | `amazonses.com` |
| Env | `SES_`, `AWS_SES_` |

## amazon-ses-1 Mail only reaches verified addresses

| Field | Value |
|---|---|
| What it looks like | Sends to customers are rejected |
| Why it happens | New accounts start in the sandbox: mail goes only to verified addresses and domains, at most 200 messages a day |
| Rule to follow | Request production access early; AWS gives a first answer within 96 hours |
| How to check | The account page shows production access; EML-02 delivers to an unverified address |
| Source | docs.aws.amazon.com/ses/latest/dg/request-production-access.html read 2026-12-22 |
| Date | 2026-12-22 |
| Rules | EML-02 |

## amazon-ses-2 Verified in one region, sending from another

| Field | Value |
|---|---|
| What it looks like | The identity shows verified, yet sends fail |
| Why it happens | SES is regional: sandbox status, sending quotas, SMTP credentials and the suppression list belong to one region |
| Rule to follow | Use one region everywhere, matching the constitution's data region |
| How to check | The client config's region equals the identity's region |
| Source | docs.aws.amazon.com/ses/latest/dg/request-production-access.html read 2026-12-22 |
| Not confirmed | that a verified identity belongs to one region |
| Date | 2026-12-22 |

## amazon-ses-3 Bounces never reach the app

| Field | Value |
|---|---|
| What it looks like | The app keeps mailing dead addresses and the bounce rate climbs |
| Why it happens | SES tells the app about bounces and complaints only through notifications that must be set up; the account-level suppression list, which adds only hard bounces and complaints, is on by default only for accounts opened after 25 November 2019 |
| Rule to follow | Send bounce and complaint notifications to a verified endpoint and suppress those addresses in the app; check that the account-level suppression list is on, and turn it on in an older account |
| How to check | The EML-03 test uses the SES mailbox simulator's bounce and complaint addresses |
| Source | docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html read 2026-12-22 |
| Not confirmed | that SES reports bounces and complaints to the app only through notifications it sets up |
| Date | 2026-12-22 |
| Rules | EML-03 |

## amazon-ses-4 SMTP sign-in fails with access keys

| Field | Value |
|---|---|
| What it looks like | SMTP authentication errors |
| Why it happens | SMTP credentials are not the AWS access keys: the SMTP password is generated for SMTP, and the credentials are unique to each region |
| Rule to follow | Create SMTP credentials for the region in the SES console |
| How to check | An SMTP test send succeeds |
| Source | docs.aws.amazon.com/ses/latest/dg/smtp-credentials.html read 2026-12-22 |
| Date | 2026-12-22 |
