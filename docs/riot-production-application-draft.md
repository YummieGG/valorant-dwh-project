# Riot VALORANT Production Access — Application Draft

> Status: Draft for review; not submitted.  
> Working product name: Valorant Wrapped.  
> This document does not include API keys, RSO secrets, personal contact details, or a live URL.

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

## References

- [Riot VALORANT Developer API Policy and endpoints](https://developer.riotgames.com/docs/valorant)
- [Riot Developer API FAQs](https://developer.riotgames.com/docs/faqs)
- [Riot API rate-limit guidance](https://developer.riotgames.com/docs/portal)
