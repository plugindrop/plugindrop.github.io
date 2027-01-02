"""Prepare the 2027-01-02 catalog corrections and bundle registrations."""

import argparse
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile


SORT_KEYS = (
    "XLN Audio RC-20 Retro Color",
    "Addictive Drums 2 Custom XL Collection",
    "Devastor 2",
    "Digitalis",
)
REJECTED = {
    "FUSION": (460.84, {"2026-12-18", "2026-12-19", "2026-12-24", "2026-12-26", "2026-12-27"}),
    "Black Octopus Emotional 2 Step Garage Vol 2": (665.08, {"2026-12-25", "2026-12-26", "2026-12-28"}),
}
BUNDLES = {
    "iZotope Music Production Suite 10": (
        "/product/81-Bundles/39-Effects-Bundles/18433-Music-Production-Suite-10", 799, None,
    ),
    "NI Komplete 26 Standard": (
        "/product/81-Bundles/97-Various-Category/17256-Komplete-26-Standard", 549, 274,
    ),
    "NI Komplete 26 Ultimate": (
        "/product/81-Bundles/97-Various-Category/17259-Komplete-26-Ultimate", 1249, 622,
    ),
}
OBSERVED_ON = "2027-01-02"


def repair(catalog):
    changes = []
    entries = {**catalog["plugins"], **catalog["bundles"]}
    for name in SORT_KEYS:
        history = entries[name]["history"]
        ordered = sorted(history, key=lambda row: row.get("date") or "")
        if ordered != history:
            history[:] = ordered
            changes.append(f"Sorted {name}")
    for name, (regular, dates) in REJECTED.items():
        for row in entries[name]["history"]:
            if row["date"] in dates and row.get("regular") == regular:
                row["regular_rejected"] = regular
                row["regular"] = None
                changes.append(f"Rejected regular price for {name} on {row['date']}")
    for name, (path, regular, sale) in BUNDLES.items():
        if name in entries:
            continue
        # Match catalog_growth.build_entry, with store and currency explicit.
        catalog["bundles"][name] = {
            "pb_url": path,
            "typical_regular": regular,
            "typical_sale": None,
            "all_time_low": None,
            "notes": f"validated bundle registration {OBSERVED_ON}",
            "category": None,
            "history": [{
                "date": OBSERVED_ON, "regular": regular, "sale": sale,
                "source": "live_check", "store": "plugin_boutique", "cur": "USD",
            }],
        }
        changes.append(f"Registered {name}")
    return changes


def write_atomic(path, catalog):
    # Keep the tracker's JSON format without importing its runtime setup.
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        staged = Path(stream.name)
    try:
        staged.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
        os.chmod(staged, path.stat().st_mode & 0o777)
        staged.replace(path)
    finally:
        staged.unlink(missing_ok=True)


def run(catalog_path, apply):
    original = catalog_path.read_bytes()
    catalog = json.loads(original)
    changes = repair(catalog)
    for change in changes:
        print(change)
    if apply and changes:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        backup = catalog_path.with_name(f"{catalog_path.name}.{stamp}.bak")
        with backup.open("xb") as stream:
            stream.write(original)
        write_atomic(catalog_path, catalog)
        print(f"Backup: {backup}")
    print(f"{len(changes)} changes ({'applied' if apply else 'dry run'})")


def main():
    site = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=site / "src/data/price_history.json")
    parser.add_argument("--affiliate-root", type=Path, default=site.parent.parent)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not args.apply:
        run(args.catalog, apply=False)
        return
    # The tracker and Wayback jobs must share this exact lock implementation.
    lock_file = args.affiliate_root / "price_catalog_lock.py"
    spec = importlib.util.spec_from_file_location("price_catalog_lock", lock_file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    with module.price_catalog_lock(args.catalog.resolve()):
        run(args.catalog, apply=True)


if __name__ == "__main__":
    main()
