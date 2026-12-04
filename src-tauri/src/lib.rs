use std::fs;
use std::path::PathBuf;
use std::process::Command;

#[tauri::command]
fn save_dv_photo(filename: String, bytes: Vec<u8>) -> Result<Option<String>, String> {
    let dialog = rfd::FileDialog::new()
        .set_file_name(&filename)
        .add_filter("JPEG Photograph", &["jpg", "jpeg"]);

    let Some(path): Option<PathBuf> = dialog.save_file() else {
        return Ok(None);
    };

    fs::write(&path, &bytes).map_err(|e| format!("Failed to write file: {}", e))?;
    Ok(Some(path.to_string_lossy().to_string()))
}

#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| format!("Failed to open Explorer: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| format!("Failed to open Finder: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(parent) = std::path::Path::new(&path).parent() {
            Command::new("xdg-open")
                .arg(parent)
                .spawn()
                .map_err(|e| format!("Failed to open file manager: {}", e))?;
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_dv_photo, reveal_in_explorer])
        .run(tauri::generate_context!())
        .expect("error while running Lottery Pic");
}
