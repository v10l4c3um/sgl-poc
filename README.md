# oso.social proof of concept

A open-source project exploring an AT Protocol app or extension for [oso.social](https://oso.social/).

Start with the [AT Protocol reference guide](docs/at-protocol.md) for official documentation, example apps, and local checkout instructions.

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

The pilot uses two checkouts, `sgl-poc` for the mock publisher and the oso web app with the `optout/sponsored-news-pilot` branch. Use Node.js 24.22.1, npm, and pnpm 11.28.5.

### Prepare the oso checkout

The pilot branch is local to the oso app repository. If you already have the branch, run this from that repository to create a separate checkout in a persistent directory:

```sh
git worktree add --detach ../oso-pilot optout/sponsored-news-pilot
```

If you need a fresh checkout, have someone with the local branch export and share its commits:

```sh
git format-patch --stdout ba71f0fe091f8d511916cfbdb0e83e7eee990114..optout/sponsored-news-pilot > oso-pilot.patch
```

Fetch the exact oso base commit from the app repository and apply the shared patch:

```sh
git init oso-pilot
git -C oso-pilot fetch --depth=1 https://github.com/v10l4c3um/eurosky-social-app-optout.git ba71f0fe091f8d511916cfbdb0e83e7eee990114
git -C oso-pilot switch -c optout/sponsored-news-pilot FETCH_HEAD
git -C oso-pilot am /path/to/oso-pilot.patch
```

### Start the publisher and the oso web app

In terminal 1, run these commands from the root of `sgl-poc`. If the standalone demo is running, it already serves the publisher on port 4174.

```sh
npm ci
npm run build && npm run start:publisher
```

In terminal 2, run these commands from the root of the `oso-pilot` checkout. Run the install in a normal local shell so the postinstall step generates the translation catalogs. Keep `node_modules` inside this checkout because Expo loads locale files from it at startup.

```sh
pnpm install --frozen-lockfile
EXPO_PUBLIC_SPONSORED_NEWS_PILOT=true \
  EXPO_PUBLIC_SPONSORED_PUBLISHER_ORIGIN=http://127.0.0.1:4174 \
  pnpm web --port 8086 --localhost
```

Once Expo prints `Waiting on http://localhost:8086`, open the [Field Notes newsroom](http://localhost:8086/news/field-notes) for three sponsored demo posts and two fallback examples. The [Nieuws pilot](http://localhost:8086/news/explore) also shows the three offers under **Gesponsord**. Both pages work without signing in. The mock publisher serves the same icon and text, image banner, or sandboxed HTML banner on both the post preview and the unlocked article. The HTML demo uses a static fallback in the native app.

Select a sponsored article link to open the article and confirm one simulated billable view. Click the ad panel to visit the mock advertiser. Advertiser visits create no billable article opens. The count appears at [the publisher's pilot ledger](http://127.0.0.1:4174/pilot/ledger). Publisher access and the ledger reset on restart.

If the page stays on the oso logo, check the Expo terminal for locale errors. Run `pnpm install --frozen-lockfile` with `CI` unset in the oso checkout, verify that `node_modules` is a directory in that checkout, then restart Expo and reload the page.

### Sponsored-access discovery contract

A client can use this v1 draft with an ordinary AT Protocol external link card:

1. For a configured publisher origin, fetch `/.well-known/sponsored-access`. The JSON response is `{"version":1,"endpoint":"/pilot/offers"}`. Resolve the endpoint against the original publisher origin and reject cross-origin endpoints.
2. POST JSON to that endpoint with `articleUrl` (the original external card URL) and `formats` (supported formats such as `["image"]`). Send neither cookies nor reader identifiers. The publisher returns HTTP 204 if there is no compatible active sponsorship.
3. A filled response contains `articleUrl`, `id`, `expiresAt` (Unix milliseconds), `advertiser: {name, url}`, `creative: {format, version, url}`, and `redemptionUrl`. Validate the origin and expiry. The creative and redemption URL belong to the publisher origin. The advertiser URL is a separate HTTPS destination. Loopback HTTP is supported for this demo.
4. After the creative loads, replace the thumbnail in the client only. Preserve the original card title, description, and destination. Use the advertiser URL for ad clicks and a separate sponsored-access action for redemption. Invalid, expired, or unavailable offers leave the original card visible.

The oso pilot performs the lookup on visible web News preview cards. Its Field Notes route includes filled offers, an unfilled publisher article, and an article from an origin outside the pilot. Clients can implement just the image format. No post changes or custom Lexicon are required.
