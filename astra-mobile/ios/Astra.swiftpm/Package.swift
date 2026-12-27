// swift-tools-version: 5.8
import PackageDescription
import AppleProductTypes

let package = Package(
    name: "Astra",
    platforms: [.iOS("16.0")],
    products: [
        .iOSApplication(
            name: "Astra",
            targets: ["AppModule"],
            displayVersion: "1.0",
            bundleVersion: "1",
            supportedDeviceFamilies: [.pad, .phone],
            supportedInterfaceOrientations: [
                .portrait, .landscapeRight, .landscapeLeft,
                .portraitUpsideDown(.when(deviceFamilies: [.pad]))
            ]
        )
    ],
    targets: [
        .executableTarget(name: "AppModule", path: ".", resources: [.process("Resources")])
    ]
)
