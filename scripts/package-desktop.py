"""Package the production web build with a pinned Electron runtime for local playtests."""

import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
NAME = "Angry Potato"
BUNDLE_ID = "io.github.eevoskos.angrypotato"
ELECTRON = "45.5.0"
# From the v45.5.0 release's SHASUMS256.txt; pin the bytes, not just the URL.
DIGESTS = {
    "darwin-arm64": "00d345b061064de7e6e2c02bec7ffa1adb7ef488fe4b673bd8ad3e059a182245",
    "darwin-x64": "9ce4b0e25ce95e743b2d8f04ebfbfd76027060ff8b47829de22334fbdbdd4cc4",
    "win32-x64": "20155c8b8aa5b1f575f3757bdf21490e0bac2f19a65a26ce9ba99bcf9f2c69bd",
}


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True)


class WebBuild(HTMLParser):
    """Version and JS/CSS entry points from the web build being packaged."""
    def __init__(self, root):
        super().__init__()
        self.root = root
        self.paths = []
        self.label = ""
        self.version = ""
        self.feed((root / "index.html").read_text(encoding="utf-8"))
        if not any(p.endswith(".js") for p in self.paths):
            raise ValueError("Expected a production JS entry point. Build the game first.")
        if not re.fullmatch(r"v\d+\.\d+(?:\.\d+)?(?:-\d{8}T\d{6}Z)?", self.label) or not self.version:
            raise ValueError("Expected a versioned web build. Run npm run build first.")

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "script" and "src" in attrs:
            self.paths.append(attrs["src"])
        elif tag == "link" and attrs.get("rel") == "stylesheet":
            self.paths.append(attrs["href"])
        elif tag == "meta" and attrs.get("name") == "angry-potato-build":
            self.label = attrs.get("content") or ""
            self.version = attrs.get("data-package-version") or ""


def copy_game(web, target):
    target.mkdir()
    files = {Path("index.html")}
    for ref in web.paths:
        path = Path(ref.removeprefix("/"))
        if ":" in ref or ref.startswith("//") or path.is_absolute() or ".." in path.parts:
            raise ValueError(f"Non-local renderer entry point: {ref}")
        files.add(path)
    # Vite's chunks plus the assets explicitly shipped in public/. Never copy
    # the working tree, a profile, or old top-level bundles left in dist/.
    files.update(p.relative_to(web.root) for p in (web.root / "assets").rglob("*") if p.is_file())
    public = ROOT / "public"
    files.update(p.relative_to(public) for p in public.rglob("*") if p.is_file())
    for rel in files:
        if any(part.startswith(".") for part in rel.parts):
            continue
        dest = target / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(web.root / rel, dest)


