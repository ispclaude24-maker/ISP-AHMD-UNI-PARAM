# LedgerLens expo site

Live: https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/ (the root redirects here)

| Page | What it covers |
|---|---|
| `index.html` | One-sentence pitch, the 3D ledger of a real synthetic run, screenshots, team and booth |
| `how.html` | The finance task in plain words, the agent's six steps, its data and tools, where a person decides |
| `try.html` | The lender prototype as a live sandbox, and a real run from input to report |
| `trust.html` | Tests, measured speed, cost estimate, known failure modes, controls, disclaimer |
| `team.html` | Team, repository, poster, slides, contact, QR code |
| `login.html` | Sign in and sign up with Supabase Auth (email and password) |

The 3D chart uses three.js from jsDelivr; without WebGL it falls back to a table.
Fonts come from Google Fonts. No build step: open the pages through any static server.

## Connect Supabase sign-in

1. Create a project at supabase.com.
2. In Authentication > Sign In / Providers, keep Email enabled.
3. In Authentication > URL Configuration, set the Site URL to
   `https://ispclaude24-maker.github.io/ISP-AHMD-UNI-PARAM/site/` and add it to the redirect URLs.
4. In Project Settings > API, copy the Project URL and the anon (publishable) key into `js/config.js`.
   Never put the service_role key in this repository.

Until `js/config.js` is filled in, the login page says sign-in is not connected and sends nothing.

## Still to fill in

The booth number and contact email are dashed placeholders (`class="fill"`).

## Demo video

`media/demo.mp4` is a 44-second silent recording of the live site, made by `media/record.mjs`
(puppeteer-core with Chrome, plus ffmpeg). To re-record after changing the site, for example
once the booth number is filled in:

    node site/media/record.mjs demo.webm <path to ffmpeg>
    ffmpeg -i demo.webm -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart -an site/media/demo.mp4
