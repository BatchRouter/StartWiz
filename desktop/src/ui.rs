use std::{
    env,
    sync::mpsc::{self, Receiver, TryRecvError},
    thread,
};

use eframe::egui::{
    self, Align, Align2, Context, FontId, Frame, Layout, Margin, Rect, RichText, Sense, Stroke,
    StrokeKind, Ui, ViewportCommand, WidgetInfo, WidgetType, pos2, vec2,
};
use wiz_ui::{Button, Icon, Product, Role, fonts, mark, palette};

use crate::{
    Entry, TITLE,
    installer::{self, Tool},
};

struct Outcome {
    error: Option<String>,
    details: String,
}

enum Screen {
    Browse,
    Review(usize),
    Unsupported(String),
    Installing(usize, Receiver<Outcome>),
    Finished(usize, Outcome),
}

pub struct Setup {
    tools: Vec<Tool>,
    screen: Screen,
}

impl Setup {
    pub fn new(ctx: &Context, tools: Vec<Tool>, entry: Entry) -> Self {
        wiz_ui::configure_product_local(ctx, Product::StartWiz);
        let screen = match entry {
            Entry::Browse => Screen::Browse,
            Entry::Review(index) => Screen::Review(index),
            Entry::Unsupported(name) => Screen::Unsupported(name),
        };
        Self { tools, screen }
    }

    fn start(&self, index: usize, ctx: &Context) -> Screen {
        let tool = self.tools[index];
        let (sender, receiver) = mpsc::channel();
        let ctx = ctx.clone();
        let worker = thread::Builder::new()
            .name("startwiz-install".into())
            .spawn(move || {
                let mut details = String::new();
                let error = installer::install_with_output(
                    &tool,
                    &mut installer::Output::Captured(&mut details),
                )
                .err()
                .map(|error| format!("{error:#}"));
                let _ = sender.send(Outcome { error, details });
                ctx.request_repaint();
            });
        match worker {
            Ok(_) => Screen::Installing(index, receiver),
            Err(error) => Screen::Finished(
                index,
                Outcome {
                    error: Some(format!("Could not start setup: {error}")),
                    details: String::new(),
                },
            ),
        }
    }

    fn poll_installation(&mut self, ctx: &Context) {
        let Screen::Installing(index, receiver) = &self.screen else {
            return;
        };
        let outcome = match receiver.try_recv() {
            Ok(outcome) => outcome,
            Err(TryRecvError::Disconnected) => Outcome {
                error: Some("Setup stopped before reporting a result.".into()),
                details: String::new(),
            },
            Err(TryRecvError::Empty) => {
                if ctx.input(|input| input.viewport().close_requested()) {
                    ctx.send_viewport_cmd(ViewportCommand::CancelClose);
                }
                return;
            }
        };
        self.screen = Screen::Finished(*index, outcome);
    }

