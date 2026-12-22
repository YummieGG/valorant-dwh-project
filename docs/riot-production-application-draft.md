# Riot VALORANT Production Access — Application Draft

> Status: Draft for review; not submitted.  
> Working product name: Valorant Wrapped.  
> Live HTTPS Prototype: `https://13-202-139-134.sslip.io`  
> Source Repository: `https://github.com/YummieGG/valorant-dwh-project`  
> This document does not include API keys, RSO secrets, or personal contact details.

## Product description (draft for Riot Developer Portal)

Valorant Wrapped is a free, read-only annual recap web application for VALORANT players in Southeast Asia. A player chooses to link their Riot account through Riot Sign On (RSO) and opt in to sharing their match data with the application. The app uses the VALORANT match APIs to build an annual story about the player's most-used agents, maps and queues, their play schedule and time spent in matches, with win rate and K/D/A as supporting context.

The application will show a public profile only for players who opted in. Public profiles use a player-selected display name; Riot ID and PUUID are not displayed. A player may separately create a share card. The app will not create profiles from matches alone or expose match statistics for a player who has not opted in.

When API history does not cover the whole reporting year, the recap will label the date range and number of retrieved matches. It will not claim full-year coverage without evidence.

## Accepted use case

**Training and personal reflection tool:** players use their own opt-in match history and aggregate statistics to review their play patterns over time. The product is retrospective and does not provide live-match assistance, opponent scouting, an alternative rank/MMR system, betting, or gameplay automation.

## Player flow (draft)

1. A visitor opens the public directory and can view only profiles belonging to players who completed the app's opt-in flow.
2. A player creates an app profile and selects **Connect Riot account**.
3. The app explains which data it will request, that an opted-in profile can be seen by other app users, that the public page uses a chosen display name, and that share-card creation is optional.
4. The player is redirected to Riot Sign On to authenticate and consent. The app never asks for the Riot password.
5. The app uses the authorized RSO response to identify the signed-in player and PUUID. It then retrieves the available matchlist and match details using approved Riot endpoints.
6. The app saves only data needed to produce the player's recap, updates it daily or on manual request, and displays the retrieved coverage period.
7. The player can disconnect. Disconnecting stops future sync and hides the profile; the final deletion/retention timeline will be published before launch.
8. The player can choose to generate a PNG share card containing the chosen display name and aggregate stats.

## Requested Riot capabilities

- Production access for VAL-MATCH-V1 matchlist and match-detail endpoints.
- Riot Sign On client access for player opt-in and identity verification.
- Account identity lookup for the authenticated player as described in Riot's VALORANT documentation.

No request is made here for real-time, spectator, client-memory, or hidden-player data.

## Data handling commitments (draft)

- Keep the Riot API key, RSO client secret, OAuth tokens, and PUUID on the server; never send these values to the browser.
- Never request or store Riot passwords.
- Require RSO/application opt-in before displaying a player's stats.
- Public pages and share cards use the selected display name and aggregate stats; they do not display Riot ID or PUUID.
- Do not expose stats for non-opted-in participants who appear in a match response. Minimize or redact their data before persistence where technically possible.
- Store timestamps in UTC and render the recap in the player's selected timezone.
- Honor disconnect, profile removal, data export and deletion controls once their retention behavior is finalized.
- Do not use Tracker Network as a source, scrape Tracker pages, or read VALORANT process memory.

## Public-facing notices to include

> This product is not affiliated with or endorsed by Riot Games.

The opt-in screen and public site must also contain the exact data-sharing disclaimer and disclosures Riot requires for RSO approval. This draft is not a substitute for Riot's required wording or a published Privacy Policy/Terms of Service.

## Items required before submission

- Public HTTPS URL for the working prototype and Riot review.
- Registered Riot Developer product and selected production access flow.
- RSO client details configured only after Riot approval.
- Final Terms of Service and Privacy Policy URLs.
- Final public-profile/visibility wording approved for the selected model.
- Data retention, disconnect, export and deletion policy.
- Verified field mapping from an approved VAL-MATCH-V1 payload.
- Final product name, contact address and any other developer-portal account details supplied by the project owner.
- Adult/guardian involvement for AWS account use where required by AWS terms for a developer under 18.

## Developer Portal Support Ticket / Follow-up Email Draft (Ready to Paste)

> **Note:** Production API keys and RSO are requested via the **Riot Developer Portal** (`https://developer.riotgames.com` → *Register Product*), not general player support email. Use the template below for your **Product Application** or a **Developer Portal support ticket / RSO inquiry**.

```text
Subject: Production API Key & RSO Access Request — Valorant Wrapped (Read-Only Opt-In Recap)

Hello Riot Developer Relations Team,

I am applying for VALORANT Production API access (VAL-MATCH-V1, ACCOUNT-V1) and Riot Sign On (RSO) client access for my non-commercial, read-only web application, "Valorant Wrapped".

1. Product Overview
Valorant Wrapped generates a personal annual gameplay recap (favorite agents, maps, play rhythm, and aggregate match trends) for VALORANT players who explicitly opt in via RSO. It is a retrospective reflection tool and does not offer live-match assistance, opponent scouting, alternative MMR/rank calculations, or monetization.

2. Live Prototype & Architecture
- Live HTTPS Prototype (synthetic sample data only until approved): https://13-202-139-134.sslip.io
- Source Code: https://github.com/YummieGG/valorant-dwh-project
- Backend: FastAPI + PostgreSQL Data Warehouse + dbt (hosted on AWS EC2 with Caddy TLS)

3. Privacy, Opt-In & Policy Compliance
- Strict Opt-In Only: Non-opted-in and unknown Riot IDs are blocked with a uniform HTTP 403 Private Profile Gate (anti-enumeration) and rate-limited per IP.
- No PII Exposure: PUUIDs, Riot IDs, API keys, and OAuth tokens are never exposed to public pages, API responses, or share cards.
- Non-Opted-In Participants: Match data for other players in a match response is never used to create profiles or display individual stats.
- Required Disclaimers: The site displays the Riot Games non-affiliation disclaimer and will include full Privacy Policy, Terms of Service, and disconnect/data-deletion controls prior to public launch.

4. Requested Access
- VAL-MATCH-V1 (matchlist & match details)
- ACCOUNT-V1 (authenticated player identity)
- Riot Sign On (RSO) OAuth 2.0 / OIDC client credentials for player opt-in
- Redirect URI (planned): https://13-202-139-134.sslip.io/auth/riot/callback

Please let me know if any additional documentation, domain verification (`riot.txt`), or UI adjustments are required for review.

Thank you for your time and review.

Best regards,
[Your Name]
[Your Contact Email]
```

## References

- [Riot VALORANT Developer API Policy and endpoints](https://developer.riotgames.com/docs/valorant)
- [Riot Developer API FAQs](https://developer.riotgames.com/docs/faqs)
- [Riot API rate-limit guidance](https://developer.riotgames.com/docs/portal)
