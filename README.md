# StartWiz

StartWiz helps you find the right Wiz file tool installer for your computer and verify it against the release published by [BatchRouter](https://batchrouter.com).

[Browse downloads](https://batchrouter.github.io/StartWiz/#downloads) · [Verify a download](https://batchrouter.github.io/StartWiz/#verify) · [Wiz suite](#the-wiz-family)

![Example download workflow in StartWiz from Linux to the CopyWiz DEB and its SHA-256 manifest.](docs/media/readme.png)

For example, select **Linux** on an x64 Debian or Ubuntu system, choose **DEB for x64** on the CopyWiz card, and use that card’s **SHA-256 manifest** to verify the file.

## Install

Open [StartWiz](https://batchrouter.github.io/StartWiz/) in a browser and select your operating system. The site lists native installers, portable archives and terminal install commands where available.

On Windows, expand **Other downloads and commands** for the [Scoop](https://scoop.sh/) command and supported architectures. Scoop installs the version pinned in the published manifest. On macOS and Linux, the same panel shows archive variants and shell instructions where the release supports them.

## Quick start

1. Choose the installer or archive for your operating system and processor.
2. Download its product card’s **SHA-256 manifest**. On Linux, run `sha256sum 'filename'` in your downloads folder using the installer’s actual name. [Windows and macOS commands](https://batchrouter.github.io/StartWiz/#verify)
3. Check that the calculated hash matches the entry for that filename. Then run the native installer or follow the platform instructions under the download options.

## Features

- Find the tool by task, then use the operating system picker to see its packages.
- Compare native and portable downloads by architecture with prerequisites beside the terminal commands.
- Find the exact release notes and checksums for every pinned release.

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

## License

Licensed under the [Apache License 2.0](LICENSE).

The download portal bundles Inter under the [SIL Open Font License 1.1](src/assets/Inter-LICENSE.txt).
