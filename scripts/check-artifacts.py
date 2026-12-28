"""Keep diagnostics limited to generated synthetic UI evidence; no APK/env/key."""
import sys
from pathlib import Path

root = Path(sys.argv[1])
allowed = {".png", ".jpg", ".jpeg", ".xml", ".json", ".txt", ".log"}
if root.is_symlink():
    raise SystemExit("Diagnostic root symlink rejected")
if root.exists():
    for path in root.rglob("*"):
        if path.is_symlink() or (path.is_file() and (path.suffix.lower() not in allowed or path.name.startswith("."))):
            raise SystemExit("Unexpected diagnostic file type; refusing artifact upload")
print("Diagnostic paths verified (type/symlink gate; synthetic fixtures only).")
