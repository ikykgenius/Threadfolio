"""Build a reproducible unpacked-extension ZIP using only the standard library."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json
import tempfile

ROOT = Path(__file__).resolve().parents[1]

def build(output):
    files = sorted([*ROOT.glob("*.js"), *ROOT.glob("*.css"), ROOT / "studio.html",
                    ROOT / "manifest.json", ROOT / "LICENSE", *ROOT.glob("icons/*.png")])
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    required = {manifest["background"]["service_worker"], "studio.html",
                *manifest["content_scripts"][0]["js"], *manifest["icons"].values()}
    names = {p.relative_to(ROOT).as_posix() for p in files}
    if not required <= names:
        raise ValueError("Missing runtime files: " + str(required - names))
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        artifact = Path(tmp) / "build.zip"
        with ZipFile(artifact,"w") as archive:
            for path in files:
                name = path.relative_to(ROOT).as_posix()
                entry = ZipInfo(name,(2026,1,1,0,0,0))
                entry.external_attr = 0o100644 << 16
                entry.create_system = 3
                archive.writestr(entry,path.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=9)
        with ZipFile(artifact) as archive:
            assert archive.testzip() is None and set(archive.namelist())==names
        artifact.replace(output)
    print(f"Threadfolio {manifest['version']} — {output}")

if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output",type=Path,default=ROOT/"dist"/"Threadfolio.zip")
    build(parser.parse_args().output.resolve())
