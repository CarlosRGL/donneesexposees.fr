"""Régénère data/cnil.json et data/cnil-stats.json depuis le CSV de la CNIL passé en argument."""
import json
import sys
from pathlib import Path
from collect import parse_cnil

counts, stats = parse_cnil(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
Path("data/cnil.json").write_text(json.dumps(counts, indent=2))
Path("data/cnil-stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=1))
print(len(counts), "mois,", sum(counts.values()), "notifications,", len(stats), "années")
