# CHARGE TRADE LLC

Responsive company website built as a single HTML file. Open `index.html` directly, or serve this directory with any static web host.

- Company contact: wenziheng666@outlook.com
- Includes standalone `privacy.html` and `terms.html` pages, linked from the homepage.
- No build step or JavaScript dependencies. Google Fonts is optional; local fonts are used as fallback.

Before using the general policy for an actual game, supply and verify that game's data practices, SDK providers, retention periods, audience, and jurisdiction-specific disclosures. This website does not configure any game SDKs.

## GitHub Pages
In repository Settings → Pages, select Deploy from a branch, then `main` and `/ (root)`.

## TikTok Mini Games login

Deploy the repository to Vercel using the **Other** framework preset and the repository root.
The shared server-side route is `POST /api/tiktok-login?game=<slug>`.
For example, use the same HTTPS host with `game=dino-bastion` or `game=rune-dice`.
GitHub Pages serves the static site only.

In **Vercel → Project Settings → Environment Variables**, configure three variables per game.
For Dino Bastion:

- `TIKTOK_DINO_BASTION_CLIENT_KEY` and `TIKTOK_DINO_BASTION_CLIENT_SECRET`: the matching credentials from that game's TikTok Developer Portal application.
- `TIKTOK_DINO_BASTION_SESSION_SECRET`: an independent random signing secret, generated with `openssl rand -hex 32`.

For Rune Dice, use the `TIKTOK_RUNE_DICE_` prefix with that game's own credentials and signing secret.
Keep credentials in the hosting environment. Redeploy after configuring them.

Set each game's `authUrl` to its full HTTPS endpoint, including its `game` query parameter.
The game sends JSON `{"code":"<fresh code from TTMinis.game.login>"}`.
The response includes `open_id`, `sessionToken` and `expiresAt` (Unix milliseconds).
Codes are single use. On `401 code_rejected`, obtain a new code from TikTok.
Set the game's policy URLs in the TikTok Developer Portal and add the request host to the permitted network domains where required by the game configuration.

Use the pair `(game, open_id)` for player records. This endpoint does not link identities across games or developer accounts. The token expires after an hour. Any future protected API must verify the signature with that game's signing secret and enforce the issuer, audience, and expiry before trusting its subject. The exchange function does not persist player data or return TikTok access and refresh tokens.

[TikTok Mini Games silent login documentation](https://developers.tiktok.com/docs/en/silent-login)
