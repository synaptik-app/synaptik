# synaptik.app

The project's website: a home page and `/privacy`, plain HTML and CSS with no
build step and no scripts (#254). It loads nothing from other sites: the fonts
are served from `public/fonts/`, under the SIL Open Font License
(`public/fonts/LICENSE.txt`).

It is served by Cloudflare Workers static assets. `wrangler.jsonc` names the
Worker and the assets folder, and has no Worker script. Workers Builds deploys
it from this repository's `main`, with root directory `site` and no build
command. `public/_headers` sets the security headers.

Preview locally, from this folder:

```bash
npx wrangler dev        # as deployed, /privacy included
```

When behaviour changes, keep `public/privacy.html` in step with `PRIVACY.md`
(#257).
