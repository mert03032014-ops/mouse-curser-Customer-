//! Windows cursor writers: static `.cur` and animated `.ani` (RIFF/ACON).
//!
//! Frames are stored as 32-bit BGRA DIBs (with an AND mask), which every
//! Windows version since XP loads, at any size up to 256x256.

use image::RgbaImage;

/// One cursor image as a complete `.cur` file (ICONDIR + entry + DIB).
pub fn cur_bytes(img: &RgbaImage, hotspot: (u16, u16)) -> Vec<u8> {
    let (w, h) = img.dimensions();
    assert!(w <= 256 && h <= 256, "cursor frames must be at most 256x256");
    let dib = dib_bytes(img);

    let mut out = Vec::with_capacity(22 + dib.len());
    // ICONDIR
    out.extend_from_slice(&0u16.to_le_bytes()); // reserved
    out.extend_from_slice(&2u16.to_le_bytes()); // type 2 = cursor
    out.extend_from_slice(&1u16.to_le_bytes()); // count
    // ICONDIRENTRY
    out.push(if w == 256 { 0 } else { w as u8 });
    out.push(if h == 256 { 0 } else { h as u8 });
    out.push(0); // palette colors
    out.push(0); // reserved
    out.extend_from_slice(&hotspot.0.to_le_bytes()); // hotspot x
    out.extend_from_slice(&hotspot.1.to_le_bytes()); // hotspot y
    out.extend_from_slice(&(dib.len() as u32).to_le_bytes());
    out.extend_from_slice(&22u32.to_le_bytes()); // offset of image data
    out.extend_from_slice(&dib);
    out
}

/// BITMAPINFOHEADER + bottom-up BGRA pixels + 1bpp AND mask.
fn dib_bytes(img: &RgbaImage) -> Vec<u8> {
    let (w, h) = img.dimensions();
    let mask_row = (w.div_ceil(32) * 4) as usize;
    let mut out = Vec::new();
    out.extend_from_slice(&40u32.to_le_bytes()); // biSize
    out.extend_from_slice(&(w as i32).to_le_bytes());
    out.extend_from_slice(&((h * 2) as i32).to_le_bytes()); // XOR + AND height
    out.extend_from_slice(&1u16.to_le_bytes()); // planes
    out.extend_from_slice(&32u16.to_le_bytes()); // bpp
    out.extend_from_slice(&0u32.to_le_bytes()); // BI_RGB
    out.extend_from_slice(&((w * h * 4) as u32 + (mask_row as u32 * h)).to_le_bytes());
    out.extend_from_slice(&[0u8; 16]); // ppm x/y, colors used/important

    for y in (0..h).rev() {
        for x in 0..w {
            let p = img.get_pixel(x, y).0;
            out.extend_from_slice(&[p[2], p[1], p[0], p[3]]);
        }
    }
    for y in (0..h).rev() {
        let mut row = vec![0u8; mask_row];
        for x in 0..w {
            if img.get_pixel(x, y).0[3] == 0 {
                row[(x / 8) as usize] |= 0x80 >> (x % 8);
            }
        }
        out.extend_from_slice(&row);
    }
    out
}

/// Frames per second -> ANI "jiffies" (1/60 s). Windows can't go faster than 60 fps.
pub fn fps_to_jiffies(fps: f32) -> u32 {
    ((60.0 / fps.max(1.0)).round() as u32).max(1)
}

/// Animated cursor. `sequence` lists frame indices in play order
/// (e.g. ping-pong 0,1,2,3,2,1); every step lasts `jiffies`.
pub fn ani_bytes(frames: &[RgbaImage], hotspot: (u16, u16), sequence: &[u32], jiffies: u32) -> Vec<u8> {
    assert!(!frames.is_empty());
    let (w, h) = frames[0].dimensions();

    let mut body = Vec::new();
    body.extend_from_slice(b"ACON");

    // anih
    let mut anih = Vec::new();
    for v in [36u32, frames.len() as u32, sequence.len() as u32, w, h, 32, 1, jiffies, 0x1 | 0x2] {
        anih.extend_from_slice(&v.to_le_bytes());
    }
    chunk(&mut body, b"anih", &anih);

    // seq
    let mut seq = Vec::new();
    for i in sequence {
        assert!((*i as usize) < frames.len(), "sequence index out of range");
        seq.extend_from_slice(&i.to_le_bytes());
    }
    chunk(&mut body, b"seq ", &seq);

    // LIST fram
    let mut list = Vec::new();
    list.extend_from_slice(b"fram");
    for f in frames {
        chunk(&mut list, b"icon", &cur_bytes(f, hotspot));
    }
    chunk(&mut body, b"LIST", &list);

    let mut out = Vec::new();
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(&body);
    out
}

fn chunk(out: &mut Vec<u8>, id: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(id);
    out.extend_from_slice(&(data.len() as u32).to_le_bytes());
    out.extend_from_slice(data);
    if data.len() % 2 == 1 {
        out.push(0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    fn frame(c: u8) -> RgbaImage {
        let mut i = RgbaImage::new(32, 32);
        i.put_pixel(1, 1, Rgba([c, 0, 0, 255]));
        i
    }

    #[test]
    fn cur_header() {
        let b = cur_bytes(&frame(255), (1, 2));
        assert_eq!(&b[0..6], &[0, 0, 2, 0, 1, 0]);
        assert_eq!(b[6], 32);
        assert_eq!(u16::from_le_bytes([b[10], b[11]]), 1);
        assert_eq!(u16::from_le_bytes([b[12], b[13]]), 2);
        // 40 header + 32*32*4 + 32 rows * 4 bytes mask
        assert_eq!(b.len(), 22 + 40 + 4096 + 128);
    }

    #[test]
    fn ani_structure() {
        let frames = vec![frame(10), frame(20), frame(30)];
        let b = ani_bytes(&frames, (0, 0), &[0, 1, 2, 1], 5);
        assert_eq!(&b[0..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(b[4..8].try_into().unwrap()) as usize, b.len() - 8);
        assert_eq!(&b[8..12], b"ACON");
        assert_eq!(&b[12..16], b"anih");
        let n_frames = u32::from_le_bytes(b[24..28].try_into().unwrap());
        let n_steps = u32::from_le_bytes(b[28..32].try_into().unwrap());
        assert_eq!((n_frames, n_steps), (3, 4));
    }

    #[test]
    fn jiffies() {
        assert_eq!(fps_to_jiffies(12.0), 5);
        assert_eq!(fps_to_jiffies(60.0), 1);
        assert_eq!(fps_to_jiffies(120.0), 1);
    }
}