    fn actions(&self, ui: &mut Ui) -> Option<Screen> {
        match &self.screen {
            Screen::Browse | Screen::Installing(..) => None,
            Screen::Review(index) => {
                let back = ui.add(Button::quiet(Icon::Back, "All tools")).clicked();
                let install = ui
                    .with_layout(Layout::right_to_left(Align::Center), |ui| {
                        let label = format!("Install {}", self.tools[*index].name);
                        ui.add(Button::primary(Icon::Extract, &label)).clicked()
                    })
                    .inner;
                if install {
                    Some(self.start(*index, ui.ctx()))
                } else {
                    back.then_some(Screen::Browse)
                }
            }
            Screen::Unsupported(_) => {
                if self.tools.is_empty() {
                    close_button(ui);
                    None
                } else {
                    ui.add(Button::secondary(Icon::List, "Browse available tools"))
                        .clicked()
                        .then_some(Screen::Browse)
                }
            }
            Screen::Finished(index, outcome) => {
                let browse = ui.add(Button::quiet(Icon::Back, "All tools")).clicked();
                let retry = ui
                    .with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if outcome.error.is_some() {
                            ui.add(Button::primary(Icon::Refresh, "Review and retry"))
                                .clicked()
                        } else {
                            close_button(ui);
                            false
                        }
                    })
                    .inner;
                if retry {
                    Some(Screen::Review(*index))
                } else {
                    browse.then_some(Screen::Browse)
                }
            }
        }
    }

    fn body(&self, ui: &mut Ui) -> Option<Screen> {
        match &self.screen {
            Screen::Browse => {
                heading(ui, "Choose a tool");
                let available = if self.tools.is_empty() {
                    format!("No installers are available for {}.", platform())
                } else {
                    format!("{} available for {}", self.tools.len(), platform())
                };
                muted(ui, available);
                ui.add_space(8.0);
                ui.spacing_mut().scroll = egui::style::ScrollStyle::solid();
                egui::ScrollArea::vertical()
                    .id_salt("catalog")
                    .show(ui, |ui| {
                        let mut selected = None;
                        for (index, tool) in self.tools.iter().enumerate() {
                            if tool_row(ui, tool) {
                                selected = Some(Screen::Review(index));
                            }
                        }
                        selected
                    })
                    .inner
            }
            Screen::Review(index) => {
                let tool = &self.tools[*index];
                heading(ui, "Review installation");
                muted(ui, format!("Setup for {}", platform()));
                ui.add_space(8.0);
                card(ui, |ui| {
                    ui.horizontal(|ui| {
                        let (rect, response) =
                            ui.allocate_exact_size(vec2(36.0, 36.0), Sense::hover());
                        response.widget_info(|| {
                            WidgetInfo::labeled(WidgetType::Image, true, tool.name)
                        });
                        if ui.is_rect_visible(rect) {
                            paint_tool_mark(ui.painter(), rect, tool);
                        }
                        ui.vertical(|ui| {
                            ui.label(fonts::weight(ui.ctx(), tool.name, fonts::BRAND).size(18.0));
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
                });
                ui.add_space(6.0);
                muted(
                    ui,
                    "Setup checks the downloaded file against the pinned release.",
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
                if !self.tools.is_empty() {
                    ui.label("You can still use StartWiz to set up other tools.");
                }
                None
            }
            Screen::Installing(index, _) => {
                heading(ui, format!("Setting up {}", self.tools[*index].name));
                muted(ui, "Keep this window open until setup finishes.");
                ui.add_space(10.0);
                ui.spinner();
                None
            }
            Screen::Finished(index, outcome) => {
                let tool = &self.tools[*index];
                if let Some(error) = &outcome.error {
                    heading(ui, format!("Could not set up {}", tool.name));
                    ui.label(error);
                } else {
                    heading(ui, format!("{} is ready", tool.name));
                    muted(ui, format!("Setup completed for {}.", tool.version));
                }
                if !outcome.details.is_empty() {
                    ui.add_space(8.0);
                    egui::CollapsingHeader::new("Setup details")
                        .default_open(true)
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
                None
            }
        }
    }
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
        if !matches!(self.screen, Screen::Browse | Screen::Installing(..)) {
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

fn paint_tool_mark(painter: &egui::Painter, rect: Rect, tool: &Tool) {
    if tool.id == "taskwiz" {
        // The pinned wiz-ui catalog predates TaskWiz. Use its DesignWiz mark.
        let ctx = painter.ctx();
        let id = egui::Id::new("startwiz.taskwiz-mark");
        let cached = ctx.data(|data| data.get_temp::<egui::TextureHandle>(id));
        let texture = cached.unwrap_or_else(|| {
            let icon =
                eframe::icon_data::from_png_bytes(include_bytes!("../assets/taskwiz-mark.png"))
                    .expect("embedded TaskWiz mark is a valid PNG");
            let image = egui::ColorImage::from_rgba_unmultiplied(
                [icon.width as usize, icon.height as usize],
                &icon.rgba,
            );
            let texture = ctx.load_texture(tool.name, image, egui::TextureOptions::LINEAR);
            ctx.data_mut(|data| data.insert_temp(id, texture.clone()));
            texture
        });
        painter.image(
            texture.id(),
            rect,
            Rect::from_min_max(pos2(0.0, 0.0), pos2(1.0, 1.0)),
            egui::Color32::WHITE,
        );
    } else {
        let product = Product::ALL
            .into_iter()
            .find(|product| product.key() == tool.id)
            .unwrap_or(Product::StartWiz);
        mark::paint(painter, rect, product);
    }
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

fn picker_summary(tool: &Tool) -> &str {
    match tool.id {
        "spacewiz" => "Find large files and folders",
        "searchwiz" => "Search by file or folder name",
        "copywiz" => "Copy files with optional verification",
        "zipwiz" => "Create, inspect and extract archives",
        "mcpwiz" => "Use Wiz commands from an MCP client",
        "diskwiz" => "Inspect disks and plan partitions",
        "apiwiz" => "Send and inspect HTTP requests",
        "grepwiz" => "Search text in files and streams",
        "hashwiz" => "Compute and verify file checksums",
        "watchwiz" => "Watch for file and folder changes",
        "benchwiz" => "Measure command and disk I/O timings",
        "taskwiz" => "Monitor processes and resource use",
        "shellwiz" => "Replace the Windows taskbar",
        "filewiz" => "Browse and preview files in tabs",
        "keywiz" => "Edit ShellWiz keyboard shortcuts",
        _ => tool.summary,
    }
}

fn tool_row(ui: &mut Ui, tool: &Tool) -> bool {
    let (rect, response) = ui.allocate_exact_size(vec2(ui.available_width(), 58.0), Sense::click());
    let label = if tool.preview {
        format!("{} · Preview", tool.name)
    } else {
        tool.name.to_owned()
    };
    response
        .widget_info(|| WidgetInfo::labeled(WidgetType::Button, true, format!("Review {label}")));
    if ui.is_rect_visible(rect) {
        let palette = palette(ui.ctx());
        let active = response.hovered() || response.has_focus();
        let (fill, border) = if response.is_pointer_button_down_on() {
            (palette.active, palette.accent)
        } else if active {
            (palette.hover, palette.accent)
        } else {
            (palette.panel, palette.line)
        };
        let painter = ui.painter();
        painter.rect(
            rect,
            8,
            fill,
            Stroke::new(1.0_f32, border),
            StrokeKind::Inside,
        );
        paint_tool_mark(
            painter,
            Rect::from_center_size(pos2(rect.left() + 28.0, rect.center().y), vec2(30.0, 30.0)),
            tool,
        );
        let left = rect.left() + 56.0;
        painter.text(
            pos2(left, rect.top() + 19.0),
            Align2::LEFT_CENTER,
            &label,
            fonts::font(ui.ctx(), 15.0, fonts::BRAND),
            palette.text,
        );
        let mut job = egui::text::LayoutJob::simple(
            picker_summary(tool).to_owned(),
            FontId::proportional(12.0),
            palette.muted,
            (rect.right() - left - 28.0).max(0.0),
        );
        job.wrap.max_rows = 1;
        painter.galley(
            pos2(left, rect.top() + 31.0),
            painter.layout_job(job),
            palette.muted,
        );
        painter.text(
            pos2(rect.right() - 13.0, rect.center().y),
            Align2::RIGHT_CENTER,
            "›",
            FontId::proportional(21.0),
            palette.accent,
        );
    }
    response.on_hover_text(tool.summary).clicked()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn taskwiz_mark_loads_its_own_texture() {
        let ctx = Context::default();
        let tool = Tool {
            id: "taskwiz",
            name: "TaskWiz",
            summary: "",
            version: "v0.1.0",
            preview: false,
            action: "",
        };
        let output = ctx.run_ui(egui::RawInput::default(), |ui| {
            let (rect, _) = ui.allocate_exact_size(vec2(36.0, 36.0), Sense::hover());
            paint_tool_mark(ui.painter(), rect, &tool);
        });
        let mark = ctx.data(|data| {
            data.get_temp::<egui::TextureHandle>(egui::Id::new("startwiz.taskwiz-mark"))
        });
        let mark = mark.unwrap();
        assert_eq!(mark.size(), [256, 256]);
        assert!(
            output
                .textures_delta
                .set
                .iter()
                .any(|(id, _)| *id == mark.id())
        );
    }
}
