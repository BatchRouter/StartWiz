# StartWiz

StartWiz is the download portal for [SpaceWiz](https://batchrouter.github.io/SpaceWiz/), [SearchWiz](https://batchrouter.github.io/SearchWiz/), [CopyWiz](https://batchrouter.github.io/CopyWiz/), and [ZipWiz](https://batchrouter.github.io/ZipWiz/). Choose an operating system to see installers, portable archives, and any available scripts. Each product links to the SHA-256 manifest for the displayed release.

[Open StartWiz](https://batchrouter.github.io/StartWiz/) · [CoreWiz workspace](https://github.com/BatchRouter/CoreWiz) · [BatchRouter](https://batchrouter.com)

## Develop

Use Node.js 22 or newer. The site has no package dependencies.

```sh
npm test
npm run build
```

Open `dist/index.html` in a browser. The generated site also works under a GitHub Pages project path such as `/StartWiz/`.

The product catalog in `src/products.mjs` pins the version and published filenames for each product. Add a release after its product site and assets are publicly reachable. Choose the supported native installer as the primary link for each operating system. List other installers and portable archives under their platform and architecture, and use the exact tag in script commands. Run `npm run verify:downloads` to confirm that GitHub lists every linked asset and that its SHA-256 manifest covers the downloads.

## Deploy and release

Select **GitHub Actions** as the Pages source in the repository settings. The Pages workflow builds and deploys updates from `main`. CI checks pushes and pull requests for `dev` and `main`.

Tag a commit on `main` with the version in `package.json` to build the site and publish a release. For `v0.1.0`, the artifacts are `startwiz-v0.1.0.tar.gz` and `SHA256SUMS`. To package locally, use Bash with GNU tar and run `bash scripts/package-site.sh v0.1.0` from the repository root.

## License

Licensed under the [Apache License 2.0](LICENSE).
