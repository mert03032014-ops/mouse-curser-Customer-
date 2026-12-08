//! cursor-pack <pack-folder> [out-folder] [size]
//! Builds .ani/.cur files, install.inf, report.json and preview PNG frames.

use cursor_core::{pack::Pack, process};
use std::path::PathBuf;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 2 {
        eprintln!("usage: cursor-pack <pack-folder> [out-folder] [size=64]");
        std::process::exit(2);
    }
    let pack_dir = PathBuf::from(&args[1]);
    let out_dir = args.get(2).map(PathBuf::from).unwrap_or_else(|| pack_dir.join("build"));
    let size: u32 = args.get(3).and_then(|s| s.parse().ok()).unwrap_or(64);

    if let Err(e) = run(&pack_dir, &out_dir, size) {
        eprintln!("error: {e}");
        std::process::exit(1);
    }
}

fn run(pack_dir: &PathBuf, out_dir: &PathBuf, size: u32) -> cursor_core::Result<()> {
    let files = process::build_pack(pack_dir, out_dir, size)?;
    // Preview frames, so the result can be checked without Windows.
    let pack = Pack::load(pack_dir)?;
    let sheet = image::open(pack.sheet_path(pack_dir))?.to_rgba8();
    let prev = out_dir.join("preview");
    std::fs::create_dir_all(&prev)?;
    for st in &pack.states {
        let b = process::build_state(&sheet, &pack, st, size)?;
        for (i, idx) in b.sequence.iter().enumerate() {
            b.frames[*idx as usize].save(prev.join(format!("{}_{:03}.png", b.roles[0].file_stem(), i)))?;
        }
        let r = &b.report;
        println!("{}: {} frames, cell {}x{}, jitter {}px, cleaned {} px, specks {}, {:.0} fps, hotspot {:?}",
            r.state, r.frames, r.cell_size.0, r.cell_size.1, r.max_jitter, r.cleaned_pixels, r.removed_islands, r.effective_fps, b.hotspot);
        for w in &r.warnings { println!("  ! {w}"); }
    }
    for (role, p) in files {
        println!("{:?} -> {}", role, p.display());
    }
    Ok(())
}
