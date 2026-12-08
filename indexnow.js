// Tells Bing, Yandex and other IndexNow engines that the sitemap's pages changed. Run after a deploy:  node indexnow.js
// The key is public by design: it is served at https://ads2am.com/f837103186992259f6231606ed27d9b7.txt
const fs = require("node:fs");
const KEY = "f837103186992259f6231606ed27d9b7", HOST = "ads2am.com";
const urlList = [...fs.readFileSync(__dirname + "/site/sitemap.xml", "utf8").matchAll(/<loc>([^<]+)/g)].map(m => m[1]);
fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }) })
  .then(r => console.log("IndexNow", r.status, urlList.length, "urls"));
