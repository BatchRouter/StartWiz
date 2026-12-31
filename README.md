<p align="center"><img src=".github/wiz-mark.svg" width="96" height="96" alt=""></p>
<h1 align="center">StartWiz</h1>
<p align="center">Find Wiz tools by task, compare versions and download packages for your computer.</p>

[Browse StartWiz](https://batchrouter.github.io/StartWiz/) · [Wiz report](https://batchrouter.github.io/StartWiz/report/) · [Manuals](https://batchrouter.github.io/DocWiz/) · [Contribute](CONTRIBUTING.md)

## Install

[Get StoreWiz](https://batchrouter.github.io/StoreWiz/) to install several tools together, check for updates and remove apps. StoreWiz sets up [ExeWiz](https://batchrouter.github.io/ExeWiz/) automatically when needed. Use a native StoreWiz installer on a new computer or open [StoreWiz-Setup.ewz](https://github.com/BatchRouter/StoreWiz/releases/latest/download/StoreWiz-Setup.ewz) with ExeWiz.

On Windows, after the per-user install, open the [StoreWiz terminal picker](https://github.com/BatchRouter/StoreWiz#terminal-picker) in PowerShell. Use the full path and wait for the prompts.

```powershell
Start-Process -Wait -NoNewWindow -FilePath "$env:LOCALAPPDATA\Programs\StoreWiz\storewiz.exe" -ArgumentList '--terminal'
```

On Linux and macOS, if `storewiz` is on your `PATH`, run `storewiz --list` to see the library or `storewiz --terminal` to choose apps by number and review them before installing. Otherwise, use the path to the executable. [StoreWiz installation instructions](https://github.com/BatchRouter/StoreWiz#install)

StartWiz is now the web directory. The [archived desktop and terminal downloads](https://github.com/BatchRouter/StartWiz/releases/tag/v0.2.22) and the existing [PowerShell](https://batchrouter.github.io/StartWiz/install.ps1) and [shell](https://batchrouter.github.io/StartWiz/install.sh) launchers use the catalog bundled with that release. Use StoreWiz for current versions.

## Quick start

[Browse by task](https://batchrouter.github.io/StartWiz/#downloads) or search for a tool by name. For example, [find files and changes](https://batchrouter.github.io/StartWiz/#find) groups SearchWiz, GrepWiz and WatchWiz together. [Drives and performance](https://batchrouter.github.io/StartWiz/#storage) includes BenchWiz and TaskWiz.

Open [Which file tool do I need?](https://batchrouter.github.io/StartWiz/#compare) for step-by-step guides to finding, checking and recovering files. Try a search such as `duplicate files on Linux`.

Choose your operating system to see its packages. **Download** opens the GitHub release for an app. Expand **Downloads and checksums** on the card for direct platform downloads and the matching SHA-256 manifest.

1. Choose the installer or archive for your operating system and processor.
2. Open the **SHA-256 manifest** on the product card for the release you downloaded. On Linux, run `sha256sum 'filename'` in your downloads folder using the installer’s actual name. [Windows and macOS commands](https://batchrouter.github.io/StartWiz/#verify)
3. Check that the calculated hash matches the entry for that filename. Open .ewz files in ExeWiz. For native packages, run the installer or follow the platform instructions under the download options.

On Windows, expand **Other downloads and commands** for the supported architectures and install commands. Where a [Scoop](https://scoop.sh/) command is available, it installs the version pinned in the published manifest. On macOS and Linux, the same panel shows archive variants and shell instructions where the release supports them.

## Features

- See popular tools first, check their GitHub stars and follow the version links to the release notes.
- Find tools by name or search for a task such as finding duplicate files. Use the operating system picker to see packages for your computer.
- Compare native and portable downloads by architecture with prerequisites beside the terminal commands.
- Verify a download against its release checksums.
- Open the corresponding DocWiz manual or download the offline manuals ZIP from the developer resources.
- Install McpWiz for compatible MCP clients. Choose a workspace folder to start with read-only access and install the Wiz commands your client needs.

## Research and benchmarks

See the [SearchWiz performance methodology](https://github.com/BatchRouter/SearchWiz/blob/main/docs/performance.md), the [CopyWiz benchmark reports](https://github.com/BatchRouter/CopyWiz/tree/main/research) and [benchmark harness](https://github.com/BatchRouter/CopyWiz/tree/main/bench), the [SpaceWiz scanning and cleanup sources](https://github.com/BatchRouter/SpaceWiz/tree/main/docs), and the [ZipWiz compression methods and benchmark data](https://batchrouter.github.io/ZipWiz/research/).

## Follow releases

Copy the [Release feed](https://batchrouter.github.io/StartWiz/releases.atom) link into an Atom reader. Readers that discover feeds can also use the [StartWiz home page](https://batchrouter.github.io/StartWiz/). Each entry opens the exact GitHub release. Previews are labeled.

The feed shows the current verified release for each tool or resource with a valid GitHub publication date, newest first. It is a snapshot. A reader that checks infrequently can miss intermediate versions. The [Wiz report](https://batchrouter.github.io/StartWiz/report/) also covers repositories outside the download directory.

## Build the website

Use Node.js 22 or newer. The local build runs offline with the versions in `src/products.mjs`.

```sh
npm test
npm run build
```

For current GitHub data, sign in with the GitHub CLI and run the two optional commands below after `npm run build`.

```sh
GH_TOKEN="$(gh auth token)" node scripts/live-site.mjs
node scripts/standalone.mjs
```

Run `python3 -m http.server 8080 --directory dist` and [open the local catalog](http://localhost:8080/).

The [Pages workflow](https://github.com/BatchRouter/StartWiz/actions/workflows/pages.yml) publishes from `main`. The [refresh workflow](https://github.com/BatchRouter/StartWiz/actions/workflows/report.yml) requests an update every 30 minutes from `dev`. GitHub schedules can run late. A successful build updates the directory, release feed, star counts and report together. Website changes need no native release.

The live build writes `dist/releases.atom` from the same verified entries as `dist/catalog.json`. Its latest publication timestamp and version-specific IDs stay unchanged across routine refreshes. The offline build links readers to the public feed and generates no local feed. To check a live build, compare [the local feed](http://localhost:8080/releases.atom) with the catalog and run `node --test scripts/release-feed.test.mjs`.

### Catalog maintenance

`src/products.mjs` defines the package names, supported systems and minimum version for each tool. The live build checks GitHub releases on the appropriate stable or preview channel. It verifies assets and checksums before publishing newer versions and keeps the previous published version as a lower bound. If a release changes its file layout, update the product entry and run `npm run verify:downloads` against the catalog pins.

Scoop manifests have their own pins. Generate one from a Windows archive with `python scripts/scoop-manifests.py --write PRODUCT --version vX.Y.Z`. Review the downloaded archive digest and SHA-256 manifest before committing the change. The web builder reads the verified Scoop versions directly from the bucket. A different Scoop version is shown next to its command. Keep the archived installer versions in the source catalog. FileWiz and ShellWiz use stable downloads starting with v0.3.0 and v0.1.19 respectively. KeyWiz still requires an explicit preview tag.

Keep new web listings out of the archived picker catalog. MailWiz follows the developer preview channel. Its release needs the same filename, digest and checksum checks as stable releases.

Add each public project to the `wiz:footer` block in `src/index.html`. Run `npm test` to check the catalog links on both the home page and the 404 page. BuildWiz links to GitHub. Keep the experimental LoginWiz entry in developer resources only.

The archived picker sources live in `terminal/` and `desktop/`. Their catalog, launcher URLs and version in `package.json` identify the last native release. CI checks the launcher syntax and runs the native builds when those sources change.

For a Linux source build, use the maintained branch with `cargo build --locked --manifest-path desktop/Cargo.toml`. Its lockfile includes fixes for three D-Bus advisories ([RUSTSEC-2026-0724](https://rustsec.org/advisories/RUSTSEC-2026-0724.html), [RUSTSEC-2026-0740](https://rustsec.org/advisories/RUSTSEC-2026-0740.html), [RUSTSEC-2026-0741](https://rustsec.org/advisories/RUSTSEC-2026-0741.html)). The v0.2.22 archive retains the dependencies it shipped with. Use StoreWiz for current installs.

## Wiz report

[Open the report](https://batchrouter.github.io/StartWiz/report/) to search public Wiz projects and the shared website. Use the [comparison guide](https://batchrouter.github.io/DocWiz/startwiz/#release-status) to interpret the columns. The offline snapshot links back to the public guide and downloads when you have internet access. Compare file contents separately from commit counts. A merge can add a commit without changing any files.

The online report and its downloadable copy show a project's initial when its icon is missing. To add an icon, put the lowercase repository name followed by `-mark.svg` in `src/assets/` and rebuild both reports.

In **Dev vs main**, filter by [Release differs](https://batchrouter.github.io/StartWiz/report/?view=branches&state=Release+differs) to see every tag whose tracked files differ from main. The scope labels also appear in **Details** and the CSV export.

- **Docs/site only** covers recognized root manuals, Markdown in `docs/` or `docs/releases/`, and static HTML, CSS and images under `docs/` or `site/`.
- **Other paths** includes source, scripts, packaging, workflows and any path outside that list. A rename checks both names.
- **Scope unknown** includes older snapshots, incomplete rename evidence, divergent history and comparisons at GitHub’s 300-file limit.

These labels describe file paths. Use the exact comparison in **Details** to review changes before deciding whether the app needs a new release. Package contents and deployment status require separate checks.

[Other branches](https://batchrouter.github.io/StartWiz/report/?view=other) opens on **Active**. It shows branches with an open PR and branches with unmerged commits and no matching PR. Select **Open PR** to see only the former. **All branches** also includes merged branches, closed PRs and unknown results. Compare a branch with the exact `main` or `dev` commit from that snapshot using the links in its row.

The report matches PRs by repository, branch name and current commit. A matching PR merged into `main` or `dev` counts as merged, including squash merges. For branches without a matching open or merged PR, the report checks whether either branch contains the commit. Changes copied under a different commit can still appear as unmerged. When GitHub cannot confirm ancestry or the comparison budget runs out, branches without matching PRs appear under **Unknown**.

**Export CSV** saves the filtered rows. **Save full report offline** and **Full snapshot JSON** include every public row, including PR authors, titles, branch names and changed file paths when available. The offline file can cache newer snapshots in your browser. GitHub schedules builds every 30 minutes. A visible report checks for a newer snapshot every five minutes. **Refresh** checks immediately.

Run the [live build](#build-the-website) to preview [the report locally](http://localhost:8080/report/). The snapshot stays in the ignored `dist/` directory. Only public GitHub data belongs in the report.

## The Wiz family

- [SpaceWiz](https://batchrouter.github.io/SpaceWiz/) explores disk usage and helps review cleanup.
- [SearchWiz](https://batchrouter.github.io/SearchWiz/) finds files and folders by name.
- [CopyWiz](https://batchrouter.github.io/CopyWiz/) copies files with optional verification.
- [ZipWiz](https://batchrouter.github.io/ZipWiz/) creates, inspects, verifies, and extracts archives.
- [SortWiz](https://batchrouter.github.io/SortWiz/) sorts files into folders by what is in them.
- [ContextWiz](https://batchrouter.github.io/ContextWiz/) previews right-click menus for compatible apps. Download a portable archive or open the EWZ package in ExeWiz.
- [MailWiz](https://batchrouter.github.io/MailWiz/) is a developer preview for reading mail and reviewing invitations. Use `--demo` to open a local message in memory before you sign in.
- [NoteWiz](https://batchrouter.github.io/NoteWiz/) links local Markdown notes and can sync encrypted copies through your own account.
- [TermWiz](https://batchrouter.github.io/TermWiz/) runs multiple shells in tabs and split panes.
- [StoreWiz](https://batchrouter.github.io/StoreWiz/) finds, installs and updates apps from a public library.
- [ExeWiz](https://batchrouter.github.io/ExeWiz/) runs and builds portable `.ewz` apps.
- [McpWiz](https://batchrouter.github.io/McpWiz/) connects MCP clients to local Wiz tools and supports read-only workspace access.
- [BuildWiz](https://github.com/BatchRouter/BuildWiz) supplies the shared build and release workflows.
- [LoginWiz](https://github.com/BatchRouter/LoginWiz#readme) is a sign-in experiment for disposable test machines. Use a throwaway virtual machine.
- [CoreWiz](https://batchrouter.github.io/CoreWiz/) provides shared libraries and the development workspace.
- [BootWiz](https://batchrouter.github.io/BootWiz/) writes and verifies bootable USB drives and memory cards.
- [DiskWiz](https://batchrouter.github.io/DiskWiz/) inspects disks and plans partition layouts.
- [ApiWiz](https://batchrouter.github.io/ApiWiz/) builds HTTP requests and inspects responses.
- [GrepWiz](https://batchrouter.github.io/GrepWiz/) searches file contents and previews replacements.
- [HashWiz](https://batchrouter.github.io/HashWiz/) computes and verifies checksums and finds identical files.
- [WatchWiz](https://batchrouter.github.io/WatchWiz/) reports file and folder changes as they happen.
- [BenchWiz](https://batchrouter.github.io/BenchWiz/) offers 27 CPU, GPU, memory and storage benchmarks, including 3D scenes and repeat runs.
- [TaskWiz](https://batchrouter.github.io/TaskWiz/) shows running processes and what they use.
- [ShellWiz](https://batchrouter.github.io/ShellWiz/) replaces the taskbar and arranges windows. Its EWZ opens the Windows 11 x64 preview. Choose a native package for Linux.
- [FileWiz](https://batchrouter.github.io/FileWiz/) browses folders in tabs and previews files.
- [KeyWiz](https://batchrouter.github.io/KeyWiz/) sets keyboard shortcuts for ShellWiz.
- [DesignWiz](https://batchrouter.github.io/DesignWiz/) has the shared icons, colors and web controls.
- [DocWiz](https://batchrouter.github.io/DocWiz/) publishes manuals for the Wiz suite.

## License

Licensed under the [Apache License 2.0](LICENSE).

The download portal bundles Inter under the [SIL Open Font License 1.1](src/assets/Inter-LICENSE.txt).
