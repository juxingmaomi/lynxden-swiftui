from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
target = root / 'Resources' / 'PreviewSite' / 'preview'
for name in ('app.mjs', 'source.mjs', 'preview.css'):
    shutil.copy2(root / 'Preview' / name, target / name)
