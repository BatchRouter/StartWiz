use std::{
    env,
    sync::{
        Arc,
        mpsc::{self, Receiver, TryRecvError},
    },
    thread,
};

use eframe::egui::{
    self, Align, Context, Frame, Layout, Margin, RichText, Stroke, Ui, ViewportCommand,
};
use wiz_ui::{Button, Icon, Product, Role, fonts, mark, palette};

use crate::{
    Entry, TITLE,
    installer::{self, Stop, Tool},
};

struct Outcome {
    error: Option<String>,
    details: String,
}

enum Progress {
    Started(usize),
    Finished(usize, Outcome),
}

enum Status {
    Waiting,
    Running,
    Done(Outcome),
}

enum Screen {
    Browse,
    Review,
    Unsupported(String),
    Installing(Vec<(usize, Status)>, Receiver<Progress>, Arc<Stop>),
    Finished(Vec<(usize, Outcome)>),
}

pub struct Setup {
    tools: Vec<Tool>,
    /// The "I want these tools" ticks, one per catalog row.
    checked: Vec<bool>,
    screen: Screen,
}

impl Setup {
    pub fn new(ctx: &Context, tools: Vec<Tool>, entry: Entry) -> Self {
        wiz_ui::configure_product_local(ctx, Product::StartWiz);
        let mut checked = vec![false; tools.len()];
        let screen = match entry {
            Entry::Browse => Screen::Browse,
            Entry::Review(index) => {
                checked[index] = true;
                Screen::Review
            }
            Entry::Unsupported(name) => Screen::Unsupported(name),
        };
        Self {
            tools,
            checked,
            screen,
        }
    }

    fn chosen(&self) -> Vec<usize> {
        (0..self.tools.len())
            .filter(|&index| self.checked[index] && self.tools[index].available())
            .collect()
    }

    fn start(&self, ctx: &Context) -> Screen {
        let chosen = self.chosen();
        let queue: Vec<_> = chosen
            .iter()
            .map(|&index| (index, self.tools[index]))
            .collect();
        let (sender, receiver) = mpsc::channel();
        let stop = Arc::new(Stop::default());
        let stopping = stop.clone();
        let ctx = ctx.clone();
        let worker = thread::Builder::new()
            .name("startwiz-install".into())
            .spawn(move || {
                // One tool at a time: installers share PATH, Start menu entries and the
                // portable folder. A failure is reported and the queue moves on.
                for (index, tool) in queue {
                    if sender.send(Progress::Started(index)).is_err() {
                        return;
                    }
                    ctx.request_repaint();
                    let mut details = String::new();
                    let error = installer::install_with_output(
                        &tool,
                        &mut installer::Output::Captured(&mut details, &stopping),
                    )
                    .err()
                    .map(|error| format!("{error:#}"));
                    let _ = sender.send(Progress::Finished(index, Outcome { error, details }));
                    ctx.request_repaint();
                }
            });
        match worker {
            Ok(_) => Screen::Installing(
                chosen
                    .into_iter()
                    .map(|index| (index, Status::Waiting))
                    .collect(),
                receiver,
                stop,
            ),
            Err(error) => Screen::Finished(
                chosen
                    .into_iter()
                    .map(|index| {
                        let outcome = Outcome {
                            error: Some(format!("Could not start setup: {error}")),
                            details: String::new(),
                        };
                        (index, outcome)
                    })
                    .collect(),
            ),
        }
    }

    fn poll_installation(&mut self, ctx: &Context) {
        let Screen::Installing(statuses, receiver, _) = &mut self.screen else {
            return;
        };
        loop {
            match receiver.try_recv() {
                Ok(progress) => apply(statuses, progress),
                Err(TryRecvError::Empty) => {
                    if ctx.input(|input| input.viewport().close_requested()) {
                        ctx.send_viewport_cmd(ViewportCommand::CancelClose);
                    }
                    return;
                }
                Err(TryRecvError::Disconnected) => break,
            }
        }
        let results = std::mem::take(statuses).into_iter().map(settle).collect();
        self.screen = Screen::Finished(results);
    }

