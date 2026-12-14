# Angry Potato storefront handoff

Build **`v0.1-20261214T102416Z`**, December 14, 2026.

## Steam

`release/Angry-Potato-v0.1-20261214T102416Z-Steam-Graphics.zip` contains:

| Steamworks slot | Files |
| --- | --- |
| Store capsules | Header 920×430, small 462×174, main 1232×706, vertical 748×896 |
| Library | Capsule 600×900, header 920×430, hero 3840×1240 without lettering, transparent logo 1280×720 |
| Community and client | App icon 184×184 JPG, shortcut 512×512 PNG, and a macOS `.icns` |
| Store media | Six 1920×1080, 16:9 production gameplay screenshots, plus a gameplay trailer and matching thumbnail |

Check the Small Capsule preview at 120×45. In Library Hero preview, use left-bottom placement for the separate logo. Mark the trailer as **Gameplay**. Use the unpacked Windows build as a depot source; the desktop ZIP is for direct downloads. macOS packages here have ad-hoc signatures, so treat them as playtests until a macOS Steam depot is set up and verified.

**Short description:** Angry Potato is a print-comic arcade brawler for 1–4 local players. Chase a stolen swim ring through Waterpark, rescue Mama Potato in Meat Hunt, or see how long your crew can last in the Endless Colosseum.

For the [Steam Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey), disclose pre-generated AI content: production artwork, the waterslide film, music, and sound effects/wordless vocals include assets made with AI tools during development; the game does not generate content with AI while players play. Review the [media license](../public/MEDIA-LICENSE.txt) and the commercial terms that apply to the accounts used to make those recordings before submission.

Valve reviews the store page and the playable build. [Steam Direct onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding) covers the app fee and the first-release waiting periods. See also [store assets](https://partner.steamgames.com/doc/store/assets/standard), [library assets](https://partner.steamgames.com/doc/store/assets/libraryassets), [icons](https://partner.steamgames.com/doc/store/assets/community), [trailers](https://partner.steamgames.com/doc/store/trailer), and [review](https://partner.steamgames.com/doc/store/review_process).

## Spawn

**Yes, after a native Spawn port.** Spawn officially accepts projects made elsewhere, including Three.js, but uses its own runtime. It does not run this Vite `dist/` folder or the desktop packages as a Spawn game.

`release/Angry-Potato-v0.1-20261214T102416Z-Spawn-Source.zip` contains the project source, shipped media, an asset index with exact paths and expected CDN names, a cover reference, and the [port brief](spawn-port.md). It is a private source handoff, not a playable Spawn build.

The personal-account workflow is to create a game and upload the source ZIP in Savi chat, then request the port. The agent workflow imports text under `source/`, uploads each asset to Spawn's CDN, and records returned URLs in `source/ASSETS.md`. An import by itself is only a source deposit. Build and test the native version before choosing a cover and publishing from Spawn. The cover in the kit is a reference for that step; Spawn's documented agent interface cannot set it.

Sources: [Bring a game you already made](https://spawn.co/about/bring-a-game), [Spawn FAQ](https://spawn.co/about/faq), and [Spawn's source and asset import contract](https://www.spawn.co/llms.txt).
