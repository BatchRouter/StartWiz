#!/usr/bin/env python3
"""Verify pinned Scoop payloads, or write a manifest for a public release.

Requires Python 3.11 or newer. Run without arguments to verify every checked-in
manifest. For a new pin, run with --write PRODUCT [--version vX.Y.Z].
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import struct
import sys
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import BadZipFile, ZipFile


BUCKET = Path(__file__).resolve().parents[1] / "bucket"
MACHINES = {"64bit": 0x8664, "arm64": 0xAA64}
PRODUCTS = {
    "searchwiz": {
        "repo": "SearchWiz",
        "description": "Find files and folders by name from a local index.",
        "license": "Apache-2.0",
        "checksums": "SHA256SUMS",
        "archives": {
            "64bit": "searchwiz-windows-x64-portable.zip",
            "arm64": "searchwiz-windows-arm64-portable.zip",
        },
        "bin": ["searchwiz-cli.exe", "srw.exe"],
        "shortcuts": [["searchwiz.exe", "SearchWiz"]],
    },
    "copywiz": {
        "repo": "CopyWiz",
        "description": "Copy files from the terminal with optional BLAKE3 verification.",
        "license": "MIT OR Apache-2.0",
        "checksums": "SHA256SUMS",
        "archives": {
            "64bit": "copywiz-windows-x64.zip",
            "arm64": "copywiz-windows-arm64.zip",
        },
        "bin": ["copywiz.exe", "cwz.exe"],
        "upgrade": ("0.5.0", {"shortcuts": [["copywiz-desktop.exe", "CopyWiz"]]}),
    },
    "spacewiz": {
        "repo": "SpaceWiz",
        "description": "See what's taking up disk space with a live map of your files and folders.",
        "license": "Apache-2.0",
        "checksums": "SHA256SUMS.txt",
        "archives": {
            "64bit": "spacewiz-x86_64-pc-windows-msvc.zip",
            "arm64": "spacewiz-aarch64-pc-windows-msvc.zip",
        },
        "bin": ["spacewiz-scan.exe", "swz.exe"],
        "shortcuts": [["spacewiz.exe", "SpaceWiz"]],
    },
    "zipwiz": {
        "repo": "ZipWiz",
        "description": "Create, inspect, verify, and extract lossless archives on your desktop or in your terminal.",
        "license": "Apache-2.0",
        "checksums": "SHA256SUMS",
        "archives": {
            "64bit": "zipwiz-windows-x64-portable.zip",
            "arm64": "zipwiz-windows-arm64-portable.zip",
        },
        "bin": ["zwz.exe"],
        "shortcuts": [["zipwiz-desktop.exe", "ZipWiz"]],
        "backend_executable": "backends/7zip/7z.exe",
        "backend_library": "backends/7zip/7z.dll",
    },
    "mcpwiz": {
        "repo": "McpWiz",
        "description": "Connect an MCP client to the Wiz suite for local search, file checks, archives and project guides.",
        "license": "Apache-2.0",
        "checksums": "SHA256SUMS",
        "archives": {
            "64bit": "mcpwiz-{version}-x86_64-pc-windows-msvc.zip",
            "arm64": "mcpwiz-{version}-aarch64-pc-windows-msvc.zip",
        },
        "bin": ["mwz.exe", "mcpwiz.exe"],
        "shortcuts": [["mcpwiz-desktop.exe", "McpWiz"]],
    },
}

for repo, description, short_name in (
    ("DiskWiz", "Inspect disk layouts and plan partition changes.", "dwz"),
    ("ApiWiz", "Build HTTP requests and inspect their responses.", "awz"),
    ("GrepWiz", "Search files and streams and preview text replacements.", "gwz"),
    ("HashWiz", "Compute and verify checksums and find identical files.", "hwz"),
    ("WatchWiz", "Watch files and folders for filesystem changes.", "wwz"),
    ("BenchWiz", "Benchmark CPU, graphics, memory and storage and compare repeated runs.", "bwiz"),
    ("TaskWiz", "Inspect running processes, CPU use, memory and disk activity.", "twz"),
):
    command = repo.lower()
    PRODUCTS[command] = {
        "repo": repo,
        "description": description,
        "license": "Apache-2.0",
        "checksums": "SHA256SUMS",
        "archives": {
            "64bit": f"{command}-{{version}}-x86_64-pc-windows-msvc.zip",
            "arm64": f"{command}-{{version}}-aarch64-pc-windows-msvc.zip",
        },
        "bin": [f"{short_name}.exe", f"{command}.exe"],
        "shortcuts": [[f"{command}-desktop.exe", repo]],
    }


# Windows apps with their own names. An app without a command line has no shim.
for repo, description, commands, app, archive, prerelease in (
    ("SortWiz", "Sort a folder full of files into folders by what is in them.",
     ["sortwiz.exe"], "sortwiz.exe", "sortwiz-windows-{cpu}.zip", False),
    ("BootWiz", "Write and verify disk images on USB drives and memory cards.",
     [], "bootwiz.exe", "bootwiz-windows-{cpu}.zip", False),
    ("NoteWiz", "Write and link Markdown notes offline.",
     [], "notewiz.exe", "notewiz-windows-{cpu}.zip", False),
    ("TermWiz", "Run multiple shells in tabs and split panes.",
     [], "termwiz.exe", "termwiz-windows-{cpu}.zip", False),
    ("StoreWiz", "Find an app, install it with one click and keep it up to date.",
     [], "storewiz.exe", "storewiz-windows-{cpu}.zip", False),
    ("ExeWiz", "Run, install and build apps packed in one .ewz file.",
     ["ewiz.exe"], "ExeWiz.exe", "ExeWiz-{version}-windows-{cpu}.zip", False),
    ("FileWiz", "Open folders in tabs, preview files and stay on the keyboard.",
     ["filewiz.exe"], "filewiz.exe", "FileWiz-windows-{cpu}.zip", False),
    ("KeyWiz", "Give the ShellWiz actions you use most a shortcut of their own.",
     [], "keywiz.exe", "KeyWiz-windows-{cpu}.zip", True),
    ("ShellWiz", "Replace the Windows taskbar with one you can arrange yourself.",
     [], "ShellWiz.exe", "ShellWiz-windows-{cpu}.zip", False),
):
    # ShellWiz has no ARM64 build.
    cpus = {"64bit": "x64"} if repo == "ShellWiz" else {"64bit": "x64", "arm64": "arm64"}
    PRODUCTS[repo.lower()] = {
        "repo": repo,
        "description": description,
        "license": "Apache-2.0",
        "checksums": "SHA256SUMS",
        "archives": {
            architecture: archive.replace("{cpu}", cpu) for architecture, cpu in cpus.items()
        },
        "bin": commands,
        "shortcuts": [[app, repo]],
        "prerelease": prerelease,
    }


def open_url(url):
    request = Request(url, headers={"User-Agent": "StartWiz-manifest-verifier"})
    # Authenticate metadata only. The public file downloads stay anonymous.
    if url.startswith("https://api.github.com/repos/BatchRouter/") and os.environ.get("GH_TOKEN"):
        request.add_unredirected_header("Authorization", "Bearer " + os.environ["GH_TOKEN"])
    return urlopen(request, timeout=45)


def asset_url(asset, product, tag, filename):
    url = f"https://github.com/BatchRouter/{product}/releases/download/{tag}/{filename}"
    if asset["browser_download_url"] != url or asset["state"] != "uploaded":
        raise ValueError(f"Unexpected release asset for {product} {tag}: {filename}")
    return url


def package_spec(spec, tag):
    upgrade = spec.get("upgrade")
    if upgrade is None:
        return spec
    introduced, changes = upgrade
    version = tuple(map(int, tag[1:].split(".")))
    if version < tuple(map(int, introduced.split("."))):
        return spec
    return {**spec, **changes}


def verify_executables(archive_path, machine, spec):
    # A desktop app can also be a command; it stays a windowed program.
    graphical = [shortcut[0] for shortcut in spec.get("shortcuts", [])]
    console = [command for command in spec["bin"] if command not in graphical]
    if backend_executable := spec.get("backend_executable"):
        console.append(backend_executable)
    with ZipFile(archive_path) as archive:
        members = archive.namelist()
        bad_member = archive.testzip()
        if bad_member:
            raise ValueError(f"{archive_path.name}: bad CRC for {bad_member}")
        if (library := spec.get("backend_library")) and library not in members:
            raise ValueError(f"{archive_path.name}: missing {library}")
        for subsystem, executables in ((3, console), (2, graphical)):
            for entry in executables:
                if sum(member.casefold() == entry.casefold() for member in members) != 1:
                    raise ValueError(f"{archive_path.name}: missing or duplicate {entry}")
                with archive.open(entry) as executable:
                    dos_header = executable.read(64)
                    pe_offset = struct.unpack_from("<I", dos_header, 60)[0]
                    executable.seek(pe_offset)
                    pe_header = executable.read(94)
                if (
                    dos_header[:2] != b"MZ"
                    or pe_header[:4] != b"PE\0\0"
                    or struct.unpack_from("<H", pe_header, 4)[0] != machine
                    or struct.unpack_from("<H", pe_header, 24)[0] != 0x20B
                    or struct.unpack_from("<H", pe_header, 92)[0] != subsystem
                ):
                    raise ValueError(f"{archive_path.name}: wrong PE architecture or subsystem for {entry}")


def verify_release(product, spec, requested_tag, temp):
    repo = spec["repo"]
    if requested_tag and not re.fullmatch(r"v\d+\.\d+\.\d+", requested_tag):
        raise ValueError(f"{repo}: expected a vX.Y.Z release tag")
    prerelease = spec.get("prerelease", False)
    # Legacy picks can refer to previews, even after the first stable release.
    first_stable = {"FileWiz": (0, 3, 0), "ShellWiz": (0, 1, 19)}.get(repo)
    if first_stable and requested_tag:
        prerelease = tuple(map(int, requested_tag[1:].split("."))) < first_stable
    if prerelease and not requested_tag:
        raise ValueError(f"{repo}: name the preview with --version, as GitHub's latest skips it")
    release_ref = f"tags/{requested_tag}" if requested_tag else "latest"
    with open_url(f"https://api.github.com/repos/BatchRouter/{repo}/releases/{release_ref}") as response:
        release = json.load(response)
    tag = release["tag_name"]
    if (
        release["draft"] or release["prerelease"] != prerelease or not release["published_at"]
        or not re.fullmatch(r"v\d+\.\d+\.\d+", tag)
        or (requested_tag and tag != requested_tag)
    ):
        raise ValueError(f"{repo}: expected a public, versioned release of the right kind")
    spec = package_spec(spec, tag)
    assets = {asset["name"]: asset for asset in release["assets"]}
    checksums = spec["checksums"]
    with open_url(asset_url(assets[checksums], repo, tag, checksums)) as response:
        checksum_lines = response.read().decode("utf-8-sig").splitlines()

    manifest = {
        "version": tag[1:],
        "description": spec["description"],
        "homepage": f"https://batchrouter.github.io/{repo}/",
        "license": spec["license"],
        "architecture": {},
    }
    if spec["bin"]:
        manifest["bin"] = spec["bin"]
    if "shortcuts" in spec:
        manifest["shortcuts"] = spec["shortcuts"]
    for architecture, filename_template in spec["archives"].items():
        filename = filename_template.format(version=tag[1:])
        asset = assets[filename]
        url = asset_url(asset, repo, tag, filename)
        checksum_pattern = re.compile(r"([0-9a-fA-F]{64})\s+\*?" + re.escape(filename))
        digests = [match[1].lower() for line in checksum_lines if (match := checksum_pattern.fullmatch(line.strip()))]
        if len(digests) != 1 or asset.get("digest") != f"sha256:{digests[0]}":
            raise ValueError(f"{repo} {tag}: release digests disagree for {filename}")

        archive_path = temp / filename
        with open_url(url) as response, archive_path.open("wb") as archive:
            shutil.copyfileobj(response, archive)
        with archive_path.open("rb") as archive:
            digest = hashlib.file_digest(archive, "sha256").hexdigest()
        if digest != digests[0] or archive_path.stat().st_size != asset["size"]:
            raise ValueError(f"{repo} {tag}: downloaded bytes differ for {filename}")
        verify_executables(archive_path, MACHINES[architecture], spec)
        manifest["architecture"][architecture] = {"url": url, "hash": digest}
        print(f"Verified {product} {tag} {architecture} {digest}")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("products", nargs="*", metavar="PRODUCT")
    parser.add_argument("--write", action="store_true", help="write new manifests after verifying the release")
    parser.add_argument("--version", metavar="TAG", help="use a specific public release with --write PRODUCT")
    args = parser.parse_args()
    products = args.products or sorted(path.stem for path in BUCKET.glob("*.json"))
    if not products or (args.write and not args.products):
        parser.error("specify products to write, or check in at least one manifest to verify")
    if args.version and (not args.write or len(products) != 1 or not re.fullmatch(r"v\d+\.\d+\.\d+", args.version)):
        parser.error("--version vX.Y.Z requires --write and one product")
    if unknown := set(products) - PRODUCTS.keys():
        parser.error(f"unknown products: {', '.join(sorted(unknown))}")

    try:
        manifests = {}
        with tempfile.TemporaryDirectory(prefix="startwiz-scoop-") as temp:
            for product in products:
                path = BUCKET / f"{product}.json"
                actual = None if args.write else json.loads(path.read_text(encoding="utf-8"))
                tag = args.version or (f"v{actual['version']}" if actual else None)
                expected = verify_release(product, PRODUCTS[product], tag, Path(temp))
                if args.write:
                    manifests[path] = expected
                elif actual != expected:
                    raise ValueError(f"{path.name}: does not match the verified pin")
        for path, manifest in manifests.items():
            path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(manifest, indent=4) + "\n", encoding="utf-8", newline="\n")
    except (BadZipFile, OSError, KeyError, ValueError, struct.error) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    sys.exit(main())
