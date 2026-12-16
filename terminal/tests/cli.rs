use std::process::{Command, Output, Stdio};

fn run(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_startwiz"))
        .args(args)
        .stdin(Stdio::null())
        .output()
        .expect("run StartWiz")
}

fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

#[test]
fn help_version_and_argument_errors_are_subcommand_free() {
    let help = run(&["--help"]);
    assert!(help.status.success());
    assert!(stdout(&help).contains("Usage"));
    assert!(stdout(&help).contains("--dry-run [TOOL ...]"));
    let version = run(&["--version"]);
    assert!(version.status.success());
    assert_eq!(
        stdout(&version).trim(),
        concat!("startwiz ", env!("CARGO_PKG_VERSION"))
    );
    assert_eq!(run(&["--list", "extra"]).status.code(), Some(2));
    assert_eq!(run(&["--install"]).status.code(), Some(2));
}

#[test]
fn installer_cannot_start_from_redirected_input() {
    for args in [&[][..], &["--plain"][..]] {
        let output = run(args);
        assert_eq!(output.status.code(), Some(1));
        if cfg!(any(
            target_os = "linux",
            target_os = "windows",
            target_os = "macos"
        )) {
            assert!(String::from_utf8_lossy(&output.stderr).contains("interactive terminal"));
        }
    }
}

#[test]
fn list_and_dry_run_work_without_a_terminal() {
    let list = run(&["--list"]);
    assert!(list.status.success());
    assert!(stdout(&list).contains("ZipWiz"));
    let preview = run(&["--dry-run", "ZipWiz", "zipwiz"]);
    assert!(preview.status.success());
    assert_eq!(stdout(&preview).matches("ZipWiz v").count(), 1);
    assert!(stdout(&preview).contains("No tools were installed."));
    let full = run(&["--dry-run"]);
    assert!(full.status.success());
    assert!(stdout(&full).contains("Installation preview"));
    let unknown = run(&["--dry-run", "NotARealWizTool"]);
    assert_eq!(unknown.status.code(), Some(2));
    assert!(String::from_utf8_lossy(&unknown.stderr).contains("compatible tools"));
}

#[test]
#[cfg(any(
    all(
        target_arch = "x86_64",
        any(target_os = "windows", target_os = "linux")
    ),
    all(
        target_os = "macos",
        any(target_arch = "x86_64", target_arch = "aarch64")
    )
))]
fn taskwiz_is_available_for_installation_on_supported_targets() {
    let output = run(&["--dry-run", "taskwiz"]);
    assert!(output.status.success());
    let plan = stdout(&output);
    assert!(plan.contains("TaskWiz v0.1.0"));
    assert!(plan.contains("No tools were installed."));
}
