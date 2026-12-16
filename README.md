# Update Desk — deploy

## Structure
```
index.html      — the tool itself (frontend)
api/chat.js     — server-side proxy that holds the Anthropic API key (streams the answer)
vercel.json     — lets api/chat.js run up to 300 seconds
package.json
```

The frontend never talks to Anthropic directly — it calls `/api/chat` on your own domain, and that serverless function attaches the real API key server-side. The key never reaches the browser or the page source, so it's safe to share this tool with your team.

## Deploy via GitHub + Vercel

1. **Push to GitHub**
   ```bash
   cd update-desk
   git init
   git add .
   git commit -m "Update Desk"
   git branch -M main
   git remote add origin https://github.com/<your-username>/update-desk.git
   git push -u origin main
   ```

2. **Import into Vercel**
   - Go to [vercel.com/new](https://vercel.com/new), pick "Import Git Repository", select this repo.
   - Framework preset: "Other" (no build step needed).
   - Don't deploy yet — first add the environment variable below.

3. **Add your API key**
   - In the Vercel project → Settings → Environment Variables, add:
     - Key: `ANTHROPIC_API_KEY`
     - Value: your Anthropic API key (from [console.anthropic.com](https://console.anthropic.com))
   - Apply to Production (and Preview if you want PR previews to work too).

4. **Deploy**
   - Click Deploy. You'll get a URL like `update-desk.vercel.app` — that's the link to share with the team.

## Updating later
Any time you change `index.html` (design tweaks, prompt tweaks, etc.), just commit and push — Vercel redeploys automatically. The API key stays in Vercel's settings and never needs to touch the repo.

## How long articles work
- Every request is streamed, so Vercel no longer cuts a slow answer off with a 504.
- Busy/timeout errors (429, 5xx, 529) are retried automatically; a stream that breaks mid-answer is continued from where it stopped.
- Images go to the model as short stubs (`ud:img/3`) and the original `<img>` tags are put back afterwards — the model no longer copies long src/srcset values or base64 images.
- Articles over ~1,200 words are refreshed in two steps: one fact-check pass over the whole text (with web search), then only the parts that need changes (~700 words each) are edited, three at a time, without web search. Each edited part is checked (embeds, images, links, no missing text); a part that fails twice is left untouched and its changes are listed in the yellow bar for manual editing.

## Time and leftover markers
- Every refresh starts with a TIME CHECK: the tool works out when the story happened (the optional "Originally published" date, the dates inside Instagram/X embeds, the text, or a web search) and, if it was more than about four weeks ago, turns "recently / this week / today" and present-tense narration into real dates and past tense, in the headline too.
- Word and Google Docs comment markers (`[MCGG1]`, `[a]` …) are removed from the pasted text, and copying out of the result keeps links exactly as written, so nothing ends up linking to update-desk.vercel.app.

`vercel.json` needs Fluid compute (on by default for projects created after April 2025). If a deploy fails with a maxDuration error, turn on Fluid compute in Project → Settings → Functions and redeploy.

## Cost note
Each "Refresh article" click is a real Claude API call (with web search) billed to whichever key you put in `ANTHROPIC_API_KEY`. Worth keeping an eye on usage in the Anthropic console if the whole team starts using this.
