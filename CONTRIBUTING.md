# Contributing to StartWiz

Thanks for helping improve StartWiz, the Wiz download directory and repository report.

## Reporting bugs and ideas

- Search [existing issues](https://github.com/BatchRouter/StartWiz/issues) first.
- Use the **Bug report** or **Feature request** form, and include your OS, architecture and version (the page URL).
- Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Making changes

1. Fork the repository and start a branch from `dev`, the integration branch. GitHub Pages publishes from `main`.
2. Keep each pull request to one change, and describe what it changes and how you tested it.
3. Before opening the pull request, run `npm test` and `npm run build` from the root. For catalog changes, follow the [live build instructions](README.md#build-the-website).
4. Open the pull request against `dev`. CI must pass, and a maintainer reviews it.

Contributions are licensed under the repository's license. The [shared Wiz guidelines](https://github.com/BatchRouter/CoreWiz/tree/dev/AI/instructions) describe design, development and release conventions across the suite.

By taking part, you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).
