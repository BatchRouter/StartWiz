use anyhow::{Context, Result, bail};
use std::io::{self, IsTerminal};
use std::process::ExitCode;

mod installer;
mod ui;

const HELP: &str = "StartWiz — pick and install Wiz tools for this computer

Usage
  startwiz                     Open the installer picker
  startwiz --plain             Pick tools using a numbered menu
  startwiz --list              Show every tool, its repository and whether it fits
  startwiz --dry-run [TOOL ...] Preview installation actions
  startwiz --help              Show this help
  startwiz --version           Show the StartWiz version

In the picker, use ↑/↓ to move, Space to tick the tools you want, and
Enter to review. Tools this computer cannot run are listed but cannot be
ticked. Press Y to install every ticked tool. Esc goes back from review and cancels
from the picker. Ctrl+C cancels from either screen.

Examples
  startwiz --dry-run
  startwiz --dry-run SearchWiz ZipWiz
";

enum Mode {
    Pick { plain: bool },
    List,
    DryRun(Vec<String>),
    Help,
    Version,
}

fn mode(args: &[String]) -> Result<Mode> {
    Ok(match args {
        [] => Mode::Pick { plain: false },
        [arg] if arg == "--plain" => Mode::Pick { plain: true },
        [arg] if arg == "--help" || arg == "-h" => Mode::Help,
        [arg] if arg == "--version" || arg == "-V" => Mode::Version,
        [arg] if arg == "--list" => Mode::List,
        [option, ids @ ..] if option == "--dry-run" => Mode::DryRun(ids.to_vec()),
        _ => bail!("Unknown arguments. Run startwiz --help for usage."),
    })
}

fn describe(tool: &installer::Tool, show_action: bool) {
    let preview = if tool.preview {
        " (Windows preview)"
    } else {
        ""
    };
    let unavailable = tool
        .unavailable
        .map(|reason| format!(" — unavailable: {reason}"))
        .unwrap_or_default();
    println!(
        "{:<10}  {} {}{preview}{unavailable}",
        tool.id, tool.name, tool.version
    );
    if show_action {
        println!("            {}", tool.action);
    } else {
        println!("            {} · {}", tool.blurb, tool.repository);
    }
}

fn plan<'a>(tools: &'a [installer::Tool], ids: &[String]) -> Result<Vec<&'a installer::Tool>> {
    if ids.is_empty() {
        return Ok(tools.iter().filter(|tool| tool.available()).collect());
    }
    let mut selected = Vec::new();
    for id in ids {
        let tool = tools
            .iter()
            .find(|tool| tool.id.eq_ignore_ascii_case(id) || tool.name.eq_ignore_ascii_case(id))
            .with_context(|| {
                format!("{id:?} is unavailable. Run startwiz --list to see compatible tools.")
            })?;
        if let Some(reason) = tool.unavailable {
            bail!(
                "{} is unavailable on this computer ({reason}). Run startwiz --list to see compatible tools.",
                tool.name
            );
        }
        if !selected
            .iter()
            .any(|existing: &&installer::Tool| existing.id == tool.id)
        {
            selected.push(tool);
        }
    }
    Ok(selected)
}

fn run(mode: Mode) -> Result<ExitCode> {
    match mode {
        Mode::Help => {
            print!("{HELP}");
            return Ok(ExitCode::SUCCESS);
        }
        Mode::Version => {
            println!("startwiz {}", env!("CARGO_PKG_VERSION"));
            return Ok(ExitCode::SUCCESS);
        }
        _ => {}
    }

    let tools = installer::catalog();
    if !tools.iter().any(installer::Tool::available) {
        bail!(
            "No Wiz packages support this platform. See https://batchrouter.github.io/StartWiz/#downloads"
        );
    }
    match mode {
        Mode::List => {
            for tool in &tools {
                describe(tool, false);
            }
        }
        Mode::DryRun(ids) => {
            let selected = match plan(&tools, &ids) {
                Ok(selected) => selected,
                Err(error) => {
                    eprintln!("StartWiz — {error}");
                    return Ok(ExitCode::from(2));
                }
            };
            println!("Installation preview");
            for tool in selected {
                describe(tool, true);
            }
            println!("Dry run complete. No tools were installed.");
        }
        Mode::Pick { plain } => {
            if !io::stdin().is_terminal() {
                bail!(
                    "Run startwiz in an interactive terminal. Use --list or --dry-run when redirecting input."
                );
            }
            let Some(chosen) = ui::pick(&tools, plain)? else {
                println!("Installation cancelled.");
                return Ok(ExitCode::SUCCESS);
            };
            let total = chosen.len();
            let mut installed = Vec::new();
            let mut failed = Vec::new();
            for (position, index) in chosen.into_iter().enumerate() {
                let tool = &tools[index];
                println!(
                    "\n[{}/{}] Installing {} {}",
                    position + 1,
                    total,
                    tool.name,
                    tool.version
                );
                match installer::install(tool) {
                    Ok(()) => {
                        println!("{} is ready.", tool.name);
                        installed.push(tool.name);
                    }
                    Err(error) => {
                        eprintln!("{} installation failed — {error:#}", tool.name);
                        failed.push(tool.name);
                    }
                }
            }
            // One failed tool never stops the rest, so finish with the whole picture.
            if total > 1 && !installed.is_empty() {
                println!("\nInstalled {}.", installed.join(", "));
            }
            if !failed.is_empty() {
                eprintln!("Installation failed for {}.", failed.join(", "));
                return Ok(ExitCode::FAILURE);
            }
        }
        Mode::Help | Mode::Version => unreachable!(),
    }
    Ok(ExitCode::SUCCESS)
}

fn main() -> ExitCode {
    let args: Result<Vec<_>> = std::env::args_os()
        .skip(1)
        .map(|arg| {
            arg.into_string()
                .map_err(|_| anyhow::anyhow!("Arguments must be valid Unicode."))
        })
        .collect();
    let mode = match args.and_then(|args| mode(&args)) {
        Ok(mode) => mode,
        Err(error) => {
            eprintln!("StartWiz — {error}");
            return ExitCode::from(2);
        }
    };
    match run(mode) {
        Ok(code) => code,
        Err(error) => {
            eprintln!("StartWiz — {error:#}");
            ExitCode::FAILURE
        }
    }
}
