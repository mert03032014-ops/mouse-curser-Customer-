// Cursor Studio: build and apply animated cursor packs.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use cursor_core::pack::{Pack, Role};
use cursor_core::process;
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

type R<T> = Result<T, String>;

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// ---------- folders ----------

fn data_dir(app: &AppHandle) -> R<PathBuf> {
    let d = app.path().app_data_dir().map_err(err)?;
    std::fs::create_dir_all(&d).map_err(err)?;
    Ok(d)
}

fn user_packs(app: &AppHandle) -> R<PathBuf> {
    let d = data_dir(app)?.join("packs");
    std::fs::create_dir_all(&d).map_err(err)?;
    Ok(d)
}

fn builtin_packs(app: &AppHandle) -> Option<PathBuf> {
    let d = app.path().resource_dir().ok()?.join("packs");
    d.is_dir().then_some(d)
}

/// "builtin:<folder>" or "user:<folder>" -> folder path.
fn pack_dir(app: &AppHandle, id: &str) -> R<PathBuf> {
    let (kind, name) = id.split_once(':').ok_or("geçersiz paket kimliği")?;
    if name.is_empty() || name.contains(['/', '\\']) || name.contains("..") {
        return Err("geçersiz paket kimliği".into());
    }
    let base = match kind {
        "builtin" => builtin_packs(app).ok_or("hazır paket klasörü bulunamadı")?,
        "user" => user_packs(app)?,
        _ => return Err("geçersiz paket kimliği".into()),
    };
    Ok(base.join(name))
}

fn slug(name: &str) -> String {
    let map = |c: char| match c {
        'ç' | 'Ç' => 'c',
        'ğ' | 'Ğ' => 'g',
        'ı' | 'İ' => 'i',
        'ö' | 'Ö' => 'o',
        'ş' | 'Ş' => 's',
        'ü' | 'Ü' => 'u',
        c if c.is_ascii_alphanumeric() => c.to_ascii_lowercase(),
        _ => '-',
    };
    let s: String = name.chars().map(map).collect();
    let s = s.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-");
    if s.is_empty() { "paket".into() } else { s }
}

fn unique_dir(base: &Path, name: &str) -> PathBuf {
    let s = slug(name);
    let mut p = base.join(&s);
    let mut n = 2;
    while p.exists() {
        p = base.join(format!("{s}-{n}"));
        n += 1;
    }
    p
}

// ---------- settings ----------

#[derive(Serialize, Deserialize, Clone)]
struct Settings {
    size: u32,
    applied: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { size: 48, applied: None }
    }
}

