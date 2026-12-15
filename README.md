<h1><img src=".github/wiz-mark.svg" width="42" height="42" alt=""> StartWiz</h1>

Pick a Wiz tool, get the right build for your computer, and verify it before installing.

## Install

**[Open the installer catalog](https://batchrouter.github.io/StartWiz/#downloads)** and pick your operating system. To build a local copy of the portal, use Git and Node.js 22 or later.

```sh
git clone https://github.com/BatchRouter/StartWiz.git
cd StartWiz
npm run build
```

Open `dist/index.html` in your browser.

[Website](https://batchrouter.github.io/StartWiz/) · [Downloads](https://batchrouter.github.io/StartWiz/#downloads) · [Docs](https://batchrouter.github.io/DocWiz/) · [Contribute](CONTRIBUTING.md)

![Example download workflow in StartWiz from Linux to the CopyWiz DEB and its SHA-256 manifest.](docs/media/readme.png)

For example, select **Linux** on an x64 Debian or Ubuntu system, choose **DEB for x64** on the CopyWiz card, and use that card’s **SHA-256 manifest** to verify the file.

## Quick start

1. Choose the installer or archive for your operating system and processor.
2. Download its product card’s **SHA-256 manifest**. On Linux, run `sha256sum 'filename'` in your downloads folder using the installer’s actual name. [Windows and macOS commands](https://batchrouter.github.io/StartWiz/#verify)
3. Check that the calculated hash matches the entry for that filename. Then run the native installer or follow the platform instructions under the download options.

On Windows, expand **Other downloads and commands** for the supported architectures and install commands. Where a [Scoop](https://scoop.sh/) command is available, it installs the version pinned in the published manifest. On macOS and Linux, the same panel shows archive variants and shell instructions where the release supports them.

## Features

- Find tools by name or search for a task such as finding duplicate files. Use the operating system picker to see packages for your computer.
- Compare native and portable downloads by architecture with prerequisites beside the terminal commands.
- Find the exact release notes and checksums for every pinned release.
- Open the corresponding DocWiz manual to learn how to use the tool.

## Research and benchmarks

See the [SearchWiz performance methodology](https://github.com/BatchRouter/SearchWiz/blob/main/docs/performance.md), the [CopyWiz benchmark reports](https://github.com/BatchRouter/CopyWiz/tree/main/research) and [benchmark harness](https://github.com/BatchRouter/CopyWiz/tree/main/bench), the [SpaceWiz scanning and cleanup sources](https://github.com/BatchRouter/SpaceWiz/tree/main/docs), and the [ZipWiz compression methods and benchmark data](https://batchrouter.github.io/ZipWiz/research/).

## Build from source

Use Node.js 22 or newer. The site has no package dependencies.

```sh
npm test
npm run build
```

Open `dist/index.html` in a browser. The generated site also works under a GitHub Pages project path such as `/StartWiz/`.

The product catalog in `src/products.mjs` pins the version and published filenames for each product. Add a release after its product site and assets are publicly reachable. Choose the supported native installer as the primary link for each operating system, or a portable archive for an archive-only release. List additional downloads under their platform and architecture, and use the exact tag in script commands. Run `npm run verify:downloads` to confirm that GitHub lists every linked asset and that its SHA-256 manifest covers the downloads.

Generate a Scoop pin from the public Windows archive with `python scripts/scoop-manifests.py --write PRODUCT --version vX.Y.Z`. The generator checks the downloaded archive against its release digest and SHA-256 manifest before writing a pin.

### Deploy and release

Select **GitHub Actions** as the Pages source in the repository settings. The Pages workflow builds and deploys updates from `main`. CI checks pushes and pull requests for `dev` and `main`.

Tag a commit on `main` with the version in `package.json` to build the site and publish a release. For `v0.1.0`, the artifacts are `startwiz-v0.1.0.tar.gz` and `SHA256SUMS`. To package locally, use Bash with GNU tar and run `bash scripts/package-site.sh v0.1.0` from the repository root.

## The Wiz family

- [SpaceWiz](https://batchrouter.github.io/SpaceWiz/) explores disk usage and helps review cleanup.
- [SearchWiz](https://batchrouter.github.io/SearchWiz/) finds files and folders by name.
- [CopyWiz](https://batchrouter.github.io/CopyWiz/) copies files with optional verification.
- [ZipWiz](https://batchrouter.github.io/ZipWiz/) creates, inspects, verifies, and extracts archives.
- [McpWiz](https://batchrouter.github.io/McpWiz/) connects MCP clients to Wiz file tools.
- [CoreWiz](https://batchrouter.github.io/CoreWiz/) provides shared libraries and the development workspace.
- [DiskWiz](https://batchrouter.github.io/DiskWiz/) inspects disks and plans partition layouts.
- [ApiWiz](https://batchrouter.github.io/ApiWiz/) builds HTTP requests and inspects responses.
- [GrepWiz](https://batchrouter.github.io/GrepWiz/) searches file contents and previews replacements.
- [HashWiz](https://batchrouter.github.io/HashWiz/) computes and verifies checksums and finds identical files.
- [WatchWiz](https://batchrouter.github.io/WatchWiz/) reports file and folder changes as they happen.
- [BenchWiz](https://batchrouter.github.io/BenchWiz/) measures command runtimes and temporary-file I/O.
- [DocWiz](https://batchrouter.github.io/DocWiz/) publishes manuals for the Wiz suite.

## License

Licensed under the [Apache License 2.0](LICENSE).

The download portal bundles Inter under the [SIL Open Font License 1.1](src/assets/Inter-LICENSE.txt).
