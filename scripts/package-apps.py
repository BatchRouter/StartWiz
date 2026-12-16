"""Build offline application packages from SHA-256 pinned public Wiz archives."""

import argparse
import hashlib
import json
import plistlib
import re
import shutil
import stat
import subprocess
import tarfile
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

BASE = Path(__file__).resolve().parents[1]
TARGETS = {"windows-x64", "windows-arm64", "macos-x64", "macos-arm64", "linux-x64", "linux-arm64"}
WINDOWS = {"FileWiz", "KeyWiz", "ShellWiz"}
UNIVERSAL = {"CopyWiz", "McpWiz", "ZipWiz"}
# These command binaries open a desktop on a dedicated zero-argument basename.
DESKTOP_COMMANDS = {"GrepWiz", "BenchWiz", "WatchWiz", "HashWiz", "McpWiz", "TaskWiz"}
WINDOWS_GUI = {"GrepWiz": "gwz", "BenchWiz": "bwiz", "HashWiz": "hwz", "WatchWiz": "wwz",
               "McpWiz": "mwz", "DiskWiz": "dwz", "ApiWiz": "awz", "TaskWiz": "twz"}
LIMIT = 1024**3


def platforms(name):
    if name in WINDOWS:
        return {"windows-x64"}
    if name in UNIVERSAL:
        return TARGETS
    return TARGETS - {"linux-arm64", "windows-arm64"}


def validate(pins, catalog):
    if not pins or pins.keys() != catalog.keys():
        raise ValueError("Offline packages must match the complete StartWiz catalog")
    for name, pin in pins.items():
        version = pin["version"]
        if not re.fullmatch(r"[A-Za-z]+Wiz", name) or not re.fullmatch(r"v\d+\.\d+\.\d+", version):
            raise ValueError(f"Invalid name or version for {name}")
        if version != catalog[name]["version"] or pin["targets"].keys() != platforms(name):
            raise ValueError(f"Outdated release or missing platform for {name}")
        for target, asset in pin["targets"].items():
            file = asset["file"]
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*\.(zip|tar\.gz)", file):
                raise ValueError(f"Invalid release asset for {name}")
            if file.endswith(".zip") != target.startswith("windows-"):
                raise ValueError(f"Wrong archive type for {target}")
            if not re.fullmatch(r"[0-9a-f]{64}", asset["sha256"]) or not 0 < asset["size"] < LIMIT:
                raise ValueError(f"Invalid release digest or length for {file}")
            other = catalog[name]["files"].get(file)
            if other and (other["sha256"] != asset["sha256"] or other["size"] != asset["size"]):
                raise ValueError(f"Online and offline content pins disagree for {file}")


def fetch(name, version, asset, directory, cache=None):
    filename = asset["file"]
    if cache:
        archive = cache / name / version / filename
    else:
        archive = directory / filename
        url = f"https://github.com/BatchRouter/{name}/releases/download/{version}/{filename}"
        subprocess.run(["curl", "--fail", "--show-error", "--silent", "--location",
                        "--proto", "=https", "--retry", "4", "--max-time", "180",
                        "--max-filesize", str(asset["size"]), "-o", str(archive), url], check=True)
    with archive.open("rb") as f:
        if archive.stat().st_size != asset["size"] or hashlib.file_digest(f, "sha256").hexdigest() != asset["sha256"]:
            raise ValueError(f"Release verification failed for {filename}")
    return archive


def relative(raw):
    path = PurePosixPath(raw)
    if path.is_absolute() or ".." in path.parts or "\\" in raw or ":" in raw or "\0" in raw:
        raise ValueError(f"Invalid archive path {raw!r}")
    if any(part.endswith((" ", ".")) or part.split(".")[0].upper() in
           {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(10)), *(f"LPT{i}" for i in range(10))}
           for part in path.parts):
        raise ValueError(f"Unsafe archive component in {raw!r}")
    return path


def extract(archive, root):
    """Expand regular files only. Recreate flat compatibility aliases as copies."""
    root.mkdir()
    total = 0
    aliases = []
    names = set()

    def destination(raw, size):
        nonlocal total
        rel = relative(raw)
        key = str(rel).casefold()
        total += size
        if not rel.parts or key in names or size < 0 or total > LIMIT or len(names) >= 10000:
            raise ValueError(f"Invalid archive member or size {raw!r}")
        names.add(key)
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        return path

    def write(path, stream, size, mode):
        with stream, path.open("xb") as f:
            shutil.copyfileobj(stream, f)
        if path.stat().st_size != size:
            raise ValueError(f"Bad extracted length for {path.name}")
        path.chmod(0o755 if mode & 0o111 else 0o644)

    if archive.suffix == ".zip":
        with zipfile.ZipFile(archive) as z:
            for member in z.infolist():
                if member.is_dir():
                    continue
                mode = member.external_attr >> 16
                if stat.S_IFMT(mode) not in (0, stat.S_IFREG):
                    raise ValueError(f"Invalid ZIP record {member.filename}")
                path = destination(member.filename, member.file_size)
                write(path, z.open(member), member.file_size, mode)
    else:
        with tarfile.open(archive, "r:gz") as t:
            for member in t:
                if member.isdir():
                    continue
                path = destination(member.name, member.size)
                if member.issym() and len(relative(member.linkname).parts) == 1:
                    aliases.append((path, path.parent / member.linkname))
                elif member.isfile():
                    write(path, t.extractfile(member), member.size, member.mode)
                else:
                    raise ValueError(f"Unsupported tar entry {member.name}")
    for path, target in aliases:
        if not target.is_file() or total + target.stat().st_size > LIMIT:
            raise ValueError(f"Invalid alias for {path.name}")
        total += target.stat().st_size
        shutil.copy(target, path)


