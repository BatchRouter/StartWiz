use anyhow::{Context, Result, ensure};
use sha2::{Digest, Sha256};
use std::env;
use std::fmt::{Display, Write};
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, MutexGuard, PoisonError};
use tempfile::{Builder, tempdir};

#[derive(Clone, Copy)]
pub struct Tool {
    pub id: &'static str,
    pub name: &'static str,
    pub blurb: &'static str,
    pub summary: &'static str,
    pub repository: &'static str,
    pub version: &'static str,
    pub preview: bool,
    pub action: &'static str,
    /// Why this device cannot install the tool. Pickers still list it, disabled.
    pub unavailable: Option<&'static str>,
}

impl Tool {
    pub fn available(&self) -> bool {
        self.unavailable.is_none()
    }
}

struct Release {
    id: &'static str,
    name: &'static str,
    blurb: &'static str,
    summary: &'static str,
    repository: &'static str,
    version: &'static str,
    preview: bool,
    #[cfg_attr(not(windows), allow(dead_code))]
    launch: Launch,
    recipes: &'static [Recipe],
}

/// How a Windows install is reached afterwards. The catalog generator fills it in from
/// `windowsLaunch` in `src/products.mjs`.
#[derive(Clone, Copy)]
#[cfg_attr(not(windows), allow(dead_code))]
enum Launch {
    /// The tool puts itself where people can find it, or is not a Windows tool.
    None,
    /// A command-line tool: its folder goes on the user PATH so `command` can be typed.
    /// `legacy_dir` is a `%LOCALAPPDATA%` folder older standalone installs used.
    Cli {
        command: &'static str,
        legacy_dir: Option<&'static str>,
    },
    /// A portable desktop app: it gets a Start menu shortcut.
    Gui,
}

