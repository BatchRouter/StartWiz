<p align="center"><img src=".github/wiz-mark.svg" width="96" height="96" alt=""></p>
<h1 align="center">StartWiz</h1>
<p align="center">Choose and install Wiz tools from your desktop or terminal.</p>

[Wiz report](https://batchrouter.github.io/StartWiz/report/) · Check open pull requests, compare `dev` and `main`, and see which public releases match the files on `main`.

## Install

### Universal installer

[Download StartWiz-Setup.ewz](https://github.com/BatchRouter/StartWiz/releases/latest/download/StartWiz-Setup.ewz) · [Installer SHA-256](https://github.com/BatchRouter/StartWiz/releases/latest/download/SHA256SUMS)

Open the file with the [ExeWiz launcher](https://batchrouter.github.io/ExeWiz/#download). You’ll need an internet connection. StartWiz supports Windows, macOS and Linux on x64 and ARM64. Available tools vary by system. You can also use the [native downloads](https://batchrouter.github.io/StartWiz/#downloads).

Choose a tool, review its version and confirm the installation. StartWiz downloads the package or the tool's own install script and verifies its SHA-256 checksum. An install script checks its download against the checksum list from the same release. GitHub allows updates to published releases for ExeWiz, TaskWiz and TermWiz. StartWiz pins the file it downloads directly. If that file is a script, its later downloads and the release checksum list could change together. Each tool’s own downloads are on its GitHub releases page, linked from the [download catalog](https://batchrouter.github.io/StartWiz/#downloads). For the Windows previews, FileWiz and KeyWiz support Windows 11 x64 and ARM64, and ShellWiz supports Windows 11 x64. On Linux x64, StartWiz offers FileWiz and KeyWiz as previews. Use the manual packages on the website for ShellWiz. Read the release notes before installing a preview.

<p align="center"><img src="docs/media/startwiz-setup.png" width="500" alt="StartWiz Setup lists every Wiz tool with a checkbox, a short description and a GitHub link. Two tools are ticked."></p>

Under **I want these tools**, tick every tool you want and review them together. Each row has a short description built into StartWiz and a **GitHub** link to the tool’s repository. Tools your system can’t run stay in the list, disabled, with the reason: FileWiz and KeyWiz need Windows 11 or Linux x64. ShellWiz setup needs Windows 11 x64. StartWiz installs the ticked tools one at a time and shows each tool’s progress. If one fails, the rest still install, and **Review and retry failed** ticks only the tools that failed.

### Linux AppImage

Download StartWiz for [x64](https://github.com/BatchRouter/StartWiz/releases/latest/download/startwiz-linux-x64.AppImage) or [ARM64](https://github.com/BatchRouter/StartWiz/releases/latest/download/startwiz-linux-arm64.AppImage), make the file executable with `chmod +x` and open it. You don't need the ExeWiz launcher. Run `./startwiz-linux-x64.AppImage startwiz` for the terminal picker. If your system has no FUSE, add `--appimage-extract-and-run` as the first argument. AppImage tools such as [AppManager](https://github.com/kem-a/AppManager) and [AppImageUpdate](https://github.com/AppImageCommunity/AppImageUpdate) can update it to the latest release.

### Terminal picker

The setup package includes the matching terminal picker. With a build of [ExeWiz that supports `exec`](https://github.com/BatchRouter/ExeWiz/pull/17), run `ewiz StartWiz-Setup.ewz -- --list` to print the catalog or omit `-- --list` to enter the picker.

Run the command for your system in an interactive terminal.

**Windows PowerShell**

```powershell
irm https://batchrouter.github.io/StartWiz/install.ps1 | iex
```

**Linux and macOS**

```sh
curl -fsSL https://batchrouter.github.io/StartWiz/install.sh | sh
```

Use the arrow keys to move and **Space** to tick one or more tools. Each row shows a short description. The focused tool’s full description and GitHub repository appear below the list. Tools your system can’t run are shown as `[-]` with the reason and can’t be ticked. Press **Enter** to review and **Y** to install. **Esc** returns from review or exits the picker. **Ctrl+C** cancels from either screen.

[View the PowerShell script](https://batchrouter.github.io/StartWiz/install.ps1) · [View the shell script](https://batchrouter.github.io/StartWiz/install.sh) · [Browse individual downloads](https://batchrouter.github.io/StartWiz/#downloads)

[Website](https://batchrouter.github.io/StartWiz/) · [Downloads](https://batchrouter.github.io/StartWiz/#downloads) · [Docs](https://batchrouter.github.io/DocWiz/) · [Contribute](CONTRIBUTING.md)

![Example download workflow in StartWiz from Linux to the CopyWiz DEB and its SHA-256 manifest.](docs/media/readme.png)

For example, select **Linux** on an x64 Debian or Ubuntu system, choose **DEB for x64** on the CopyWiz card, and use that card’s **SHA-256 manifest** to verify the file.

### Terminal options

The commands above download a temporary StartWiz picker, verify its SHA-256, and remove it when you exit. Only the tools you confirm are installed. The menu lists the supported tools and marks previews. It disables tools that your operating system or CPU cannot run. If one tool fails, the picker installs the rest and lists the failures at the end. On Windows, McpWiz and the desktop previews are portable and print the folder to open.

For repeat use, download the [standalone picker](https://github.com/BatchRouter/StartWiz/releases/latest) and compare its SHA-256 with the release manifest. Choose x64 or ARM64 for your OS. On macOS and Linux, make the file executable with `chmod +x` and run it from its folder. These examples assume the binary is on your PATH as `startwiz`.

| Command | What it does |
| --- | --- |
| `startwiz` | Pick one or more apps and review the plan. |
| `startwiz --plain` | Use a numbered menu for small terminals and screen readers. |
| `startwiz --list` | Show every tool’s version, description and repository, and mark the ones this computer can’t run. |
| `startwiz --dry-run CopyWiz ZipWiz` | Preview each action without downloading or installing anything. |

Use Windows PowerShell 5.1 or PowerShell 7 with curl.exe, or a POSIX shell with curl and sha256sum or shasum. Linux builds target glibc. Some product installers also need tar. For another platform or to review packages individually, use the [download catalog](https://batchrouter.github.io/StartWiz/#downloads).

## Quick start

[Browse by task](https://batchrouter.github.io/StartWiz/#downloads) or search for a tool by name. For example, [find files and changes](https://batchrouter.github.io/StartWiz/#find) groups SearchWiz, GrepWiz and WatchWiz together. [Drives and performance](https://batchrouter.github.io/StartWiz/#storage) includes BenchWiz and TaskWiz.

Choose your operating system to see its packages. Each card links to the product’s releases and guide.

1. Choose the installer or archive for your operating system and processor.
2. Use **Installer SHA-256** for the StartWiz .ewz file or the product card’s **SHA-256 manifest** for a native package. On Linux, run `sha256sum 'filename'` in your downloads folder using the installer’s actual name. [Windows and macOS commands](https://batchrouter.github.io/StartWiz/#verify)
3. Check that the calculated hash matches the entry for that filename. Open .ewz files in ExeWiz. For native packages, run the installer or follow the platform instructions under the download options.

On Windows, expand **Other downloads and commands** for the supported architectures and install commands. Where a [Scoop](https://scoop.sh/) command is available, it installs the version pinned in the published manifest. On macOS and Linux, the same panel shows archive variants and shell instructions where the release supports them.

## Features

- Pick one or more compatible Wiz tools and review the plan in StartWiz before installing.
- Find tools by name or search for a task such as finding duplicate files. Use the operating system picker to see packages for your computer.
- Compare native and portable downloads by architecture with prerequisites beside the terminal commands.
- Find the exact release notes and checksums for every pinned release.
- Open the corresponding DocWiz manual or download the offline manuals ZIP from the developer resources.
- Install McpWiz for compatible MCP clients. Choose a workspace folder to start with read-only access and install the Wiz commands your client needs.

## Research and benchmarks

See the [SearchWiz performance methodology](https://github.com/BatchRouter/SearchWiz/blob/main/docs/performance.md), the [CopyWiz benchmark reports](https://github.com/BatchRouter/CopyWiz/tree/main/research) and [benchmark harness](https://github.com/BatchRouter/CopyWiz/tree/main/bench), the [SpaceWiz scanning and cleanup sources](https://github.com/BatchRouter/SpaceWiz/tree/main/docs), and the [ZipWiz compression methods and benchmark data](https://batchrouter.github.io/ZipWiz/research/).

## Build from source

Build the Rust picker with a current stable Rust toolchain. The web catalog uses Node.js 22 or newer and has no package dependencies.

```sh
cargo test --locked --manifest-path terminal/Cargo.toml
cargo run --locked --manifest-path terminal/Cargo.toml -- --list
```

```sh
npm test
npm run build
```

Open the generated site in a browser. Local launcher templates refuse to run without the matching release hashes. The generated site also works under a GitHub Pages project path such as `/StartWiz/`.

The product catalog in `src/products.mjs` pins the version and published filenames for each product. Add a release after its product site and assets are publicly reachable. Choose the supported native installer as the primary link for each operating system, or a portable archive for an archive-only release. List additional downloads under their platform and architecture, and use the exact tag in script commands. Run `npm run verify:downloads` to confirm that GitHub lists every linked asset and that its SHA-256 manifest covers the downloads.

Generate a Scoop pin from the public Windows archive with `python scripts/scoop-manifests.py --write PRODUCT --version vX.Y.Z`. The generator checks the downloaded archive against its release digest and SHA-256 manifest before writing a pin. FileWiz, KeyWiz and ShellWiz are previews, so always name their tag with `--version`.

### Deploy and release

Select **GitHub Actions** as the Pages source in the repository settings. The Pages workflow builds and deploys updates from `main`. CI checks pushes and pull requests for `dev` and `main`.

Refresh the terminal recipes with `node scripts/terminal-catalog.mjs --refresh ProductName` when changing a product pin. Omit the product name to refresh all installable products, or use `--generate` to update the Rust catalog from existing pins after a wording change. Both setup front ends read each tool’s `summary`, its picker `blurb` (40 characters at most) and its repository link from that generated catalog, so they show descriptions without a network connection. Review the asset digests and generated Rust data. Keep the launcher URLs, `package.json`, and `terminal/Cargo.toml` on the same release version.

Tag the reviewed `main` commit to build the six terminal pickers and six desktop setup binaries. The release workflow checks each native binary, then uses the pinned [ExeWiz packager](https://github.com/BatchRouter/ExeWiz) to build `StartWiz-Setup.ewz`, the installer for all supported apps. All installers, terminal pickers, launch scripts and the site archive are listed in `SHA256SUMS`.

After the immutable release is public, run the Pages workflow on `main`. It checks the package list, checksums and launcher bytes against the release before deploying.

To reproduce the release files, put the six terminal binaries and two Linux AppImages in `release/` and the desktop binaries in `setup-binaries/`. Name each desktop binary `startwiz-setup-{windows,linux,macos}-{x64,arm64}` with an additional `.exe` on Windows. Use GNU tar and the same ExeWiz revision as the release workflow.

```sh
EWIZ=/path/to/ewiz bash scripts/package-site.sh v0.2.22 setup-binaries
```

To see changes in the window while you write them, use [live mode](https://github.com/BatchRouter/CoreWiz/blob/dev/AI/instructions/live.md) from CoreWiz.

## Wiz report

[Open the report](https://batchrouter.github.io/StartWiz/report/) to search public Wiz projects and the shared website. Compare the files on each branch separately from the commit counts. A merge can add a commit without changing any files. Export the filtered rows as CSV, or choose **Save offline** to download a single HTML file. The file includes a copy of the snapshot for offline use and caches newer snapshots in your browser when storage is available. While the report is visible it checks every five minutes for a new build. Refresh checks the latest published snapshot immediately.

The [refresh workflow](https://github.com/BatchRouter/StartWiz/actions/workflows/report.yml) requests a new snapshot every 30 minutes. GitHub schedules can run late. Check the timestamp in the report. Maintainers can run that workflow manually on `dev` to request an update. It asks the [Pages workflow](https://github.com/BatchRouter/StartWiz/actions/workflows/pages.yml) on `main` to rebuild. Only a successful build with a published StartWiz version replaces the public site.

For local development, sign in with the GitHub CLI and run these commands from the repository root. The read-only collector uses the token only during the build. The browser reads the generated JSON.

```sh
npm run build
GH_TOKEN="$(gh auth token)" npm run report
python3 -m http.server 8080 --directory dist
```

Open [the local report](http://localhost:8080/report/). The generated snapshot stays in the ignored `dist/` directory. Only public GitHub data belongs in the report.

## The Wiz family

- [SpaceWiz](https://batchrouter.github.io/SpaceWiz/) explores disk usage and helps review cleanup.
- [SearchWiz](https://batchrouter.github.io/SearchWiz/) finds files and folders by name.
- [CopyWiz](https://batchrouter.github.io/CopyWiz/) copies files with optional verification.
- [ZipWiz](https://batchrouter.github.io/ZipWiz/) creates, inspects, verifies, and extracts archives.
- [SortWiz](https://batchrouter.github.io/SortWiz/) sorts files into folders by what is in them.
- [TermWiz](https://batchrouter.github.io/TermWiz/) runs multiple shells in tabs and split panes.
- [StoreWiz](https://batchrouter.github.io/StoreWiz/) finds, installs and updates apps from a public library.
- [ExeWiz](https://batchrouter.github.io/ExeWiz/) runs and builds portable `.ewz` apps.
- [McpWiz](https://batchrouter.github.io/McpWiz/) connects MCP clients to local Wiz tools and supports read-only workspace access.
- [BuildWiz](https://github.com/BatchRouter/BuildWiz) supplies the shared build and release workflows.
- [LoginWiz](https://github.com/BatchRouter/LoginWiz#readme) is a sign-in experiment for disposable test machines. Use a throwaway virtual machine. StartWiz excludes it from setup.
- [CoreWiz](https://batchrouter.github.io/CoreWiz/) provides shared libraries and the development workspace.
- [BootWiz](https://batchrouter.github.io/BootWiz/) writes and verifies bootable USB drives and memory cards.
- [DiskWiz](https://batchrouter.github.io/DiskWiz/) inspects disks and plans partition layouts.
- [ApiWiz](https://batchrouter.github.io/ApiWiz/) builds HTTP requests and inspects responses.
- [GrepWiz](https://batchrouter.github.io/GrepWiz/) searches file contents and previews replacements.
- [HashWiz](https://batchrouter.github.io/HashWiz/) computes and verifies checksums and finds identical files.
- [WatchWiz](https://batchrouter.github.io/WatchWiz/) reports file and folder changes as they happen.
- [BenchWiz](https://batchrouter.github.io/BenchWiz/) offers 27 CPU, GPU, memory and storage benchmarks, including 3D scenes and repeat runs.
- [TaskWiz](https://batchrouter.github.io/TaskWiz/) shows running processes and what they use.
- [ShellWiz](https://batchrouter.github.io/ShellWiz/) replaces the taskbar and arranges windows.
- [FileWiz](https://batchrouter.github.io/FileWiz/) browses folders in tabs and previews files.
- [KeyWiz](https://batchrouter.github.io/KeyWiz/) sets keyboard shortcuts for ShellWiz.
- [DesignWiz](https://batchrouter.github.io/DesignWiz/) has the shared icons, colors and web controls.
- [DocWiz](https://batchrouter.github.io/DocWiz/) publishes manuals for the Wiz suite.

## License

Licensed under the [Apache License 2.0](LICENSE).

The download portal bundles Inter under the [SIL Open Font License 1.1](src/assets/Inter-LICENSE.txt).
