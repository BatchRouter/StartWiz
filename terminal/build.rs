fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=assets/startwiz.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    winresource::WindowsResource::new()
        .set_icon("assets/startwiz.ico")
        .set("CompanyName", "BatchRouter")
        .set("ProductName", "StartWiz")
        .set("FileDescription", "StartWiz")
        .compile()
        .expect("compile StartWiz Windows resources");
}
