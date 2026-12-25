export const platforms = [
  { id: 'windows', name: 'Windows', hashCommand: "Get-FileHash -Algorithm SHA256 -LiteralPath 'filename'" },
  { id: 'macos', name: 'macOS', hashCommand: "shasum -a 256 'filename'" },
  { id: 'linux', name: 'Linux', hashCommand: "sha256sum 'filename'" },
];

function archiveRelease(product) {
  const archive = `${product.name.toLowerCase()}-${product.version.slice(1)}`;
  return {
    ...product,
    icon: `${product.name.toLowerCase()}-mark.svg`,
    checksums: 'SHA256SUMS',
    windowsVersionFlag: '',
    windowsInstallRequirements: 'Use 64-bit PowerShell and curl.exe on x64 Windows.',
    unixVersionFlag: '',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    downloads: {
      windows: {
        primary: ['ZIP for x64', `${archive}-x86_64-pc-windows-msvc.zip`],
      },
      macos: {
        primary: ['Tar archive for Apple silicon', `${archive}-aarch64-apple-darwin.tar.gz`],
        portable: [['Tar archive for Intel', `${archive}-x86_64-apple-darwin.tar.gz`]],
      },
      linux: {
        primary: ['Tar archive for x64', `${archive}-x86_64-unknown-linux-gnu.tar.gz`],
        requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
      },
    },
  };
}

// How a Windows install is reached once StartWiz has finished (terminal/src/installer.rs reads this
// from the generated catalog): a command-line tool needs its folder on PATH under `command`;
// `legacyDir` names a %LOCALAPPDATA% folder that older standalone installs used.
const cli = (command, legacyDir) => ({ kind: 'cli', command, ...(legacyDir ? { legacyDir } : {}) });
// A portable desktop app needs a Start menu shortcut so people can find it.
const gui = () => ({ kind: 'gui' });

/** The files of the apps that share one release workflow. */
const sameFiles = (name) => ({
  windows: {
    primary: ['Setup for x64', `${name}-windows-x64-setup.exe`],
    installers: [['Setup for ARM64', `${name}-windows-arm64-setup.exe`]],
    portable: [
      ['ZIP for x64', `${name}-windows-x64.zip`],
      ['ZIP for ARM64', `${name}-windows-arm64.zip`],
    ],
    installScript: false,
  },
  macos: {
    primary: ['Universal DMG', `${name}-macos-universal.dmg`],
    portable: [
      ['Tar archive for Apple silicon', `${name}-macos-apple-silicon.tar.gz`],
      ['Tar archive for Intel', `${name}-macos-intel.tar.gz`],
    ],
  },
  linux: {
    primary: ['DEB for x64', `${name}-linux-x64.deb`],
    installers: [
      ['RPM for x64', `${name}-linux-x64.rpm`],
      ['DEB for ARM64', `${name}-linux-arm64.deb`],
      ['RPM for ARM64', `${name}-linux-arm64.rpm`],
    ],
    portable: [
      ['AppImage for x64', `${name}-linux-x64.AppImage`],
      ['AppImage for ARM64', `${name}-linux-arm64.AppImage`],
      ['Tar archive for x64', `${name}-linux-x64.tar.gz`],
      ['Tar archive for ARM64', `${name}-linux-arm64.tar.gz`],
    ],
    requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
  },
});

