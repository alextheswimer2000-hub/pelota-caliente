#!/usr/bin/env python3
"""Genera índices ligeros y calendarios JSON por día para la página de marcadores."""
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path("datos/partidos")
MADRID = ZoneInfo("Europe/Madrid")
SOURCES = {
    "football-data": Path("datos_deportivos.json"),
    "bdfutbol": Path("datos_futbol_espanol.json"),
}


def day_key(raw):
    try:
        value = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        if value.tzinfo is None:
            value = value.replace(tzinfo=MADRID)
        return value.astimezone(MADRID).date().isoformat()
    except (TypeError, ValueError):
        return None


def main():
    for source, source_path in SOURCES.items():
        if not source_path.exists():
            continue
        document = json.loads(source_path.read_text(encoding="utf-8"))
        grouped = {}
        for match in document.get("partidos", []):
            key = day_key(match.get("fecha"))
            if key:
                grouped.setdefault(key, []).append(match)
        output_dir = ROOT / source
        output_dir.mkdir(parents=True, exist_ok=True)
        for key, matches in grouped.items():
            payload = {
                "ultima_actualizacion": document.get("ultima_actualizacion"),
                "proveedor": document.get("proveedor"),
                "fecha": key,
                "partidos": matches,
            }
            (output_dir / f"{key}.json").write_text(
                json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
        index = {
            "ultima_actualizacion": document.get("ultima_actualizacion"),
            "proveedor": document.get("proveedor"),
            "dias": sorted(grouped),
        }
        (output_dir / "index.json").write_text(
            json.dumps(index, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        print(f"{source}: {len(grouped)} días · {sum(map(len, grouped.values()))} partidos")


if __name__ == "__main__":
    main()
