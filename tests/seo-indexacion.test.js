const test=require("node:test");const assert=require("node:assert");const fs=require("node:fs");const path=require("node:path");const root=path.join(__dirname,"..");const read=n=>fs.readFileSync(path.join(root,n),"utf8");
test("SEO marca pelotacaliente: identidad, sitemap y robots indexables",()=>{
 const idx=read("index.html");
 assert.ok(idx.includes('"alternateName": ["pelotacaliente", "pelotacaliente.es"]'),"alias de marca de una palabra");
 assert.ok(idx.includes("https://www.instagram.com/pelotacaliente.es/"),"sameAs Instagram");
 assert.ok(idx.includes("https://www.tiktok.com/@pelotacaliente.es"),"sameAs TikTok");
 assert.ok(idx.includes('rel="canonical" href="https://pelotacaliente.es/"'));
 assert.ok(idx.includes('name="robots" content="index,follow'));
 const sm=read("sitemap.xml");
 assert.ok(sm.includes("<loc>https://pelotacaliente.es/</loc><lastmod>"),"sitemap con lastmod");
 assert.ok(!sm.includes("404.html")&&!sm.includes("crear-partida.html"),"noindex fuera del sitemap");
 const robots=read("robots.txt");
 assert.ok(robots.includes("Allow: /")&&robots.includes("Sitemap: https://pelotacaliente.es/sitemap.xml"));
});
