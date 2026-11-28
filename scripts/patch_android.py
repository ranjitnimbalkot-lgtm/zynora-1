"""Idempotently add release signing config to the generated Capacitor Android project."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GRADLE = ROOT / "frontend" / "android" / "app" / "build.gradle"

SIGNING = """    signingConfigs {
        release {
            if (project.hasProperty("zynoraKeystoreFile")) {
                storeFile file(project.property("zynoraKeystoreFile"))
                storePassword project.property("zynoraKeystorePassword")
                keyAlias project.property("zynoraKeyAlias")
                keyPassword project.property("zynoraKeyPassword")
            }
        }
    }
"""

if not GRADLE.exists():
    raise SystemExit(f"Android project not generated yet: {GRADLE}")

text = GRADLE.read_text()
if "zynoraKeystoreFile" in text:
    print("Release signing config already present.")
else:
    marker = "    buildTypes {"
    if marker not in text:
        raise SystemExit("Could not find buildTypes block in generated build.gradle")
    text = text.replace(marker, SIGNING + marker, 1)
    build_types_idx = text.find(marker)
    release_marker = "        release {\n"
    idx = text.find(release_marker, build_types_idx + len(marker))
    if idx == -1:
        raise SystemExit("Could not find release build type")
    insert_at = idx + len(release_marker)
    text = text[:insert_at] + '            if (project.hasProperty("zynoraKeystoreFile")) {\n                signingConfig signingConfigs.release\n            }\n' + text[insert_at:]
    GRADLE.write_text(text)
    print("Added release signing configuration to", GRADLE)