    fn actions(&mut self, ui: &mut Ui) -> Option<Screen> {
        match &self.screen {
            Screen::Installing(_, _, stop) => {
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let stopping = stop.requested();
                    let label = if stopping { "Stopping" } else { "Stop setup" };
                    let button = Button::new(Role::Secondary, None, label);
                    if ui.add_enabled(!stopping, button).clicked() {
                        stop.stop();
                    }
                });
                None
            }
            Screen::Browse => {
                let count = self.chosen().len();
                muted(ui, format!("{count} ticked"));
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    let label = match count {
                        0 => "Tick a tool".to_owned(),
                        1 => "Review 1 tool".to_owned(),
                        count => format!("Review {count} tools"),
                    };
                    ui.add_enabled(count > 0, Button::primary(Icon::List, &label))
                        .clicked()
                        .then_some(Screen::Review)
                })
                .inner
            }
            Screen::Review => {
                let back = ui.add(Button::quiet(Icon::Back, "All tools")).clicked();
                let chosen = self.chosen();
                let install = ui
                    .with_layout(Layout::right_to_left(Align::Center), |ui| {
                        let label = match chosen.as_slice() {
                            [index] => format!("Install {}", self.tools[*index].name),
                            chosen => format!("Install {} tools", chosen.len()),
                        };
                        ui.add_enabled(!chosen.is_empty(), Button::primary(Icon::Extract, &label))
                            .clicked()
                    })
                    .inner;
                if install {
                    Some(self.start(ui.ctx()))
                } else {
                    back.then_some(Screen::Browse)
                }
            }
            Screen::Unsupported(_) => {
                if self.tools.iter().any(Tool::available) {
                    ui.add(Button::secondary(Icon::List, "Browse available tools"))
                        .clicked()
                        .then_some(Screen::Browse)
                } else {
                    close_button(ui);
                    None
                }
            }
            Screen::Finished(results) => {
                let failed: Vec<_> = results
                    .iter()
                    .filter(|(_, outcome)| outcome.error.is_some())
                    .map(|(index, _)| *index)
                    .collect();
                let browse = ui.add(Button::quiet(Icon::Back, "All tools")).clicked();
                let retry = ui
                    .with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if failed.is_empty() {
                            close_button(ui);
                            false
                        } else {
                            ui.add(Button::primary(Icon::Refresh, "Review and retry failed"))
                                .clicked()
                        }
                    })
                    .inner;
                if retry {
                    self.checked = (0..self.tools.len())
                        .map(|index| failed.contains(&index))
                        .collect();
                    Some(Screen::Review)
                } else {
                    browse.then_some(Screen::Browse)
                }
            }
        }
    }

    fn body(&mut self, ui: &mut Ui) -> Option<Screen> {
        match &self.screen {
            Screen::Browse => {
                heading(ui, "I want these tools");
                let available = self.tools.iter().filter(|tool| tool.available()).count();
                muted(
                    ui,
                    if available == 0 {
                        format!("No installers are available for {}.", platform())
                    } else {
                        format!(
                            "Tick every tool to install. {available} of {} run on {}.",
                            self.tools.len(),
                            platform()
                        )
                    },
                );
                ui.add_space(8.0);
                ui.spacing_mut().scroll = egui::style::ScrollStyle::solid();
                egui::ScrollArea::vertical()
                    .id_salt("catalog")
                    .show(ui, |ui| {
                        for (tool, checked) in self.tools.iter().zip(&mut self.checked) {
                            tool_row(ui, tool, checked);
                            ui.add_space(6.0);
                        }
                    });
                None
            }
            Screen::Review => {
                heading(ui, "Review installation");
                muted(ui, format!("Setup for {}", platform()));
                ui.add_space(8.0);
                for index in self.chosen() {
                    let tool = &self.tools[index];
                    card(ui, |ui| {
                        ui.horizontal(|ui| {
                            mark::show(ui, product(tool), 36.0);
                            ui.vertical(|ui| {
                                ui.label(
                                    fonts::weight(ui.ctx(), tool.name, fonts::BRAND).size(18.0),
                                );
                                ui.label(tool.summary);
                            });
                        });
                        ui.separator();
                        let version = if tool.preview {
                            format!("{} · Preview", tool.version)
                        } else {
                            tool.version.to_owned()
                        };
                        ui.label(
                            RichText::new(version)
                                .strong()
                                .color(palette(ui.ctx()).accent),
                        );
                        ui.label(tool.action);
                        ui.hyperlink_to(tool.repository, tool.repository);
                    });
                    ui.add_space(6.0);
                }
                muted(
                    ui,
                    "Setup checks what it downloads against each tool's published release. \
                     If one tool fails, the others still install.",
                );
                None
            }
            Screen::Unsupported(name) => {
                heading(ui, format!("{name} is unavailable on this device"));
                muted(
                    ui,
                    format!(
                        "This release has no compatible installer for {}.",
                        platform()
                    ),
                );
                if self.tools.iter().any(Tool::available) {
                    ui.label("You can still use StartWiz to set up other tools.");
                }
                None
            }
            Screen::Installing(statuses, ..) => {
                let done = statuses
                    .iter()
                    .filter(|(_, status)| matches!(status, Status::Done(_)))
                    .count();
                heading(ui, format!("Setting up {} of {}", done + 1, statuses.len()));
                muted(
                    ui,
                    "This window stays open until setup finishes or you stop it.",
                );
                ui.add_space(10.0);
                for (index, status) in statuses {
                    progress_row(ui, &self.tools[*index], status);
                }
                None
            }
            Screen::Finished(results) => {
                let failed = results
                    .iter()
                    .filter(|(_, outcome)| outcome.error.is_some())
                    .count();
                heading(
                    ui,
                    match (failed, results.as_slice()) {
                        (0, [(index, _)]) => format!("{} is ready", self.tools[*index].name),
                        (0, _) => format!("All {} tools are ready", results.len()),
                        (_, [(index, _)]) => {
                            format!("Could not set up {}", self.tools[*index].name)
                        }
                        _ => format!(
                            "{} of {} tools are ready",
                            results.len() - failed,
                            results.len()
                        ),
                    },
                );
                if failed > 0 && results.len() > 1 {
                    muted(ui, "The other tools kept installing after a failure.");
                }
                ui.add_space(8.0);
                for (index, outcome) in results {
                    result_card(ui, &self.tools[*index], outcome);
                    ui.add_space(6.0);
                }
                None
            }
        }
    }
}

