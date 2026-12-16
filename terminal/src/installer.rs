use anyhow::{Context, Result, ensure};
use sha2::{Digest, Sha256};
use std::env;
use std::fmt::{Display, Write};
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;
use tempfile::{Builder, tempdir};

#[derive(Clone, Copy)]
pub struct Tool {
    pub id: &'static str,
    pub name: &'static str,
    pub summary: &'static str,
    pub version: &'static str,
    pub preview: bool,
    pub action: &'static str,
}

struct Release {
    id: &'static str,
    name: &'static str,
    summary: &'static str,
    version: &'static str,
    preview: bool,
    recipes: &'static [Recipe],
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
            Method::Portable("mwz.exe") => {
                "Extract to your StartWiz portable apps folder and add a Start menu shortcut"
            }
            Method::Portable(_) => "Extract to your StartWiz portable apps folder",
        }
    }
}

include!("installer_catalog.rs");

#[cfg(windows)]
fn windows_preview_available(hide_console: bool) -> bool {
    // Windows 11 still identifies itself as OS version 10.0. Use its build number.
    // https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information
    configure_console(&mut Command::new("reg.exe"), hide_console)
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

fn compatible(
    os: &str,
    arch: &str,
    include_previews: bool,
) -> impl Iterator<Item = (&'static Release, &'static Recipe)> {
    RELEASES.iter().filter_map(move |release| {
        if release.preview && !include_previews {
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
    compatible(
        env::consts::OS,
        env::consts::ARCH,
        windows_preview_available(hide_console),
    )
    .map(|(release, recipe)| Tool {
        id: release.id,
        name: release.name,
        summary: release.summary,
        version: release.version,
        preview: release.preview,
        action: recipe.action(),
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

pub enum Output<'a> {
    Terminal,
    #[allow(dead_code)] // Used by the desktop installer.
    Captured(&'a mut String),
}

impl Output<'_> {
    fn line(&mut self, line: impl Display) {
        match self {
            Self::Terminal => println!("{line}"),
            Self::Captured(details) => writeln!(details, "{line}").expect("write to string"),
        }
    }

    fn run(&mut self, command: &mut Command, label: &str) -> Result<()> {
        let start_error = || format!("Could not start {label}");
        let status = match self {
            Self::Terminal => command.status().with_context(start_error)?,
            Self::Captured(_) => {
                let output = configure_console(command, true)
                    .output()
                    .with_context(start_error)?;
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
    let mut command = Command::new("powershell.exe");
    command.args(["-NoLogo", "-NoProfile", "-NonInteractive"]);
    command
}

fn portable_directory(release: &Release) -> Result<PathBuf> {
    let local = env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .context("Windows LOCALAPPDATA should be an absolute path")?;
    Ok(local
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
        windows_preview_available(matches!(output, Output::Captured(_))),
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
            return finish_portable(&installed, release.id, true, output);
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
    output.run(
        Command::new(if cfg!(windows) { "curl.exe" } else { "curl" })
            .args([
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
                "--max-time",
                "240",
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
            output.line("Open ZipWiz from the Start menu or run zwz in a new terminal.");
        }
        Method::Portable(entry_point) => {
            let destination = portable.context("Portable install directory is missing")?;
            extract_portable(&file, &destination, entry_point, output)?;
            finish_portable(&destination.join(entry_point), release.id, false, output)?;
        }
    }
    if release.id == "mcpwiz" && !matches!(recipe.method, Method::Portable(_)) {
        output.line("Connect an MCP client at https://batchrouter.github.io/McpWiz/#connect");
    }
    Ok(())
}

fn mcp_shortcut(executable: &Path) -> Command {
    let mut command = powershell();
    command
        .arg("-Command")
        .arg(concat!(
            "$ErrorActionPreference = 'Stop'; ",
            "$folder = $env:STARTWIZ_SHORTCUT_DIR; ",
            "if (-not $folder) { $folder = [Environment]::GetFolderPath('Programs') }; ",
            "if (-not $folder) { throw 'The per-user Start menu folder is unavailable.' }; ",
            "[IO.Directory]::CreateDirectory($folder) | Out-Null; ",
            "$shell = New-Object -ComObject WScript.Shell; ",
            "$link = $shell.CreateShortcut((Join-Path $folder 'McpWiz.lnk')); ",
            "$link.TargetPath = $env:STARTWIZ_PORTABLE_EXE; ",
            "$link.Arguments = 'desktop'; ",
            "$link.WorkingDirectory = Split-Path -LiteralPath $env:STARTWIZ_PORTABLE_EXE; ",
            "$link.Save()"
        ))
        .env("STARTWIZ_PORTABLE_EXE", executable)
        .env_remove("STARTWIZ_SHORTCUT_DIR");
    command
}

fn finish_portable(
    executable: &Path,
    id: &str,
    already_extracted: bool,
    output: &mut Output<'_>,
) -> Result<()> {
    if already_extracted {
        output.line("This version is already extracted.");
    }
    if id == "mcpwiz" {
        output.line("Use this executable path in your MCP client");
        output.line(executable.display());
        if executable.file_name().is_some_and(|name| name == "mwz.exe") {
            output.run(&mut mcp_shortcut(executable), "McpWiz Start menu shortcut")?;
            output.line("Open McpWiz from the Start menu.");
            let quoted = executable.to_string_lossy().replace('\'', "''");
            output.line("Open the desktop setup from PowerShell");
            output.line(format_args!("& '{quoted}' desktop"));
        }
        output.line("Client setup guide https://batchrouter.github.io/McpWiz/#connect");
    } else {
        output.line(format_args!("Open {}", executable.display()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_previews_and_architectures() {
        assert_eq!(compatible("windows", "x86_64", false).count(), 12);
        assert_eq!(compatible("windows", "x86_64", true).count(), 15);
        for os in ["linux", "windows"] {
            let arm: Vec<_> = compatible(os, "aarch64", true)
                .map(|(release, _)| release.name)
                .collect();
            assert_eq!(arm, ["CopyWiz", "ZipWiz", "McpWiz"]);
        }
        for (os, arch) in [
            ("linux", "x86_64"),
            ("macos", "aarch64"),
            ("macos", "x86_64"),
        ] {
            assert_eq!(compatible(os, arch, true).count(), 12);
            assert!(compatible(os, arch, false).any(|(release, _)| release.name == "TaskWiz"));
        }
        assert!(
            compatible("windows", "x86_64", false).any(|(release, _)| release.name == "TaskWiz")
        );
        assert!(compatible("windows", "x86", true).next().is_none());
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

    #[cfg(windows)]
    #[test]
    fn mcp_shortcut_launches_the_desktop_with_the_short_executable() -> Result<()> {
        let directory = Builder::new().prefix("startwiz's test ").tempdir()?;
        let executable = directory.path().join("mwz.exe");
        let programs = directory.path().join("Programs");
        fs::write(&executable, "")?;
        let mut details = String::new();
        Output::Captured(&mut details).run(
            mcp_shortcut(&executable).env("STARTWIZ_SHORTCUT_DIR", &programs),
            "McpWiz Start menu shortcut",
        )?;
        let read_link = powershell()
            .args([
                "-Command",
                "$link = (New-Object -ComObject WScript.Shell).CreateShortcut($env:STARTWIZ_TEST_LNK); $link.TargetPath; $link.Arguments; $link.WorkingDirectory",
            ])
            .env("STARTWIZ_TEST_LNK", programs.join("McpWiz.lnk"))
            .output()?;
        assert!(read_link.status.success());
        let properties = String::from_utf8_lossy(&read_link.stdout);
        let mut properties = properties.lines();
        assert_eq!(properties.next().map(Path::new), Some(executable.as_path()));
        assert_eq!(properties.next(), Some("desktop"));
        assert_eq!(properties.next().map(Path::new), Some(directory.path()));
        Ok(())
    }

    #[test]
    fn captured_output_keeps_both_streams_and_failure() {
        let mut details = String::new();
        let mut output = Output::Captured(&mut details);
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
}
