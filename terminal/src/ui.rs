use crate::installer::Tool;
use anyhow::Result;
use crossterm::cursor::{Hide, MoveTo, Show};
use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use crossterm::style::{Attribute, Color, Print, SetAttribute, SetForegroundColor};
use crossterm::terminal::{self, Clear, ClearType, EnterAlternateScreen, LeaveAlternateScreen};
use crossterm::{execute, queue};
use std::io::{self, BufRead, IsTerminal, Write};

struct Selection {
    cursor: usize,
    checked: Vec<bool>,
}

impl Selection {
    fn new(count: usize) -> Self {
        Self {
            cursor: 0,
            checked: vec![false; count],
        }
    }

    fn toggle(&mut self, tools: &[Tool]) {
        if tools[self.cursor].available() {
            self.checked[self.cursor] = !self.checked[self.cursor];
        }
    }

    /// The ticked tools, or the focused one when nothing is ticked. Empty when
    /// that focused tool cannot run here, so review never offers it.
    fn chosen(&self, tools: &[Tool]) -> Vec<usize> {
        let marked: Vec<_> = (0..self.checked.len())
            .filter(|&index| self.checked[index])
            .collect();
        if marked.is_empty() && tools[self.cursor].available() {
            return vec![self.cursor];
        }
        marked
    }
}

struct Screen {
    out: io::StdoutLock<'static>,
}

impl Screen {
    fn open() -> io::Result<Self> {
        terminal::enable_raw_mode()?;
        let mut screen = Self {
            out: io::stdout().lock(),
        };
        execute!(screen.out, EnterAlternateScreen, Hide)?;
        Ok(screen)
    }
}

impl Drop for Screen {
    fn drop(&mut self) {
        let _ = execute!(
            self.out,
            SetAttribute(Attribute::Reset),
            SetForegroundColor(Color::Reset),
            Show,
            LeaveAlternateScreen
        );
        let _ = terminal::disable_raw_mode();
    }
}

pub fn pick(tools: &[Tool], plain: bool) -> Result<Option<Vec<usize>>> {
    let supports_screen = !plain
        && io::stdout().is_terminal()
        && std::env::var_os("TERM").is_none_or(|value| value != "dumb")
        && terminal::size().is_ok_and(|(width, height)| width >= 38 && height >= 11);
    if supports_screen && let Ok(mut screen) = Screen::open() {
        return screen_pick(&mut screen, tools);
    }
    plain_pick(&mut io::stdin().lock(), &mut io::stdout().lock(), tools)
}

fn rows_start(cursor: usize, total: usize, available: usize) -> usize {
    cursor
        .saturating_sub(available / 2)
        .min(total.saturating_sub(available))
}

fn line(out: &mut impl Write, row: u16, width: u16, content: &str) -> io::Result<()> {
    let clipped: String = content
        .chars()
        .take(width.saturating_sub(1).into())
        .collect();
    queue!(out, MoveTo(0, row), Print(clipped))
}

fn wrap(content: &str, width: u16) -> Vec<String> {
    let capacity = usize::from(width.saturating_sub(1));
    let mut lines = vec![String::new()];
    let mut current_len = 0;
    for word in content.split_whitespace() {
        let len = word.chars().count();
        if current_len > 0 && current_len + 1 + len > capacity {
            lines.push(String::new());
            current_len = 0;
        }
        if let Some(last) = lines.last_mut() {
            if current_len != 0 {
                last.push(' ');
            }
            last.push_str(word);
        }
        current_len += len + usize::from(current_len != 0);
    }
    lines
}

fn header(out: &mut impl Write, width: u16, summary: &str, color: bool) -> io::Result<()> {
    queue!(out, Clear(ClearType::All), SetAttribute(Attribute::Bold))?;
    if color {
        queue!(out, SetForegroundColor(Color::Cyan))?;
    }
    line(out, 0, width, "StartWiz")?;
    queue!(
        out,
        SetAttribute(Attribute::Reset),
        SetForegroundColor(Color::Reset)
    )?;
    line(out, 1, width, summary)
}

