//! What StartWiz does on Windows after an install so the tool can be found: put its folder on
//! the user PATH, or give a desktop app a Start menu shortcut.
//!
//! The decisions are pure functions so they are tested on every platform. Only the small
//! `system` module at the bottom touches the registry, the shell or the desktop, and only on
//! Windows. It needs no extra crates: one `advapi32` call reads the registry value, `reg.exe`
//! and PowerShell (both already used by the installer) write it and create the shortcut, and
//! one `user32` call broadcasts the change.
#![cfg_attr(not(windows), allow(dead_code))]

/// One edit of the user PATH.
pub struct PathChange<'a> {
    /// The folder that must be on PATH afterwards.
    pub folder: &'a str,
    /// Folders below these are older copies of the same tool and are dropped. Matching is on
    /// whole path components, so `...\McpWiz` never matches `...\McpWiz2`.
    pub stale_prefixes: &'a [String],
    /// Exact folders that are dropped too.
    pub stale_folders: &'a [String],
    /// Put the folder before every other entry, so it wins over a competing install.
    pub first: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub struct PathUpdate {
    /// The value to store. It is `old` itself when nothing changed.
    pub value: String,
    pub changed: bool,
    /// The folder was not on PATH before.
    pub added: bool,
    /// Entries that were dropped, exactly as they were written.
    pub removed: Vec<String>,
}

/// Compare entries the way Windows resolves them: variables expanded, no quotes, `\` only,
/// no trailing separator, case-insensitive.
fn key(entry: &str, expand: &dyn Fn(&str) -> String) -> String {
    let expanded = expand(entry.trim());
    let unquoted = expanded.trim().trim_matches('"');
    unquoted
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_lowercase()
}

/// Merge `change` into a raw PATH value. Entries keep their order and their text, including an
/// unexpanded `%VAR%`; only blank segments, a repeated copy of the folder and stale entries go.
pub fn merge_path(
    old: &str,
    change: &PathChange<'_>,
    expand: &dyn Fn(&str) -> String,
) -> PathUpdate {
    let folder = key(change.folder, expand);
    let prefixes: Vec<String> = change
        .stale_prefixes
        .iter()
        .map(|prefix| format!("{}\\", key(prefix, expand)))
        .collect();
    let stale: Vec<String> = change
        .stale_folders
        .iter()
        .map(|entry| key(entry, expand))
        .collect();

    let mut entries: Vec<String> = Vec::new();
    let mut removed = Vec::new();
    let mut position = None;
    for entry in old.split(';').filter(|entry| !entry.trim().is_empty()) {
        let entry_key = key(entry, expand);
        if entry_key == folder {
            if position.is_none() {
                position = Some(entries.len());
                entries.push(entry.to_string());
            }
        } else if stale.contains(&entry_key)
            || prefixes.iter().any(|prefix| entry_key.starts_with(prefix))
        {
            removed.push(entry.to_string());
        } else {
            entries.push(entry.to_string());
        }
    }
    match position {
        None if change.first => entries.insert(0, change.folder.to_string()),
        None => entries.push(change.folder.to_string()),
        Some(at) if change.first && at != 0 => {
            let entry = entries.remove(at);
            entries.insert(0, entry);
        }
        Some(_) => {}
    }

    let before: Vec<&str> = old
        .split(';')
        .filter(|entry| !entry.trim().is_empty())
        .collect();
    if before == entries {
        return PathUpdate {
            value: old.to_string(),
            changed: false,
            added: false,
            removed,
        };
    }
    PathUpdate {
        value: entries.join(";"),
        changed: true,
        added: position.is_none(),
        removed,
    }
}