fn apply(statuses: &mut [(usize, Status)], progress: Progress) {
    let (target, status) = match progress {
        Progress::Started(index) => (index, Status::Running),
        Progress::Finished(index, outcome) => (index, Status::Done(outcome)),
    };
    if let Some((_, slot)) = statuses.iter_mut().find(|(index, _)| *index == target) {
        *slot = status;
    }
}

/// The worker has exited, so a tool it never reported on did not finish.
fn settle((index, status): (usize, Status)) -> (usize, Outcome) {
    let outcome = match status {
        Status::Done(outcome) => outcome,
        Status::Waiting | Status::Running => Outcome {
            error: Some("Setup stopped before reporting a result.".into()),
            details: String::new(),
        },
    };
    (index, outcome)
}

impl eframe::App for Setup {
    fn ui(&mut self, root: &mut Ui, _: &mut eframe::Frame) {
        self.poll_installation(root.ctx());
        let palette = palette(root.ctx());
        let chrome = Frame::new()
            .fill(palette.panel)
            .inner_margin(Margin::symmetric(20, 0));
        egui::Panel::top("setup-header")
            .exact_size(62.0)
            .frame(chrome)
            .show_inside(root, |ui| {
                ui.horizontal_centered(|ui| {
                    mark::show(ui, Product::StartWiz, 36.0);
                    ui.label(fonts::weight(ui.ctx(), TITLE, fonts::BRAND).size(20.0));
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        muted(ui, env!("CARGO_PKG_VERSION"));
                    });
                });
            });
        let next = egui::Panel::bottom("setup-actions")
            .exact_size(58.0)
            .frame(chrome)
            .show_inside(root, |ui| {
                ui.horizontal_centered(|ui| self.actions(ui)).inner
            })
            .inner;
        if let Some(screen) = next {
            self.screen = screen;
            root.ctx().request_repaint();
        }
        let next = egui::CentralPanel::default()
            .frame(Frame::new().fill(palette.bg).inner_margin(20))
            .show_inside(root, |ui| {
                if matches!(self.screen, Screen::Browse) {
                    self.body(ui)
                } else {
                    egui::ScrollArea::vertical()
                        .id_salt("setup-body")
                        .show(ui, |ui| self.body(ui))
                        .inner
                }
            })
            .inner;
        if let Some(screen) = next {
            self.screen = screen;
            root.ctx().request_repaint();
        }
    }
}

fn close_button(ui: &mut Ui) {
    if ui.add(Button::new(Role::Primary, None, "Close")).clicked() {
        ui.ctx().send_viewport_cmd(ViewportCommand::Close);
    }
}

fn platform() -> String {
    let os = match env::consts::OS {
        "windows" => "Windows",
        "macos" => "macOS",
        "linux" => "Linux",
        os => os,
    };
    let arch = match env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "ARM64",
        arch => arch,
    };
    format!("{os} {arch}")
}

fn product(tool: &Tool) -> Product {
    Product::ALL
        .into_iter()
        .find(|product| product.key() == tool.id)
        .unwrap_or(Product::StartWiz)
}

fn heading(ui: &mut Ui, text: impl Into<String>) {
    ui.label(fonts::weight(ui.ctx(), text.into(), fonts::BRAND).size(24.0));
}

fn muted(ui: &mut Ui, text: impl Into<String>) {
    ui.label(RichText::new(text).color(palette(ui.ctx()).muted));
}

fn card(ui: &mut Ui, contents: impl FnOnce(&mut Ui)) {
    let palette = palette(ui.ctx());
    Frame::new()
        .fill(palette.panel)
        .stroke(Stroke::new(1.0_f32, palette.line))
        .corner_radius(8)
        .inner_margin(14)
        .show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            contents(ui);
        });
}