fn preview_label(tool: &Tool) -> &'static str {
    if tool.preview { "  PREVIEW" } else { "" }
}

fn picker_row(tool: &Tool, focused: bool, checked: bool) -> String {
    let pointer = if focused { '>' } else { ' ' };
    let (mark, note) = match tool.unavailable {
        Some(reason) => ('-', reason),
        None if checked => ('x', tool.blurb),
        None => (' ', tool.blurb),
    };
    format!("{pointer} [{mark}] {:<9} {note}", tool.name)
}

fn draw_picker(
    out: &mut impl Write,
    tools: &[Tool],
    selection: &Selection,
    width: u16,
    height: u16,
    color: bool,
) -> io::Result<()> {
    header(out, width, "Tick the Wiz tools you want to install.", color)?;
    let take = usize::from(height - 9);
    let start = rows_start(selection.cursor, tools.len(), take);
    for (row, (index, tool)) in tools.iter().enumerate().skip(start).take(take).enumerate() {
        let focused = index == selection.cursor;
        if focused {
            queue!(out, SetAttribute(Attribute::Reverse))?;
        }
        if color && !tool.available() {
            queue!(out, SetForegroundColor(Color::DarkGrey))?;
        }
        line(
            out,
            3 + row as u16,
            width,
            &picker_row(tool, focused, selection.checked[index]),
        )?;
        queue!(
            out,
            SetAttribute(Attribute::Reset),
            SetForegroundColor(Color::Reset)
        )?;
    }
    let tool = &tools[selection.cursor];
    for (row, summary) in wrap(tool.summary, width).iter().take(2).enumerate() {
        line(out, height - 5 + row as u16, width, summary)?;
    }
    line(out, height - 3, width, tool.repository)?;
    let marked = selection.checked.iter().filter(|&&checked| checked).count();
    let status = match tool.unavailable {
        Some(reason) => format!("{} of {} · {reason}", selection.cursor + 1, tools.len()),
        None => format!(
            "{} of {} · {marked} ticked · Esc cancel",
            selection.cursor + 1,
            tools.len()
        ),
    };
    line(out, height - 2, width, &status)?;
    line(
        out,
        height - 1,
        width,
        "↑/↓ Move  Space Select  Enter Review",
    )?;
    out.flush()
}

fn draw_review(
    out: &mut impl Write,
    tools: &[Tool],
    chosen: &[usize],
    cursor: usize,
    width: u16,
    height: u16,
    color: bool,
) -> io::Result<()> {
    header(out, width, "Review the tools before installing.", color)?;
    let action = wrap(tools[chosen[cursor]].action, width);
    let details = action.len().min(usize::from(height) - 7);
    let take = usize::from(height) - details - 6;
    let start = rows_start(cursor, chosen.len(), take);
    for (row, (index, &id)) in chosen.iter().enumerate().skip(start).take(take).enumerate() {
        let tool = &tools[id];
        let pointer = if index == cursor { '>' } else { ' ' };
        line(
            out,
            3 + row as u16,
            width,
            &format!(
                "{pointer} {:<9} {}{}",
                tool.name,
                tool.version,
                preview_label(tool)
            ),
        )?;
    }
    for (row, action) in action.iter().take(details).enumerate() {
        line(out, height - 2 - details as u16 + row as u16, width, action)?;
    }
    line(
        out,
        height - 2,
        width,
        &format!("{} of {}  ·  ↑/↓ Review details", cursor + 1, chosen.len()),
    )?;
    line(
        out,
        height - 1,
        width,
        "Y Install   Esc Back   Ctrl+C Cancel",
    )?;
    out.flush()
}

fn movement(cursor: usize, len: usize, key: KeyCode) -> usize {
    match key {
        KeyCode::Up => cursor.saturating_sub(1),
        KeyCode::Down => (cursor + 1).min(len - 1),
        KeyCode::PageUp => cursor.saturating_sub(5),
        KeyCode::PageDown => (cursor + 5).min(len - 1),
        KeyCode::Home => 0,
        KeyCode::End => len - 1,
        _ => cursor,
    }
}

