#![cfg_attr(not(test), windows_subsystem = "windows")]

use std::{
    env,
    ffi::c_void,
    io,
    os::windows::process::CommandExt,
    path::Path,
    process::{self, Command, ExitStatus, Stdio},
    ptr,
};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const MB_ICONERROR: u32 = 0x10;
const DESKTOP_COMMANDS: [(&str, &str); 8] = [
    ("Open-BenchWiz.exe", "bwiz.exe"),
    ("Open-GrepWiz.exe", "gwz.exe"),
    ("Open-HashWiz.exe", "hwz.exe"),
    ("Open-WatchWiz.exe", "wwz.exe"),
    ("Open-McpWiz.exe", "mwz.exe"),
    ("Open-ApiWiz.exe", "awz.exe"),
    ("Open-DiskWiz.exe", "dwz.exe"),
    ("Open-TaskWiz.exe", "twz.exe"),
];

#[link(name = "user32")]
unsafe extern "system" {
    fn MessageBoxW(owner: *mut c_void, text: *const u16, title: *const u16, flags: u32) -> i32;
}

fn show_error(error: &io::Error) {
    let text: Vec<u16> = error.to_string().encode_utf16().chain([0]).collect();
    let title: Vec<u16> = "Wiz desktop launcher".encode_utf16().chain([0]).collect();
    // Both strings are null-terminated and live until the dialog closes.
    unsafe { MessageBoxW(ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_ICONERROR) };
}

fn desktop_command(launcher: &Path) -> io::Result<&'static str> {
    let name = launcher.file_name().unwrap_or_default();
    DESKTOP_COMMANDS
        .into_iter()
        .find(|(filename, _)| name.eq_ignore_ascii_case(filename))
        .map(|(_, command)| command)
        .ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidInput,
                "Open the desktop launcher with its original name in the Wiz app package.",
            )
        })
}

fn launch_desktop(launcher: &Path) -> io::Result<ExitStatus> {
    let name = desktop_command(launcher)?;
    let folder = launcher
        .parent()
        .filter(|directory| directory.is_absolute())
        .ok_or_else(|| io::Error::other("Could not locate the Wiz app folder."))?;
    let executable = folder.join(name);
    Command::new(&executable)
        .arg("desktop")
        .current_dir(folder)
        .creation_flags(CREATE_NO_WINDOW)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|error| {
            let message = if error.kind() == io::ErrorKind::NotFound {
                format!(
                    "Could not find {}. Keep the launcher and the app files together in the same folder.",
                    executable.display()
                )
            } else {
                format!("Could not open {}.\n\n{error}", executable.display())
            };
            io::Error::new(error.kind(), message)
        })
}

fn main() {
    match env::current_exe().and_then(|launcher| launch_desktop(&launcher)) {
        Ok(status) => process::exit(status.code().unwrap_or(1)),
        Err(error) => {
            show_error(&error);
            process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, path::PathBuf};

    struct Scratch(PathBuf);

    impl Scratch {
        fn new() -> io::Result<Self> {
            let path = env::temp_dir().join(format!("Wiz desktop fixture {}", process::id()));
            fs::create_dir(&path)?;
            Ok(Self(path))
        }
    }

    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn matches_only_packaged_names() {
        for (launcher, executable) in DESKTOP_COMMANDS {
            assert_eq!(desktop_command(Path::new(launcher)).unwrap(), executable);
            let uppercase = launcher.to_ascii_uppercase();
            assert_eq!(desktop_command(Path::new(&uppercase)).unwrap(), executable);
        }
        for invalid in [
            "bWiz.exe",
            "Open-BenchWiz.exe.bak",
            "Open-BenchWiz",
            "Open-OtherWiz.exe",
        ] {
            assert_eq!(
                desktop_command(Path::new(invalid)).unwrap_err().kind(),
                io::ErrorKind::InvalidInput
            );
        }
    }

    #[test]
    fn runs_the_sibling_in_desktop_mode_without_a_console() -> io::Result<()> {
        let scratch = Scratch::new()?;
        let package = scratch.0.join("Wiz app files");
        fs::create_dir(&package)?;
        let launcher = package.join("OPEN-TaskWiz.EXE");
        fs::copy(
            env::var_os("WIZ_DESKTOP_TEST_LAUNCHER").expect("set the compiled launcher path"),
            &launcher,
        )?;

        let missing = launch_desktop(&launcher).unwrap_err();
        assert_eq!(missing.kind(), io::ErrorKind::NotFound);
        assert!(missing.to_string().contains("twz.exe"));

        let source = scratch.0.join("fixture.rs");
        fs::write(
            &source,
            r#"
use std::{env, ffi::c_void, fs, process};

#[link(name = "kernel32")]
unsafe extern "system" {
    fn GetConsoleWindow() -> *mut c_void;
}

fn main() {
    assert!(unsafe { GetConsoleWindow() }.is_null());
    assert!(env::args_os().skip(1).eq(["desktop"]));
    fs::write("receipt.txt", env::current_dir().unwrap().to_string_lossy().as_bytes()).unwrap();
    process::exit(301);
}
"#,
        )?;
        let target = env::var_os("WIZ_DESKTOP_TEST_TARGET").expect("set the Windows target triple");
        assert!(
            Command::new("rustc")
                .args(["+stable", "--edition=2024", "--target"])
                .arg(target)
                .arg(&source)
                .arg("-o")
                .arg(package.join("twz.exe"))
                .status()?
                .success()
        );

        let status = Command::new(launcher)
            .current_dir(&scratch.0)
            .arg("this-argument-must-not-be-forwarded")
            .status()?;
        assert_eq!(status.code(), Some(301));
        let cwd = fs::read_to_string(package.join("receipt.txt"))?;
        assert_eq!(fs::canonicalize(cwd)?, fs::canonicalize(package)?);
        Ok(())
    }
}
