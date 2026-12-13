# StartWiz

StartWiz is the web download portal for the Wiz file tools from [BatchRouter](https://batchrouter.com).

## Install

Open [StartWiz](https://batchrouter.github.io/StartWiz/) and select your operating system. Each product lists the available installers, portable archives, and terminal install commands. StartWiz runs in your browser.

On Windows, the catalog lists Scoop commands for supported products. Those commands require [Scoop](https://scoop.sh/) and install the version pinned in the published manifest.

## Quick start

1. Choose the installer or archive for your operating system and processor.
2. Compare its SHA-256 with the manifest for the displayed release.
3. Run the native installer or follow the platform instructions under the download options.

## Features

- Versioned download links for the supported Windows, macOS, and Linux releases.
- Native packages and portable archives distinguished by their platform and architecture.
- Prerequisites and checksum instructions beside the available terminal install commands.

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
- [CoreWiz](https://github.com/BatchRouter/CoreWiz) provides shared libraries and the development workspace.

## License

Licensed under the [Apache License 2.0](LICENSE).
