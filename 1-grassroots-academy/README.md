# Grassroots Academy (lesson site)

    node server.js        # then open http://localhost:3000

Works with no setup: a checklist lesson. Onshape opens in its own window on the right; you tick each "double-check" box before moving on.

Optional "Verify in Onshape": copy `.env.example` to `.env`, add API keys from
https://dev-portal.onshape.com/keys, restart, paste a document URL. Calls are cached for 3 s.

Edit steps in `public/lessons.json`. The "done" names map to checks in `public/app.js`.

## Python version
`python server.py` does the same job as `node server.js` (standard library only, Python 3.9+).
