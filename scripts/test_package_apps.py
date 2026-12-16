"""Offline release checks. No network or installed desktop is required."""

import hashlib
import importlib.util
import io
import plistlib
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("apps", Path(__file__).with_name("package-apps.py"))
apps = importlib.util.module_from_spec(spec)
spec.loader.exec_module(apps)


class Packages(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def test_pins_match_released_versions_and_platforms(self):
        pins = apps.json.loads((apps.BASE / "offline-pins.json").read_bytes())
        catalog = apps.json.loads((apps.BASE / "terminal" / "catalog-pins.json").read_bytes())
        apps.validate(pins, catalog)
        self.assertEqual(len(pins), 15)
        self.assertEqual(sum(len(p["targets"]) for p in pins.values()), 57)
        pins["DiskWiz"]["targets"].pop("linux-x64")
        with self.assertRaises(ValueError):
            apps.validate(pins, catalog)

    def test_digest_and_explicit_preview_entry(self):
        folder = self.root / "ShellWiz" / "v1.0.0"
        folder.mkdir(parents=True)
        path = folder / "ShellWiz.zip"
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr("ShellWiz.exe", b"fixture")
            archive.writestr("LICENSE", b"notice")
        asset = {"file": path.name, "size": path.stat().st_size,
                 "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
        pin = {"version": "v1.0.0", "targets": {"windows-x64": asset}}

        def verify(command, check):
            self.assertTrue(check)
            self.assertIn("--test", command)
            self.assertIn("--platform-specific", command)
            recipe = Path(command[2])
            item = apps.json.loads(recipe.read_bytes())
            self.assertEqual(item["mode"], "run")
            self.assertEqual(item["sources"][0]["entry"], "ShellWiz-Preview.exe")
            self.assertTrue((recipe.parent / "windows-x64" / "LICENSE").is_file())

        with patch.object(apps.subprocess, "run", side_effect=verify) as run:
            apps.build("ShellWiz", pin, "ewiz", self.root, self.root)
            run.assert_called_once()
            asset["sha256"] = "0" * 64
            with self.assertRaises(ValueError):
                apps.build("ShellWiz", pin, "ewiz", self.root, self.root)
            run.assert_called_once()

    def test_windows_desktop_launch_preserves_command_bytes(self):
        stub = self.root / "wiz-desktop-windows-x64.exe"
        stub.write_bytes(b"GUI stub")
        for name, cmd in apps.WINDOWS_GUI.items():
            folder = self.root / name
            folder.mkdir()
            with self.assertRaises(ValueError):
                apps.stage(name, "0.2.0", "windows-x64", folder, self.root)
            (folder / f"{cmd}.exe").write_bytes(b"original")
            entry = apps.stage(name, "0.2.0", "windows-x64", folder, self.root)
            self.assertEqual(entry, f"Open-{name}.exe")
            self.assertEqual((folder / entry).read_bytes(), stub.read_bytes())
            self.assertEqual((folder / f"{cmd}.exe").read_bytes(), b"original")

    def test_flat_mac_desktop(self):
        (self.root / "benchwiz").write_bytes(b"fixture")
        entry = apps.stage("BenchWiz", "0.2.0", "macos-arm64", self.root)
        contents = self.root / entry / "Contents"
        meta = plistlib.loads((contents / "Info.plist").read_bytes())
        self.assertEqual(meta["CFBundleExecutable"], "benchwiz-desktop")
        self.assertTrue((contents / "Resources" / meta["CFBundleIconFile"]).is_file())
        self.assertTrue((contents / "MacOS" / "benchwiz-desktop").is_file())

    def test_taskwiz_uses_the_desktop_basename_and_retains_twz_on_unix(self):
        for target in ("macos-arm64", "macos-x64", "linux-x64"):
            with self.subTest(target=target):
                root = self.root / target
                root.mkdir()
                (root / "taskwiz").write_bytes(b"long command")
                (root / "twz").write_bytes(b"short command")
                entry = apps.stage("TaskWiz", "0.1.0", target, root)
                self.assertEqual((root / "twz").read_bytes(), b"short command")
                self.assertFalse((root / "taskwiz").exists())
                if target.startswith("macos-"):
                    self.assertEqual(entry, "TaskWiz.app")
                    contents = root / entry / "Contents"
                    meta = plistlib.loads((contents / "Info.plist").read_bytes())
                    self.assertEqual(meta["CFBundleExecutable"], "taskwiz-desktop")
                    self.assertEqual(meta["CFBundleIconFile"], "taskwiz.icns")
                    self.assertTrue((contents / "Resources" / "taskwiz.icns").is_file())
                    desktop = contents / "MacOS" / meta["CFBundleExecutable"]
                else:
                    self.assertEqual(entry, "taskwiz-desktop")
                    desktop = root / entry
                self.assertEqual(desktop.read_bytes(), b"long command")

    def test_zip_paths_and_case_collisions(self):
        # zipfile normalizes backslashes on Windows before writing archives.
        with self.assertRaises(ValueError):
            apps.relative("a\\b")
        for index, name in enumerate(("../other", "/absolute", "C:/foo", "tool:bar", "Tool", "CON.txt")):
            archive = self.root / f"{index}.zip"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("tool", b"fixture")
                z.writestr(name, b"wrong")
            with self.assertRaises(ValueError):
                apps.extract(archive, self.root / f"case{index}")

    def test_tar_aliases_are_local_regular_files(self):
        for index, alias in enumerate(("srw", "../srw", "/outside", "missing")):
            path = self.root / f"{index}.tar.gz"
            with tarfile.open(path, "w:gz") as archive:
                item = tarfile.TarInfo("./srw")
                item.size = 3
                item.mode = 0o755
                archive.addfile(item, io.BytesIO(b"app"))
                link = tarfile.TarInfo("./fwz")
                link.type = tarfile.SYMTYPE
                link.linkname = alias
                archive.addfile(link)
            root = self.root / str(index)
            if alias == "srw":
                apps.extract(path, root)
                self.assertEqual((root / "fwz").read_bytes(), b"app")
                self.assertFalse((root / "fwz").is_symlink())
            else:
                with self.assertRaises(ValueError):
                    apps.extract(path, root)


if __name__ == "__main__":
    unittest.main()
