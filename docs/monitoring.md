# Monitoring

`GET /api/health` returns `{"status":"ok"}` and nothing else. It does not read the database, the environment, or a claim file. The response sets `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`. The same noindex header is already set for every path in `next.config.mjs`.

This document does not create an account or turn a product on. The maintainer does the steps below.

## Vercel logs

1. Open [vercel.com](https://vercel.com) and select the Politidex project.
2. Open **Logs**. That view is included with the project. It shows runtime requests and errors for the deployment that is receiving traffic.
3. Filter by the path `/api/health` after the route is deployed, to confirm the check is reaching Production.
4. Do not enable a paid Observability plan from this page unless you decide to buy one. The Logs view is enough to see whether the app is answering.

## Uptime check

Use any free HTTP monitor. UptimeRobot’s free plan is one that can do this. The steps are the same on a similar service.

1. Create the account yourself at [uptimerobot.com](https://uptimerobot.com). This repository does not sign up.
2. Add a monitor. Type: HTTP(s). URL: `https://www.politidex.icu/api/health`.
3. Interval: 5 minutes is enough on the free plan.
4. Alert contact: `editor@politidex.icu`.
5. Optional keyword: `ok`. The body is only `{"status":"ok"}`.
6. Do not send request headers that contain a secret. The route does not need one.
7. Save the monitor. A failure means the deployment did not return that body. It does not mean a particular fact changed.

Do this after `/api/health` is in the Production deployment. Until then the URL 404s.
