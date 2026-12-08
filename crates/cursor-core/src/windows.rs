//! Apply / restore a cursor scheme for the current user (no admin needed).

use crate::pack::Role;
use std::path::{Path, PathBuf};
use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE, SPI_SETCURSORS};
use winreg::enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE};
use winreg::RegKey;

const KEY: &str = r"Control Panel\Cursors";

fn key() -> std::io::Result<RegKey> {
    RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(KEY, KEY_READ | KEY_WRITE)
}

/// Save the current cursor registry values once, so "restore" can bring them back.
pub fn backup(path: &Path) -> crate::Result<()> {
    if path.exists() {
        return Ok(());
    }
    let k = key()?;
    let mut map = std::collections::BTreeMap::new();
    for r in Role::ALL {
        let v: String = k.get_value(r.reg_name()).unwrap_or_default();
        map.insert(r.reg_name().to_string(), v);
    }
    let scheme: String = k.get_value("").unwrap_or_default();
    map.insert(String::new(), scheme);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    std::fs::write(path, serde_json::to_string_pretty(&map)?)?;
    Ok(())
}

fn refresh() -> crate::Result<()> {
    let ok = unsafe { SystemParametersInfoW(SPI_SETCURSORS, 0, std::ptr::null_mut(), SPIF_UPDATEINIFILE | SPIF_SENDCHANGE) };
    if ok == 0 {
        return Err(crate::Error::Invalid("Windows refused to reload cursors".into()));
    }
    Ok(())
}

/// Point each role at its cursor file. Roles not in `files` keep their current cursor.
pub fn apply(files: &[(Role, PathBuf)], scheme_name: &str) -> crate::Result<()> {
    let k = key()?;
    for (role, p) in files {
        k.set_value(role.reg_name(), &p.to_string_lossy().to_string())?;
    }
    k.set_value("", &scheme_name.to_string())?;
    refresh()
}

/// Put back the values saved by `backup` (or Windows defaults if there is no backup).
pub fn restore(path: &Path) -> crate::Result<()> {
    let k = key()?;
    let map: std::collections::BTreeMap<String, String> = match std::fs::read_to_string(path) {
        Ok(t) => serde_json::from_str(&t)?,
        Err(_) => Role::ALL.iter().map(|r| (r.reg_name().to_string(), String::new())).chain([(String::new(), String::new())]).collect(),
    };
    for (name, v) in map {
        k.set_value(name, &v)?;
    }
    refresh()
}

/// Windows 10+ cursor size setting (32..=256), applied with the next refresh.
pub fn set_base_size(size: u32) -> crate::Result<()> {
    key()?.set_value("CursorBaseSize", &size.clamp(32, 256))?;
    refresh()
}
