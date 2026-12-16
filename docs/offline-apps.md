# Using a Wiz desktop app offline

An app such as **DiskWiz.ewz** includes its native builds. Open it with [ExeWiz 0.5.0 or later](https://batchrouter.github.io/ExeWiz/#download). You can do the download on another computer and bring the kit, the app and their checksum lists to the machine that will run it.

**DiskWiz-Setup.ewz** opens the online installer for DiskWiz. **StartWiz-Setup.ewz** lets you choose any tool. Both need a connection to fetch a native package when you confirm. Choose online setup for system shortcuts and terminal commands, including `dwz` and `gwz`. Opening an offline desktop package leaves your terminal PATH unchanged.

## Pick the right file

The same app filename covers every listed build. Choose the **ExeWiz launcher kit** for the machine on which you plan to open the package. Check the app’s system requirements as well. A Linux desktop, shared libraries and operating-system facilities such as a file picker can still be required.

| Offline app | Windows | Linux | macOS | What opens |
| --- | --- | --- | --- | --- |
| ApiWiz.ewz | x64 | x64 | Intel, Apple silicon | HTTP request editor and collections |
| BenchWiz.ewz | x64 | x64 | Intel, Apple silicon | Command timing, comparison and file I/O |
| CopyWiz.ewz | x64, ARM64 | x64, ARM64 | Intel, Apple silicon | File and folder copy with optional verification |
| DiskWiz.ewz | x64 | x64 | Intel, Apple silicon | Read-only drive inventory and GPT image planner |
| FileWiz.ewz | x64 | — | — | Windows file manager preview |
| GrepWiz.ewz | x64 | x64 | Intel, Apple silicon | Search, context and replacement previews |
| HashWiz.ewz | x64 | x64 | Intel, Apple silicon | Checksums, manifests and duplicate detection |
| KeyWiz.ewz | x64 | — | — | Windows shortcut editor preview |
| McpWiz.ewz | x64, ARM64 | x64, ARM64 | Intel, Apple silicon | Client setup, permissions and installed backend checks |
| SearchWiz.ewz | x64 | x64 | Intel, Apple silicon | File search |
| ShellWiz.ewz | x64 | — | — | Isolated preview of the taskbar and shell |
| SpaceWiz.ewz | x64 | x64 | Intel, Apple silicon | Storage analysis and treemap |
| TaskWiz.ewz | x64 | x64 | Intel, Apple silicon | Process monitor with CPU, memory and disk activity |
| WatchWiz.ewz | x64 | x64 | Intel, Apple silicon | File events and JSON Lines export |
| ZipWiz.ewz | x64, ARM64 | x64, ARM64 | Intel, Apple silicon | Archive browser, compression and extraction |

Download the files from the [release containing the app](https://github.com/BatchRouter/StartWiz/releases/tag/v0.3.0). The StartWiz release tag identifies the collection. Inspect an individual app to see its own upstream version. Tools without a matching build stay unavailable on that machine.

## Verify and open

1. Save the app and `SHA256SUMS` from the same StartWiz release. Save the ExeWiz kit and its separate checksum list from the launcher release in a different folder.
2. Compare the SHA-256 digest of each file with the exact matching filename in its own list. Stop on any mismatch. These preview files can be unsigned. Matching a published digest confirms the downloaded bytes. It does not identify a publisher by a signing key.
3. Extract the launcher kit. Use **Open package** and choose the app. Review its name, version and supported builds. Choose **Run** to open it. **Install** keeps a private copy in the ExeWiz library. Leave automatic approval off if you want to review the next launch.
4. Save documents and exports outside the extracted program files. An update can replace the app's working directory. Opening a native app gives it the permissions of your user account.

In PowerShell, compare the two lines below.

```powershell
Get-FileHash .\DiskWiz.ewz -Algorithm SHA256
Select-String -Path .\SHA256SUMS -Pattern '  DiskWiz\.ewz$'
```

On Linux use `sha256sum DiskWiz.ewz`. On macOS use `shasum -a 256 DiskWiz.ewz`. Find the reference entry with `grep -F '  DiskWiz.ewz' SHA256SUMS`.

### Verify without running the app

Run the following commands with the launcher kit on PATH. You can also use its local `.\ewiz.exe` on Windows or `./ewiz` on Linux and macOS.

```sh
ewiz inspect DiskWiz.ewz
ewiz doctor DiskWiz.ewz
ewiz test DiskWiz.ewz --json
```

Inspect reads package metadata and verifies integrity. Doctor reports compatibility and runtime requirements. Test extracts each advertised platform into temporary storage and checks it without executing it. For a trusted package, `ewiz run DiskWiz.ewz` opens the desktop after approval.

## What stays local

The launch step needs no second app download. An HTTP request still needs access to its destination. McpWiz discovers tools installed separately. A benchmark still needs the target executable. Other native actions, including writing files and editing preferences, work with your account's permissions. ShellWiz opens a preview. Use the normal Windows package and read the recovery guide before changing sign-in behavior.

If an app fails to start, check the exact OS and CPU in the table, run Doctor and read the [tool guide](https://batchrouter.github.io/DocWiz/). Older launchers can reject the platform-specific format. Upgrade the launcher and keep system security checks enabled. The Mac preview has no Apple notarization. On a disconnected machine, use a verified local copy of the kit and app.

## How release packaging works

StartWiz keeps the upstream tag, archive name, byte length and SHA-256 for each native build in [offline-pins.json](../offline-pins.json). The packager checks all app versions against the [online catalog](../terminal/catalog-pins.json). It verifies each archive before extracting any content. It retains notices and helper executables, makes local copies of supported command aliases and uses existing Mac bundles where available. Flat Mac archives get an app bundle with DesignWiz artwork. The Windows GUI entry opens dual-purpose commands with their fixed `desktop` action. It never searches PATH for an application.

The release job runs [package-apps.py](../scripts/package-apps.py) with the verified ExeWiz packager and Windows launcher directory. Each build uses `--test`. The three six-platform apps use the universal native format. Other packages explicitly use `--platform-specific`. All 15 apps, 16 online setup packages, the native pickers, scripts and site archive share one release checksum list. For detailed format and signing rules, see the [ExeWiz publishing guide](https://github.com/BatchRouter/ExeWiz/blob/v0.5.0/docs/packaging.md).
