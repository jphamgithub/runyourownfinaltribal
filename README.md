# Run Your Own Final Tribal

A 3D Survivor-style final tribal council for your league, at **runyourownfinaltribal.com**. Anyone with an account can host a **vote** with its own name (for example "O'Connor Sponsored Survivor 2027") and share its join code. Players join with the code and land on the jury. Votes are private: you only see the ones you've joined or host, and visitors who aren't logged in see nothing but the island. The host seats the Final 4, jurors question them and vote on a parchment, and when the host ends the vote everyone gets the results by email.

## How a vote runs

1. **Sign up.** Players pick a username, the name on their avatar, an email (used only for results) and a password. They design their avatar (build, skin, hair, hair colour) and then **win the fire-making challenge** to finish signing up. They can replay the challenge any time for the leaderboard.
2. **Someone hosts a vote.** In **My votes**, under **Host your own vote**, give it a name. It gets a 6-character join code. Each account can host up to 5 open votes at a time.
3. **Players join.** In **My votes**, enter the code. Everyone starts on the jury, and people can belong to several votes and switch between them.
4. **Host seats the Final 4.** **Host controls**, then **Seating**, then **Move to Final 4**. Members can be moved back to the jury, removed, or added straight from the list of site members. Empty hot seats show a stand-in host avatar.
5. **Finalists** write their case, which shows on the plaque above their seat, and answer jury questions.
6. **Jurors** each ask one question (to all of the Final 4, or to one finalist), read the cases and answers, then **Ready to vote**. They write on the parchment and pick the official name from the dropdown. Votes are final.
7. **Host ends the vote.** **End vote & email results** closes voting, reveals the votes to everyone (**Read the votes** reads them one at a time) and emails the winner and tally to every member. **Resend results email** is there if needed.

Every vote keeps its own jury, Final 4, questions and results, so past years stay viewable from **My votes** or the picker in the top bar. Site admins (`ADMIN_USERNAME`) can see and host every vote.

## Files

| File | What it does |
|---|---|
| `server.js` | Express server: database, accounts, votes, email |
| `public/engine.mjs` | All the game rules, shared by the server and the preview |
| `public/ops-sim.mjs`, `public/ops.mjs`, `ops-server.js` | Pocket Ops: the match rules, bots and maps (shared), the phone client, and the online rooms |
| `public/app.js` | The 3D world (three.js), avatars, fire-making challenge and every screen |
| `public/index.html`, `public/style.css` | Page shell and styles |
| `render.yaml` | One-step free setup on Render |
| `build-preview.js` | Builds `preview.html`, a one-file demo that runs without a server |

## Put it online for free (about 15 minutes)

You need three free accounts: **GitHub** (holds the code), **Turso** (the database) and **Render** (runs the site).

1. **Database (Turso).** Sign up at turso.tech and create a database; any name works, e.g. `tribal`. On the database's page, copy its **URL** (it starts with `libsql://`) and create a **token**, then copy that too.
2. **Code (GitHub).** Create a new repository and upload everything inside this folder (drag the files onto the repo page). Make sure `render.yaml`, `server.js`, `package.json` and the `public` folder are at the top level.
3. **Site (Render).** Sign up at render.com with your GitHub account. Choose **New → Blueprint** and pick the repo. Render asks for a few values:
   - `DATABASE_URL` and `DATABASE_AUTH_TOKEN`: the two values from Turso
   - `ADMIN_USERNAME`: the username you're about to sign up with
   - `SITE_URL`: leave it blank for now, and fill it in with your site address afterwards (it goes in the results email)
   - the `SMTP_` and `MAIL_FROM` email settings: leave them blank for now
4. Click **Apply**. When the deploy finishes, Render shows your address, like `https://runyourownfinaltribal.onrender.com`. Open it, sign up with your admin username, start a vote and send your friends the link and the join code.

**About the free plan:** the free server goes to sleep after 15 minutes without visitors, and the next visit takes about a minute to wake it up. Nothing is lost, because everything is stored in Turso. A paid Render plan removes the wait.

**Your own domain (optional):** Render's free plan doesn't support custom domains. To use runyourownfinaltribal.com, upgrade the service to a paid plan, then add the domain under **Settings → Custom Domains** and copy the DNS records it shows into your domain registrar.

**Results emails (optional):** sign up with an email service (Postmark, SendGrid, Mailgun, Amazon SES, or a Gmail app password). Put its SMTP host, username and password in Render's environment settings, plus a `MAIL_FROM` address. Without these, everything else still works, but **End vote** says that no emails went out.

## Run it on your computer

```bash
npm install
ADMIN_USERNAME=yourname npm start      # then open http://localhost:3000
```

Without `DATABASE_URL`, the data is saved in a local file at `data/survivor.db` (or wherever `DATA_DIR` points). That's also fine on a paid host with a persistent disk.

## Good to know

- Passwords are hashed with bcrypt. Sessions use an httpOnly cookie that lasts 30 days, and login and sign-up attempts are rate-limited. Players can log in with their username or email.
- Votes stay sealed (nobody can see them, the host included) until they're revealed. The reveal and the email never say which juror voted for whom.
- The fire-making challenge is a fun gate, not a security check: someone determined could skip it with developer tools.
- There's no "forgot password" yet. Someone who is locked out can make a new account, and the host removes the old one from the vote.
- The avatars are built from simple shapes in code. More detailed characters need artist-made 3D models.
- Three.js and the fonts load from public CDNs (jsDelivr and Google Fonts).