/// Expand `%NAME%` with `lookup`; a name it does not know stays as written.
pub fn expand_variables(text: &str, lookup: &dyn Fn(&str) -> Option<String>) -> String {
    let mut result = String::new();
    let mut rest = text;
    while let Some(start) = rest.find('%') {
        result.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) if end > 0 => match lookup(&after[..end]) {
                Some(value) => {
                    result.push_str(&value);
                    rest = &after[end + 1..];
                }
                None => {
                    result.push('%');
                    rest = after;
                }
            },
            _ => {
                result.push('%');
                rest = after;
            }
        }
    }
    result.push_str(rest);
    result
}

/// The first `major.minor.patch` in a command's output, such as `mcpwiz 0.1.1`.
pub fn parse_version(text: &str) -> Option<(u64, u64, u64)> {
    text.split(|c: char| !(c.is_ascii_digit() || c == '.'))
        .find_map(|word| {
            let mut parts = word.split('.').map(|part| part.parse::<u64>().ok());
            Some((parts.next()??, parts.next()??, parts.next()??))
        })
}

#[cfg(windows)]
pub use system::{broadcast_environment_change, create_shortcut, read_user_path, write_user_path};

#[cfg(windows)]
mod system {
    use super::super::{configure_console as configure, powershell, windows_program};
    use anyhow::{Context, Result, bail, ensure};
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;

