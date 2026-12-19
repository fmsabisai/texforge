use tauri::{WebviewUrl, WebviewWindowBuilder};

/// The live TeXForge web app. Override at build time with TEXFORGE_URL.
const APP_URL: &str = match option_env!("TEXFORGE_URL") {
    Some(u) => u,
    None => "https://texforge-studio.web.app/",
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let url: tauri::Url = APP_URL.parse().expect("TEXFORGE_URL must be a valid URL");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("UNAM TeXForge")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 600.0)
                .center()
                // Lets the web app switch to the redirect sign-in flow and hide the install banner.
                .initialization_script("window.__TEXFORGE_DESKTOP__ = true;")
                // Let HTML5 drag-and-drop reach the page (file uploads in the file tree).
                .disable_drag_drop_handler()
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running TeXForge");
}
