//! Sprite sheet processing: slice -> clean -> align -> scale -> cursor files.

use crate::ani;
use crate::pack::{Hotspot, Pack, Role, State};
use image::{imageops, Rgba, RgbaImage};
use std::path::{Path, PathBuf};

/// One finished cursor animation, ready to write.
pub struct Built {
    pub roles: Vec<Role>,
    pub frames: Vec<RgbaImage>,
    pub hotspot: (u16, u16),
    pub sequence: Vec<u32>,
    pub jiffies: u32,
    pub report: Report,
}

/// Technical checks, shown to the person building the pack.
#[derive(Debug, Default, Clone, serde::Serialize)]
pub struct Report {
    pub state: String,
    pub cell_size: (u32, u32),
    pub frames: u32,
    /// Largest shift (px) needed to line frames up on the hotspot.
    pub max_jitter: u32,
    /// Semi-transparent pixels that were hardened or removed.
    pub cleaned_pixels: u32,
    /// Opaque specks removed.
    pub removed_islands: u32,
    pub empty_frames: Vec<u32>,
    pub effective_fps: f32,
    pub warnings: Vec<Warning>,
}

/// Machine-readable warning; the app shows it in the user's language.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(tag = "code", rename_all = "snake_case")]
pub enum Warning {
    /// Requested fps is above what Windows plays (60).
    FpsCapped { requested: f32 },
    /// Frames needed up to `px` of shifting to line up.
    Jitter { px: u32 },
    /// Art of `from` px was shrunk to `to` px.
    Shrunk { from: u32, to: u32 },
}

impl std::fmt::Display for Warning {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Warning::FpsCapped { requested } => write!(f, "Windows plays cursors at most 60 fps; {requested} fps will play at 60."),
            Warning::Jitter { px } => write!(f, "Frames were up to {px} px apart; they were lined up on the hotspot."),
            Warning::Shrunk { from, to } => write!(f, "Art is {from}px and was shrunk to {to}px; details may be lost. Try a bigger cursor size."),
        }
    }
}

pub fn cell_size(sheet: &RgbaImage, pack: &Pack) -> (u32, u32) {
    (sheet.width() / pack.grid.cols, sheet.height() / pack.grid.rows)
}

pub fn slice(sheet: &RgbaImage, pack: &Pack, state: &State) -> Vec<RgbaImage> {
    let (cw, ch) = cell_size(sheet, pack);
    (state.start..state.start + state.frames)
        .map(|c| imageops::crop_imm(sheet, c * cw, state.row * ch, cw, ch).to_image())
        .collect()
}

/// Hard alpha + speck removal. Returns (cleaned semi-transparent px, removed islands).
pub fn clean(img: &mut RgbaImage, alpha_threshold: u8, min_island: u32) -> (u32, u32) {
    let mut cleaned = 0;
    for p in img.pixels_mut() {
        let a = p.0[3];
        if a == 0 || a == 255 {
            continue;
        }
        cleaned += 1;
        p.0[3] = if a < alpha_threshold { 0 } else { 255 };
    }
    let mut removed = 0;
    if min_island > 1 {
        let (w, h) = img.dimensions();
        let mut seen = vec![false; (w * h) as usize];
        for sy in 0..h {
            for sx in 0..w {
                let i = (sy * w + sx) as usize;
                if seen[i] || img.get_pixel(sx, sy).0[3] == 0 {
                    continue;
                }
                let mut stack = vec![(sx, sy)];
                let mut island = vec![];
                seen[i] = true;
                while let Some((x, y)) = stack.pop() {
                    island.push((x, y));
                    for (dx, dy) in [(1i32, 0i32), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)] {
                        let (nx, ny) = (x as i32 + dx, y as i32 + dy);
                        if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 {
                            continue;
                        }
                        let j = (ny as u32 * w + nx as u32) as usize;
                        if !seen[j] && img.get_pixel(nx as u32, ny as u32).0[3] != 0 {
                            seen[j] = true;
                            stack.push((nx as u32, ny as u32));
                        }
                    }
                }
                if (island.len() as u32) < min_island {
                    removed += 1;
                    for (x, y) in island {
                        img.put_pixel(x, y, Rgba([0, 0, 0, 0]));
                    }
                }
            }
        }
    }
    (cleaned, removed)
}