def runtime_zip(work, target, archive):
    name = f"electron-v{ELECTRON}-{target}.zip"
    if not archive:
        archive = work / name
        url = f"https://github.com/electron/electron/releases/download/v{ELECTRON}/{name}"
        run("curl", "--fail", "--location", "--retry", "2", "--output", archive, url)
    digest = hashlib.sha256()
    with archive.open("rb") as src:
        for chunk in iter(lambda: src.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != DIGESTS[target]:
        raise ValueError(f"Checksum mismatch: expected the official {name}")
    return archive


def install_game(resources, web):
    (resources / "default_app.asar").unlink()
    app = resources / "app"
    app.mkdir()
    for script in ("main.cjs", "preload.cjs", "game-origin.cjs", "video.cjs"):
        shutil.copyfile(ROOT / "desktop" / script, app / script)
    (app / "package.json").write_text(json.dumps({
        "name": "angry-potato", "productName": NAME, "version": web.version, "main": "main.cjs",
    }, indent=2) + "\n")
    shutil.copyfile(ROOT / "LICENSE", app / "LICENSE.txt")
    copy_game(web, app / "game")


def build_mac(work, web, arch, archive):
    runtime = work / "runtime"
    run("ditto", "-x", "-k", archive, runtime)  # Preserve framework symlinks.
    volume = work / "volume"
    volume.mkdir()
    bundle = volume / f"{NAME}.app"
    # A fresh bundle directory gives Finder this build's creation date.
    # Electron's ZIP entry is dated January 1, 1980.
    bundle.mkdir()
    for entry in (runtime / "Electron.app").iterdir():
        entry.rename(bundle / entry.name)
    contents = bundle / "Contents"
    resources = contents / "Resources"
    (contents / "MacOS" / "Electron").rename(contents / "MacOS" / NAME)
    info_file = contents / "Info.plist"
    info = plistlib.loads(info_file.read_bytes())
    info.pop("ElectronAsarIntegrity", None)  # Refers only to the removed sample app.
    # macOS plist versions are numeric; the game and DMG carry the full playtest ID.
    numeric_version = web.version.split("-", 1)[0]
    info.update(CFBundleName=NAME, CFBundleDisplayName=NAME, CFBundleExecutable=NAME,
                CFBundleIdentifier=BUNDLE_ID, CFBundleIconFile="AngryPotato.icns", CFBundleVersion=numeric_version, CFBundleShortVersionString=numeric_version,
                LSApplicationCategoryType="public.app-category.action-games")
    info_file.write_bytes(plistlib.dumps(info))
    (resources / "electron.icns").unlink()
    shutil.copyfile(ROOT / "desktop" / "AngryPotato.icns", resources / "AngryPotato.icns")
    licenses = resources / "licenses"
    licenses.mkdir()
    shutil.copyfile(runtime / "LICENSE", licenses / "Electron-LICENSE.txt")
    shutil.copyfile(runtime / "LICENSES.chromium.html", licenses / "Chromium-LICENSES.html")
    install_game(resources, web)

    # Ad-hoc signature for testing locally, not a Developer ID distribution.
    run("codesign", "--force", "--deep", "--sign", "-", bundle)
    run("codesign", "--verify", "--deep", "--strict", bundle)
    (volume / "Applications").symlink_to("/Applications")
    image = work / f"Angry-Potato-{web.label}-macOS-{arch}.dmg"
    run("hdiutil", "create", "-volname", NAME, "-srcfolder", volume, "-fs", "HFS+",
        "-format", "UDZO", image)
    run("hdiutil", "verify", image)
    return bundle, image


def build_windows(work, web, archive):
    folder = work / NAME
    with zipfile.ZipFile(archive) as runtime:
        runtime.extractall(folder)
    electron = folder / "electron.exe"
    run("node", ROOT / "scripts/patch-exe.mjs", electron, folder / f"{NAME}.exe", ROOT / "desktop/AngryPotato.ico", web.version)
    electron.unlink()
    resources = folder / "resources"
    install_game(resources, web)
    shutil.copyfile(ROOT / "desktop/AngryPotato.ico", resources / "app/AngryPotato.ico")
    # Keep the DLLs, snapshots, locales and Electron/Chromium licenses together.
    # Explorer's Extract All yields one runnable folder, without an installer.
    portable = work / f"Angry-Potato-{web.label}-Windows-x64.zip"
    with zipfile.ZipFile(portable, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as out:
        for file in sorted(folder.rglob("*")):
            if file.is_file():
                out.write(file, file.relative_to(work))
    with zipfile.ZipFile(portable) as out:
        bad = out.testzip()
        if bad:
            raise ValueError(f"Failed ZIP integrity check: {bad}")
    return portable


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("platform", choices=("macos", "windows"))
    parser.add_argument("--arch", choices=("arm64", "x64"))
    parser.add_argument("--web-dir", type=Path, default=ROOT / "dist")
    parser.add_argument("--runtime-zip", type=Path, help="use an already-downloaded, checksum-verified runtime")
    args = parser.parse_args()
    is_mac = args.platform == "macos"
    if is_mac and sys.platform != "darwin":
        parser.error("Building the macOS app requires macOS.")
    arch = args.arch or ("arm64" if is_mac and platform.machine() == "arm64" else "x64")
    target = f"{'darwin' if is_mac else 'win32'}-{arch}"
    if target not in DIGESTS:
        parser.error(f"No pinned runtime for {target}")
    web = WebBuild(args.web_dir)
    out = ROOT / "release" / f"{'macOS' if is_mac else 'Windows'}-{arch}"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out, prefix=".build-") as temp:
        work = Path(temp)
        archive = runtime_zip(work, target, args.runtime_zip)
        if not is_mac:
            portable = build_windows(work, web, archive)
            portable.replace(out / portable.name)
            print(f"Windows playtest: {out / portable.name}")
            return
        bundle, image = build_mac(work, web, arch, archive)
        # Publish only a verified pair; recover the previous app if a move fails.
        dest = out / bundle.name
        previous = work / "previous.app"
        if dest.exists():
            info = plistlib.loads((dest / "Contents/Info.plist").read_bytes())
            if info.get("CFBundleIdentifier") != BUNDLE_ID:
                raise ValueError(f"Refusing to replace an unrelated app at {dest}")
            dest.rename(previous)
        try:
            bundle.rename(dest)
            image.replace(out / image.name)
        except OSError:
            if dest.exists():
                dest.rename(bundle)
            if previous.exists():
                previous.rename(dest)
            raise
    print(f"App: {dest}\nDisk image: {out / image.name}")


if __name__ == "__main__":
    main()