#[derive(Clone, Copy)]
enum Method {
    PowerShell(&'static str),
    Shell(&'static str),
    Setup,
    Portable(&'static str),
}

struct Recipe {
    os: &'static str,
    arch: &'static str,
    method: Method,
    file: &'static str,
    size: u64,
    sha256: &'static str,
}

impl Recipe {
    const fn new(
        os: &'static str,
        arch: &'static str,
        method: Method,
        file: &'static str,
        size: u64,
        sha256: &'static str,
    ) -> Self {
        Self {
            os,
            arch,
            method,
            file,
            size,
            sha256,
        }
    }

    fn action(&self) -> &'static str {
        match self.method {
            Method::PowerShell(_) | Method::Shell(_) => "Run the official per-user installer",
            Method::Setup => "Run per-user Windows Setup",
            Method::Portable(_) => "Extract to your StartWiz portable apps folder",
        }
    }
}

include!("installer_catalog.rs");

#[path = "pathenv.rs"]
mod pathenv;

/// A program from the Windows system folder, named in full. For a bare name, Windows first
/// looks in the folder StartWiz was opened from, which is often a shared Downloads folder.
fn windows_program(path: &str) -> Command {
    let windows = env::var_os("SystemRoot").map_or_else(|| r"C:\Windows".into(), PathBuf::from);
    Command::new(windows.join("System32").join(path))
}

#[cfg(windows)]
fn windows_preview_available(hide_console: bool) -> bool {
    // Windows 11 still identifies itself as OS version 10.0. Use its build number.
    // https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information
    configure_console(&mut windows_program("reg.exe"), hide_console)
        .args([
            "query",
            r"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion",
            "/v",
            "CurrentBuildNumber",
        ])
        .output()
        .ok()
        .filter(|output| output.status.success())
        .and_then(|output| {
            String::from_utf8_lossy(&output.stdout)
                .split_ascii_whitespace()
                .last()?
                .parse::<u32>()
                .ok()
        })
        .is_some_and(|build| build >= 22000)
}

#[cfg(not(windows))]
fn windows_preview_available(_: bool) -> bool {
    false
}

fn preview_blocked(release: &Release, os: &str, windows_11: bool) -> bool {
    release.preview && os == "windows" && !windows_11
}

fn compatible(
    os: &str,
    arch: &str,
    windows_11: bool,
) -> impl Iterator<Item = (&'static Release, &'static Recipe)> {
    RELEASES.iter().filter_map(move |release| {
        if preview_blocked(release, os, windows_11) {
            return None;
        }
        let recipe = release
            .recipes
            .iter()
            .find(|r| r.os == os && r.arch == arch)?;
        Some((release, recipe))
    })
}

pub fn catalog() -> Vec<Tool> {
    catalog_for(false)
}

#[allow(dead_code)] // Used by the desktop installer.
pub fn catalog_for_window() -> Vec<Tool> {
    catalog_for(true)
}

fn catalog_for(hide_console: bool) -> Vec<Tool> {
    catalog_on(
        env::consts::OS,
        env::consts::ARCH,
        windows_preview_available(hide_console),
    )
}

fn catalog_on(os: &str, arch: &str, windows_11: bool) -> Vec<Tool> {
    RELEASES
        .iter()
        .map(|release| {
            let recipe = release
                .recipes
                .iter()
                .find(|r| r.os == os && r.arch == arch);
            let unavailable = if release.preview && recipe.is_none() {
                if release.id == "shellwiz" {
                    Some("Windows 11 x64 setup, Linux x64 on website")
                } else {
                    Some("Needs Windows 11 or Linux x64")
                }
            } else if recipe.is_none() {
                Some("Not built for this processor")
            } else if preview_blocked(release, os, windows_11) {
                Some("Needs Windows 11")
            } else {
                None
            };
            Tool {
                id: release.id,
                name: release.name,
                blurb: release.blurb,
                summary: release.summary,
                repository: release.repository,
                version: release.version,
                preview: release.preview,
                action: recipe
                    .filter(|_| unavailable.is_none())
                    .map_or("", Recipe::action),
                unavailable,
            }
        })
        .collect()
}

fn verify(path: &Path, recipe: &Recipe) -> Result<()> {
    let mut file = File::open(path)?;
    ensure!(
        file.metadata()?.len() == recipe.size,
        "{} download has an unexpected size",
        recipe.file
    );
    let mut hasher = Sha256::new();
    io::copy(&mut file, &mut hasher)?;
    ensure!(
        format!("{:x}", hasher.finalize()) == recipe.sha256,
        "{} failed SHA-256 verification",
        recipe.file,
    );
    Ok(())
}

fn configure_console(command: &mut Command, _hide_console: bool) -> &mut Command {
    #[cfg(windows)]
    if _hide_console {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

/// Start `command` in a session of its own, which has no terminal and is one process group.
///
/// A step that finds the terminal StartWiz was opened from can ask for a password there. The
/// window reads no answer, so the step would wait forever, suspended, where TERM cannot end it.
#[cfg(unix)]
fn leave_terminal(command: &mut Command) {
    unsafe extern "C" {
        fn setsid() -> i32;
    }
    // SAFETY: setsid takes no arguments and is allowed between fork and exec.
    unsafe {
        std::os::unix::process::CommandExt::pre_exec(command, || match setsid() {
            -1 => Err(io::Error::last_os_error()),
            _ => Ok(()),
        });
    }
}

/// Lets the window stop a setup, also one that waits for the network.
#[derive(Default)]
pub struct Stop(Mutex<Running>);

#[derive(Default)]
struct Running {
    stopped: bool,
    process: Option<u32>,
}

impl Stop {
    fn state(&self) -> MutexGuard<'_, Running> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    #[allow(dead_code)] // Used by the desktop installer.
    pub fn requested(&self) -> bool {
        self.state().stopped
    }

    /// End the running step with everything it started, and refuse later ones.
    #[allow(dead_code)] // Used by the desktop installer.
    pub fn stop(&self) {
        let mut running = self.state();
        running.stopped = true;
        let Some(process) = running.process else {
            return;
        };
        let mut command = if cfg!(windows) {
            let mut command = windows_program("taskkill.exe");
            command.args(["/T", "/F", "/PID", &process.to_string()]);
            command
        } else {
            // Every step is the leader of its own process group, see `leave_terminal`.
            let mut command = Command::new("kill");
            command.args(["-TERM", "--", &format!("-{process}")]);
            command
        };
        let _ = configure_console(&mut command, true).output();
    }

    fn output(&self, command: &mut Command, label: &str) -> Result<std::process::Output> {
        #[cfg(unix)]
        leave_terminal(command);
        let child = {
            let mut running = self.state();
            ensure!(!running.stopped, "{label} was stopped");
            let child = configure_console(command, true)
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .spawn()
                .with_context(|| format!("Could not start {label}"))?;
            running.process = Some(child.id());
            child
        };
        let output = child.wait_with_output();
        let mut running = self.state();
        running.process = None;
        ensure!(!running.stopped, "{label} was stopped");
        output.with_context(|| format!("Could not follow {label}"))
    }
}

pub enum Output<'a> {
    Terminal,
    #[allow(dead_code)] // Used by the desktop installer.
    Captured(&'a mut String, &'a Stop),
}

impl Output<'_> {
    fn line(&mut self, line: impl Display) {
        match self {
            Self::Terminal => println!("{line}"),
            Self::Captured(details, _) => writeln!(details, "{line}").expect("write to string"),
        }
    }

    fn run(&mut self, command: &mut Command, label: &str) -> Result<()> {
        let status = match self {
            Self::Terminal => command
                .status()
                .with_context(|| format!("Could not start {label}"))?,
            Self::Captured(_, stop) => {
                let output = stop.output(command, label)?;
                for stream in [&output.stdout, &output.stderr] {
                    if !stream.is_empty() {
                        self.line(String::from_utf8_lossy(stream).trim_end());
                    }
                }
                output.status
            }
        };
        ensure!(status.success(), "{label} failed ({status})");
        Ok(())
    }
}

fn powershell() -> Command {
    let mut command = windows_program(r"WindowsPowerShell\v1.0\powershell.exe");
    command.args(["-NoLogo", "-NoProfile", "-NonInteractive"]);
    command
}

fn local_app_data() -> Result<PathBuf> {
    env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .context("Windows LOCALAPPDATA should be an absolute path")
}

fn portable_directory(release: &Release) -> Result<PathBuf> {
    Ok(local_app_data()?
        .join("StartWiz")
        .join("Portable")
        .join(release.name)
        .join(release.version))
}

fn extract_portable(
    archive: &Path,
    destination: &Path,
    entry_point: &str,
    output: &mut Output<'_>,
) -> Result<()> {
    let parent = destination
        .parent()
        .context("Portable install directory has no parent")?;
    fs::create_dir_all(parent)?;
    let working = Builder::new().prefix(".staging-").tempdir_in(parent)?;
    let extracted = working.path().join("app");
    // The pinned ZIP goes to a private, fresh directory. .NET rejects paths outside it.
    output.run(
        powershell()
            .arg("-Command")
            .arg(concat!(
                "$ErrorActionPreference = 'Stop'; ",
                "Add-Type -AssemblyName System.IO.Compression.FileSystem; ",
                "[IO.Compression.ZipFile]::ExtractToDirectory($env:STARTWIZ_PORTABLE_ZIP, $env:STARTWIZ_PORTABLE_STAGE)"
            ))
            .env("STARTWIZ_PORTABLE_ZIP", archive)
            .env("STARTWIZ_PORTABLE_STAGE", &extracted),
        "Windows ZIP extraction",
    )?;
    ensure!(
        extracted.join(entry_point).is_file(),
        "ZIP did not contain {entry_point}"
    );
    ensure!(
        !destination.exists(),
        "A folder already exists at {}",
        destination.display()
    );
    fs::rename(&extracted, destination).with_context(|| {
        format!(
            "Could not save the portable app to {}",
            destination.display()
        )
    })?;
    Ok(())
}

pub fn install(tool: &Tool) -> Result<()> {
    install_with_output(tool, &mut Output::Terminal)
}

pub fn install_with_output(tool: &Tool, output: &mut Output<'_>) -> Result<()> {
    let (release, recipe) = compatible(
        env::consts::OS,
        env::consts::ARCH,
        windows_preview_available(matches!(output, Output::Captured(..))),
    )
    .find(|(release, _)| release.id == tool.id && release.version == tool.version)
    .context("This package is unavailable on your platform")?;

    let portable = if let Method::Portable(entry_point) = recipe.method {
        let destination = portable_directory(release)?;
        if destination.exists() {
            let installed = destination.join(entry_point);
            ensure!(
                installed.is_file(),
                "A folder already exists at {}",
                destination.display()
            );
            show_portable(&installed, release.id, true, output);
            make_reachable(release, &installed, output);
            return Ok(());
        }
        Some(destination)
    } else {
        None
    };

    let work = tempdir().context("Could not create a temporary download folder")?;
    let file = work.path().join(recipe.file);
    let url = format!(
        "https://github.com/BatchRouter/{}/releases/download/{}/{}",
        release.name, release.version, recipe.file
    );
    output.line(format_args!(
        "Downloading {} {}…",
        release.name, release.version
    ));
    let mut curl = if cfg!(windows) {
        windows_program("curl.exe")
    } else {
        Command::new("curl")
    };
    output.run(
        curl.args([
            "-q",
            "--fail",
            "--silent",
            "--show-error",
            "--location",
            "--proto",
            "=https",
            "--proto-redir",
            "=https",
            "--retry",
            "2",
            "--connect-timeout",
            "15",
            // Gives up on a stalled connection. A slow one gets the time it needs.
            "--speed-limit",
            "1024",
            "--speed-time",
            "60",
            "--max-filesize",
            &recipe.size.to_string(),
            "--output",
        ])
        .arg(&file)
        .arg(&url),
        "curl download",
    )?;
    verify(&file, recipe)?;

    match recipe.method {
        Method::PowerShell(flag) => {
            let mut command = powershell();
            command
                .args(["-ExecutionPolicy", "Bypass", "-File"])
                .arg(&file);
            if !flag.is_empty() {
                command.arg(flag);
            }
            output.run(command.arg(release.version), release.name)?;
        }
        Method::Shell(flag) => {
            let mut command = Command::new("sh");
            command.arg(&file);
            if !flag.is_empty() {
                command.arg(flag);
            }
            output.run(command.arg(release.version), release.name)?;
        }
        Method::Setup => {
            output.run(
                Command::new(&file).args([
                    "/VERYSILENT",
                    "/SUPPRESSMSGBOXES",
                    "/NORESTART",
                    "/NOCLOSEAPPLICATIONS",
                    "/MERGETASKS=!defaultapp",
                ]),
                release.name,
            )?;
            let command = match release.id {
                "zipwiz" => " or run zwz in a new terminal",
                "exewiz" => " or run ewiz in a new terminal",
                _ => "",
            };
            output.line(format!(
                "Open {} from the Start menu{command}.",
                release.name
            ));
        }
        Method::Portable(entry_point) => {
            let destination = portable.context("Portable install directory is missing")?;
            extract_portable(&file, &destination, entry_point, output)?;
            show_portable(&destination.join(entry_point), release.id, false, output);
            make_reachable(release, &destination.join(entry_point), output);
        }
    }
    if matches!(recipe.method, Method::PowerShell(_)) {
        // The tool's own install.ps1 puts <lowercase name>.exe in %LOCALAPPDATA%\<Name>.
        let installed = local_app_data()?
            .join(release.name)
            .join(format!("{}.exe", release.id));
        make_reachable(release, &installed, output);
    }
    if release.id == "mcpwiz" && !matches!(recipe.method, Method::Portable(_)) {
        output.line("Connect an MCP client at https://batchrouter.github.io/McpWiz/#connect");
    }
    Ok(())
}

#[cfg(not(windows))]
fn make_reachable(_: &Release, _: &Path, _: &mut Output<'_>) {}

/// Make the installed tool easy to find: a command on PATH, or a Start menu shortcut. The
/// install itself has succeeded by now, so a failure here is reported, not returned.
#[cfg(windows)]
fn make_reachable(release: &Release, executable: &Path, output: &mut Output<'_>) {
    let hide_console = matches!(output, Output::Captured(..));
    let result = match release.launch {
        Launch::None => return,
        Launch::Gui => add_start_menu_shortcut(release, executable, hide_console, output),
        Launch::Cli {
            command,
            legacy_dir,
        } => add_to_path(
            release,
            command,
            legacy_dir,
            executable,
            hide_console,
            output,
        ),
    };
    if let Err(error) = result {
        output.line(format_args!(
            "Installed, but could not finish setting up {}: {error:#}",
            release.name
        ));
    }
}

#[cfg(windows)]
fn add_start_menu_shortcut(
    release: &Release,
    executable: &Path,
    hide_console: bool,
    output: &mut Output<'_>,
) -> Result<()> {
    ensure!(
        executable.is_file(),
        "{} was not found after the install",
        executable.display()
    );
    let link = env::var_os("APPDATA")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .context("Windows APPDATA should be an absolute path")?
        .join(r"Microsoft\Windows\Start Menu\Programs")
        .join(format!("{}.lnk", release.name));
    // Every version StartWiz installs of this app is below this folder.
    let versions = portable_directory(release)?;
    let own = versions
        .parent()
        .context("The portable app has no folder")?;
    pathenv::create_shortcut(&link, executable, own, hide_console)?;
    output.line(format_args!(
        "Added {} to the Start menu ({})",
        release.name,
        link.display()
    ));
    Ok(())
}

/// The version a standalone `mcpwiz.exe` reports, if it will say.
#[cfg(windows)]
fn reported_version(executable: &Path, hide_console: bool) -> Option<(u64, u64, u64)> {
    let output = configure_console(Command::new(executable).arg("--version"), hide_console)
        .output()
        .ok()
        .filter(|output| output.status.success())?;
    pathenv::parse_version(&format!(
        "{} {}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    ))
}

/// Put the tool's folder on the user PATH (never the machine PATH).
///
/// Only copies of this same tool are ever removed from PATH, and only these two kinds:
/// - older StartWiz portable folders, `StartWiz\Portable\<Name>\<other version>`, which each
///   new version would otherwise leave behind to be found first or to go stale;
/// - the tool's own `legacy_dir` (`%LOCALAPPDATA%\McpWiz`) when the exe there reports an older
///   version than the one installed. Nothing is deleted from disk. If that exe will not report
///   a version, it stays and the new folder is put ahead of it instead, so the new one runs.
#[cfg(windows)]
fn add_to_path(
    release: &Release,
    command: &str,
    legacy_dir: Option<&str>,
    executable: &Path,
    hide_console: bool,
    output: &mut Output<'_>,
) -> Result<()> {
    ensure!(
        executable.is_file(),
        "{} was not found after the install",
        executable.display()
    );
    let folder = executable
        .parent()
        .and_then(Path::to_str)
        .context("The install folder is not valid text")?;
    let local = local_app_data()?;
    let portable_root = local
        .join("StartWiz")
        .join("Portable")
        .join(release.name)
        .to_str()
        .context("The portable folder is not valid text")?
        .to_string();

    let mut stale_folders = Vec::new();
    let mut first = false;
    if let Some(legacy) = legacy_dir.map(|dir| local.join(dir)) {
        let legacy_exe = legacy.join(format!("{command}.exe"));
        if legacy_exe.is_file() && legacy != Path::new(folder) {
            let current = pathenv::parse_version(release.version);
            match reported_version(&legacy_exe, hide_console) {
                Some(found) if Some(found) < current => {
                    if let Some(text) = legacy.to_str() {
                        stale_folders.push(text.to_string());
                    }
                }
                Some(_) => {}
                None => first = true,
            }
        }
    }

    let expand = |entry: &str| pathenv::expand_variables(entry, &|name| env::var(name).ok());
    let old = pathenv::read_user_path()?;
    let update = pathenv::merge_path(
        &old,
        &pathenv::PathChange {
            folder,
            stale_prefixes: &[portable_root],
            stale_folders: &stale_folders,
            first,
        },
        &expand,
    );
    if update.changed {
        pathenv::write_user_path(&update.value, hide_console)?;
        pathenv::broadcast_environment_change();
    }
    for entry in &update.removed {
        output.line(format_args!(
            "Removed {entry} from PATH because it holds an older {}",
            release.name
        ));
    }
    if update.added {
        output.line(format_args!(
            "Added {folder} to PATH; open a new terminal to use {command}"
        ));
    } else if update.changed {
        output.line(format_args!(
            "Moved {folder} first on PATH; open a new terminal to use {command}"
        ));
    } else {
        output.line(format_args!(
            "{folder} is already on PATH; use {command} in a terminal"
        ));
    }
    Ok(())
}

fn show_portable(executable: &Path, id: &str, already_extracted: bool, output: &mut Output<'_>) {
    if already_extracted {
        output.line("This version is already extracted.");
    }
    if id == "mcpwiz" {
        output.line("Use this executable path in your MCP client");
        output.line(executable.display());
        output.line("Client setup guide https://batchrouter.github.io/McpWiz/#connect");
    } else {
        output.line(format_args!("Open {}", executable.display()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_previews_and_architectures() {
        assert_eq!(compatible("windows", "x86_64", false).count(), 18);
        assert_eq!(compatible("windows", "x86_64", true).count(), 21);
        for os in ["linux", "windows"] {
            let arm: Vec<_> = compatible(os, "aarch64", false)
                .map(|(release, _)| release.name)
                .collect();
            assert_eq!(
                arm,
                [
                    "SpaceWiz",
                    "SearchWiz",
                    "CopyWiz",
                    "ZipWiz",
                    "SortWiz",
                    "NoteWiz",
                    "TermWiz",
                    "StoreWiz",
                    "ExeWiz",
                    "McpWiz",
                    "DiskWiz",
                    "BootWiz",
                    "ApiWiz",
                    "GrepWiz",
                    "HashWiz",
                    "WatchWiz",
                    "BenchWiz",
                    "TaskWiz",
                ]
            );
        }
        assert_eq!(compatible("linux", "x86_64", false).count(), 20);
        assert_eq!(compatible("macos", "aarch64", true).count(), 18);
        assert_eq!(compatible("macos", "x86_64", true).count(), 18);
        assert!(compatible("windows", "x86", true).next().is_none());
    }

    #[test]
    fn linux_previews_use_the_tagged_user_installer_only_on_x64() {
        let previews = compatible("linux", "x86_64", false)
            .filter(|(release, _)| release.preview)
            .map(|(release, recipe)| {
                assert!(matches!(recipe.method, Method::Shell("--version")));
                assert_eq!(recipe.file, "install.sh");
                assert!(release.version.starts_with('v'));
                release.name
            })
            .collect::<Vec<_>>();
        assert_eq!(previews, ["FileWiz", "KeyWiz"]);
        for (os, arch) in [
            ("linux", "aarch64"),
            ("macos", "aarch64"),
            ("macos", "x86_64"),
        ] {
            assert!(compatible(os, arch, false).all(|(release, _)| !release.preview));
        }
    }

    #[test]
    fn catalog_lists_every_tool_and_explains_what_is_disabled() {
        let reasons = |os, arch, previews| -> Vec<_> {
            catalog_on(os, arch, previews)
                .into_iter()
                .filter_map(|tool| Some((tool.name, tool.unavailable?)))
                .collect()
        };
        assert_eq!(catalog_on("linux", "x86_64", false).len(), RELEASES.len());
        assert_eq!(
            reasons("linux", "x86_64", false),
            [("ShellWiz", "Windows 11 x64 setup, Linux x64 on website")]
        );
        for (os, arch) in [
            ("linux", "aarch64"),
            ("macos", "aarch64"),
            ("macos", "x86_64"),
        ] {
            assert_eq!(catalog_on(os, arch, false).len(), RELEASES.len());
            assert_eq!(
                reasons(os, arch, false),
                [
                    ("ShellWiz", "Windows 11 x64 setup, Linux x64 on website"),
                    ("FileWiz", "Needs Windows 11 or Linux x64"),
                    ("KeyWiz", "Needs Windows 11 or Linux x64"),
                ]
            );
        }
        assert!(reasons("windows", "x86_64", true).is_empty());
        assert_eq!(reasons("windows", "x86_64", false).len(), 3);
        assert!(
            reasons("windows", "x86_64", false)
                .iter()
                .all(|(_, reason)| *reason == "Needs Windows 11")
        );
        let arm = catalog_on("windows", "aarch64", true);
        assert_eq!(arm.iter().filter(|tool| tool.available()).count(), 20);
        assert!(
            arm.iter()
                .all(|tool| tool.available() != tool.action.is_empty())
        );
        for tool in catalog_on("linux", "x86_64", true) {
            assert_eq!(
                tool.repository,
                format!("https://github.com/BatchRouter/{}", tool.name)
            );
            assert!(!tool.blurb.is_empty() && tool.blurb.len() <= 40);
        }
    }

    #[test]
    fn catalog_says_which_windows_tools_are_commands_or_apps() {
        let mut commands = Vec::new();
        let mut apps = Vec::new();
        for release in RELEASES {
            match release.launch {
                Launch::None => {}
                Launch::Cli {
                    command,
                    legacy_dir,
                } => {
                    assert_eq!(command, release.id, "the command is the tool's own name");
                    commands.push((release.name, legacy_dir));
                }
                Launch::Gui => apps.push(release.name),
            }
            // Only the Windows installs are touched, and only ones StartWiz can find again.
            if !matches!(release.launch, Launch::None) {
                assert!(
                    release.recipes.iter().any(|r| r.os == "windows"
                        && matches!(r.method, Method::PowerShell(_) | Method::Portable(_))),
                    "{}",
                    release.name
                );
            }
        }
        assert_eq!(
            commands,
            [
                ("McpWiz", Some("McpWiz")),
                ("DiskWiz", None),
                ("ApiWiz", None),
                ("GrepWiz", None),
                ("HashWiz", None),
                ("WatchWiz", None),
                ("BenchWiz", None),
                ("TaskWiz", None),
            ]
        );
        assert_eq!(apps, ["ShellWiz", "FileWiz", "KeyWiz"]);
        // An installer that already handles PATH and the Start menu is left alone.
        for name in [
            "ZipWiz",
            "SpaceWiz",
            "SearchWiz",
            "CopyWiz",
            "SortWiz",
            "NoteWiz",
            "TermWiz",
            "StoreWiz",
            "BootWiz",
            "ExeWiz",
        ] {
            let release = RELEASES.iter().find(|r| r.name == name).unwrap();
            assert!(matches!(release.launch, Launch::None), "{name}");
        }
    }

    #[test]
    fn windows_programs_come_from_the_system_folder() {
        for command in [
            windows_program("curl.exe"),
            windows_program("reg.exe"),
            powershell(),
        ] {
            let program = Path::new(command.get_program());
            assert!(
                program
                    .components()
                    .any(|part| part.as_os_str() == "System32"),
                "{}",
                program.display()
            );
            #[cfg(windows)]
            assert!(
                program.is_absolute() && program.is_file(),
                "{}",
                program.display()
            );
        }
    }

    #[test]
    fn verifies_contents_even_when_size_matches() -> Result<()> {
        let directory = tempdir()?;
        let file = directory.path().join("payload");
        let recipe = Recipe::new(
            "linux",
            "x86_64",
            Method::Shell(""),
            "payload",
            3,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        );
        fs::write(&file, "ab")?;
        assert!(verify(&file, &recipe).is_err());
        fs::write(&file, "bad")?;
        assert!(verify(&file, &recipe).is_err());
        fs::write(&file, "abc")?;
        verify(&file, &recipe)
    }

    #[test]
    fn captured_output_keeps_both_streams_and_failure() {
        let (mut details, stop) = (String::new(), Stop::default());
        let mut output = Output::Captured(&mut details, &stop);
        let mut command = if cfg!(windows) {
            let mut command = Command::new("cmd.exe");
            command.args(["/d", "/c", "echo progress & echo reason 1>&2 & exit /b 4"]);
            command
        } else {
            let mut command = Command::new("sh");
            command.args(["-c", "echo progress; echo reason >&2; exit 4"]);
            command
        };
        let error = output.run(&mut command, "sample setup").unwrap_err();
        assert!(details.contains("progress"), "{details}");
        assert!(details.contains("reason"), "{details}");
        assert!(error.to_string().contains("sample setup failed"), "{error}");
    }

    #[test]
    fn stopping_ends_a_step_and_what_it_started() {
        let stop = Stop::default();
        let started = std::time::Instant::now();
        let error = std::thread::scope(|scope| {
            let step = scope.spawn(|| {
                let mut command = if cfg!(windows) {
                    let mut command = Command::new("cmd.exe");
                    command.args(["/d", "/c", "ping -n 30 127.0.0.1 & echo done"]);
                    command
                } else {
                    let mut command = Command::new("sh");
                    command.args(["-c", "sleep 30; echo done"]);
                    command
                };
                let mut details = String::new();
                Output::Captured(&mut details, &stop).run(&mut command, "sample setup")
            });
            while stop.state().process.is_none() {
                std::thread::yield_now();
            }
            #[cfg(unix)]
            {
                unsafe extern "C" {
                    fn getsid(process: i32) -> i32;
                }
                let process = stop.state().process.unwrap() as i32;
                // SAFETY: getsid only looks up a number.
                let session = unsafe { getsid(process) };
                assert_eq!(session, process, "a step must not share our terminal");
            }
            stop.stop();
            step.join().unwrap().unwrap_err()
        });
        assert_eq!(error.to_string(), "sample setup was stopped");
        assert!(started.elapsed().as_secs() < 20);
        let mut details = String::new();
        let later = Output::Captured(&mut details, &stop).run(&mut Command::new("sh"), "next");
        assert_eq!(later.unwrap_err().to_string(), "next was stopped");
    }
}