/// Top-left-most opaque pixel (smallest x+y, then smallest y): an arrow tip.
pub fn find_tip(img: &RgbaImage) -> Option<(u32, u32)> {
    let mut best: Option<(u32, u32)> = None;
    for (x, y, p) in img.enumerate_pixels() {
        if p.0[3] == 0 {
            continue;
        }
        best = match best {
            Some((bx, by)) if (bx + by, by) <= (x + y, y) => Some((bx, by)),
            _ => Some((x, y)),
        };
    }
    best
}

fn bbox(img: &RgbaImage) -> Option<(u32, u32, u32, u32)> {
    let (mut x0, mut y0, mut x1, mut y1) = (u32::MAX, u32::MAX, 0, 0);
    for (x, y, p) in img.enumerate_pixels() {
        if p.0[3] != 0 {
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
    }
    (x0 != u32::MAX).then_some((x0, y0, x1, y1))
}

/// Resize without dark fringes: weight colors by alpha before filtering.
fn resize_premultiplied(img: &RgbaImage, size: u32, filter: imageops::FilterType) -> RgbaImage {
    if filter == imageops::FilterType::Nearest {
        return imageops::resize(img, size, size, filter);
    }
    let mut pre = img.clone();
    for p in pre.pixels_mut() {
        let a = p.0[3] as u32;
        for c in 0..3 {
            p.0[c] = ((p.0[c] as u32 * a + 127) / 255) as u8;
        }
    }
    let mut out = imageops::resize(&pre, size, size, filter);
    for p in out.pixels_mut() {
        let a = p.0[3] as u32;
        if a > 0 {
            for c in 0..3 {
                p.0[c] = ((p.0[c] as u32 * 255 + a / 2) / a).min(255) as u8;
            }
        }
    }
    out
}

pub fn sequence(frames: u32, pingpong: bool) -> Vec<u32> {
    let mut s: Vec<u32> = (0..frames).collect();
    if pingpong && frames > 2 {
        s.extend((1..frames - 1).rev());
    }
    s
}

/// Build one state into square cursor frames of `size` px.
pub fn build_state(sheet: &RgbaImage, pack: &Pack, state: &State, size: u32) -> crate::Result<Built> {
    if !(16..=256).contains(&size) {
        return Err(crate::Error::Invalid("cursor size must be 16..=256".into()));
    }
    let mut report = Report {
        state: state.roles.iter().map(|r| r.file_stem()).collect::<Vec<_>>().join("+"),
        cell_size: cell_size(sheet, pack),
        frames: state.frames,
        effective_fps: 60.0 / ani::fps_to_jiffies(state.fps) as f32,
        ..Default::default()
    };
    if state.fps > 60.0 {
        report.warnings.push(Warning::FpsCapped { requested: state.fps });
    }

    let mut frames = slice(sheet, pack, state);
    for f in frames.iter_mut() {
        let (c, r) = clean(f, pack.alpha_threshold, pack.min_island);
        report.cleaned_pixels += c;
        report.removed_islands += r;
    }

    // Anchor of each frame: the hotspot, auto-detected or fixed.
    let mut anchors = Vec::new();
    for (i, f) in frames.iter().enumerate() {
        let a = match &state.hotspot {
            Hotspot::Point([x, y]) => Some((*x, *y)),
            Hotspot::Auto(_) => find_tip(f),
        };
        if a.is_none() {
            report.empty_frames.push(i as u32);
        }
        anchors.push(a);
    }
    if report.empty_frames.len() == frames.len() {
        return Err(crate::Error::Invalid(format!("state {}: every frame is empty", report.state)));
    }
    let fallback = anchors.iter().flatten().next().copied().unwrap();
    let anchors: Vec<(u32, u32)> = anchors.into_iter().map(|a| a.unwrap_or(fallback)).collect();
    let (ax, ay) = anchors[0];
    report.max_jitter = anchors
        .iter()
        .map(|(x, y)| x.abs_diff(ax).max(y.abs_diff(ay)))
        .max()
        .unwrap_or(0);
    if report.max_jitter > 3 {
        report.warnings.push(Warning::Jitter { px: report.max_jitter });
    }

    // Align every frame so its anchor lands on the first frame's anchor.
    let (cw, ch) = report.cell_size;
    let pad = cw.max(ch);
    let mut aligned = Vec::new();
    for (f, (x, y)) in frames.iter().zip(&anchors) {
        let mut c = RgbaImage::new(cw + pad * 2, ch + pad * 2);
        imageops::overlay(&mut c, f, (pad + ax) as i64 - *x as i64, (pad + ay) as i64 - *y as i64);
        aligned.push(c);
    }

    // Union bounding box, made square, hotspot kept inside.
    let (mut x0, mut y0, mut x1, mut y1) = (u32::MAX, u32::MAX, 0u32, 0u32);
    for a in &aligned {
        if let Some((a0, b0, a1, b1)) = bbox(a) {
            x0 = x0.min(a0);
            y0 = y0.min(b0);
            x1 = x1.max(a1);
            y1 = y1.max(b1);
        }
    }
    let (hx, hy) = (pad + ax, pad + ay);
    x0 = x0.min(hx);
    y0 = y0.min(hy);
    let side = (x1 - x0 + 1).max(y1 - y0 + 1);

    let scale = size as f32 / side as f32;
    let filter = if scale >= 1.0 { imageops::FilterType::Nearest } else { imageops::FilterType::Triangle };
    let mut out = Vec::new();
    for a in &aligned {
        let sq = imageops::crop_imm(a, x0, y0, side, side).to_image();
        let mut s = resize_premultiplied(&sq, size, filter);
        if scale < 1.0 {
            clean(&mut s, 128, 0);
        }
        out.push(s);
    }
    if scale < 0.5 {
        report.warnings.push(Warning::Shrunk { from: side, to: size });
    }

    let hotspot = (
        (((hx - x0) as f32 + 0.5) * scale).floor().min(size as f32 - 1.0) as u16,
        (((hy - y0) as f32 + 0.5) * scale).floor().min(size as f32 - 1.0) as u16,
    );

    Ok(Built {
        roles: state.roles.clone(),
        frames: out,
        hotspot,
        sequence: sequence(state.frames, state.pingpong),
        jiffies: ani::fps_to_jiffies(state.fps),
        report,
    })
}

/// Build a whole pack into `out_dir`: one `.ani` (or `.cur` for one frame) per state,
/// plus `install.inf` and `report.json`. Returns written cursor files per role.
pub fn build_pack(pack_dir: &Path, out_dir: &Path, size: u32) -> crate::Result<Vec<(Role, PathBuf)>> {
    let pack = Pack::load(pack_dir)?;
    let sheet = image::open(pack.sheet_path(pack_dir))?.to_rgba8();
    std::fs::create_dir_all(out_dir)?;
    let mut written = Vec::new();
    let mut reports = Vec::new();
    for state in &pack.states {
        let b = build_state(&sheet, &pack, state, size)?;
        let stem = b.roles[0].file_stem();
        let (path, bytes) = if b.frames.len() == 1 {
            (out_dir.join(format!("{stem}.cur")), ani::cur_bytes(&b.frames[0], b.hotspot))
        } else {
            (out_dir.join(format!("{stem}.ani")), ani::ani_bytes(&b.frames, b.hotspot, &b.sequence, b.jiffies))
        };
        std::fs::write(&path, bytes)?;
        for r in &b.roles {
            written.push((*r, path.clone()));
        }
        reports.push(b.report);
    }
    std::fs::write(out_dir.join("report.json"), serde_json::to_string_pretty(&reports)?)?;
    std::fs::write(out_dir.join("install.inf"), install_inf(&pack.name, &written))?;
    Ok(written)
}

/// Right-click -> Install, for people without the app.
pub fn install_inf(name: &str, files: &[(Role, PathBuf)]) -> String {
    let scheme: String = name.chars().filter(|c| c.is_alphanumeric() || *c == ' ' || *c == '-').collect();
    let dir = format!("Cursors\\{scheme}");
    let mut unique: Vec<String> = files.iter().map(|(_, p)| p.file_name().unwrap().to_string_lossy().into_owned()).collect();
    unique.sort();
    unique.dedup();
    let mut reg = String::new();
    let mut order = Vec::new();
    for role in Role::ALL {
        let v = files
            .iter()
            .find(|(r, _)| *r == role)
            .map(|(_, p)| format!("%10%\\{dir}\\{}", p.file_name().unwrap().to_string_lossy()))
            .unwrap_or_default();
        if !v.is_empty() {
            reg.push_str(&format!("HKCU,\"Control Panel\\Cursors\",{},0x00020000,\"{}\"\n", role.reg_name(), v));
        }
        order.push(v);
    }
    format!(
        "; Right-click this file and choose Install, then pick \"{scheme}\" in Mouse settings > Pointers.\n\
[Version]\nsignature=\"$CHICAGO$\"\n\n\
[DefaultInstall]\nCopyFiles = Scheme.Cur\nAddReg = Scheme.Reg\n\n\
[DestinationDirs]\nScheme.Cur = 10,\"{dir}\"\n\n\
[Scheme.Reg]\nHKCU,\"Control Panel\\Cursors\\Schemes\",\"{scheme}\",0x00020000,\"{}\"\n{reg}\n\
[Scheme.Cur]\n{}\n",
        order.join(","),
        unique.join("\n"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pack::{Grid, Hotspot};

    /// Synthetic sheet: an arrow-ish triangle per cell, shifted by `jitter[i]`,
    /// with a faint label above and a speck.
    fn sheet(cols: u32, jitter: &[(u32, u32)]) -> RgbaImage {
        let (cw, ch) = (40, 40);
        let mut s = RgbaImage::new(cw * cols, ch);
        for (c, (jx, jy)) in jitter.iter().enumerate() {
            let ox = c as u32 * cw + 4 + jx;
            let oy = 6 + jy;
            for y in 0..20 {
                for x in 0..=y / 2 {
                    s.put_pixel(ox + x, oy + y, Rgba([50, 150, 240, 255]));
                }
            }
            s.put_pixel(c as u32 * cw + 30, 1, Rgba([255, 255, 255, 40])); // faint label
            s.put_pixel(c as u32 * cw + 35, 35, Rgba([0, 0, 0, 255])); // speck
        }
        s
    }

    fn pack(cols: u32, pingpong: bool) -> Pack {
        Pack {
            name: "Test".into(),
            author: String::new(),
            version: "1.0".into(),
            description: String::new(),
            sheet: "sheet.png".into(),
            grid: Grid { cols, rows: 1 },
            states: vec![State { roles: vec![Role::Normal], row: 0, start: 0, frames: cols, fps: 12.0, pingpong, hotspot: Hotspot::default() }],
            alpha_threshold: 96,
            min_island: 3,
        }
    }

    #[test]
    fn aligns_jittery_frames_and_cleans() {
        let s = sheet(4, &[(0, 0), (2, 1), (0, 3), (1, 0)]);
        let p = pack(4, true);
        let b = build_state(&s, &p, &p.states[0], 64).unwrap();
        assert_eq!(b.frames.len(), 4);
        assert_eq!(b.report.max_jitter, 3);
        assert_eq!(b.report.removed_islands, 4);
        assert!(b.report.cleaned_pixels >= 4);
        // After alignment, every frame has its tip at the hotspot.
        for f in &b.frames {
            assert_eq!(f.dimensions(), (64, 64));
            let (tx, ty) = find_tip(f).unwrap();
            assert!(tx.abs_diff(b.hotspot.0 as u32) <= 1 && ty.abs_diff(b.hotspot.1 as u32) <= 1, "tip {tx},{ty} hotspot {:?}", b.hotspot);
        }
        assert_eq!(b.sequence, vec![0, 1, 2, 3, 2, 1]);
        assert_eq!(b.jiffies, 5);
    }

    #[test]
    fn rejects_bad_pack() {
        let mut p = pack(4, false);
        p.states[0].frames = 9;
        assert!(p.validate().is_err());
        let mut p = pack(4, false);
        p.states[0].fps = 500.0;
        assert!(p.validate().is_err());
    }

    #[test]
    fn builds_files() {
        let dir = std::env::temp_dir().join(format!("cursor-core-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        sheet(3, &[(0, 0), (1, 1), (0, 0)]).save(dir.join("sheet.png")).unwrap();
        pack(3, false).save(&dir).unwrap();
        let out = dir.join("out");
        let files = build_pack(&dir, &out, 48).unwrap();
        assert_eq!(files.len(), 1);
        let ani = std::fs::read(&files[0].1).unwrap();
        assert_eq!(&ani[8..12], b"ACON");
        let inf = std::fs::read_to_string(out.join("install.inf")).unwrap();
        assert!(inf.contains("Arrow") && inf.contains("normal.ani"));
        assert!(out.join("report.json").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
