<p align="center"><img src=".github/wiz-mark.svg" width="96" height="96" alt=""></p>
<h1 align="center">StartWiz</h1>
<p align="center">Choose and install Wiz tools from your desktop or terminal.</p>

## Install

### Universal installer

[Download StartWiz-Setup.ewz](https://github.com/BatchRouter/StartWiz/releases/download/v0.3.0/StartWiz-Setup.ewz) · [Installer SHA-256](https://github.com/BatchRouter/StartWiz/releases/download/v0.3.0/SHA256SUMS)

Open the file with the [ExeWiz 0.5.0 launcher](https://batchrouter.github.io/ExeWiz/#download). You’ll need an internet connection. StartWiz supports Windows, macOS and Linux on x64 and ARM64. Available tools vary by system. The [download catalog](https://batchrouter.github.io/StartWiz/#downloads) also offers offline apps and native packages.

Choose a tool, review its version and confirm the installation. StartWiz downloads the package and verifies its SHA-256 checksum. Open a tool’s `-Setup.ewz` file from the catalog to go straight to its review screen. ShellWiz, FileWiz and KeyWiz require Windows 11 x64.

<p align="center"><img src="docs/media/startwiz-setup.png" width="500" alt="StartWiz Setup lists the tools available for this Windows x64 computer."></p>

See the [offline package guide](docs/offline-apps.md) for all 15 desktop apps, supported processors, verification commands and troubleshooting.

### Terminal picker

Run the command for your system in an interactive terminal.

**Windows PowerShell**

```powershell
irm https://batchrouter.github.io/StartWiz/install.ps1 | iex
```

**Linux and macOS**

```sh
curl -fsSL https://batchrouter.github.io/StartWiz/install.sh | sh
```

Use the arrow keys to move and **Space** to mark one or more tools. Press **Enter** to review and **Y** to install. **Esc** returns from review or exits the picker. **Ctrl+C** cancels from either screen.

[View the PowerShell script](https://batchrouter.github.io/StartWiz/install.ps1) · [View the shell script](https://batchrouter.github.io/StartWiz/install.sh) · [Browse individual downloads](https://batchrouter.github.io/StartWiz/#downloads)

[Website](https://batchrouter.github.io/StartWiz/) · [Downloads](https://batchrouter.github.io/StartWiz/#downloads) · [Docs](https://batchrouter.github.io/DocWiz/) · [Contribute](CONTRIBUTING.md)

![Example download workflow in StartWiz from Linux to the CopyWiz DEB and its SHA-256 manifest.](docs/media/readme.png)

For example, select **Linux** on an x64 Debian or Ubuntu system, choose **DEB for x64** on the CopyWiz card, and use that card’s **SHA-256 manifest** to verify the file.

## Terminal options

The commands above download a temporary StartWiz picker, verify its SHA-256, and remove it when you exit. Only the tools you confirm are installed. The menu shows compatible releases for your operating system and CPU. Windows 11 x64 previews are labeled. Windows McpWiz and previews are portable and show the path after extraction. McpWiz also adds a Start menu shortcut that opens its desktop setup.

For repeat use, download the [standalone picker](https://github.com/BatchRouter/StartWiz/releases/latest) and compare its SHA-256 with the release manifest. Choose x64 or ARM64 for your OS. On macOS and Linux, make the file executable with `chmod +x` and run it from its folder. These examples assume the binary is on your PATH as `startwiz`.

| Command | What it does |
| --- | --- |
| `startwiz` | Pick one or more apps and review the plan. |
| `startwiz --plain` | Use a numbered menu for small terminals and screen readers. |
| `startwiz --list` | Show available versions without installing. |
| `startwiz --dry-run CopyWiz ZipWiz` | Preview each action without downloading or installing anything. |

Use Windows PowerShell 5.1 or PowerShell 7 with curl.exe, or a POSIX shell with curl and sha256sum or shasum. Linux builds target glibc. Some product installers also need tar. For another platform or to review packages individually, use the [download catalog](https://batchrouter.github.io/StartWiz/#downloads).

## Quick start

Open the web catalog to choose a tool. Its `-Setup.ewz` opens StartWiz and downloads the native package after you confirm. Its offline `.ewz` already contains the app and runs in ExeWiz. Native packages are available by operating system and architecture.

1. Download the `.ewz` file or choose a native package for your operating system and processor.
2. Use the checksum link beside an `.ewz` download or the product card’s **SHA-256 manifest** for a native package. On Linux, run `sha256sum 'filename'` in your downloads folder using the installer’s actual name. [Windows and macOS commands](https://batchrouter.github.io/StartWiz/#verify)
3. Check that the calculated hash matches the entry for that filename. Open `.ewz` files in ExeWiz. For native packages, run the installer or follow the platform instructions under the download options.

On Windows, expand **Other downloads and commands** for the supported architectures and install commands. Where a [Scoop](https://scoop.sh/) command is available, it installs the version pinned in the published manifest. On macOS and Linux, the same panel shows archive variants and shell instructions where the release supports them.

After a native install, use the short command names from your terminal. The full command names still work. With a portable archive, run the file from the extracted folder or add the folder to your PATH.

| Tool | Desktop | Terminal example |
| --- | --- | --- |
| BenchWiz | `bwiz desktop` | `bwiz run -- bwiz --version` |
| TaskWiz | `twz desktop` | `twz tui` |
| CopyWiz | `cwz desktop` | `cwz copy --verify Photos Photos-verified` |
| DiskWiz | `dwz desktop` | `dwz tui` |
| GrepWiz | `gwz desktop` | `gwz ERROR logs` |
| HashWiz | `hwz desktop` | `hwz hash report.txt` |
| WatchWiz | `wwz desktop` | `wwz .` |
| ApiWiz | `awz desktop` | `awz GET https://example.com/` |
| McpWiz | `mwz desktop` | Configure an MCP client to run `mwz --root <directory>` over stdio. |

In an interactive terminal, `dwz` opens the terminal UI and `diskwiz` opens the desktop app.

Run `twz --demo` to try the TaskWiz terminal monitor with sample processes.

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

Generate a Scoop pin from the public Windows archive with `python scripts/scoop-manifests.py --write PRODUCT --version vX.Y.Z`. The generator checks the downloaded archive against its release digest and SHA-256 manifest before writing a pin.

### Deploy and release

Select **GitHub Actions** as the Pages source in the repository settings. The Pages workflow builds and deploys updates from `main`. CI checks pushes and pull requests for `dev` and `main`.

Refresh the terminal recipes with `node scripts/terminal-catalog.mjs --refresh ProductName` when changing a product pin. Omit the product name to refresh all installable products, or use `--generate` to update the Rust catalog from existing pins after a wording change. Review the asset digests and generated Rust data. Keep the launcher URLs, `package.json`, and both Cargo manifests on the same release version.

Tag the reviewed `main` commit to build the six terminal pickers and six desktop setup binaries. The release workflow checks each native binary, then uses the pinned [ExeWiz packager](https://github.com/BatchRouter/ExeWiz) to build the general installer, the 15 tool-specific installers, and the 15 offline apps. It checks the native payload pins before packing the offline apps. StartWiz publishes checksums for all `.ewz` files, terminal pickers, launch scripts and the site archive in `SHA256SUMS`.

After the immutable release is public, run the Pages workflow on `main`. It checks the package list, checksums and launcher bytes against the release before deploying.

To reproduce the release files, put the six terminal binaries in `release/` and the desktop binaries in `setup-binaries/`. Name each desktop binary `startwiz-setup-{windows,linux,macos}-{x64,arm64}` with an additional `.exe` on Windows. Use Python 3, GNU tar and the same ExeWiz revision as the release workflow.

```sh
EWIZ=/path/to/ewiz bash scripts/package-site.sh v0.3.0 setup-binaries
```

## The Wiz family

- [SpaceWiz](https://batchrouter.github.io/SpaceWiz/) explores disk usage and helps review cleanup.
- [SearchWiz](https://batchrouter.github.io/SearchWiz/) finds files and folders by name.
- [CopyWiz](https://batchrouter.github.io/CopyWiz/) copies files with optional verification.
- [ZipWiz](https://batchrouter.github.io/ZipWiz/) creates, inspects, verifies, and extracts archives.
- [McpWiz](https://batchrouter.github.io/McpWiz/) connects MCP clients to local Wiz tools and supports read-only workspace access.
- [CoreWiz](https://batchrouter.github.io/CoreWiz/) provides shared libraries and the development workspace.
- [DiskWiz](https://batchrouter.github.io/DiskWiz/) inspects disks and plans partition layouts.
- [ApiWiz](https://batchrouter.github.io/ApiWiz/) builds HTTP requests and inspects responses.
- [GrepWiz](https://batchrouter.github.io/GrepWiz/) searches file contents and previews replacements.
- [HashWiz](https://batchrouter.github.io/HashWiz/) computes and verifies checksums and finds identical files.
- [WatchWiz](https://batchrouter.github.io/WatchWiz/) reports file and folder changes as they happen.
- [BenchWiz](https://batchrouter.github.io/BenchWiz/) measures command runtimes and temporary-file I/O.
- [TaskWiz](https://batchrouter.github.io/TaskWiz/) monitors processes and resource use in the terminal and on the desktop.
- [DocWiz](https://batchrouter.github.io/DocWiz/) publishes manuals for the Wiz suite.

## License

Licensed under the [Apache License 2.0](LICENSE).

The download portal bundles Inter under the [SIL Open Font License 1.1](src/assets/Inter-LICENSE.txt).
