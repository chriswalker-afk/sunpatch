"""Copy the static game into a clean, GitHub Pages-ready directory."""
from pathlib import Path
import shutil
ROOT = Path(__file__).resolve().parents[1]
out = ROOT / "dist"
if out.exists():
    shutil.rmtree(out)
out.mkdir()
for name in ("index.html", "shop.html", "storefront.css", "storefront.js", "navigation.js", "progress.js", "keepsakes.js", "sound.js", "completions.js", "onboarding.js", "version.js", "styles.css", "scene.js", "visits.js", "customers.js", "percentage-engine.js", "pricing-policies.js", "visit-pricing.js", "transactions.js", "inventory.js", "economy.js", "economy-demo.js", "customer-generator.js", "community.js", "campaign.js", "campaign-save.js", "calculator.js", "tutorial.js", "training-shifts.js"):
    shutil.copy2(ROOT / name, out / name)
shutil.copytree(ROOT / "assets", out / "assets")
(out / ".nojekyll").touch()
print("Built dist/")
