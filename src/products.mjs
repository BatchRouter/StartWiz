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

export const products = [
  {
    id: 'space',
    name: 'SpaceWiz',
    version: 'v0.6.4',
    task: 'See what fills a drive',
    summary: 'See what’s taking up disk space with a live map of your files and folders. Review caches and installed apps.',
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
        portable: [['Tar archive for x64', 'spacewiz-x86_64-unknown-linux-gnu.tar.gz']],
      },
    },
  },
  {
    id: 'search',
    name: 'SearchWiz',
    version: 'v0.4.4',
    task: 'Find a file by name',
    summary: 'Find files and folders by name from a local index, on your desktop or in your terminal.',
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
        portable: [['Tar archive for x64', 'searchwiz-linux-x64.tar.gz']],
      },
    },
  },
  {
    id: 'copy',
    name: 'CopyWiz',
    version: 'v0.5.0',
    launch: { command: 'cwz', terminal: 'copy <source> <destination>' },
    task: 'Copy and verify files',
    summary: 'Copy files from the terminal with optional BLAKE3 verification and a report of what could not be preserved.',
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
          ['Tar archive for x64', 'copywiz-linux-x64.tar.gz'],
          ['Tar archive for ARM64', 'copywiz-linux-arm64.tar.gz'],
        ],
      },
    },
  },
  {
    id: 'zip',
    name: 'ZipWiz',
    version: 'v0.3.7',
    task: 'Work with archives',
    summary: 'Create, inspect, verify, and extract lossless archives on your desktop or with the zwz command.',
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
    id: 'mcp',
    name: 'McpWiz',
    version: 'v0.3.0',
    launch: { command: 'mwz', terminal: '--root <directory>' },
    task: 'Connect an MCP client',
    summary: 'Find guides for 19 Wiz projects and use installed Wiz commands from an MCP client. Workspace tools start in read-only mode.',
    keywords: 'codex claude agent stdio mcp server workspace archive search bundle',
    icon: 'mcpwiz-mark.svg',
    clientSetup: 'https://batchrouter.github.io/McpWiz/#connect',
    checksums: 'SHA256SUMS',
    additionalAssets: [['MCP Bundle for compatible clients', 'mcpwiz-0.3.0.mcpb']],
    scoop: {
      package: 'mcpwiz',
      architecture: 'Windows x64 or ARM64',
      scope: 'Installs both command names and a Start menu shortcut.',
    },
    unixInstallUrl: 'https://github.com/BatchRouter/McpWiz/releases/download/v0.3.0/install.sh',
    unixVersionFlag: '',
    unixInstallRequirements: 'Use a POSIX shell with curl, tar, and sha256sum or shasum.',
    downloads: {
      windows: {
        primary: ['ZIP for x64', 'mcpwiz-0.3.0-x86_64-pc-windows-msvc.zip'],
        portable: [['ZIP for ARM64', 'mcpwiz-0.3.0-aarch64-pc-windows-msvc.zip']],
        installScript: false,
      },
      macos: {
        primary: ['Tar archive for Apple silicon', 'mcpwiz-0.3.0-aarch64-apple-darwin.tar.gz'],
        portable: [['Tar archive for Intel', 'mcpwiz-0.3.0-x86_64-apple-darwin.tar.gz']],
        requirements: 'Requires macOS 12 or later.',
      },
      linux: {
        primary: ['Tar archive for x64', 'mcpwiz-0.3.0-x86_64-unknown-linux-gnu.tar.gz'],
        portable: [['Tar archive for ARM64', 'mcpwiz-0.3.0-aarch64-unknown-linux-gnu.tar.gz']],
        requirements: 'Linux builds target Ubuntu 22.04 (glibc 2.35).',
      },
    },
  },
  archiveRelease({
    id: 'disk',
    name: 'DiskWiz',
    version: 'v0.2.0',
    launch: { command: 'dwz', terminal: 'tui' },
    task: 'Inspect disks and partitions',
    summary: 'Inspect disk layouts and plan partition changes in memory. Create new GPT image files for testing.',
    keywords: 'view partition table drives hard disk gpt image disk inventory',
    related: ['space', 'Find what uses disk space with SpaceWiz'],
    scoop: {
      package: 'diskwiz',
      architecture: 'Windows x64',
      scope: 'Installs both command names and a Start menu shortcut.',
    },
  }),
  archiveRelease({
    id: 'api',
    name: 'ApiWiz',
    version: 'v0.2.0',
    launch: { command: 'awz', terminal: 'GET <url>' },
    task: 'Build and test HTTP requests',
    summary: 'Build HTTP requests and inspect response status, headers and body in a local API client.',
    keywords: 'send test rest json get post patch requests',
    scoop: {
      package: 'apiwiz',
      architecture: 'Windows x64',
      scope: 'Installs both command names and a Start menu shortcut.',
    },
  }),
  archiveRelease({
    id: 'grep',
    name: 'GrepWiz',
    version: 'v0.2.0',
    launch: { command: 'gwz', terminal: '<pattern> [paths...]' },
    task: 'Search inside files',
    summary: 'Search the contents of files and streams, preview replacements and export structured matches.',
    keywords: 'grep find file contents search text regex pattern replace matching lines',
    related: ['search', 'Find files by name with SearchWiz'],
    scoop: { package: 'grepwiz', architecture: 'Windows x64' },
    research: [
      ['Search benchmarks', 'https://github.com/BatchRouter/GrepWiz/tree/v0.1.1/benchmarks'],
    ],
  }),
  archiveRelease({
    id: 'hash',
    name: 'HashWiz',
    version: 'v0.2.0',
    launch: { command: 'hwz', terminal: 'hash <file>' },
    task: 'Check hashes and duplicates',
    summary: 'Compute BLAKE3 or SHA-256 digests, verify checksum manifests and find identical files.',
    keywords: 'calculate sha256 file checksum duplicate files integrity compare hashes',
    scoop: { package: 'hashwiz', architecture: 'Windows x64' },
    research: [
      ['Hashing benchmarks', 'https://github.com/BatchRouter/HashWiz/tree/v0.1.1/benchmarks'],
    ],
  }),
  archiveRelease({
    id: 'watch',
    name: 'WatchWiz',
    version: 'v0.2.0',
    launch: { command: 'wwz', terminal: '.' },
    task: 'Watch a folder for changes',
    summary: 'Stream file and folder changes from the terminal as readable lines or JSON events.',
    keywords: 'monitor directory filesystem changes detect create modify rename delete files',
    scoop: { package: 'watchwiz', architecture: 'Windows x64' },
    research: [
      ['Event latency benchmarks', 'https://github.com/BatchRouter/WatchWiz/tree/v0.1.1/bench'],
    ],
  }),
  archiveRelease({
    id: 'bench',
    name: 'BenchWiz',
    version: 'v0.2.0',
    launch: { command: 'bwiz', terminal: 'run -- <command>' },
    task: 'Time commands and file I/O',
    summary: 'Compare repeated command timings, measure temporary-file I/O and export raw samples as JSON.',
    keywords: 'benchmark command runtime performance launch elapsed time read write speed',
    scoop: { package: 'benchwiz', architecture: 'Windows x64' },
    research: [
      ['Timing measurements', 'https://github.com/BatchRouter/BenchWiz/tree/v0.1.1/research/startup-and-io'],
    ],
  }),
  archiveRelease({
    id: 'task',
    name: 'TaskWiz',
    version: 'v0.1.0',
    launch: { command: 'twz', terminal: 'tui' },
    task: 'Monitor running processes',
    summary: 'Inspect running processes, CPU use, memory and disk activity on your desktop or in your terminal.',
    keywords: 'task manager activity monitor process list cpu memory disk io resource usage',
    scoop: {
      package: 'taskwiz',
      architecture: 'Windows x64',
      scope: 'Installs both command names and a Start menu shortcut.',
    },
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
  checksums: 'SHA256SUMS',
  prerelease: true,
  assets: [['Windows 11 x64 ZIP', `${product.name}-windows-x64.zip`]],
});