fn screen_pick(screen: &mut Screen, tools: &[Tool]) -> Result<Option<Vec<usize>>> {
    let mut selection = Selection::new(tools.len());
    let mut review: Option<(Vec<usize>, usize)> = None;
    let color = std::env::var_os("NO_COLOR").is_none();
    loop {
        let (width, height) = terminal::size()?;
        let compact = width < 38 || height < 11;
        if compact {
            header(
                &mut screen.out,
                width,
                "Enlarge the terminal or press Esc.",
                color,
            )?;
            screen.out.flush()?;
        } else if let Some((chosen, cursor)) = &review {
            draw_review(
                &mut screen.out,
                tools,
                chosen,
                *cursor,
                width,
                height,
                color,
            )?;
        } else {
            draw_picker(&mut screen.out, tools, &selection, width, height, color)?;
        }
        let Event::Key(KeyEvent {
            code,
            kind,
            modifiers,
            ..
        }) = event::read()?
        else {
            continue;
        };
        if kind == KeyEventKind::Release {
            continue;
        }
        if matches!(code, KeyCode::Char('c' | 'C')) && modifiers.contains(KeyModifiers::CONTROL) {
            return Ok(None);
        }
        if compact {
            if code == KeyCode::Esc {
                return Ok(None);
            }
            continue;
        }
        if let Some((chosen, cursor)) = &mut review {
            match code {
                KeyCode::Esc => review = None,
                KeyCode::Char('y' | 'Y')
                    if kind == KeyEventKind::Press
                        && !modifiers.intersects(KeyModifiers::CONTROL | KeyModifiers::ALT) =>
                {
                    return Ok(Some(std::mem::take(chosen)));
                }
                _ => *cursor = movement(*cursor, chosen.len(), code),
            }
        } else {
            match code {
                KeyCode::Esc | KeyCode::Char('q' | 'Q') => return Ok(None),
                KeyCode::Char(' ') if kind == KeyEventKind::Press => selection.toggle(tools),
                KeyCode::Enter if kind == KeyEventKind::Press => {
                    let chosen = selection.chosen(tools);
                    if !chosen.is_empty() {
                        review = Some((chosen, 0));
                    }
                }
                _ => selection.cursor = movement(selection.cursor, tools.len(), code),
            }
        }
    }
}

fn prompt(input: &mut impl BufRead, out: &mut impl Write, caption: &str) -> Result<Option<String>> {
    write!(out, "{caption}")?;
    out.flush()?;
    let mut reply = String::new();
    if input.read_line(&mut reply)? == 0 {
        return Ok(None);
    }
    Ok(Some(reply.trim().to_owned()))
}

fn parse_numbers(reply: &str, count: usize) -> Option<Vec<usize>> {
    let mut chosen = Vec::new();
    for number in reply
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|s| !s.is_empty())
    {
        let index = number.parse::<usize>().ok()?.checked_sub(1)?;
        if index >= count {
            return None;
        }
        if !chosen.contains(&index) {
            chosen.push(index);
        }
    }
    (!chosen.is_empty()).then_some(chosen)
}

