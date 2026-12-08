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
        let code = unsafe { windows_sys::Win32::Foundation::GetLastError() };
        return Err(crate::Error::Refresh(code));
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

#[cfg(test)]
mod tests {
    use super::*;

    /// Changes the real cursor scheme of the current user, so it only runs when
    /// asked for (`cargo test -- --ignored`), e.g. on a CI machine.
    #[test]
    #[ignore]
    fn apply_and_restore_roundtrip() {
        let dir = std::env::temp_dir().join(format!("cursor-core-win-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let mut img = image::RgbaImage::new(32, 32);
        for y in 0..20 {
            for x in 0..=y / 2 {
                img.put_pixel(x, y, image::Rgba([60, 140, 240, 255]));
            }
        }
        let cur = dir.join("normal.cur");
        std::fs::write(&cur, crate::ani::cur_bytes(&img, (0, 0))).unwrap();
        let frames = vec![img.clone(), img.clone()];
        let ani = dir.join("link.ani");
        std::fs::write(&ani, crate::ani::ani_bytes(&frames, (0, 0), &[0, 1], 6)).unwrap();

        let before: String = key().unwrap().get_value("Arrow").unwrap_or_default();
        let backup_path = dir.join("backup.json");
        backup(&backup_path).unwrap();
        // CI machines have no interactive desktop, so Windows may refuse the
        // live reload; the registry part is what this test checks.
        let tolerate = |r: crate::Result<()>| match r {
            Err(crate::Error::Refresh(code)) if std::env::var_os("CI").is_some() => eprintln!("live reload refused (error {code}), as expected on CI"),
            other => other.unwrap(),
        };
        tolerate(apply(&[(Role::Normal, cur.clone()), (Role::Link, ani.clone())], "cursor-core test"));

        let k = key().unwrap();
        assert_eq!(k.get_value::<String, _>("Arrow").unwrap(), cur.to_string_lossy());
        assert_eq!(k.get_value::<String, _>("Hand").unwrap(), ani.to_string_lossy());

        tolerate(restore(&backup_path));
        assert_eq!(key().unwrap().get_value::<String, _>("Arrow").unwrap_or_default(), before);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
