import { readFileSync } from 'node:fs';

export const platforms = [
  { id: 'windows', name: 'Windows', hashCommand: "Get-FileHash -Algorithm SHA256 -LiteralPath 'filename'" },
  { id: 'macos', name: 'macOS', hashCommand: "shasum -a 256 'filename'" },
  { id: 'linux', name: 'Linux', hashCommand: "sha256sum 'filename'" },
];

// How a Windows install is reached once StartWiz has finished (terminal/src/installer.rs reads this
// from the generated catalog): a command-line tool needs its folder on PATH under `command`;
// `legacyDir` names a %LOCALAPPDATA% folder that older standalone installs used.
const cli = (command, legacyDir) => ({ kind: 'cli', command, ...(legacyDir ? { legacyDir } : {}) });
// A portable desktop app needs a Start menu shortcut so people can find it.
const gui = () => ({ kind: 'gui' });

const targets = {
  'windows-x64': 'x86_64-pc-windows-msvc',
  'windows-arm64': 'aarch64-pc-windows-msvc',
  'macos-apple-silicon': 'aarch64-apple-darwin',
  'macos-intel': 'x86_64-apple-darwin',
  'linux-x64': 'x86_64-unknown-linux-gnu',
  'linux-arm64': 'aarch64-unknown-linux-gnu',
};

/**
 * The files BuildWiz makes for an app. `archive` and `appImage` name those files for a system,
 * for apps that had other names before. `eachMac` adds a disk image for each kind of Mac.
 */
const buildFiles = (product, { archive, appImage, eachMac = false } = {}) => {
  const name = product.toLowerCase();
  archive ??= (system) => `${name}-${system}`;
  appImage ??= (system) => `${name}-${system}`;
  const ewz = ['EWZ for ExeWiz', `${product}-Setup.ewz`];
  return {
    windows: {
      primary: ['Setup for x64', `${name}-windows-x64-setup.exe`],
      installers: [['Setup for ARM64', `${name}-windows-arm64-setup.exe`], ewz],
      portable: [
        ['ZIP for x64', `${archive('windows-x64')}.zip`],
        ['ZIP for ARM64', `${archive('windows-arm64')}.zip`],
      ],
    },
    macos: {
      primary: ['Universal DMG', `${name}-macos-universal.dmg`],
      installers: [
        ...(eachMac ? [
          ['DMG for Apple silicon', `${name}-macos-apple-silicon.dmg`],
          ['DMG for Intel', `${name}-macos-intel.dmg`],
        ] : []),
        ['Universal PKG', `${name}-macos-universal.pkg`],
        ewz,
      ],
      portable: [
        ['Tar archive for Apple silicon', `${archive('macos-apple-silicon')}.tar.gz`],
        ['Tar archive for Intel', `${archive('macos-intel')}.tar.gz`],
      ],
    },
    linux: {
      primary: ['DEB for x64', `${name}-linux-x64.deb`],
      installers: [
        ['RPM for x64', `${name}-linux-x64.rpm`],
        ['DEB for ARM64', `${name}-linux-arm64.deb`],
        ['RPM for ARM64', `${name}-linux-arm64.rpm`],
        ewz,
      ],
      portable: [
        ['AppImage for x64', `${appImage('linux-x64')}.AppImage`],
        ['AppImage for ARM64', `${appImage('linux-arm64')}.AppImage`],
        ['Tar archive for x64', `${archive('linux-x64')}.tar.gz`],
        ['Tar archive for ARM64', `${archive('linux-arm64')}.tar.gz`],
      ],
      requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
    },
  };
};

/** An app whose archives and install scripts name the version and the Rust target. */
function archiveRelease(product) {
  const name = product.name.toLowerCase();
  const archive = (system) => `${name}-${product.version.slice(1)}-${targets[system]}`;
  return {
    ...product,
    icon: `${name}-mark.svg`,
    checksums: 'SHA256SUMS',
    windowsVersionFlag: '',
    windowsInstallRequirements: 'Use 64-bit PowerShell and curl.exe on Windows.',
    unixVersionFlag: '',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    // An installed ApiWiz AppImage looks for updates under the name it had from the start.
    downloads: buildFiles(product.name, { archive, appImage: name === 'apiwiz' ? archive : undefined }),
  };
}