fn plain_pick(
    input: &mut impl BufRead,
    out: &mut impl Write,
    tools: &[Tool],
) -> Result<Option<Vec<usize>>> {
    writeln!(out, "\nStartWiz · Pick the tools you want to install\n")?;
    for (index, tool) in tools.iter().enumerate() {
        writeln!(
            out,
            "{:>2}. {} {}{}",
            index + 1,
            tool.name,
            tool.version,
            preview_label(tool)
        )?;
        writeln!(out, "    {}", tool.summary)?;
        if let Some(reason) = tool.unavailable {
            writeln!(out, "    Unavailable on this computer: {reason}")?;
        }
        writeln!(out, "    {}", tool.repository)?;
    }
    loop {
        let caption =
            "\nEnter tool numbers separated by spaces or commas, or press Enter to cancel.\n> ";
        let Some(reply) = prompt(input, out, caption)? else {
            return Ok(None);
        };
        if reply.is_empty() || reply.eq_ignore_ascii_case("q") {
            return Ok(None);
        }
        let Some(chosen) = parse_numbers(&reply, tools.len()) else {
            writeln!(out, "Choose numbers from 1 to {}.", tools.len())?;
            continue;
        };
        if let Some(tool) = chosen
            .iter()
            .map(|&index| &tools[index])
            .find(|tool| !tool.available())
        {
            writeln!(
                out,
                "{} is unavailable on this computer ({}).",
                tool.name,
                tool.unavailable.unwrap_or_default()
            )?;
            continue;
        }
        writeln!(out, "\nReview installation")?;
        for &index in &chosen {
            let tool = &tools[index];
            writeln!(
                out,
                "  {} {}{}",
                tool.name,
                tool.version,
                preview_label(tool)
            )?;
            writeln!(out, "    {}", tool.action)?;
        }
        match prompt(input, out, "\nInstall selected tools? [y/N] ")?.as_deref() {
            Some("y" | "Y" | "yes" | "Yes" | "YES") => return Ok(Some(chosen)),
            _ => return Ok(None),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tool(name: &'static str, preview: bool, action: &'static str) -> Tool {
        Tool {
            id: "",
            name,
            blurb: "Short blurb",
            summary: "Longer summary",
            repository: "https://github.com/BatchRouter/Example",
            version: "v1.0.0",
            preview,
            action,
            unavailable: None,
        }
    }

    fn fixture() -> [Tool; 3] {
        [
            tool("SearchWiz", false, "Set up SearchWiz for your account"),
            tool("KeyWiz", true, "Extract the portable KeyWiz preview"),
            Tool {
                unavailable: Some("Windows only"),
                ..tool("FileWiz", true, "")
            },
        ]
    }

    #[test]
    fn plain_menu_checks_every_number_and_requires_confirmation() -> Result<()> {
        let tools = fixture();
        let mut input = &b"0\n2 3\n1,2 2\ny\n"[..];
        let mut output = Vec::new();
        assert_eq!(
            plain_pick(&mut input, &mut output, &tools)?,
            Some(vec![0, 1])
        );
        let output = String::from_utf8(output)?;
        assert!(output.contains("Choose numbers from 1 to 3"));
        assert!(output.contains("Unavailable on this computer: Windows only"));
        assert!(output.contains("FileWiz is unavailable on this computer (Windows only)."));
        assert!(output.contains("https://github.com/BatchRouter/Example"));
        assert!(output.contains("KeyWiz v1.0.0  PREVIEW"));
        assert!(output.contains("Extract the portable KeyWiz preview"));

        for input in ["", "\n", "1\n", "1\nn\n", "q\n"] {
            assert_eq!(
                plain_pick(&mut input.as_bytes(), &mut Vec::new(), &tools)?,
                None
            );
        }
        Ok(())
    }

    #[test]
    fn review_uses_focused_tool_until_a_selection_is_made() {
        let tools = fixture();
        let mut selection = Selection::new(tools.len());
        selection.cursor = movement(selection.cursor, tools.len(), KeyCode::PageDown);
        assert_eq!(selection.cursor, 2);
        selection.toggle(&tools);
        assert_eq!(selection.chosen(&tools), Vec::<usize>::new());
        selection.cursor = 1;
        assert_eq!(selection.chosen(&tools), [1]);
        selection.toggle(&tools);
        selection.cursor = 0;
        selection.toggle(&tools);
        assert_eq!(selection.chosen(&tools), [0, 1]);
        assert_eq!(rows_start(13, 14, 3), 11);
    }

    #[test]
    fn picker_rows_show_blurbs_and_disable_unavailable_tools() {
        let tools = fixture();
        assert_eq!(
            picker_row(&tools[0], true, true),
            "> [x] SearchWiz Short blurb"
        );
        assert_eq!(
            picker_row(&tools[2], false, true),
            "  [-] FileWiz   Windows only"
        );
    }
}