fn tool_row(ui: &mut Ui, tool: &Tool, checked: &mut bool) {
    let palette = palette(ui.ctx());
    let stroke = if *checked && tool.available() {
        palette.accent
    } else {
        palette.line
    };
    Frame::new()
        .fill(palette.panel)
        .stroke(Stroke::new(1.0_f32, stroke))
        .corner_radius(8)
        .inner_margin(Margin::symmetric(12, 8))
        .show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.horizontal(|ui| {
                mark::show(ui, product(tool), 30.0);
                ui.vertical(|ui| {
                    ui.spacing_mut().item_spacing.y = 0.0;
                    let name = fonts::weight(ui.ctx(), tool.name, fonts::BRAND).size(15.0);
                    ui.add_enabled(tool.available(), egui::Checkbox::new(checked, name))
                        .on_hover_text(tool.summary)
                        .on_disabled_hover_text(tool.unavailable.unwrap_or_default());
                    let detail = match tool.unavailable {
                        Some(reason) => format!("{reason} · {}", tool.blurb),
                        None if tool.preview => {
                            format!("{} · {} preview", tool.blurb, tool.version)
                        }
                        None => format!("{} · {}", tool.blurb, tool.version),
                    };
                    // Line the detail up under the name, past the checkbox.
                    let indent = ui.spacing().icon_width + ui.spacing().icon_spacing;
                    ui.horizontal(|ui| {
                        ui.add_space(indent);
                        ui.label(RichText::new(detail).size(12.0).color(palette.muted));
                    });
                });
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    ui.hyperlink_to("GitHub", tool.repository)
                        .on_hover_text(tool.repository);
                });
            });
        });
}

fn progress_row(ui: &mut Ui, tool: &Tool, status: &Status) {
    ui.horizontal(|ui| {
        mark::show(ui, product(tool), 24.0);
        ui.label(fonts::weight(ui.ctx(), tool.name, fonts::BRAND).size(15.0));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| match status {
            Status::Waiting => muted(ui, "Waiting"),
            Status::Running => {
                ui.spinner();
                muted(ui, "Installing");
            }
            Status::Done(Outcome { error: None, .. }) => {
                ui.label(RichText::new("Ready").color(palette(ui.ctx()).accent));
            }
            Status::Done(Outcome { error: Some(_), .. }) => {
                ui.label(RichText::new("Failed").color(ui.visuals().error_fg_color));
            }
        });
    });
    ui.add_space(4.0);
}

fn result_card(ui: &mut Ui, tool: &Tool, outcome: &Outcome) {
    card(ui, |ui| {
        ui.horizontal(|ui| {
            mark::show(ui, product(tool), 24.0);
            ui.label(fonts::weight(ui.ctx(), tool.name, fonts::BRAND).size(15.0));
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if outcome.error.is_some() {
                    ui.label(RichText::new("Failed").color(ui.visuals().error_fg_color));
                } else {
                    ui.label(
                        RichText::new(format!("{} ready", tool.version))
                            .color(palette(ui.ctx()).accent),
                    );
                }
            });
        });
        if let Some(error) = &outcome.error {
            ui.label(error);
        }
        if !outcome.details.is_empty() {
            egui::CollapsingHeader::new("Setup details")
                .id_salt(("setup-details", tool.id))
                .default_open(outcome.error.is_some())
                .show(ui, |ui| {
                    ui.add(
                        egui::Label::new(
                            RichText::new(outcome.details.trim_end())
                                .monospace()
                                .size(12.0),
                        )
                        .wrap()
                        .selectable(true),
                    );
                });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn outcome(error: Option<&str>) -> Outcome {
        Outcome {
            error: error.map(str::to_owned),
            details: String::new(),
        }
    }

    #[test]
    fn progress_keeps_going_after_a_failure_and_settles_unreported_tools() {
        let mut statuses = vec![
            (0, Status::Waiting),
            (3, Status::Waiting),
            (5, Status::Waiting),
        ];
        apply(&mut statuses, Progress::Started(0));
        assert!(matches!(statuses[0].1, Status::Running));
        apply(
            &mut statuses,
            Progress::Finished(0, outcome(Some("curl download failed"))),
        );
        apply(&mut statuses, Progress::Started(3));
        apply(&mut statuses, Progress::Finished(3, outcome(None)));
        apply(&mut statuses, Progress::Started(5));
        let results: Vec<_> = statuses.into_iter().map(settle).collect();
        let errors: Vec<_> = results
            .iter()
            .map(|(index, outcome)| (*index, outcome.error.as_deref()))
            .collect();
        assert_eq!(
            errors,
            [
                (0, Some("curl download failed")),
                (3, None),
                (5, Some("Setup stopped before reporting a result.")),
            ]
        );
    }
}
