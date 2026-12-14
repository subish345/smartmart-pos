#[tauri::command]
fn get_desktop_runtime_info() -> serde_json::Value {
    serde_json::json!({
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "shell": "tauri-2"
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_desktop_runtime_info])
        .run(tauri::generate_context!())
        .expect("error while running SmartMart POS desktop shell");
}

#[cfg(test)]
mod tests {
    use super::get_desktop_runtime_info;

    #[test]
    fn desktop_runtime_info_reports_tauri_shell() {
        let info = get_desktop_runtime_info();
        assert_eq!(info["shell"], "tauri-2");
        assert!(!info["platform"].as_str().unwrap_or("").is_empty());
    }
}
