//! `pack.json` format.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Windows cursor roles. `reg_name` is the value name under
/// `HKCU\Control Panel\Cursors`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Normal,
    Working,
    Busy,
    Link,
    Text,
    Help,
    Precision,
    Handwriting,
    Unavailable,
    Move,
    ResizeNs,
    ResizeWe,
    ResizeNwse,
    ResizeNesw,
    Alternate,
}

impl Role {
    pub const ALL: [Role; 15] = [
        Role::Normal, Role::Working, Role::Busy, Role::Link, Role::Text, Role::Help,
        Role::Precision, Role::Handwriting, Role::Unavailable, Role::Move, Role::ResizeNs,
        Role::ResizeWe, Role::ResizeNwse, Role::ResizeNesw, Role::Alternate,
    ];

    pub fn reg_name(self) -> &'static str {
        match self {
            Role::Normal => "Arrow",
            Role::Working => "AppStarting",
            Role::Busy => "Wait",
            Role::Link => "Hand",
            Role::Text => "IBeam",
            Role::Help => "Help",
            Role::Precision => "Crosshair",
            Role::Handwriting => "NWPen",
            Role::Unavailable => "No",
            Role::Move => "SizeAll",
            Role::ResizeNs => "SizeNS",
            Role::ResizeWe => "SizeWE",
            Role::ResizeNwse => "SizeNWSE",
            Role::ResizeNesw => "SizeNESW",
            Role::Alternate => "UpArrow",
        }
    }

    pub fn file_stem(self) -> &'static str {
        match self {
            Role::Normal => "normal",
            Role::Working => "working",
            Role::Busy => "busy",
            Role::Link => "link",
            Role::Text => "text",
            Role::Help => "help",
            Role::Precision => "precision",
            Role::Handwriting => "handwriting",
            Role::Unavailable => "unavailable",
            Role::Move => "move",
            Role::ResizeNs => "resize_ns",
            Role::ResizeWe => "resize_we",
            Role::ResizeNwse => "resize_nwse",
            Role::ResizeNesw => "resize_nesw",
            Role::Alternate => "alternate",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Hotspot {
    /// "auto": the top-left-most opaque pixel (an arrow tip).
    Auto(String),
    /// Fixed point in cell pixels.
    Point([u32; 2]),
}

impl Default for Hotspot {
    fn default() -> Self {
        Hotspot::Auto("auto".into())
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct State {
    /// Which Windows cursors use this animation. One animation can serve
    /// several roles (e.g. `working` and `busy`).
    pub roles: Vec<Role>,
    /// Sheet row (0-based).
    pub row: u32,
    /// First column (0-based) and frame count on that row.
    #[serde(default)]
    pub start: u32,
    pub frames: u32,
    #[serde(default = "default_fps")]
    pub fps: f32,
    /// Play forward then backward (1-2-3-4-3-2) for smoother short loops.
    #[serde(default)]
    pub pingpong: bool,
    #[serde(default)]
    pub hotspot: Hotspot,
}

fn default_fps() -> f32 {
    8.0
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Grid {
    pub cols: u32,
    pub rows: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pack {
    pub name: String,
    #[serde(default)]
    pub author: String,
    #[serde(default = "default_version")]
    pub version: String,
    /// Short text shown on the gallery card. Optional.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub description: String,
    #[serde(default = "default_sheet")]
    pub sheet: String,
    pub grid: Grid,
    pub states: Vec<State>,
    /// Pixels with alpha below this become fully transparent (cleans AI haze
    /// and faint labels). 0..=255.
    #[serde(default = "default_alpha")]
    pub alpha_threshold: u8,
    /// Opaque islands smaller than this many pixels are removed (specks, stray text).
    #[serde(default = "default_speck")]
    pub min_island: u32,
}

fn default_version() -> String {
    "1.0".into()
}
fn default_sheet() -> String {
    "sheet.png".into()
}
fn default_alpha() -> u8 {
    96
}
fn default_speck() -> u32 {
    6
}

impl Pack {
    pub fn load(dir: &Path) -> crate::Result<Pack> {
        let text = std::fs::read_to_string(dir.join("pack.json"))?;
        let pack: Pack = serde_json::from_str(&text)?;
        pack.validate()?;
        Ok(pack)
    }

    pub fn save(&self, dir: &Path) -> crate::Result<()> {
        self.validate()?;
        std::fs::create_dir_all(dir)?;
        std::fs::write(dir.join("pack.json"), serde_json::to_string_pretty(self)?)?;
        Ok(())
    }

    pub fn sheet_path(&self, dir: &Path) -> PathBuf {
        dir.join(&self.sheet)
    }

    pub fn validate(&self) -> crate::Result<()> {
        let bad = |m: String| Err(crate::Error::Invalid(m));
        if self.name.trim().is_empty() {
            return bad("pack name is empty".into());
        }
        if self.grid.cols == 0 || self.grid.rows == 0 {
            return bad("grid needs at least 1 column and 1 row".into());
        }
        if self.states.is_empty() {
            return bad("pack has no states".into());
        }
        let mut seen = std::collections::HashSet::new();
        for (i, s) in self.states.iter().enumerate() {
            if s.roles.is_empty() {
                return bad(format!("state {i} has no roles"));
            }
            for r in &s.roles {
                if !seen.insert(*r) {
                    return bad(format!("role {:?} is used by more than one state", r));
                }
            }
            if s.row >= self.grid.rows {
                return bad(format!("state {i}: row {} is outside the {}-row grid", s.row, self.grid.rows));
            }
            if s.frames == 0 || s.start + s.frames > self.grid.cols {
                return bad(format!("state {i}: frames {}..{} don't fit {} columns", s.start, s.start + s.frames, self.grid.cols));
            }
            if !(1.0..=120.0).contains(&s.fps) {
                return bad(format!("state {i}: fps must be between 1 and 120"));
            }
            if let Hotspot::Auto(a) = &s.hotspot {
                if a != "auto" {
                    return bad(format!("state {i}: hotspot must be \"auto\" or [x, y]"));
                }
            }
        }
        Ok(())
    }
}
