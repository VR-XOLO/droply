# Deploying Droply

The site runs on Vercel, the API on Render and the database on MongoDB Atlas. Both hosts read their settings from `client/vercel.json` and `render.yaml`. You need a GitHub repository with this code, and accounts on all three services.

The site and the API each need the other's address, so pick the Vercel project name first. This guide uses `droply-send` and `droply-send-api`.

## 1. API on Render

1. In the Render dashboard, choose **New**, then **Blueprint**, and select the repository.
2. Render asks for these values:
   - `TRUSTED_PROXIES`: start with `2`. Step 4 checks it.
   - `GEMINI_API_KEY`: optional, see step 5. Leave it empty for now.
   - `MONGODB_URI`: your Atlas connection string, including `/droply`. Use a separate database user for production.
   - `CLIENT_ORIGIN`: `https://droply-send.vercel.app`, with no slash at the end.
3. Create it. The first deploy fails until step 2 below is done, because Atlas refuses unknown addresses.

`render.yaml` uses the Singapore region, the closest to an Atlas cluster in Mumbai. The region cannot be changed later, so edit it first if your cluster is elsewhere.

## 2. Let Render reach Atlas

1. On the Render service page, open **Connect**, then **Outbound**, and copy the address ranges.
2. In Atlas, open **Network Access** and add each range.
3. Back on Render, choose **Manual Deploy** and wait until the service is live.

Other Render customers in the same region share these ranges, so the database password still has to be strong.

## 3. Site on Vercel

1. In Vercel, choose **Add New**, then **Project**, and import the repository. If Vercel lists several applications, choose **client** only. The root directory must be `client`.
2. Set the project name you chose for `CLIENT_ORIGIN`.
3. Add the environment variable `VITE_API_URL` with the API address, for example `https://droply-send-api.onrender.com`.
4. Deploy.

If Vercel gives you a different address than you expected, update `CLIENT_ORIGIN` on Render to match. Preview deployments have their own addresses, so they cannot use the API unless you add those too, separated by commas.

## 4. Check it

```bash
npm run check:deploy -- https://droply-send-api.onrender.com https://droply-send.vercel.app
```

It changes nothing and says how to fix whatever is wrong. It calls Cloudflare to find your public IP address, which it compares with the one the API sees.

**`TRUSTED_PROXIES` will probably need adjusting.** Render does not document how many proxies sit in front of a service. If the number is too low, all visitors share one rate limit. If it is too high, anyone can dodge the limit. Change it on Render as the check suggests, and repeat until it passes.

Then send a file between two different networks, for example a computer on Wi-Fi and a phone on mobile data.

## 5. Turn on AI descriptions (optional)

1. Create a key at https://aistudio.google.com/apikey.
2. On Render, open the service, then **Environment**, and add `GEMINI_API_KEY`. A service created before this setting existed does not ask for it, so add it by hand.
3. Save and wait for the new deploy. New shares now offer **Suggest with AI**.

Remove the key, or set `AI_DAILY_LIMIT` to `0`, to switch it off. Sharing is not affected.

| Setting | Default | Purpose |
|---|---|---|
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | The model to use |
| `AI_DAILY_LIMIT` | `100` | Requests a day, for everyone together |

Google's terms as checked on 2026-12-24 ([terms](https://aistudio.google.com/docs/terms), [pricing](https://aistudio.google.com/docs/pricing)):

- On the free plan Google may use what is sent to improve its products, and people may read it. The site says so before anything is sent. On a paid plan it does not.
- Only the paid plan may be offered to people in the European Economic Area, the UK or Switzerland. The site asks people to confirm they are elsewhere, but cannot check it.
- Users must be 18 or older, and the service is meant for professional or business use, not consumer use. Read the terms before promoting a public site.

If AI always fails, look for `Gemini request failed` in the Render log. Status 400 or 403 usually means a wrong key, 404 a wrong model name and 429 that Google's own limit was reached.

## Good to know

- Render's free plan sleeps after 15 minutes without traffic and takes about a minute to wake. The site tells people when this happens. An open share keeps the server awake.
- Keep it to one instance. Connections are tracked in memory.
- Changing `VITE_API_URL` needs a new Vercel deployment, because it is built into the site.
- Logs contain route patterns, status codes and timings, but no IP addresses, share ids or tokens. Render keeps its own access records.
