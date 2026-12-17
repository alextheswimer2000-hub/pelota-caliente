import json
import feedparser
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

FUENTES = [

FUENTES = [
    ("Marca España", "https://e00-marca.uecdn.es/rss/futbol/primera-division.xml"),
    ("AS", "https://feeds.as.com/mrss-s/pages/as/site/as.com/section/futbol/"),
    ("Mundo Deportivo", "https://www.mundodeportivo.com/rss/futbol.xml"),

    ("Premier League - BBC", "https://feeds.bbci.co.uk/sport/football/premier-league/rss.xml"),
    ("Premier League - Sky", "https://www.skysports.com/rss/11661"),
    ("Premier League - Marca", "https://e00-us-marca.uecdn.es/rss/soccer/premier-league.xml"),

    ("Liga Argentina", "https://e00-us-marca.uecdn.es/rss/soccer/argentina.xml"),
    ("Liga MX", "https://e00-us-marca.uecdn.es/rss/soccer/liga-mx.xml"),
]


noticias = []
vistos = set()

for medio, url in FUENTES:
    feed = feedparser.parse(url)

    for entrada in feed.entries[:15]:
        titulo = entrada.get("title", "").strip()
        enlace = entrada.get("link", "").strip()

        if not titulo or not enlace or enlace in vistos:
            continue

        vistos.add(enlace)

        fecha = entrada.get("published", "")
        try:
            fecha = parsedate_to_datetime(fecha).astimezone(timezone.utc).isoformat()
        except Exception:
            fecha = datetime.now(timezone.utc).isoformat()

        noticias.append({
            "titulo": titulo,
            "medio": medio,
            "enlace": enlace,
            "fecha": fecha
        })

noticias.sort(key=lambda x: x["fecha"], reverse=True)

datos = {
    "ultima_actualizacion": datetime.now(timezone.utc).isoformat(),
    "noticias": noticias[:40]
}

with open("noticias.json", "w", encoding="utf-8") as archivo:
    json.dump(datos, archivo, ensure_ascii=False, indent=2)

print(f"Se han recopilado {len(noticias[:40])} noticias.")
print(print(f"Noticias con fotografía: {sum(1 for n in noticias[:40] if n['imagen'])}")