fn load_settings(app: &AppHandle) -> Settings {
    data_dir(app)
        .ok()
        .and_then(|d| std::fs::read_to_string(d.join("settings.json")).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

fn store_settings(app: &AppHandle, s: &Settings) -> R<()> {
    std::fs::write(data_dir(app)?.join("settings.json"), serde_json::to_string_pretty(s).map_err(err)?).map_err(err)
}

#[tauri::command]
fn get_settings(app: AppHandle) -> Settings {
    load_settings(&app)
}

#[tauri::command]
fn set_size(app: AppHandle, size: u32) -> R<Settings> {
    if !(16..=256).contains(&size) {
        return Err("boyut 16 ile 256 arasında olmalı".into());
    }
    let mut s = load_settings(&app);
    s.size = size;
    store_settings(&app, &s)?;
    Ok(s)
}

// ---------- packs ----------

#[derive(Serialize)]
struct PackInfo {
    id: String,
    name: String,
    author: String,
    version: String,
    description: String,
    builtin: bool,
    roles: Vec<Role>,
}

fn scan(dir: &Path, kind: &str, out: &mut Vec<PackInfo>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    let mut entries: Vec<_> = rd.flatten().filter(|e| e.path().join("pack.json").is_file()).collect();
    entries.sort_by_key(|e| e.file_name());
    for e in entries {
        if let Ok(p) = Pack::load(&e.path()) {
            out.push(PackInfo {
                id: format!("{kind}:{}", e.file_name().to_string_lossy()),
                name: p.name.clone(),
                author: p.author.clone(),
                version: p.version.clone(),
                description: p.description.clone(),
                builtin: kind == "builtin",
                roles: p.states.iter().flat_map(|s| s.roles.clone()).collect(),
            });
        }
    }
}

#[tauri::command]
fn list_packs(app: AppHandle) -> R<Vec<PackInfo>> {
    let mut out = Vec::new();
    if let Some(b) = builtin_packs(&app) {
        scan(&b, "builtin", &mut out);
    }
    scan(&user_packs(&app)?, "user", &mut out);
    Ok(out)
}

#[derive(Serialize)]
struct StatePreview {
    roles: Vec<Role>,
    frames: Vec<String>,
    sequence: Vec<u32>,
    fps: f32,
    hotspot: (u16, u16),
    report: process::Report,
}

fn png_b64(img: &image::RgbaImage) -> R<String> {
    let mut buf = Cursor::new(Vec::new());
    img.write_to(&mut buf, image::ImageFormat::Png).map_err(err)?;
    Ok(format!("data:image/png;base64,{}", B64.encode(buf.into_inner())))
}

fn previews(sheet: &image::RgbaImage, pack: &Pack, size: u32) -> R<Vec<StatePreview>> {
    pack.validate().map_err(err)?;
    let mut out = Vec::new();
    for st in &pack.states {
        let b = process::build_state(sheet, pack, st, size).map_err(err)?;
        out.push(StatePreview {
            roles: b.roles.clone(),
            frames: b.frames.iter().map(png_b64).collect::<R<_>>()?,
            sequence: b.sequence.clone(),
            fps: b.report.effective_fps,
            hotspot: b.hotspot,
            report: b.report,
        });
    }
    Ok(out)
}

#[tauri::command]
fn preview_pack(app: AppHandle, id: String, size: u32) -> R<Vec<StatePreview>> {
    let dir = pack_dir(&app, &id)?;
    let pack = Pack::load(&dir).map_err(err)?;
    let sheet = image::open(pack.sheet_path(&dir)).map_err(err)?.to_rgba8();
    previews(&sheet, &pack, size)
}

fn decode_sheet(data_url: &str) -> R<(Vec<u8>, image::RgbaImage)> {
    let b64 = data_url.split_once(',').map(|(_, b)| b).unwrap_or(data_url);
    let bytes = B64.decode(b64.trim()).map_err(|_| "resim okunamadı".to_string())?;
    let img = image::load_from_memory(&bytes).map_err(|_| "resim PNG olarak açılamadı".to_string())?;
    // Always store as PNG.
    let rgba = img.to_rgba8();
    let mut buf = Cursor::new(Vec::new());
    rgba.write_to(&mut buf, image::ImageFormat::Png).map_err(err)?;
    Ok((buf.into_inner(), rgba))
}

#[tauri::command]
fn preview_draft(pack: Pack, sheet: String, size: u32) -> R<Vec<StatePreview>> {
    let (_, img) = decode_sheet(&sheet)?;
    previews(&img, &pack, size)
}

fn write_pack(dir: &Path, mut pack: Pack, png: &[u8]) -> R<()> {
    pack.sheet = "sheet.png".into();
    std::fs::create_dir_all(dir).map_err(err)?;
    std::fs::write(dir.join("sheet.png"), png).map_err(err)?;
    pack.save(dir).map_err(err)
}

#[tauri::command]
fn save_draft(app: AppHandle, pack: Pack, sheet: String, replace: Option<String>) -> R<String> {
    pack.validate().map_err(err)?;
    let (png, img) = decode_sheet(&sheet)?;
    // Make sure it builds before saving.
    for st in &pack.states {
        process::build_state(&img, &pack, st, 48).map_err(err)?;
    }
    let dir = match replace.as_deref() {
        Some(id) if id.starts_with("user:") => pack_dir(&app, id)?,
        _ => unique_dir(&user_packs(&app)?, &pack.name),
    };
    write_pack(&dir, pack, &png)?;
    Ok(format!("user:{}", dir.file_name().unwrap().to_string_lossy()))
}

#[derive(Serialize)]
struct Draft {
    pack: Pack,
    sheet: String,
}

/// Load a pack into the editor (built-in packs are copied on save).
#[tauri::command]
fn load_draft(app: AppHandle, id: String) -> R<Draft> {
    let dir = pack_dir(&app, &id)?;
    let pack = Pack::load(&dir).map_err(err)?;
    let bytes = std::fs::read(pack.sheet_path(&dir)).map_err(err)?;
    Ok(Draft { pack, sheet: format!("data:image/png;base64,{}", B64.encode(bytes)) })
}

#[tauri::command]
fn delete_pack(app: AppHandle, id: String) -> R<()> {
    if !id.starts_with("user:") {
        return Err("hazır paketler silinemez".into());
    }
    let dir = pack_dir(&app, &id)?;
    std::fs::remove_dir_all(dir).map_err(err)
}

/// Single-file share format: pack.json fields + the sheet as base64 PNG.
#[derive(Serialize, Deserialize)]
struct PackFile {
    format: String,
    pack: Pack,
    sheet_png: String,
}

#[tauri::command]
fn export_pack(app: AppHandle, id: String) -> R<String> {
    let dir = pack_dir(&app, &id)?;
    let pack = Pack::load(&dir).map_err(err)?;
    let bytes = std::fs::read(pack.sheet_path(&dir)).map_err(err)?;
    let out_dir = app.path().download_dir().or_else(|_| data_dir(&app)).map_err(err)?;
    let mut path = out_dir.join(format!("{}.cursorpack", slug(&pack.name)));
    let mut n = 2;
    while path.exists() {
        path = out_dir.join(format!("{}-{n}.cursorpack", slug(&pack.name)));
        n += 1;
    }
    let file = PackFile { format: "cursorpack/1".into(), pack, sheet_png: B64.encode(bytes) };
    std::fs::write(&path, serde_json::to_string(&file).map_err(err)?).map_err(err)?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn import_pack(app: AppHandle, text: String) -> R<String> {
    let file: PackFile = serde_json::from_str(&text).map_err(|_| "bu bir .cursorpack dosyası değil".to_string())?;
    if !file.format.starts_with("cursorpack/") {
        return Err("bu bir .cursorpack dosyası değil".into());
    }
    file.pack.validate().map_err(err)?;
    let (png, img) = decode_sheet(&file.sheet_png)?;
    for st in &file.pack.states {
        process::build_state(&img, &file.pack, st, 48).map_err(err)?;
    }
    let dir = unique_dir(&user_packs(&app)?, &file.pack.name);
    write_pack(&dir, file.pack, &png)?;
    Ok(format!("user:{}", dir.file_name().unwrap().to_string_lossy()))
}

// ---------- apply / restore (Windows) ----------

#[tauri::command]
fn apply_pack(app: AppHandle, id: String) -> R<String> {
    let mut s = load_settings(&app);
    let dir = pack_dir(&app, &id)?;
    let pack = Pack::load(&dir).map_err(err)?;
    // A fresh folder each time, so Windows doesn't reuse cached cursor files.
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(err)?.as_millis();
    let applied_root = data_dir(&app)?.join("applied");
    let out = applied_root.join(format!("{}-{stamp}", slug(&pack.name)));
    let files = process::build_pack(&dir, &out, s.size).map_err(err)?;
    apply_files(&app, &files, &pack.name)?;
    // Remove older builds.
    if let Ok(rd) = std::fs::read_dir(&applied_root) {
        for e in rd.flatten() {
            if e.path() != out {
                let _ = std::fs::remove_dir_all(e.path());
            }
        }
    }
    s.applied = Some(id);
    store_settings(&app, &s)?;
    Ok(pack.name)
}

#[cfg(windows)]
fn apply_files(app: &AppHandle, files: &[(Role, PathBuf)], name: &str) -> R<()> {
    cursor_core::windows::backup(&data_dir(app)?.join("backup.json")).map_err(err)?;
    cursor_core::windows::apply(files, name).map_err(win_err)
}

#[cfg(windows)]
fn win_err(e: cursor_core::Error) -> String {
    match e {
        cursor_core::Error::Refresh(code) => format!("Ayarlar kaydedildi ama Windows imleçleri hemen yenilemedi (hata {code}). Oturumu kapatıp açınca değişecek."),
        other => other.to_string(),
    }
}

#[cfg(not(windows))]
fn apply_files(_: &AppHandle, _: &[(Role, PathBuf)], _: &str) -> R<()> {
    Err("İmleç uygulama şimdilik yalnızca Windows'ta çalışır.".into())
}

#[tauri::command]
fn restore_default(app: AppHandle) -> R<()> {
    restore(&app)?;
    let mut s = load_settings(&app);
    s.applied = None;
    store_settings(&app, &s)
}

#[cfg(windows)]
fn restore(app: &AppHandle) -> R<()> {
    cursor_core::windows::restore(&data_dir(app)?.join("backup.json")).map_err(win_err)
}

#[cfg(not(windows))]
fn restore(_: &AppHandle) -> R<()> {
    Err("İmleç geri alma şimdilik yalnızca Windows'ta çalışır.".into())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_settings,
            set_size,
            list_packs,
            preview_pack,
            preview_draft,
            save_draft,
            load_draft,
            delete_pack,
            export_pack,
            import_pack,
            apply_pack,
            restore_default,
        ])
        .run(tauri::generate_context!())
        .expect("Cursor Studio could not start");
}
