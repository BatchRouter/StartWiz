#![cfg_attr(all(windows, not(test)), windows_subsystem = "windows")]

use std::{env, io::Cursor, path::Path};

use anyhow::{Context, Result, bail};
use eframe::egui;

#[allow(dead_code)]
#[path = "../../terminal/src/installer.rs"]
mod installer;
mod ui;

use installer::Tool;

const TITLE: &str = "StartWiz Setup";

#[derive(Debug, PartialEq, Eq)]
enum Entry {
    Browse,
    Review(usize),
    Unsupported(String),
}

fn entry(executable: &Path, tools: &[Tool]) -> Entry {
    let Some(name) = executable.file_name().and_then(|name| name.to_str()) else {
        return Entry::Browse;
    };
    let lowercase = name.to_ascii_lowercase();
    let stem = lowercase.strip_suffix(".exe").unwrap_or(&lowercase);
    let Some(product) = stem.strip_suffix("-setup").filter(|p| *p != "startwiz") else {
        return Entry::Browse;
    };
    // A focused setup file ticks its own tool, but only one this device can run.
    tools
        .iter()
        .position(|tool| tool.available() && tool.name.eq_ignore_ascii_case(product))
        .map_or_else(
            || Entry::Unsupported(name[..product.len()].to_owned()),
            Entry::Review,
        )
}

fn window_icon() -> Result<egui::IconData> {
    let mut decoder = png::Decoder::new(Cursor::new(include_bytes!(
        "../../src/assets/startwiz-mark.png"
    )));
    decoder.set_transformations(png::Transformations::normalize_to_color8());
    let mut reader = decoder.read_info()?;
    let mut pixels = vec![
        0;
        reader
            .output_buffer_size()
            .context("StartWiz icon is too large")?
    ];
    let frame = reader.next_frame(&mut pixels)?;
    let rgba = match frame.color_type {
        png::ColorType::Rgba => {
            pixels.truncate(frame.buffer_size());
            pixels
        }
        png::ColorType::Rgb => pixels[..frame.buffer_size()]
            .as_chunks::<3>()
            .0
            .iter()
            .flat_map(|rgb| [rgb[0], rgb[1], rgb[2], 255])
            .collect(),
        _ => bail!("StartWiz icon should be RGB or RGBA"),
    };
    Ok(egui::IconData {
        rgba,
        width: frame.width,
        height: frame.height,
    })
}

fn main() -> Result<()> {
    let mut args = env::args_os();
    let executable = args.next().unwrap_or_default();
    let mode = args.next();
    if args.next().is_some() {
        bail!("Usage: startwiz-setup [--dry-run | --version]");
    }
    let dry_run = match mode.as_deref().and_then(|flag| flag.to_str()) {
        None if mode.is_none() => false,
        Some("--dry-run") => true,
        Some("--version") => {
            println!("startwiz-setup {}", env!("CARGO_PKG_VERSION"));
            return Ok(());
        }
        _ => bail!("Usage: startwiz-setup [--dry-run | --version]"),
    };
    let tools = installer::catalog_for_window();
    let entry = entry(Path::new(&executable), &tools);
    if dry_run {
        match entry {
            Entry::Browse => println!("Choose tools"),
            Entry::Review(index) => {
                println!("Review {} {}", tools[index].name, tools[index].version)
            }
            Entry::Unsupported(name) => println!("{name} is unavailable on this device"),
        }
        for tool in &tools {
            match tool.unavailable {
                Some(reason) => println!("{} {} (unavailable: {reason})", tool.name, tool.version),
                None => println!("{} {}", tool.name, tool.version),
            }
        }
        return Ok(());
    }

    eframe::run_native(
        TITLE,
        eframe::NativeOptions {
            viewport: wiz_ui::frameless(egui::ViewportBuilder::default())
                .with_inner_size([500.0, 530.0])
                .with_min_inner_size([400.0, 408.0])
                .with_icon(window_icon()?),
            ..Default::default()
        },
        Box::new(move |creation| Ok(Box::new(ui::Setup::new(&creation.egui_ctx, tools, entry)))),
    )
    .map_err(|error| anyhow::anyhow!("{TITLE} could not open: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn entry_selects_only_compatible_catalog_tools() {
        let zipwiz = Tool {
            id: "zipwiz",
            name: "ZipWiz",
            blurb: "",
            summary: "",
            repository: "",
            version: "v1",
            preview: false,
            action: "",
            unavailable: None,
        };
        let keywiz = Tool {
            id: "keywiz",
            name: "KeyWiz",
            unavailable: Some("Windows only"),
            ..zipwiz
        };
        let tools = [zipwiz, keywiz];
        for generic in ["StartWiz-Setup.exe", "StartWiz-Setup", "startwiz-setup"] {
            assert_eq!(entry(Path::new(generic), &tools), Entry::Browse);
        }
        for product in [
            "ZipWiz-Setup.exe",
            "ZIPWIZ-SETUP.EXE",
            "ZipWiz Setup.app/Contents/MacOS/ZipWiz-Setup",
        ] {
            assert_eq!(entry(Path::new(product), &tools), Entry::Review(0));
        }
        assert_eq!(
            entry(Path::new("KeyWiz-Setup"), &tools),
            Entry::Unsupported("KeyWiz".into())
        );
    }

    #[test]
    fn window_icon_decodes_to_rgba() -> Result<()> {
        let icon = window_icon()?;
        assert!(icon.width >= 32);
        assert_eq!(icon.width, icon.height);
        assert_eq!(icon.rgba.len(), (icon.width * icon.height * 4) as usize);
        Ok(())
    }
}
