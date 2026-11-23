# AT Protocol development references

Reviewed on 23 November 2026.

## Start here

- Learn how identities, Personal Data Servers (PDSs), and application services work together. [Understanding Atproto](https://atproto.com/guides/understanding-atproto)
- Browse starter projects by use case and check which SDKs support your runtime. [Tutorials](https://atproto.com/guides/tutorials) · [SDKs](https://atproto.com/sdks) · [Cookbook](https://github.com/bluesky-social/cookbook)
- For a worked example of an independent social app with sign-in, a custom record type, and network sync, see Statusphere. [Tutorial](https://atproto.com/guides/statusphere-tutorial) · [Source code](https://github.com/bluesky-social/statusphere-example-app)

## Implementing a feature

| Area | What to look up | Official references |
| --- | --- | --- |
| Identity and hosting | Use the DID as the stable account identifier and discover the account's PDS from its DID document. | [Identity guide](https://atproto.com/guides/identity) |
| Sign-in and permissions | Use AT Protocol OAuth for user sign-in. Choose the scopes needed for the feature and use an OAuth SDK for the target runtime. | [About OAuth](https://atproto.com/guides/about-oauth) · [Permissions](https://atproto.com/specs/permission) |
| Reads and writes | User records live on their PDS. Application services such as Bluesky's AppView provide aggregated views, such as threads and timelines. | [Reads and Writes](https://atproto.com/guides/reads-and-writes) · [Bluesky HTTP API](https://endpoints.bsky.app/) |
| Record and API schemas | Lexicons describe records and API operations. XRPC defines how those operations are called over HTTP. | [Lexicons](https://atproto.com/guides/lexicon) · [HTTP API (XRPC)](https://atproto.com/specs/xrpc) |
| Network sync | If the feature needs to collect records across accounts, explore the available sync mechanisms. | [Sync guide](https://atproto.com/guides/sync) |

Waag describes oso.social as an AT Protocol service and a PDS option. Once the feature is defined, verify its end-to-end flow with an oso.social account, including sign-in or writes if the feature needs them. [Waag's overview of oso.social](https://waag.org/en/article/waag-building-open-socials-ososocial/) · [Waag's overview of the Atmosphere](https://www.waag.org/en/article/open-socials-waag-researches-fediverse-and-atmosphere/)

## Local copy of the official docs

The initial checkout uses [upstream commit `c3fb2df`](https://github.com/bluesky-social/atproto-website/commit/c3fb2df28fbae30826f4a429b5029a2f9b6ad3b9). Upstream license files are included in the checkout. The `.references/` directory is ignored by this project's Git repository.

To fetch a local copy from the root of a fresh project checkout, run:

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/bluesky-social/atproto-website.git .references/atproto-website
git -C .references/atproto-website sparse-checkout set --skip-checks 'src/app/[locale]/docs' 'src/app/[locale]/guides' 'src/app/[locale]/specs' 'src/app/[locale]/sdks'
```

Under `.references/atproto-website/src/app/[locale]/`, the English guides and specifications are in `en.mdx` files, and the SDK overview is in `sdks/page.mdx`. To refresh an existing checkout, run `git -C .references/atproto-website pull --ff-only`.
