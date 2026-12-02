/* Oscar Club — where the site finds its backend: the content API (backend/ in the repo), deployed on its own host.
   The bar's content that changes comes from there as each page loads.

   The live backend, on Northflank (#53; backend/ARCHITECTURE.md, "Deploying it"): its base URL, https, no trailing
   slash. It lists the site's address in its CORS_ORIGINS, so only pages on oscarclubsofia.com may read it. `npm run
   package` refuses to build the upload unless this is an https address other than localhost. Were it empty, the
   pages would ask nothing of anyone: each part that shows the backend's content would say it isn't available and give
   the reservation phone.

   To try the site against a backend on this machine, write its address here (e.g. 'http://localhost:3000', with
   CORS_ALLOW_LOCALHOST=true in that backend's .env) and don't commit it. The tests point the pages at backends of
   their own with window.OC_API, set before this file runs (see js/main.js); there is no URL parameter for it, so
   nobody can point the live site somewhere else. */
window.OC_BACKEND = 'https://site--oscar-backend--79gq9g7krjcc.code.run';
