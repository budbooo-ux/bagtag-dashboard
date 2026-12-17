# BagTag Command Center

## Refreshing the data

All numbers come from `public/data.json`. To refresh, replace that file with new
data in the same shape and push; Vercel redeploys and the page shows it. No code
changes are needed.

- `refreshDate`, `dataRange`, `igFollowers`, `igFollowersAsOf`: header and KPI labels
- `ads`: one row per day per campaign (`date`, `account`, `campaign`, `spend`, `impressions`, `lc`, `ctr`, `cpc`)
- `ig`: one row per day (`d`, `reach`, `interactions`, `likes`, `shares`, `saves`, `nf`)

To load from somewhere else later (for example a Vercel function at `/api/data`),
set the `VITE_DATA_URL` environment variable; the response must use the same shape.
