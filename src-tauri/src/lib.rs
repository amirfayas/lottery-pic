use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use tauri::Manager;

#[derive(Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: Option<String>,
    assets: Option<Vec<GitHubAsset>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ReleaseCheckResult {
    has_update: bool,
    latest_version: Option<String>,
    download_url: Option<String>,
    asset_name: Option<String>,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let trimmed = v.trim().trim_start_matches(['v', 'V']);
    let mut parts = trimmed.split('.').map(|s| {
        s.split('-')
            .next()
            .unwrap_or("0")
            .parse::<u64>()
            .unwrap_or(0)
    });
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

#[tauri::command]
async fn check_github_release(
    owner: String,
    repo: String,
    current_version: String,
) -> Result<ReleaseCheckResult, String> {
    let url = format!("https://api.github.com/repos/{}/{}/releases/latest", owner, repo);
    let client = reqwest::Client::builder()
        .user_agent("LotteryPic-Desktop-Updater/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Ok(ReleaseCheckResult {
            has_update: false,
            latest_version: None,
            download_url: None,
            asset_name: None,
        });
    }

    let release: GitHubRelease = resp.json().await.map_err(|e| e.to_string())?;
    let tag = release.tag_name.unwrap_or_default();
    let has_update = parse_semver(&tag) > parse_semver(&current_version);

    let chosen_asset = release.assets.unwrap_or_default().into_iter().find(|a| {
        let lower = a.name.to_lowercase();
        lower.contains("portable") && lower.ends_with(".zip")
            || lower.ends_with(".exe")
            || lower.ends_with(".zip")
    });

    Ok(ReleaseCheckResult {
        has_update,
        latest_version: if tag.is_empty() { None } else { Some(tag) },
        download_url: chosen_asset.as_ref().map(|a| a.browser_download_url.clone()),
        asset_name: chosen_asset.map(|a| a.name),
    })
}

#[tauri::command]
async fn download_github_update(
    app: tauri::AppHandle,
    url: String,
    filename: String,
) -> Result<String, String> {
    let updates_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("updates");
    fs::create_dir_all(&updates_dir).map_err(|e| e.to_string())?;
    let dest_path = updates_dir.join(&filename);

    let client = reqwest::Client::builder()
        .user_agent("LotteryPic-Desktop-Updater/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Download failed with HTTP {}", resp.status()));
    }

    let mut file = fs::File::create(&dest_path).map_err(|e| e.to_string())?;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let data = chunk.map_err(|e| e.to_string())?;
        file.write_all(&data).map_err(|e| e.to_string())?;
    }

    Ok(dest_path.to_string_lossy().to_string())
}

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
        .invoke_handler(tauri::generate_handler![
            save_dv_photo,
            reveal_in_explorer,
            check_github_release,
            download_github_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lottery Pic");
}
