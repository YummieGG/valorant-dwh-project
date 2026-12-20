# Year in Play artwork

Static fan illustrations and tactical environment art served locally from `src/wrapped/static/art/` with zero external network requests during playback.

## [Agent portraits](static/art/agents)

The 30 local WebP portraits come from the [official VALORANT agent roster](https://playvalorant.com/en-us/agents/) by Riot Games. The static files use lowercase names without punctuation, including `kayo.webp` for KAY/O. The cover combines up to three ranked portraits according to the selected player's match counts (`#01` center podium when three agents are present). The gallery dialog customizes share-card artwork without changing player statistics.

## [Prime time night facility](static/art/sky.jpg)

Wide 16:9 tactical night environment concept art in angular painterly VALORANT style. Left 45% is calm dark obsidian-navy negative space (`#0b1219` / `#0f1923`) reserved for typography and weekday activity charts; right 55% depicts an elevated Kingdom-style cliffside heliport and radar command tower lit by warm amber floodlights (`#f0c96b`), cyan perimeter beacons (`#3cf2d5`), and crimson antenna strobes (`#ff4655`) overlooking a modern Asian skyline at night.

## [Tactical armory & briefing bay](static/art/armory.jpg)

Wide 16:9 tactical interior illustration for the Queue Matrix leaderboard (`slide-rotation`) and chapter thumbnails. Left 48% is quiet dark obsidian shadow (`#0c141d`); right 52% features brutalist concrete ribs, stacked Radianite containment crates with teal-cyan energy seams (`#3cf2d5`), and a diagonal crimson-red light shaft (`#ff4655`).

## [Radianite combat crest](static/art/prism.jpg)

Square 1:1 hard-surface painterly hero emblem for the Combat Scoreboard (`slide-performance`). Brushed gunmetal titanium and dark ceramic armor plates frame a fractured glowing crimson Radianite crystal core (`#ff4655`) with suspended micro-shards on dark obsidian-charcoal negative space (`#0e151e`).

## [Featured agent illustrations](static/art/)

- [Omen portrait](static/art/omen.jpg) — Square editorial chest-up illustration of Omen in deep slate-cyan rim lighting.
- [Astra card artwork](static/art/astra.jpg) — Wide 2:1 stylized splash art used when Astra is selected as the featured agent or custom card portrait.

## [Map backgrounds](static/art/maps)

Seven local JPEGs using Riot Games map splash art via the [VALORANT-API community catalog](https://valorant-api.com/v1/maps):

- [ascent](https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png)
- [split](https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/splash.png)
- [bind](https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/splash.png)
- [drift](https://media.valorant-api.com/maps/2c09d728-42d5-30d8-43dc-96a05cc7ee9d/splash.png)
- [lotus](https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e680a9/splash.png)
- [sunset](https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png)
- [haven](https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/splash.png)

## [Weapon skins](static/art/weapons)

Fifteen local transparent PNG weapon skin icons via the [VALORANT-API community catalog](https://valorant-api.com/v1/weapons/skins) (512 px wide, framed diagonally on the card bay with zero runtime network calls):

- **Vandal:** `prime-vandal.png`, `reaver-vandal.png`, `kuronami-vandal.png`, `prelude-vandal.png`, `champions-vandal.png`
- **Phantom:** `oni-phantom.png`, `protocol-phantom.png`
- **Operator:** `reaver-operator.png`, `ion-operator.png`
- **Sheriff:** `singularity-sheriff.png`, `neo-frontier-sheriff.png`
- **Melee:** `reaver-karambit.png`, `kuronami-knife.png`, `rgx-firefly.png`, `prime-karambit.png`

## [In-game gimmicks & emblems](static/art/gimmicks)

Local transparent PNG sprays, crystal charms, and full competitive rank emblems via the [VALORANT-API community catalog](https://valorant-api.com/v1/) (paired with selectable backdrop options in the custom card gallery: Obsidian default, `armory.jpg`, `sky.jpg`, or any of the 7 local maps; `prism.jpg` remains on Slide 06 only):

- **Sprays (512×512):** `spray-wingman.png`, `spike-spray.png`, `clutch-spray.png`, `gg-spray.png`, `tactibear-spray.png`
- **Charms (512×512):** `radianite-crystal.png`
- **Rank Emblems (256×256):** `tier-iron-3.png`, `tier-bronze-3.png`, `tier-silver-3.png`, `tier-gold-3.png`, `tier-platinum-3.png`, `tier-diamond-3.png`, `tier-ascendant-3.png`, `tier-immortal-3.png`, `tier-radiant.png`
