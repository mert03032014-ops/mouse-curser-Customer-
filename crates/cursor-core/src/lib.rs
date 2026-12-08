//! cursor-core: sprite sheet -> animated Windows cursor (.ani) engine.
//!
//! A *pack* is a folder with `pack.json` and a sprite sheet PNG. Each row of the
//! sheet (or a range of cells) is one cursor state (normal, busy, link, ...).

pub mod ani;
pub mod pack;
pub mod process;

#[cfg(windows)]
pub mod windows;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("image: {0}")]
    Image(#[from] image::ImageError),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
    #[error("{0}")]
    Invalid(String),
    /// Settings were saved, but Windows did not reload the cursors now
    /// (e.g. no interactive desktop). They take effect at the next sign-in.
    #[error("Windows did not reload the cursors (error {0}); they will apply at next sign-in")]
    Refresh(u32),
}

pub type Result<T> = std::result::Result<T, Error>;
