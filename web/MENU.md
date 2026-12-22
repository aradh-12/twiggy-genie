# Twiggy Genie · Menu API

Use Node 24. From web, run npm ci. If the local catalogue is missing, extract the official v1 archive outside Git, then run node scripts/seed-menu.mjs /absolute/path/to/twiggy_genie_v1. The seed refuses to overwrite existing data. The deployment build needs the same seed or a persistent database before serving traffic.

Run node --test tests/menu.test.mjs, npm run lint, npm run build, then npm run dev.
Try /api/menu?city=Bengaluru&restaurant=R001&q=Chicken&veg=true and expect zero dishes.
City defaults to Bengaluru. Omit restaurant to use the first in the city. A mismatched restaurant gets 404. Search is a case-insensitive substring of at most 100 characters. veg accepts true or false. The API returns one menu and the restaurant options for that city.

The browser sends filters to the server. The server reads the local catalogue, indexes dishes by restaurant and projects selected fields. Menu descriptions are excluded. This preview does not enforce checkout, allergy or user authorization policies. Closed restaurants remain browsable. Preparation minutes exclude travel. No AI key is used for browsing.

AI usage log — ChatGPT assisted with the prototype, menu endpoint, test suite and setup scripts. Record your own verification and any changes before submission.
