fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../terminal/assets/startwiz.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        winresource::WindowsResource::new()
            .set_icon("../terminal/assets/startwiz.ico")
            .set("CompanyName", "BatchRouter")
            .set("ProductName", "StartWiz Setup")
            .set("FileDescription", "StartWiz Setup")
            .compile()
            .expect("compile StartWiz Setup Windows resources");
    }
}