export const windowsPreviews = [
  windowsPreview({
    id: 'shellwiz',
    name: 'ShellWiz',
    version: 'v0.1.13',
    task: 'Replace the Windows taskbar',
    summary: 'Replace the Windows taskbar, open tray apps and search active services. Manage settings, network and audio.',
    keywords: 'desktop shell taskbar start menu launcher windows 11 x64 previews end task settings network wifi audio mixer tray icons windows services process id pid',
  }),
  windowsPreview({
    id: 'filewiz',
    name: 'FileWiz',
    version: 'v0.1.3',
    task: 'Browse and preview files in tabs',
    summary: 'Browse folders in tabs, preview files and manage files with familiar Windows shortcuts.',
    keywords: 'file manager explorer folders tabs windows 11 x64',
  }),
  windowsPreview({
    id: 'keywiz',
    name: 'KeyWiz',
    version: 'v0.1.3',
    task: 'Edit ShellWiz keyboard shortcuts',
    summary: 'Edit the keyboard shortcuts ShellWiz uses to launch tools and open desktop actions.',
    keywords: 'hotkeys shortcuts keyboard shellwiz settings windows 11 x64',
  }),
];

export const developerResources = [{
  id: 'docwiz',
  name: 'DocWiz',
  version: 'v0.2.1',
  summary: 'Find install steps, examples and manuals for the Wiz suite. Keep the offline ZIP for use without a connection.',
  keywords: 'docs documentation manuals guides help offline mcp clients',
  guide: '',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [['Offline manuals ZIP', 'docwiz-v0.2.1.zip']],
}, {
  id: 'corewiz',
  name: 'CoreWiz',
  version: 'v0.3.0',
  summary: 'Build a Wiz app in Rust. Use wiz-ui for shared controls and themes, or wiz-mounts to discover mounted drives.',
  keywords: 'developer workspace rust cargo crates libraries desktop ui controls theme disks drives mounts',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [
    ['wiz-ui crate', 'wiz-ui-0.3.0.crate'],
    ['wiz-mounts crate', 'wiz-mounts-0.3.0.crate'],
  ],
}, {
  id: 'designwiz',
  name: 'DesignWiz',
  version: 'v0.6.0',
  summary: 'Browse 263 Wiz Sunset designs, including 21 suite and product marks. Explore palettes, accessible web controls and Settings patterns.',
  keywords: 'developer design system css web patterns typography themes accessibility sunset icons windows ico svg',
  guide: '#wiz-sunset',
  checksums: 'SHA256SUMS',
  prerelease: false,
  assets: [
    ['Windows icons and SVGs', 'Wiz-Sunset-0.6.0.zip'],
    ['Offline gallery ZIP', 'DesignWiz-gallery-0.6.0.zip'],
    ['npm package tarball', 'batchrouter-designwiz-0.6.0.tgz'],
  ],
}, {
  id: 'exewiz',
  name: 'ExeWiz',
  version: 'v0.5.0',
  summary: 'Open offline .ewz apps and online installers, or build your own packages. Windows and Linux kits are unsigned. The Mac app has an ad-hoc signature and lacks notarization.',
  keywords: 'developer preview portable app packaging launcher windows linux macos arm64 x64 webassembly wasm lua',
  operatingSystems: ['Windows x64', 'Windows ARM64', 'macOS Intel', 'macOS Apple silicon', 'Linux x64', 'Linux ARM64'],
  checksums: 'SHA256SUMS',
  prerelease: true,
  assets: [
    ['Windows x64 ZIP', 'ExeWiz-0.5.0-windows-x64.zip'],
    ['Windows ARM64 ZIP', 'ExeWiz-0.5.0-windows-arm64.zip'],
    ['macOS Intel', 'ExeWiz-0.5.0-macos-x64.tar.gz'],
    ['macOS Apple silicon', 'ExeWiz-0.5.0-macos-arm64.tar.gz'],
    ['Linux x64 tar.gz', 'ExeWiz-0.5.0-linux-x64.tar.gz'],
    ['Linux ARM64 tar.gz', 'ExeWiz-0.5.0-linux-arm64.tar.gz'],
    ['Offline manual (HTML)', 'ExeWiz-Manual.html'],
  ],
}];

export const releaseCatalog = [...products, ...windowsPreviews, ...developerResources];