    pub(super) fn reg(args: &[&str], hide_console: bool) -> Result<std::process::Output> {
        configure(&mut windows_program("reg.exe"), hide_console)
            .args(args)
            .output()
            .context("Could not start reg.exe")
    }

    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn RegGetValueW(
            key: isize,
            subkey: *const u16,
            value: *const u16,
            flags: u32,
            kind: *mut u32,
            data: *mut u16,
            size: *mut u32,
        ) -> u32;
    }

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(Some(0)).collect()
    }

    /// The raw, unexpanded user PATH. A missing value is an empty PATH, but a failed read is an
    /// error: writing back a guess would erase the user's entries.
    pub fn read_user_path() -> Result<String> {
        read_path_value("Environment")
    }

    /// Read `Path` as UTF-16. `reg.exe` prints it in the console code page, which loses letters
    /// such as those in a user's folder name, and the result is written back.
    pub(super) fn read_path_value(subkey: &str) -> Result<String> {
        const HKEY_CURRENT_USER: isize = 0x8000_0001_u32 as i32 as isize;
        const STRING_UNEXPANDED: u32 = 0x1000_0006; // RRF_NOEXPAND | REG_EXPAND_SZ | REG_SZ
        const ERROR_FILE_NOT_FOUND: u32 = 2;
        const ERROR_MORE_DATA: u32 = 234;
        let (subkey, value) = (wide(subkey), wide("Path"));
        let mut data = vec![0u16; 4096];
        loop {
            let mut size = u32::try_from(data.len() * 2)?;
            // SAFETY: both names are NUL-terminated, `size` is the length of `data` in bytes,
            // and every pointer outlives the call.
            let status = unsafe {
                RegGetValueW(
                    HKEY_CURRENT_USER,
                    subkey.as_ptr(),
                    value.as_ptr(),
                    STRING_UNEXPANDED,
                    std::ptr::null_mut(),
                    data.as_mut_ptr(),
                    &mut size,
                )
            };
            match status {
                0 => {
                    let end = data.iter().position(|&unit| unit == 0);
                    return String::from_utf16(&data[..end.unwrap_or(data.len())])
                        .context("The user PATH is not valid text");
                }
                ERROR_FILE_NOT_FOUND => return Ok(String::new()),
                ERROR_MORE_DATA => data.resize(data.len() * 2, 0),
                code => bail!("Could not read the user PATH value (error {code})"),
            }
        }
    }

    /// Store the user PATH as REG_EXPAND_SZ, so `%VAR%` entries keep working.
    pub fn write_user_path(value: &str, hide_console: bool) -> Result<()> {
        write_path_value(r"HKCU\Environment", value, hide_console)
    }

    pub(super) fn write_path_value(key: &str, value: &str, hide_console: bool) -> Result<()> {
        let output = reg(
            &[
                "add",
                key,
                "/v",
                "Path",
                "/t",
                "REG_EXPAND_SZ",
                "/d",
                value,
                "/f",
            ],
            hide_console,
        )?;
        ensure!(
            output.status.success(),
            "reg.exe could not save the user PATH"
        );
        Ok(())
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn SendMessageTimeoutW(
            window: isize,
            message: u32,
            wparam: usize,
            lparam: isize,
            flags: u32,
            timeout: u32,
            result: *mut usize,
        ) -> isize;
    }

    /// Tell running programs, Explorer included, that the environment changed so new terminals
    /// see the new PATH without a sign-out.
    pub fn broadcast_environment_change() {
        const HWND_BROADCAST: isize = 0xffff;
        const WM_SETTINGCHANGE: u32 = 0x001A;
        const SMTO_ABORTIFHUNG: u32 = 0x0002;
        let area: Vec<u16> = std::ffi::OsStr::new("Environment")
            .encode_wide()
            .chain(Some(0))
            .collect();
        let mut result = 0usize;
        // SAFETY: `area` is a NUL-terminated UTF-16 string that outlives the call, and `result`
        // is a valid out pointer. A hung window is abandoned after five seconds.
        unsafe {
            SendMessageTimeoutW(
                HWND_BROADCAST,
                WM_SETTINGCHANGE,
                0,
                area.as_ptr() as isize,
                SMTO_ABORTIFHUNG,
                5000,
                &mut result,
            );
        }
    }

    /// Create or refresh `shortcut`, pointing at `target` and starting in its folder. A
    /// shortcut that already has the name is replaced only when it points into `own` or into
    /// the target's folder, so one that StartWiz did not make stays as it is.
    pub fn create_shortcut(
        shortcut: &Path,
        target: &Path,
        own: &Path,
        hide_console: bool,
    ) -> Result<()> {
        let folder = target.parent().context("The app has no folder")?;
        if let Some(parent) = shortcut.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut command = powershell();
        command
            .arg("-Command")
            .arg(concat!(
                "$ErrorActionPreference = 'Stop'; ",
                "$link = (New-Object -ComObject WScript.Shell).CreateShortcut($env:STARTWIZ_LINK); ",
                "$old = $link.TargetPath; ",
                "if ((Test-Path -LiteralPath $env:STARTWIZ_LINK) -and -not (",
                "$old.StartsWith($env:STARTWIZ_OWN, 'OrdinalIgnoreCase') -or ",
                "$old.StartsWith($env:STARTWIZ_FOLDER + '\\', 'OrdinalIgnoreCase'))) { exit 3 }; ",
                "$link.TargetPath = $env:STARTWIZ_TARGET; ",
                "$link.WorkingDirectory = $env:STARTWIZ_FOLDER; ",
                "$link.Save()"
            ))
            .env("STARTWIZ_LINK", shortcut)
            .env("STARTWIZ_TARGET", target)
            .env("STARTWIZ_FOLDER", folder)
            // With the trailing separator, `McpWiz` does not take `McpWiz2` for its own.
            .env("STARTWIZ_OWN", own.join(""));
        let output = configure(&mut command, hide_console)
            .output()
            .context("Could not start PowerShell")?;
        ensure!(
            output.status.code() != Some(3),
            "A shortcut StartWiz did not make is already at {}, so it was left as it is",
            shortcut.display()
        );
        ensure!(
            output.status.success(),
            "PowerShell could not create the shortcut: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        );
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lookup(name: &str) -> Option<String> {
        match name.to_ascii_uppercase().as_str() {
            "LOCALAPPDATA" => Some(r"C:\Users\Ana\AppData\Local".into()),
            "USERPROFILE" => Some(r"C:\Users\Ana".into()),
            _ => None,
        }
    }

    fn merge(old: &str, folder: &str, stale: &[&str], exact: &[&str], first: bool) -> PathUpdate {
        let stale: Vec<String> = stale.iter().map(ToString::to_string).collect();
        let exact: Vec<String> = exact.iter().map(ToString::to_string).collect();
        merge_path(
            old,
            &PathChange {
                folder,
                stale_prefixes: &stale,
                stale_folders: &exact,
                first,
            },
            &|entry| expand_variables(entry, &lookup),
        )
    }

    const APP: &str = r"C:\Users\Ana\AppData\Local\GrepWiz";
    const PORTABLE: &str = r"C:\Users\Ana\AppData\Local\StartWiz\Portable\McpWiz";

    #[test]
    fn appends_and_keeps_every_entry_as_written() {
        let old = r"C:\Windows;%USERPROFILE%\bin;C:\Program Files\Git\cmd";
        let update = merge(old, APP, &[], &[], false);
        assert!(update.changed && update.added);
        assert_eq!(update.value, format!("{old};{APP}"));
        assert!(update.removed.is_empty());
    }

    #[test]
    fn an_empty_or_missing_path_becomes_just_the_folder() {
        assert_eq!(merge("", APP, &[], &[], false).value, APP);
        assert_eq!(merge(";;", APP, &[], &[], true).value, APP);
    }

    #[test]
    fn already_present_is_left_byte_for_byte() {
        for old in [
            format!(r"C:\Windows;{APP};C:\Tools"),
            format!(r"C:\Windows;{}\;C:\Tools", APP.to_uppercase()),
            r"C:\Windows;%LOCALAPPDATA%\GrepWiz;C:\Tools".to_string(),
            format!("C:\\Windows;\"{APP}\";C:\\Tools;"),
            format!("C:\\Windows;{};C:\\Tools", APP.replace('\\', "/")),
        ] {
            let update = merge(&old, APP, &[], &[], false);
            assert!(!update.changed, "{old}");
            assert_eq!(update.value, old);
        }
    }

    #[test]
    fn a_repeated_copy_collapses_to_the_first() {
        let update = merge(&format!(r"{APP};C:\Windows;{APP}\"), APP, &[], &[], false);
        assert_eq!(update.value, format!(r"{APP};C:\Windows"));
    }

    #[test]
    fn drops_older_versions_of_the_same_tool_only() {
        let new = format!(r"{PORTABLE}\0.2.1");
        let old = format!(
            r"C:\Windows;{PORTABLE}\0.1.0;%LOCALAPPDATA%\StartWiz\Portable\McpWiz\0.2.0\;{PORTABLE}2\1.0;C:\Windows\System32"
        );
        let update = merge(&old, &new, &[PORTABLE], &[], false);
        assert_eq!(
            update.value,
            format!(r"C:\Windows;{PORTABLE}2\1.0;C:\Windows\System32;{new}")
        );
        assert_eq!(update.removed.len(), 2);
        assert_eq!(
            update.removed[1],
            r"%LOCALAPPDATA%\StartWiz\Portable\McpWiz\0.2.0\"
        );
        // Running it again is a no-op.
        let again = merge(&update.value, &new, &[PORTABLE], &[], false);
        assert!(!again.changed);
        assert!(again.removed.is_empty());
    }

    #[test]
    fn removing_a_stale_entry_alone_counts_as_a_change() {
        let new = format!(r"{PORTABLE}\0.2.1");
        let old = format!(r"{PORTABLE}\0.2.0;{new}");
        let update = merge(&old, &new, &[PORTABLE], &[], false);
        assert!(update.changed);
        assert_eq!(update.value, new);
    }

    #[test]
    fn a_legacy_folder_is_dropped_by_exact_match() {
        let legacy = r"C:\Users\Ana\AppData\Local\McpWiz";
        let new = format!(r"{PORTABLE}\0.2.1");
        let old = format!(r"%LOCALAPPDATA%\McpWiz;C:\Windows;{legacy}\Tools");
        let update = merge(&old, &new, &[PORTABLE], &[legacy], false);
        assert_eq!(update.value, format!(r"C:\Windows;{legacy}\Tools;{new}"));
        assert_eq!(update.removed, [r"%LOCALAPPDATA%\McpWiz"]);
    }

    #[test]
    fn first_puts_the_folder_ahead_of_a_competing_install() {
        let legacy = r"%LOCALAPPDATA%\McpWiz";
        let old = format!(r"{legacy};C:\Windows");
        assert_eq!(
            merge(&old, APP, &[], &[], true).value,
            format!(r"{APP};{old}")
        );
        let moved = merge(&format!(r"{legacy};C:\Windows;{APP}"), APP, &[], &[], true);
        assert_eq!(moved.value, format!(r"{APP};{legacy};C:\Windows"));
        assert!(!merge(&moved.value, APP, &[], &[], true).changed);
    }

    #[test]
    fn expands_known_variables_and_leaves_the_rest() {
        let expand = |text| expand_variables(text, &lookup);
        assert_eq!(expand(r"%localappdata%\x"), r"C:\Users\Ana\AppData\Local\x");
        assert_eq!(expand(r"%NOPE%\x"), r"%NOPE%\x");
        assert_eq!(expand("100%"), "100%");
        assert_eq!(expand("%%;%USERPROFILE%"), r"%%;C:\Users\Ana");
    }

    #[test]
    fn finds_a_version_in_command_output() {
        assert_eq!(parse_version("mcpwiz 0.1.1"), Some((0, 1, 1)));
        assert_eq!(parse_version("McpWiz v0.2.10 (abc)\n"), Some((0, 2, 10)));
        assert_eq!(parse_version("usage: mcpwiz [1.2]"), None);
        assert_eq!(parse_version(""), None);
        assert!(parse_version("0.1.1") < parse_version("0.2.1"));
        assert!(parse_version("0.2.10") > parse_version("0.2.9"));
    }

    #[cfg(windows)]
    #[test]
    fn a_path_survives_reading_and_writing_letter_for_letter() {
        // A key of its own: never writes the real PATH.
        let subkey = format!(r"Software\StartWiz-Test-{}", std::process::id());
        let key = format!(r"HKCU\{subkey}");
        assert_eq!(system::read_path_value(&subkey).unwrap(), "");
        let long = r"C:\Users\Zoë\東京;".repeat(500);
        for path in [
            r"%USERPROFILE%\bin;C:\Users\Zoë\東京\bin;C:\100%\",
            &long,
            "",
        ] {
            system::write_path_value(&key, path, true).unwrap();
            let read = system::read_path_value(&subkey);
            assert_eq!(read.expect("read the value back"), path);
        }
        system::reg(&["delete", &key, "/f"], true).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn reads_this_machines_user_path_and_creates_a_shortcut() {
        // Read-only: never writes the real registry.
        let path = read_user_path().expect("read the user PATH");
        assert!(!path.contains('\0'));

        let directory = tempfile::tempdir().unwrap();
        let target = std::env::current_exe().unwrap();
        let link = directory.path().join("Sub").join("Sample.lnk");
        let elsewhere = directory.path().join("Portable");
        create_shortcut(&link, &target, &elsewhere, true).expect("create the shortcut");
        let first = std::fs::metadata(&link).unwrap().len();
        assert!(first > 0);
        // An app with its own installer is not in StartWiz's folder, but its shortcut is ours.
        create_shortcut(&link, &target, &elsewhere, true).expect("refresh the shortcut");
        let own = target.parent().unwrap();
        create_shortcut(&link, &target, own, true).expect("refresh by StartWiz's folder");
        assert!(link.is_file());

        // The same name, made for something in neither folder: left alone.
        let before = std::fs::read(&link).unwrap();
        let new_target = elsewhere.join("app.exe");
        let refused = create_shortcut(&link, &new_target, &elsewhere, true);
        assert!(refused.unwrap_err().to_string().contains("left as it is"));
        assert_eq!(std::fs::read(&link).unwrap(), before);
    }
}
