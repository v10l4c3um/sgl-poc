# oso.social proof of concept

An independent open-source project exploring an AT Protocol app or extension for [oso.social](https://oso.social/). The first use case and the form of the prototype will be defined during concept discussion.

Start with the [AT Protocol reference guide](docs/at-protocol.md) for official documentation, example apps, and local checkout instructions.

Released under the [MIT License](LICENSE).

## Run the demo

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [the viewer](http://127.0.0.1:4173/) in two browser windows. Wait for the first Sponsored placement before opening the second window. The demo publisher rotates between two creatives. Click the second window’s article link, then the first. Each article should show the exact creative from its corresponding preview.

To try a live AT Protocol read, paste the AT-URI of a public post with a website card into **Public post AT-URI** and select **Load post**. The viewer reads it from the public Bluesky AppView. The local publisher is the only ad-enabled origin.

Example: `at://did:plc:eon2iu7v3x2ukgxkqaf7e5np/app.bsky.feed.post/3myaysp7gmt2o`

## Run tests

```sh
npx playwright install chromium
npm test
```

If Google Chrome is already installed, run `PLAYWRIGHT_CHANNEL=chrome npm test` to use it. The suite starts both local services and uses fixtures for external content. Offers expire after 15 minutes and are stored in memory by the publisher.

## Nieuws sponsored-access pilot

In terminal 1, start the mock publisher from `sgl-poc`.

```sh
cd /Users/antongamalyi/optout/repos/sgl-poc
npm run build && npm run start:publisher
```

In terminal 2, start Expo from the separate oso app checkout. The local pilot branch is checked out at `/tmp/sgl-oso-pilot`.

```sh
cd /tmp/sgl-oso-pilot
EXPO_PUBLIC_SPONSORED_NEWS_PILOT=true EXPO_PUBLIC_SPONSORED_PUBLISHER_ORIGIN=http://127.0.0.1:4174 pnpm web --port 8086
```

Open the [Field Notes newsroom](http://localhost:8086/news/field-notes) for three sponsored demo posts and two fallback examples. The [Nieuws pilot](http://localhost:8086/news/explore) also shows the three offers under **Gesponsord**. The mock publisher serves the same icon and text, image banner, or sandboxed HTML banner on both the post preview and the unlocked article. The HTML demo uses a static fallback in the native app.

Select a sponsored article link to open the article and confirm one simulated billable view. Click the ad panel to visit the mock advertiser. Advertiser visits create no billable article opens. The count appears at [the publisher's pilot ledger](http://127.0.0.1:4174/pilot/ledger). Publisher access and the ledger reset on restart.

### Sponsored-access discovery contract

A client can use this v1 draft with an ordinary AT Protocol external link card:

1. For a configured publisher origin, fetch `/.well-known/sponsored-access`. The JSON response is `{"version":1,"endpoint":"/pilot/offers"}`. Resolve the endpoint against the original publisher origin and reject cross-origin endpoints.
2. POST JSON to that endpoint with `articleUrl` (the original external card URL) and `formats` (supported formats such as `["image"]`). Send neither cookies nor reader identifiers. The publisher returns HTTP 204 if there is no compatible active sponsorship.
3. A filled response contains `articleUrl`, `id`, `expiresAt` (Unix milliseconds), `advertiser: {name, url}`, `creative: {format, version, url}`, and `redemptionUrl`. Validate the origin and expiry. The creative and redemption URL belong to the publisher origin. The advertiser URL is a separate HTTPS destination. Loopback HTTP is supported for this demo.
4. After the creative loads, replace the thumbnail in the client only. Preserve the original card title, description, and destination. Use the advertiser URL for ad clicks and a separate sponsored-access action for redemption. Invalid, expired, or unavailable offers leave the original card visible.

The oso pilot performs the lookup on visible web News preview cards. Its Field Notes route includes filled offers, an unfilled publisher article, and an article from an origin outside the pilot. Clients can implement just the image format. No post changes or custom Lexicon are required.