export const products = [
  {
    id: 'space',
    name: 'SpaceWiz',
    version: 'v0.6.8',
    task: 'See what fills a drive',
    summary: 'See what’s taking up disk space with a live map of your files and folders. Review caches and installed apps.',
    blurb: 'Find large files and folders',
    keywords: 'disk space analyzer largest folders large files big files free up storage drive full cleanup treemap',
    related: ['disk', 'Inspect partitions with DiskWiz'],
    checksums: 'SHA256SUMS.txt',
    scoop: { package: 'spacewiz', architecture: 'Windows x64' },
    research: [
      ['Scan and cleanup sources', 'https://github.com/BatchRouter/SpaceWiz/tree/main/docs'],
    ],
    downloads: {
      windows: {
        primary: ['Setup for x64', 'spacewiz-windows-x64-setup.exe'],
        portable: [['ZIP for x64', 'spacewiz-x86_64-pc-windows-msvc.zip']],
      },
      macos: {
        primary: ['Universal DMG', 'spacewiz-macos-universal.dmg'],
        installers: [
          ['DMG for Apple silicon', 'spacewiz-macos-apple-silicon.dmg'],
          ['DMG for Intel', 'spacewiz-macos-intel.dmg'],
        ],
        portable: [
          ['Tar archive for Apple silicon', 'spacewiz-aarch64-apple-darwin.tar.gz'],
          ['Tar archive for Intel', 'spacewiz-x86_64-apple-darwin.tar.gz'],
        ],
      },
      linux: {
        primary: ['DEB for x64', 'spacewiz-linux-x64.deb'],
        installers: [['RPM for x64', 'spacewiz-linux-x64.rpm']],
        portable: [
          ['AppImage for x64', 'spacewiz-linux-x64.AppImage'],
          ['Tar archive for x64', 'spacewiz-x86_64-unknown-linux-gnu.tar.gz'],
        ],
      },
    },
  },
  {
    id: 'search',
    name: 'SearchWiz',
    version: 'v0.4.8',
    task: 'Find a file by name',
    summary: 'Find files and folders by name from a local index, on your desktop or in your terminal.',
    blurb: 'Search by file or folder name',
    keywords: 'search filenames locate a directory local file finder',
    related: ['grep', 'Search file contents with GrepWiz'],
    checksums: 'SHA256SUMS',
    scoop: { package: 'searchwiz', architecture: 'Windows x64' },
    research: [
      ['Performance method', 'https://github.com/BatchRouter/SearchWiz/blob/main/docs/performance.md'],
    ],
    downloads: {
      windows: {
        primary: ['Setup for x64', 'searchwiz-windows-x64-setup.exe'],
        portable: [['ZIP for x64', 'searchwiz-windows-x64-portable.zip']],
      },
      macos: {
        primary: ['Universal DMG', 'searchwiz-macos-universal.dmg'],
        installers: [
          ['DMG for Apple silicon', 'searchwiz-macos-apple-silicon.dmg'],
          ['DMG for Intel', 'searchwiz-macos-intel.dmg'],
        ],
        portable: [
          ['Tar archive for Apple silicon', 'searchwiz-macos-apple-silicon.tar.gz'],
          ['Tar archive for Intel', 'searchwiz-macos-intel.tar.gz'],
        ],
      },
      linux: {
        primary: ['DEB for x64', 'searchwiz-linux-x64.deb'],
        installers: [['RPM for x64', 'searchwiz-linux-x64.rpm']],
        portable: [
          ['AppImage for x64', 'searchwiz-linux-x64.AppImage'],
          ['Tar archive for x64', 'searchwiz-linux-x64.tar.gz'],
        ],
      },
    },
  },
  {
    id: 'copy',
    name: 'CopyWiz',
    version: 'v0.5.4',
    task: 'Copy and verify files',
    summary: 'Copy files from the desktop or terminal with optional BLAKE3 verification and a report of what could not be preserved.',
    blurb: 'Copy files with optional verification',
    keywords: 'transfer backup folders command line verify file copy',
    checksums: 'SHA256SUMS',
    scoop: { package: 'copywiz', architecture: 'Windows x64 or ARM64' },
    research: [
      ['Benchmark reports', 'https://github.com/BatchRouter/CopyWiz/tree/main/research'],
      ['Benchmark source', 'https://github.com/BatchRouter/CopyWiz/tree/main/bench'],
    ],
    downloads: {
      windows: {
        primary: ['Setup for x64', 'copywiz-windows-x64-setup.exe'],
        installers: [['Setup for ARM64', 'copywiz-windows-arm64-setup.exe']],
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
    version: 'v0.3.10',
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
        installers: [['Setup for ARM64', 'zipwiz-windows-arm64-setup.exe']],
        portable: [
          ['ZIP for x64', 'zipwiz-windows-x64-portable.zip'],
          ['ZIP for ARM64', 'zipwiz-windows-arm64-portable.zip'],
          ['CLI ZIP for x64', 'zipwiz-windows-x64-cli.zip'],
          ['CLI ZIP for ARM64', 'zipwiz-windows-arm64-cli.zip'],
        ],
        installScript: false,
      },
      macos: {
        primary: ['Universal DMG', 'zipwiz-macos-universal.dmg'],
        installers: [
          ['DMG for Apple silicon', 'zipwiz-macos-apple-silicon.dmg'],
          ['DMG for Intel', 'zipwiz-macos-intel.dmg'],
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
    version: 'v0.1.0',
    task: 'Sort files into folders',
    summary: 'Sorts a folder full of photos, music, films and documents into folders by what is in them. It shows every move first and can put everything back.',
    blurb: 'Sort files into folders',
    keywords: 'file organizer rename photos exif music tags films series documents duplicates downloads folder cleanup metadata undo',
    related: ['copy', 'Copy folders with CopyWiz'],
    checksums: 'SHA256SUMS',
    unixInstallUrl: 'https://github.com/BatchRouter/SortWiz/releases/download/v0.1.0/install.sh',
    downloads: sameFiles('sortwiz'),
  },
  {
    id: 'boot',
    name: 'BootWiz',
    version: 'v0.1.0',
    task: 'Write images to USB sticks',
    summary: 'Writes Linux, Windows and Raspberry Pi images to USB sticks and memory cards, and reads them back to check them.',
    blurb: 'Write images to USB sticks',
    keywords: 'bootable usb stick iso img flash sd card raspberry pi windows 11 installer linux live imager burn etcher rufus',
    related: ['disk', 'Inspect disks with DiskWiz'],
    checksums: 'SHA256SUMS',
    unixInstallUrl: 'https://github.com/BatchRouter/BootWiz/releases/download/v0.1.0/install.sh',
    downloads: sameFiles('bootwiz'),
  },
  {
    id: 'store',
    name: 'StoreWiz',
    version: 'v0.1.0',
    task: 'Find and update apps',
    summary: 'Find apps packed as .ewz files, install them with one click and keep them up to date. StoreWiz sets up ExeWiz by itself.',
    blurb: 'Find, install and update apps',
    keywords: 'app store package manager software library download update remove uninstall ewz',
    related: ['exe', 'Pack your own app with ExeWiz'],
    checksums: 'SHA256SUMS',
    unixInstallUrl: 'https://github.com/BatchRouter/StoreWiz/releases/download/v0.1.0/install.sh',
    downloads: sameFiles('storewiz'),
  },
  {
    id: 'exe',
    name: 'ExeWiz',
    version: 'v0.5.2',
    task: 'Run and build .ewz apps',
    summary: 'Runs .ewz apps and installers with a double-click, and builds portable apps for Windows, macOS and Linux.',
    blurb: 'Run and build .ewz apps',
    keywords: 'portable app packaging runner installer windows linux macos arm64 x64 webassembly wasm lua',
    related: ['store', 'Find .ewz apps with StoreWiz'],
    checksums: 'SHA256SUMS',
    additionalAssets: [['Offline manual', 'ExeWiz-Manual.html']],
    unixInstallUrl: 'https://github.com/BatchRouter/ExeWiz/releases/download/v0.5.2/install.sh',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    downloads: {
      windows: {
        primary: ['Setup for x64', 'ExeWiz-0.5.2-windows-x64-setup.exe'],
        installers: [['Setup for ARM64', 'ExeWiz-0.5.2-windows-arm64-setup.exe']],
        portable: [
          ['ZIP for x64', 'ExeWiz-0.5.2-windows-x64.zip'],
          ['ZIP for ARM64', 'ExeWiz-0.5.2-windows-arm64.zip'],
        ],
        installScript: false,
      },
      macos: {
        primary: ['DMG for Apple silicon', 'ExeWiz-0.5.2-macos-arm64.dmg'],
        installers: [['DMG for Intel', 'ExeWiz-0.5.2-macos-x64.dmg']],
        portable: [
          ['Tar archive for Apple silicon', 'ExeWiz-0.5.2-macos-arm64.tar.gz'],
          ['Tar archive for Intel', 'ExeWiz-0.5.2-macos-x64.tar.gz'],
        ],
        requirements: 'Requires macOS 13 or later.',
      },
      linux: {
        primary: ['DEB for x64', 'ExeWiz-0.5.2-linux-x64.deb'],
        installers: [
          ['RPM for x64', 'ExeWiz-0.5.2-linux-x64.rpm'],
          ['DEB for ARM64', 'ExeWiz-0.5.2-linux-arm64.deb'],
          ['RPM for ARM64', 'ExeWiz-0.5.2-linux-arm64.rpm'],
        ],
        portable: [
          ['Tar archive for x64', 'ExeWiz-0.5.2-linux-x64.tar.gz'],
          ['Tar archive for ARM64', 'ExeWiz-0.5.2-linux-arm64.tar.gz'],
        ],
        requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
      },
    },
  },
  {
    id: 'mcp',
    name: 'McpWiz',
    version: 'v0.4.1',
    task: 'Connect an MCP client',
    summary: 'Find guides for all 20 Wiz projects and use installed Wiz commands from an MCP client. Workspace tools start in read-only mode.',
    blurb: 'Use Wiz commands from an MCP client',
    keywords: 'codex claude agent stdio mcp server workspace archive search bundle',
    icon: 'mcpwiz-mark.svg',
    // Older standalone McpWiz installs put mcpwiz.exe in %LOCALAPPDATA%\McpWiz and stay first on PATH.
    windowsLaunch: cli('mcpwiz', 'McpWiz'),
    clientSetup: 'https://batchrouter.github.io/McpWiz/#connect',
    checksums: 'SHA256SUMS',
    additionalAssets: [['MCP Bundle for compatible clients', 'mcpwiz-0.4.1.mcpb']],
    scoop: {
      package: 'mcpwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs the mcpwiz command. Use the client setup guide to connect it to your MCP client.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/McpWiz/releases/download/v0.4.1/install.sh',
    unixVersionFlag: '',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    downloads: {
      windows: {
        primary: ['ZIP for x64', 'mcpwiz-0.4.1-x86_64-pc-windows-msvc.zip'],
        portable: [['ZIP for ARM64', 'mcpwiz-0.4.1-aarch64-pc-windows-msvc.zip']],
        installScript: false,
      },
      macos: {
        primary: ['Tar archive for Apple silicon', 'mcpwiz-0.4.1-aarch64-apple-darwin.tar.gz'],
        portable: [['Tar archive for Intel', 'mcpwiz-0.4.1-x86_64-apple-darwin.tar.gz']],
        requirements: 'Requires macOS 12 or later.',
      },
      linux: {
        primary: ['Tar archive for x64', 'mcpwiz-0.4.1-x86_64-unknown-linux-gnu.tar.gz'],
        portable: [['Tar archive for ARM64', 'mcpwiz-0.4.1-aarch64-unknown-linux-gnu.tar.gz']],
        requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
      },
    },
  },
  archiveRelease({
    id: 'disk',
    name: 'DiskWiz',
    version: 'v0.2.1',
    task: 'Inspect disks and partitions',
    summary: 'Inspect disk layouts and plan partition changes in memory. Create new GPT image files for testing.',
    blurb: 'Inspect disks and plan partitions',
    keywords: 'view partition table drives hard disk gpt image disk inventory',
    related: ['space', 'Find what uses disk space with SpaceWiz'],
    windowsLaunch: cli('diskwiz'),
    scoop: {
      package: 'diskwiz',
      architecture: 'Windows x64',
      scope: 'Installs the diskwiz command and a Start menu shortcut.',
    },
  }),
  archiveRelease({
    id: 'api',
    name: 'ApiWiz',
    version: 'v0.2.4',
    task: 'Build and test HTTP requests',
    summary: 'Build HTTP requests and inspect response status, headers and body in a local API client.',
    blurb: 'Send and inspect HTTP requests',
    keywords: 'send test rest json get post patch requests',
    windowsLaunch: cli('apiwiz'),
    scoop: {
      package: 'apiwiz',
      architecture: 'Windows x64',
      scope: 'Installs the apiwiz command and a Start menu shortcut.',
    },
  }),
  archiveRelease({
    id: 'grep',
    name: 'GrepWiz',
    version: 'v0.2.2',
    task: 'Search inside files',
    summary: 'Search the contents of files and streams, preview replacements and export structured matches.',
    blurb: 'Search text in files and streams',
    keywords: 'grep find file contents search text regex pattern replace matching lines',
    related: ['search', 'Find files by name with SearchWiz'],
    windowsLaunch: cli('grepwiz'),
    scoop: { package: 'grepwiz', architecture: 'Windows x64' },
    research: [
      ['Search benchmarks', 'https://github.com/BatchRouter/GrepWiz/tree/v0.1.1/benchmarks'],
    ],
  }),
  archiveRelease({
    id: 'hash',
    name: 'HashWiz',
    version: 'v0.2.2',
    task: 'Check hashes and duplicates',
    summary: 'Compute BLAKE3 or SHA-256 digests, verify checksum manifests and find identical files.',
    blurb: 'Compute and verify file checksums',
    keywords: 'calculate sha256 file checksum duplicate files integrity compare hashes',
    windowsLaunch: cli('hashwiz'),
    scoop: { package: 'hashwiz', architecture: 'Windows x64' },
    research: [
      ['Hashing benchmarks', 'https://github.com/BatchRouter/HashWiz/tree/v0.1.1/benchmarks'],
    ],
  }),
  archiveRelease({
    id: 'watch',
    name: 'WatchWiz',
    version: 'v0.2.2',
    task: 'Watch a folder for changes',
    summary: 'Stream file and folder changes from the terminal as readable lines or JSON events.',
    blurb: 'Watch for file and folder changes',
    keywords: 'monitor directory filesystem changes detect create modify rename delete files',
    windowsLaunch: cli('watchwiz'),
    scoop: { package: 'watchwiz', architecture: 'Windows x64' },
    research: [
      ['Event latency benchmarks', 'https://github.com/BatchRouter/WatchWiz/tree/v0.1.1/bench'],
    ],
  }),
  archiveRelease({
    id: 'bench',
    name: 'BenchWiz',
    version: 'v0.2.2',
    task: 'Time commands and file I/O',
    summary: 'Compare repeated command timings, measure temporary-file I/O and export raw samples as JSON.',
    blurb: 'Measure command and disk I/O timings',
    keywords: 'benchmark command runtime performance launch elapsed time read write speed',
    windowsLaunch: cli('benchwiz'),
    scoop: { package: 'benchwiz', architecture: 'Windows x64' },
    research: [
      ['Timing measurements', 'https://github.com/BatchRouter/BenchWiz/tree/v0.1.1/research/startup-and-io'],
    ],
  }),
  archiveRelease({
    id: 'task',
    name: 'TaskWiz',
    version: 'v0.2.1',
    task: 'Monitor running processes',
    summary: 'Compare CPU, memory and disk activity by process on your desktop or in a terminal.',
    blurb: 'Monitor running processes',
    keywords: 'task manager monitor process list cpu memory disk io activity',
    windowsLaunch: cli('taskwiz'),
    scoop: { package: 'taskwiz', architecture: 'Windows x64' },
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

const windowsPreview = (product) => ({
  ...product,
  windowsLaunch: gui(),
  checksums: 'SHA256SUMS',
  prerelease: true,
  assets: [['Windows 11 x64 ZIP', `${product.name}-windows-x64.zip`]],
});

export const windowsPreviews = [
  windowsPreview({
    id: 'shellwiz',
    name: 'ShellWiz',
    version: 'v0.1.16',
    summary: 'Replace the Windows taskbar, open tray apps and search active services. Manage settings, network and audio.',
    blurb: 'Replace the Windows taskbar',
    keywords: 'desktop shell taskbar start menu launcher windows 11 x64 previews end task settings network wifi audio mixer tray icons windows services process id pid',
  }),
  windowsPreview({
    id: 'filewiz',
    name: 'FileWiz',
    version: 'v0.1.6',
    summary: 'Browse folders in tabs, preview files and manage files with familiar Windows shortcuts.',
    blurb: 'Browse and preview files in tabs',
    keywords: 'file manager explorer folders tabs windows 11 x64',
  }),
  windowsPreview({
    id: 'keywiz',
    name: 'KeyWiz',
    version: 'v0.1.5',
    summary: 'Edit the keyboard shortcuts ShellWiz uses to launch tools and open desktop actions.',
    blurb: 'Edit ShellWiz keyboard shortcuts',
    keywords: 'hotkeys shortcuts keyboard shellwiz settings windows 11 x64',
  }),
];

export const developerResources = [{
  id: 'docwiz',
  name: 'DocWiz',
  version: 'v0.2.2',
  summary: 'Find install steps, examples and manuals for the Wiz suite. Keep the offline ZIP for use without a connection.',
  keywords: 'docs documentation manuals guides help offline mcp clients',
  guide: '',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [['Offline manuals ZIP', 'docwiz-v0.2.2.zip']],
}, {
  id: 'designwiz',
  name: 'DesignWiz',
  version: 'v0.7.0',
  summary: 'Browse 263 Wiz Sunset icons, including 21 product and suite marks. Explore palettes, accessible web controls and Settings patterns.',
  keywords: 'developer design system css web patterns typography themes accessibility sunset icons windows ico svg',
  guide: '#wiz-sunset',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [
    ['Windows icons and SVGs', 'Wiz-Sunset-0.7.0.zip'],
    ['Offline gallery ZIP', 'DesignWiz-gallery-0.7.0.zip'],
    ['npm package tarball', 'batchrouter-designwiz-0.7.0.tgz'],
  ],
}];

export const releaseCatalog = [...products, ...windowsPreviews, ...developerResources];