def stage(name, version, target, root, launchers=None):
    slug = name.lower()
    mac = target.startswith("macos-")
    if target.startswith("windows-") and name in WINDOWS_GUI:
        # Native command executables use the Windows console subsystem. Keep
        # their verified bytes and launch the desktop with a GUI entry point.
        command = root / (WINDOWS_GUI[name] + ".exe")
        if not command.is_file() or launchers is None:
            raise ValueError(f"Missing desktop command or GUI launcher for {name}")
        gui = root / f"Open-{name}.exe"
        if gui.exists():
            raise ValueError(f"Duplicate Windows launcher {gui.name}")
        shutil.copyfile(launchers / f"wiz-desktop-{target}.exe", gui)
        shutil.copyfile(BASE / "LICENSE", root / "StartWiz-LICENSE")
        gui.chmod(0o755)
        return gui.name
    bundle = root / f"{name}.app"
    if mac and bundle.is_dir():
        # Keep the publisher's executable, metadata, notices and resources together.
        return bundle.name

    suffix = ".exe" if target.startswith("windows-") else ""
    basename = name if name in WINDOWS else slug
    if name in ("CopyWiz", "ZipWiz"):
        basename += "-desktop"
    source = root / (basename + suffix)
    if not source.is_file():
        raise ValueError(f"Missing desktop entry {source.name} on {target}")
    if name in DESKTOP_COMMANDS:
        basename += "-desktop"
    if name == "ShellWiz":
        basename += "-Preview"
    binary = root / (basename + suffix)
    if binary != source:
        if binary.exists():
            raise ValueError(f"Ambiguous desktop entry {binary.name}")
        source.rename(binary)
    binary.chmod(0o755)
    if not mac:
        return binary.name

    # Flat macOS CLI archives contain real Mach-O desktop builds. ExeWiz
    # requires an .app with an explicit CFBundleExecutable to launch via Finder.
    contents = bundle / "Contents"
    (contents / "MacOS").mkdir(parents=True)
    binary.rename(contents / "MacOS" / binary.name)
    (contents / "Resources").mkdir()
    icon = BASE / "desktop" / "assets" / "offline" / f"{slug}.icns"
    shutil.copyfile(icon, contents / "Resources" / icon.name)
    with (contents / "Info.plist").open("xb") as f:
        plistlib.dump({
            "CFBundleExecutable": binary.name,
            "CFBundleIconFile": icon.name,
            "CFBundleIdentifier": f"com.batchrouter.{slug}.desktop",
            "CFBundleName": name,
            "CFBundleDisplayName": name,
            "CFBundlePackageType": "APPL",
            "CFBundleVersion": version,
            "CFBundleShortVersionString": version,
            "NSHighResolutionCapable": True,
        }, f)
    return bundle.name


def build(name, pin, ewiz, output, cache=None, launchers=None):
    with tempfile.TemporaryDirectory(prefix="wiz-offline-") as directory:
        work = Path(directory)
        version = pin["version"].removeprefix("v")
        recipe = {"id": "com.batchrouter." + name.lower(), "name": name,
                  "version": version, "mode": "run", "sources": []}
        for target, asset in sorted(pin["targets"].items()):
            archive = fetch(name, pin["version"], asset, work, cache)
            root = work / target
            extract(archive, root)
            entry = stage(name, version, target, root, launchers)
            recipe["sources"].append({"target": target, "root": target, "entry": entry})

        path = work / "recipe.json"
        path.write_text(json.dumps(recipe), encoding="utf-8")
        package = output / f"{name}.ewz"
        command = [ewiz, "pack", str(path), "--output", str(package), "--test"]
        if pin["targets"].keys() != TARGETS:
            command.append("--platform-specific")
        subprocess.run(command, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ewiz", required=True, help="ExeWiz CLI 0.5.0 or later")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--launchers", required=True, type=Path, help="Windows GUI launcher directory")
    parser.add_argument("--cache", type=Path, help="Read verified inputs from PRODUCT/vVERSION/FILE")
    args = parser.parse_args()
    pins = json.loads((BASE / "offline-pins.json").read_bytes())
    catalog = json.loads((BASE / "terminal" / "catalog-pins.json").read_bytes())
    validate(pins, catalog)
    args.output.mkdir(exist_ok=True, parents=True)
    for name, pin in pins.items():
        print(f"Packaging {name} {pin['version']}", flush=True)
        build(name, pin, args.ewiz, args.output, args.cache, args.launchers)


if __name__ == "__main__":
    main()
