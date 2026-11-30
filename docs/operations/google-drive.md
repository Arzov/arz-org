# Google Drive connector

Zorg ships no Google credentials. Each organization brings its own Google OAuth client, and every person then connects with their
own Google account, so Google decides which drives and files each person (and their agents) can reach.

## One-time setup (the instance owner, about 10 minutes)

The Google OAuth client is a server-wide setting, like publishing: only the owner of the Zorg instance (shown as **Owner** in Members) sees and changes it. Organization admins do not.

1. In [Google Cloud](https://console.cloud.google.com), create a project and enable the **Google Drive API**.
2. **OAuth consent screen:** choose **Internal** (Google Workspace). Internal apps need no Google verification and their tokens do not
   expire. Add the scope `https://www.googleapis.com/auth/drive`.
3. **Credentials → Create OAuth client → Web application.** Add the **authorized redirect URI** shown in Zorg
   (Connectors → Google Drive): `<address>/api/connections/google-drive/callback`. The address is the one you are using
   to open Zorg, so it follows where you sign in: add one URI per address people use (for example `http://localhost:3000`
   and your published address).
4. In Zorg, **Connectors → Google Drive**, paste the client ID and secret and save. Zorg asks Google whether it recognizes the
   client and refuses a wrong ID or secret. The secret is stored encrypted and is never shown again.
5. If your Workspace restricts third-party apps, a Workspace administrator must also mark the client as trusted
   (Admin console → Security → API controls).

Then everyone in the organization sees **Connect Google Drive** and signs in with their own account. Google always asks which account to use; once connected, **Change account** connects another one in its place.

## Operator default (optional)

Set `ZORG_GOOGLE_CLIENT_ID` and `ZORG_GOOGLE_CLIENT_SECRET` in the server environment to give every organization a default client.
An organization that adds its own client uses that one. Changing the client ID disconnects everyone who used the old one.

## Good to know

- **Accounts:** Shared drives exist only in Google Workspace. Personal Gmail accounts work for My Drive only if the app is
  *External*; an app in *Testing* has refresh tokens that expire after 7 days (people reconnect weekly), and a published external
  app with the full Drive scope needs Google's verification.
- **Reconnecting:** if Google revokes or expires a person's grant, their card shows *Reconnect needed*.
- **Storage:** refresh tokens are sealed with AES-256-GCM using a key derived from the server's authentication secret.
  Access tokens live only in memory.
- **Redirect address:** it must be exactly the one shown in Zorg, over HTTPS (or `http://localhost` for local use). Zorg
  uses the address the person signs in from, so it needs no setting per organization. Only an address this server is known
  to answer at is honored: `ZORG_BASE_URL` and the running publication (Publishing). Any other address falls back to
  `ZORG_BASE_URL`, and after Google the person returns to the same address they started from.