export const products = [
  {
    id: 'space',
    name: 'SpaceWiz',
    version: 'v0.7.1',
    task: 'See what fills a drive',
    summary: 'See what’s taking up disk space with a live map of your files and folders. Review caches and installed apps.',
    blurb: 'Find large files and folders',
    keywords: 'disk space analyzer largest folders large files big files free up storage drive full cleanup treemap',
    related: ['disk', 'Inspect partitions with DiskWiz'],
    checksums: 'SHA256SUMS.txt',
    scoop: { package: 'spacewiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Scan and cleanup sources', 'https://github.com/BatchRouter/SpaceWiz/tree/main/docs'],
    ],
    downloads: buildFiles('SpaceWiz', { archive: (system) => `spacewiz-${targets[system]}`, eachMac: true }),
  },
  {
    id: 'search',
    name: 'SearchWiz',
    version: 'v0.4.9',
    task: 'Find a file by name',
    summary: 'Find files and folders by name from a local index, on your desktop or in your terminal.',
    blurb: 'Search by file or folder name',
    keywords: 'search filenames locate a directory local file finder',
    related: ['grep', 'Search file contents with GrepWiz'],
    checksums: 'SHA256SUMS',
    scoop: { package: 'searchwiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Performance method', 'https://github.com/BatchRouter/SearchWiz/blob/main/docs/performance.md'],
    ],
    downloads: buildFiles('SearchWiz', {
      archive: (system) => `searchwiz-${system}${system.startsWith('windows') ? '-portable' : ''}`,
      eachMac: true,
    }),
  },
  {
    id: 'copy',
    name: 'CopyWiz',
    version: 'v0.5.7',
    task: 'Copy and verify files',
    summary: 'Copy files from the desktop or terminal with optional BLAKE3 verification and a report of what could not be preserved.',
    blurb: 'Copy files with optional verification',
    keywords: 'transfer backup folders command line verify file copy',
    checksums: 'SHA256SUMS',
    scoop: { package: 'copywiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Copy methods and results', 'https://batchrouter.github.io/CopyWiz/research.html'],
      ['Benchmark reports', 'https://github.com/BatchRouter/CopyWiz/tree/main/research'],
      ['Benchmark source', 'https://github.com/BatchRouter/CopyWiz/tree/main/bench'],
    ],
    downloads: {
      windows: {
        primary: ['Setup for x64', 'copywiz-windows-x64-setup.exe'],
        installers: [['Setup for ARM64', 'copywiz-windows-arm64-setup.exe'], ['EWZ for ExeWiz', 'CopyWiz-Setup.ewz']],
        portable: [
          ['ZIP for x64', 'copywiz-windows-x64.zip'],
          ['ZIP for ARM64', 'copywiz-windows-arm64.zip'],
        ],
      },
      macos: {
        primary: ['Universal DMG', 'copywiz-macos-universal.dmg'],
        installers: [
          ['DMG for Apple silicon', 'copywiz-macos-apple-silicon.dmg'],
          ['DMG for Intel', 'copywiz-macos-intel.dmg'],
          ['Universal PKG', 'copywiz-macos-universal.pkg'],
          ['PKG for Apple silicon', 'copywiz-macos-apple-silicon.pkg'],
          ['PKG for Intel', 'copywiz-macos-intel.pkg'],
          ['EWZ for ExeWiz', 'CopyWiz-Setup.ewz'],
        ],
        portable: [
          ['Universal tar archive', 'copywiz-macos-universal.tar.gz'],
          ['Tar archive for Apple silicon', 'copywiz-macos-apple-silicon.tar.gz'],
          ['Tar archive for Intel', 'copywiz-macos-intel.tar.gz'],
        ],
      },
      linux: {
        primary: ['DEB for x64', 'copywiz-linux-x64.deb'],
        installers: [
          ['RPM for x64', 'copywiz-linux-x64.rpm'],
          ['DEB for ARM64', 'copywiz-linux-arm64.deb'],
          ['RPM for ARM64', 'copywiz-linux-arm64.rpm'],
          ['EWZ for ExeWiz', 'CopyWiz-Setup.ewz'],
        ],
        portable: [
          ['AppImage for x64', 'copywiz-linux-x64.AppImage'],
          ['AppImage for ARM64', 'copywiz-linux-arm64.AppImage'],
          ['Tar archive for x64', 'copywiz-linux-x64.tar.gz'],
          ['Tar archive for ARM64', 'copywiz-linux-arm64.tar.gz'],
        ],
      },
    },
  },
  {
    id: 'zip',
    name: 'ZipWiz',
    version: 'v0.3.13',
    task: 'Work with archives',
    summary: 'Create, inspect, verify, and extract lossless archives on your desktop or with the zwz command.',
    blurb: 'Create, inspect and extract archives',
    keywords: 'open zip unzip 7z tar gzip compress files archive manager',
    checksums: 'SHA256SUMS',
    scoop: {
      package: 'zipwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the portable desktop app and zwz command. Use Setup for Explorer integration.',
    },
    unixInstallUrl: 'https://batchrouter.github.io/ZipWiz/install.sh',
    research: [
      ['Benchmark methods and data', 'https://batchrouter.github.io/ZipWiz/research/'],
    ],
    downloads: {
      windows: {
        primary: ['Setup for x64', 'zipwiz-windows-x64-setup.exe'],
        installers: [['Setup for ARM64', 'zipwiz-windows-arm64-setup.exe'], ['EWZ for ExeWiz', 'ZipWiz-Setup.ewz']],
        portable: [
          ['ZIP for x64', 'zipwiz-windows-x64-portable.zip'],
          ['ZIP for ARM64', 'zipwiz-windows-arm64-portable.zip'],
          ['CLI ZIP for x64', 'zipwiz-windows-x64-cli.zip'],
          ['CLI ZIP for ARM64', 'zipwiz-windows-arm64-cli.zip'],
        ],
      },
      macos: {
        primary: ['Universal DMG', 'zipwiz-macos-universal.dmg'],
        installers: [
          ['DMG for Apple silicon', 'zipwiz-macos-apple-silicon.dmg'],
          ['DMG for Intel', 'zipwiz-macos-intel.dmg'],
          ['Universal PKG', 'zipwiz-macos-universal.pkg'],
          ['EWZ for ExeWiz', 'ZipWiz-Setup.ewz'],
        ],
        portable: [
          ['Tar archive for Apple silicon', 'zipwiz-macos-apple-silicon.tar.gz'],
          ['Tar archive for Intel', 'zipwiz-macos-intel.tar.gz'],
          ['CLI tar archive for Apple silicon', 'zipwiz-macos-apple-silicon-cli.tar.gz'],
          ['CLI tar archive for Intel', 'zipwiz-macos-intel-cli.tar.gz'],
        ],
      },
      linux: {
        primary: ['DEB for x64', 'zipwiz-linux-x64.deb'],
        installers: [
          ['RPM for x64', 'zipwiz-linux-x64.rpm'],
          ['DEB for ARM64', 'zipwiz-linux-arm64.deb'],
          ['RPM for ARM64', 'zipwiz-linux-arm64.rpm'],
          ['EWZ for ExeWiz', 'ZipWiz-Setup.ewz'],
        ],
        portable: [
          ['AppImage for x64', 'zipwiz-linux-x64.AppImage'],
          ['AppImage for ARM64', 'zipwiz-linux-arm64.AppImage'],
          ['Tar archive for x64', 'zipwiz-linux-x64.tar.gz'],
          ['Tar archive for ARM64', 'zipwiz-linux-arm64.tar.gz'],
          ['CLI tar archive for x64', 'zipwiz-linux-x64-cli.tar.gz'],
          ['CLI tar archive for ARM64', 'zipwiz-linux-arm64-cli.tar.gz'],
        ],
        requirements: 'Linux builds target Ubuntu 22.04 on x64 and Ubuntu 24.04 (glibc 2.39) on ARM64.',
      },
    },
  },
  {
    id: 'sort',
    name: 'SortWiz',
    version: 'v0.1.1',
    task: 'Sort files into folders',
    summary: 'Sorts a folder full of photos, music, films and documents into folders by what is in them. It shows every move first and can put everything back.',
    manual: 'https://batchrouter.github.io/DocWiz/sortwiz/',
    blurb: 'Sort files into folders',
    keywords: 'file organizer rename photos exif music tags films series documents duplicates downloads folder cleanup metadata undo',
    related: ['copy', 'Copy folders with CopyWiz'],
    checksums: 'SHA256SUMS',
    scoop: {
      package: 'sortwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the sortwiz command and a Start menu shortcut.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/SortWiz/releases/download/v0.1.1/install.sh',
    downloads: buildFiles('SortWiz'),
  },
  {
    id: 'contextwiz',
    name: 'ContextWiz',
    icon: 'contextwiz-mark.svg',
    version: 'v0.2.2',
    task: 'Edit right-click menus',
    summary: 'Pin commands and preview right-click menus for files and folders in compatible apps. Save a profile without changing Explorer or Finder.',
    blurb: 'Preview right-click menus',
    keywords: 'context menu shortcut file manager folders actions commands profiles editor studio selection rules submenu right click',
    checksums: 'SHA256SUMS',
    additionalAssets: [
      ['Rust crate', 'contextwiz-0.2.2.crate'],
      ['Icon pack', 'contextwiz-icons-0.2.2.zip'],
    ],
    downloads: {
      windows: {
        primary: ['ZIP for x64', 'contextwiz-windows-x64.zip'],
        installers: [['EWZ for ExeWiz', 'ContextWiz-Setup.ewz']],
        installScript: false,
      },
      macos: {
        primary: ['Tar archive for Apple silicon', 'contextwiz-macos-apple-silicon.tar.gz'],
        installers: [['EWZ for ExeWiz', 'ContextWiz-Setup.ewz']],
        portable: [['Tar archive for Intel', 'contextwiz-macos-intel.tar.gz']],
        installScript: false,
      },
      linux: {
        primary: ['Tar archive for x64', 'contextwiz-linux-x64.tar.gz'],
        installers: [['EWZ for ExeWiz', 'ContextWiz-Setup.ewz']],
        installScript: false,
      },
    },
  },
  {
    id: 'mail',
    name: 'MailWiz',
    version: 'v0.2.2',
    prerelease: true,
    task: 'Read email and plan your day',
    summary: 'Read mail from several accounts, search downloaded messages and review calendar invitations.',
    note: 'Developer preview. Use --demo to open a local message before you sign in. Browser sign-in for Gmail and Outlook requires a registered desktop app.',
    keywords: 'email inbox imap smtp gmail outlook mail calendar appointments invitations ics mailbox contacts agenda preview',
    site: 'https://github.com/BatchRouter/MailWiz',
    checksums: 'SHA256SUMS',
    downloads: buildFiles('MailWiz', { archive: system => `MailWiz-${system}` }),
  },
  {
    id: 'note',
    name: 'NoteWiz',
    version: 'v0.2.2',
    task: 'Write and link notes',
    summary: 'Keep Markdown notes on your computer. Explore backlinks and a graph of your notes. NoteWiz encrypts cloud copies before syncing to Google Drive or a private GitHub repository. You can turn on automatic sync.',
    blurb: 'Write and link Markdown notes',
    keywords: 'notebook journal daily writing wiki links tags markdown backlinks plain text offline notes graph google drive github sync automatic encrypted encryption',
    walkthrough: 'https://batchrouter.github.io/NoteWiz/#write',
    checksums: 'SHA256SUMS',
    scoop: {
      package: 'notewiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Creates a Start menu shortcut for NoteWiz.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/NoteWiz/releases/download/v0.2.2/install.sh',
    downloads: buildFiles('NoteWiz'),
  },
  {
    id: 'term',
    name: 'TermWiz',
    version: 'v0.1.3',
    task: 'Run shells side by side',
    summary: 'Open PowerShell, WSL, Bash and custom shell profiles in tabs and split panes. Search the scrollback, customize shortcuts and save workspace layouts.',
    blurb: 'Run shells in tabs and split panes',
    keywords: 'terminal emulator command prompt cmd zsh fish console rust ssh',
    related: ['exe', 'Open .ewz packages with ExeWiz'],
    checksums: 'SHA256SUMS',
    scoop: {
      package: 'termwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs a Start menu shortcut for TermWiz.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/TermWiz/releases/download/v0.1.3/install.sh',
    downloads: buildFiles('TermWiz'),
  },
  {
    id: 'store',
    name: 'StoreWiz',
    version: 'v0.1.1',
    task: 'Find and update apps',
    summary: 'Find apps packed as .ewz files, install them with one click and keep them up to date. StoreWiz sets up ExeWiz by itself.',
    manual: 'https://batchrouter.github.io/DocWiz/storewiz/',
    blurb: 'Find, install and update apps',
    keywords: 'app store package manager software library download update remove uninstall ewz',
    related: ['exe', 'Pack your own app with ExeWiz'],
    checksums: 'SHA256SUMS',
    scoop: {
      package: 'storewiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs a Start menu shortcut. StoreWiz downloads ExeWiz itself if it is missing.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/StoreWiz/releases/download/v0.1.1/install.sh',
    downloads: buildFiles('StoreWiz'),
  },
  {
    id: 'exe',
    name: 'ExeWiz',
    version: 'v0.5.5',
    task: 'Run and build .ewz apps',
    summary: 'Runs .ewz apps and installers with a double-click, and builds portable apps for Windows, macOS and Linux.',
    blurb: 'Run and build .ewz apps',
    keywords: 'portable app packaging runner installer windows linux macos arm64 x64 webassembly wasm lua',
    related: ['store', 'Find .ewz apps with StoreWiz'],
    checksums: 'SHA256SUMS',
    additionalAssets: [
      ['Offline manual', 'ExeWiz-Manual.html'],
      ['Research ZIP', 'ExeWiz-Research.zip'],
      ['EWZ setup for existing ExeWiz users', 'ExeWiz-Setup.ewz'],
    ],
    scoop: {
      package: 'exewiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the ewiz command and a Start menu shortcut. To open .ewz files with a double-click, open ExeWiz and choose Enable double-click.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/ExeWiz/releases/download/v0.5.5/install.sh',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    downloads: {
      windows: {
        primary: ['Setup for x64', 'ExeWiz-0.5.5-windows-x64-setup.exe'],
        installers: [
          ['Setup for ARM64', 'ExeWiz-0.5.5-windows-arm64-setup.exe'],
          ['PowerShell installer', 'install.ps1'],
        ],
        portable: [
          ['ZIP for x64', 'ExeWiz-0.5.5-windows-x64.zip'],
          ['ZIP for ARM64', 'ExeWiz-0.5.5-windows-arm64.zip'],
        ],
        installScript: false,
      },
      macos: {
        primary: ['DMG for Apple silicon', 'ExeWiz-0.5.5-macos-arm64.dmg'],
        installers: [['DMG for Intel', 'ExeWiz-0.5.5-macos-x64.dmg']],
        portable: [
          ['Tar archive for Apple silicon', 'ExeWiz-0.5.5-macos-arm64.tar.gz'],
          ['Tar archive for Intel', 'ExeWiz-0.5.5-macos-x64.tar.gz'],
        ],
        requirements: 'Requires macOS 13 or later.',
      },
      linux: {
        primary: ['DEB for x64', 'ExeWiz-0.5.5-linux-x64.deb'],
        installers: [
          ['RPM for x64', 'ExeWiz-0.5.5-linux-x64.rpm'],
          ['DEB for ARM64', 'ExeWiz-0.5.5-linux-arm64.deb'],
          ['RPM for ARM64', 'ExeWiz-0.5.5-linux-arm64.rpm'],
        ],
        portable: [
          ['Tar archive for x64', 'ExeWiz-0.5.5-linux-x64.tar.gz'],
          ['Tar archive for ARM64', 'ExeWiz-0.5.5-linux-arm64.tar.gz'],
        ],
        requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
      },
    },
  },
  {
    id: 'mcp',
    windowsVersionFlag: '',
    name: 'McpWiz',
    version: 'v0.5.1',
    task: 'Connect an MCP client',
    summary: 'Find project guides and use installed Wiz commands from an MCP client. Workspace tools start in read-only mode.',
    blurb: 'Use Wiz commands from an MCP client',
    keywords: 'codex claude agent stdio mcp server workspace archive search bundle',
    icon: 'mcpwiz-mark.svg',
    // Older standalone McpWiz installs put mcpwiz.exe in %LOCALAPPDATA%\McpWiz and stay first on PATH.
    windowsLaunch: cli('mcpwiz', 'McpWiz'),
    clientSetup: 'https://batchrouter.github.io/McpWiz/#connect',
    checksums: 'SHA256SUMS',
    additionalAssets: [['MCP Bundle for compatible clients', 'mcpwiz-0.5.1.mcpb']],
    scoop: {
      package: 'mcpwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the mcpwiz command. Use the client setup guide to connect it to your MCP client.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/McpWiz/releases/download/v0.5.1/install.sh',
    unixVersionFlag: '',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    downloads: buildFiles('McpWiz', { archive: (system) => `mcpwiz-0.5.1-${targets[system]}` }),
  },
  archiveRelease({
    id: 'disk',
    name: 'DiskWiz',
    version: 'v0.2.2',
    task: 'Inspect disks and partitions',
    summary: 'Inspect disk layouts and plan partition changes in memory. Create new GPT image files for testing.',
    blurb: 'Inspect disks and plan partitions',
    keywords: 'view partition table drives hard disk gpt image disk inventory',
    related: ['space', 'Find what uses disk space with SpaceWiz'],
    windowsLaunch: cli('diskwiz'),
    scoop: {
      package: 'diskwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the diskwiz command and a Start menu shortcut.',
    },
  }),
  {
    id: 'boot',
    name: 'BootWiz',
    version: 'v0.1.1',
    task: 'Make a bootable USB drive',
    summary: 'Write a disk image or Windows installer to a USB drive or memory card, then verify the result. Writing erases the selected drive.',
    blurb: 'Create a bootable USB drive',
    keywords: 'bootable usb flash drive memory card iso linux windows installer raspberry pi disk image write verify',
    related: ['disk', 'Inspect disks with DiskWiz'],
    manual: 'https://batchrouter.github.io/DocWiz/bootwiz/',
    checksums: 'SHA256SUMS',
    scoop: {
      package: 'bootwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs a Start menu shortcut.',
    },
    downloads: buildFiles('BootWiz'),
  },
  archiveRelease({
    id: 'api',
    name: 'ApiWiz',
    version: 'v0.3.1',
    task: 'Build and test HTTP requests',
    summary: 'Build HTTP requests and inspect response status, headers and body in a local API client.',
    blurb: 'Send and inspect HTTP requests',
    keywords: 'send test rest json get post patch requests',
    windowsLaunch: cli('apiwiz'),
    scoop: {
      package: 'apiwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the apiwiz command and a Start menu shortcut.',
    },
  }),
  archiveRelease({
    id: 'grep',
    name: 'GrepWiz',
    version: 'v0.3.1',
    task: 'Search inside files',
    summary: 'Search the contents of files and streams, preview replacements and export structured matches.',
    blurb: 'Search text in files and streams',
    keywords: 'grep find file contents search text regex pattern replace matching lines',
    related: ['search', 'Find files by name with SearchWiz'],
    windowsLaunch: cli('grepwiz'),
    scoop: { package: 'grepwiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Search benchmarks', 'https://github.com/BatchRouter/GrepWiz/tree/v0.3.1/benchmarks'],
    ],
  }),
  archiveRelease({
    id: 'hash',
    name: 'HashWiz',
    version: 'v0.3.1',
    task: 'Check hashes and duplicates',
    summary: 'Compute BLAKE3 or SHA-256 digests, verify checksum manifests and find identical files.',
    blurb: 'Compute and verify file checksums',
    keywords: 'calculate sha256 file checksum duplicate files integrity compare hashes',
    windowsLaunch: cli('hashwiz'),
    scoop: { package: 'hashwiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Hashing benchmarks', 'https://github.com/BatchRouter/HashWiz/tree/v0.3.1/benchmarks'],
    ],
  }),
  archiveRelease({
    id: 'watch',
    name: 'WatchWiz',
    version: 'v0.3.1',
    task: 'Watch a folder for changes',
    summary: 'Stream file and folder changes from the terminal as readable lines or JSON events.',
    blurb: 'Watch for file and folder changes',
    keywords: 'monitor directory filesystem changes detect create modify rename delete files',
    windowsLaunch: cli('watchwiz'),
    scoop: { package: 'watchwiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Event latency benchmarks', 'https://github.com/BatchRouter/WatchWiz/tree/v0.3.1/bench'],
    ],
  }),
  archiveRelease({
    id: 'bench',
    name: 'BenchWiz',
    version: 'v0.5.1',
    task: 'Benchmark hardware and time commands',
    summary: 'Run 27 benchmarks across CPU, GPU, memory and storage, including 3D graphics tests. Compare scores and export results as JSON. Some tests need specific hardware or FFmpeg.',
    blurb: 'Test your hardware and time commands',
    keywords: 'benchmark command runtime performance launch elapsed time read write speed cpu gpu graphics 3d 4k directx 12 vulkan ray tracing memory ram storage disk hardware score',
    windowsLaunch: cli('benchwiz'),
    scoop: { package: 'benchwiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Timing measurements', 'https://github.com/BatchRouter/BenchWiz/tree/v0.5.1/research/startup-and-io'],
    ],
  }),
  archiveRelease({
    id: 'task',
    name: 'TaskWiz',
    version: 'v0.3.1',
    task: 'Monitor running processes',
    summary: 'Compare CPU, memory and disk activity by process on your desktop or in a terminal.',
    manual: 'https://batchrouter.github.io/DocWiz/taskwiz/',
    blurb: 'Monitor running processes',
    keywords: 'task manager monitor process list cpu memory disk io activity',
    windowsLaunch: cli('taskwiz'),
    scoop: { package: 'taskwiz', architecture: 'Windows x64 or ARM64' },
  }),
];

export function scriptFor(product, platform) {
  const { version, downloads } = product;
  if (downloads[platform].installScript === false) return null;

  if (platform === 'windows') {
    const versionArguments = [product.windowsVersionFlag ?? '-Version', version].filter(Boolean).join(' ');
    return {
      file: 'install.ps1',
      command: `powershell -NoProfile -ExecutionPolicy Bypass -File .\\install.ps1 ${versionArguments}`,
      requirements: product.windowsInstallRequirements ?? 'Run in Windows PowerShell on a supported Windows system.',
    };
  }

  const versionArguments = [product.unixVersionFlag ?? '--version', version].filter(Boolean).join(' ');
  return {
    file: 'install.sh',
    command: `sh ./install.sh ${versionArguments}`,
    quickCommand: product.unixInstallUrl
      ? `installer=$(curl -q -fsSL --proto '=https' --proto-redir '=https' ${product.unixInstallUrl}) && [ -n "$installer" ] && sh -c "$installer" sh ${versionArguments}`
      : '',
    requirements: product.unixInstallRequirements ?? (platform === 'macos'
      ? 'Use a POSIX shell on a supported Mac with curl and shasum or sha256sum.'
      : 'Use a POSIX shell on a supported Linux system with curl, tar, and sha256sum or shasum.'),
  };
}

const windowsPreview = ({ setup = true, ...product }) => ({
  ...product,
  windowsLaunch: gui(),
  checksums: 'SHA256SUMS',
  prerelease: true,
  processors: setup ? ['x64', 'ARM64'] : ['x64'],
  assets: setup ? [
    ['Setup for x64', `${product.name.toLowerCase()}-windows-x64-setup.exe`],
    ['Setup for ARM64', `${product.name.toLowerCase()}-windows-arm64-setup.exe`],
    ['ZIP for x64', `${product.name}-windows-x64.zip`],
    ['ZIP for ARM64', `${product.name}-windows-arm64.zip`],
    ['Linux x64 DEB', `${product.name.toLowerCase()}-linux-x64.deb`],
    ['Linux x64 RPM', `${product.name.toLowerCase()}-linux-x64.rpm`],
    ['Linux x64 AppImage', `${product.name.toLowerCase()}-linux-x64.AppImage`],
    ['Linux x64 tar.gz', `${product.name}-linux-x64.tar.gz`],
    ['EWZ for ExeWiz', `${product.name}-Setup.ewz`],
    ['Windows PowerShell installer', 'install.ps1'],
    ['Linux x64 install script', 'install.sh'],
  ] : [
    ['Windows 11 x64 ZIP', `${product.name}-windows-x64.zip`],
    ['Linux x64 DEB', 'shellwiz-linux-x64.deb'],
    ['Linux x64 RPM', 'shellwiz-linux-x64.rpm'],
    ['Arch Linux x64 package', 'shellwiz-linux-x64.pkg.tar.zst'],
    ['EWZ for ExeWiz', `${product.name}-Setup.ewz`],
  ],
});

export const windowsPreviews = [
  windowsPreview({
    id: 'shellwiz',
    name: 'ShellWiz',
    setup: false,
    version: 'v0.1.18',
    firstStable: 'v0.1.19',
    summary: 'Replace the Windows taskbar, open tray apps and search active services. Manage settings, network and audio.',
    blurb: 'Replace the Windows taskbar',
    scoop: {
      package: 'shellwiz',
      architecture: 'Windows 11 x64',
      scope: 'Installs a Start menu shortcut and starts nothing. When you open ShellWiz, it replaces the taskbar. Choose Exit taskbar to get the Windows taskbar back.',
    },
    keywords: 'desktop shell taskbar start menu launcher windows 11 linux x64 previews end task settings network wifi audio mixer tray icons windows services process id pid',
  }),
  windowsPreview({
    id: 'filewiz',
    name: 'FileWiz',
    version: 'v0.2.2',
    firstStable: 'v0.3.0',
    summary: 'Browse folders in tabs, preview files and manage files with familiar Windows shortcuts.',
    blurb: 'Browse and preview files in tabs',
    scoop: {
      package: 'filewiz',
      architecture: 'Windows 11 x64 or ARM64',
      scope: 'Installs the filewiz command and a Start menu shortcut.',
    },
    keywords: 'file manager explorer folders tabs windows 11 linux x64 arm64',
  }),
  windowsPreview({
    id: 'keywiz',
    name: 'KeyWiz',
    version: 'v0.2.2',
    summary: 'Edit the keyboard shortcuts ShellWiz uses to launch tools and open desktop actions.',
    blurb: 'Edit ShellWiz keyboard shortcuts',
    scoop: {
      package: 'keywiz',
      architecture: 'Windows 11 x64 or ARM64',
      scope: 'Installs a Start menu shortcut. Install ShellWiz as well to run your shortcuts.',
    },
    keywords: 'hotkeys shortcuts keyboard shellwiz settings windows 11 linux x64 arm64',
  }),
];

// Test packages for developers. Keep them out of the automatic installers.
export const developerResources = [{
  id: 'loginwiz',
  name: 'LoginWiz',
  version: 'v0.1.1',
  summary: 'Test a Linux lock screen and greeter or an extra Windows sign-in method in a disposable virtual machine.',
  note: 'Experimental. A setup error can lock you out. Take a VM snapshot, keep the original sign-in method and read the recovery notes first.',
  keywords: 'developer login logon sign in prototype test authentication lock screen windows linux',
  guide: '',
  site: 'https://github.com/BatchRouter/LoginWiz',
  manual: 'https://github.com/BatchRouter/LoginWiz/blob/v0.1.1/docs/releases/0.1.1.md',
  checksums: 'SHA256SUMS',
  prerelease: true,
  assets: [
    ['Linux x64 greeter DEB', 'loginwiz-linux-x64.deb'],
    ['Linux x64 lock screen archive', 'loginwiz-linux-x64.tar.gz'],
    ['Windows x64 provider ZIP', 'loginwiz-windows-x64.zip'],
  ],
}, {
  id: 'buildwiz',
  name: 'BuildWiz',
  version: 'v1.8.3',
  summary: 'Test Wiz applications, build packages and publish verified downloads from a shared set of GitHub Actions workflows.',
  note: 'For developers. This ZIP contains the shared workflows and packaging scripts.',
  keywords: 'developer release workflow github actions app packaging build tests checksums ci source archive',
  guide: '',
  site: 'https://github.com/BatchRouter/BuildWiz',
  manual: 'https://batchrouter.github.io/DocWiz/buildwiz/',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [['Source ZIP', 'BuildWiz-1.8.3.zip']],
}, {
  id: 'corewiz',
  name: 'CoreWiz',
  version: 'v0.4.2',
  summary: 'Inspect mounted filesystems from Rust with the wiz-mounts crate. The CoreWiz repository also contains wiz-base utilities for settings, file saves and terminal output.',
  note: 'For developers. Add the source crate to a Rust project or open the developer package with ExeWiz.',
  keywords: 'developer rust crate source library wiz-base wiz-mounts workspace sdk',
  guide: '',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [
    ['CoreWiz developer package', 'CoreWiz-Setup.ewz'],
    ['wiz-mounts crate', 'wiz-mounts-0.4.2.crate'],
  ],
}, {
  id: 'docwiz',
  name: 'DocWiz',
  version: 'v0.2.6',
  summary: 'Find install steps, examples and manuals for the Wiz suite. Keep the offline ZIP for use without a connection.',
  keywords: 'docs documentation manuals guides help offline mcp clients',
  guide: '',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [
    ['Offline manuals ZIP', 'docwiz-v0.2.6.zip'],
    ['Open manuals with ExeWiz', 'DocWiz-Setup.ewz'],
  ],
}, {
  id: 'designwiz',
  name: 'DesignWiz',
  version: 'v0.9.2',
  summary: 'Browse Wiz Sunset icons and product marks. Explore palettes, accessible web controls and Settings patterns.',
  keywords: 'developer design system css web patterns typography themes accessibility sunset icons windows ico svg',
  guide: '#wiz-sunset',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [
    ['Open the gallery with ExeWiz', 'DesignWiz-Setup.ewz'],
    ['Windows icons and SVGs', 'Wiz-Sunset-0.9.2.zip'],
    ['Offline gallery ZIP', 'DesignWiz-gallery-0.9.2.zip'],
    ['npm package tarball', 'batchrouter-designwiz-0.9.2.tgz'],
  ],
}];

// New web listings have no recipes in the archived desktop and terminal pickers.
export const archivedProducts = products.filter(product => !['contextwiz', 'mail'].includes(product.id));
export const releaseCatalog = [...products, ...windowsPreviews, ...developerResources];

// Scoop releases advance after a separate Windows archive check. The desktop
// picker's original recipes and web release floors never move with these pins.
for (const { scoop } of releaseCatalog) {
  if (!scoop) continue;
  const path = new URL('../bucket/' + scoop.package + '.json', import.meta.url);
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) throw new Error('Invalid Scoop version for ' + scoop.package);
  scoop.version = 'v' + manifest.version;
}
