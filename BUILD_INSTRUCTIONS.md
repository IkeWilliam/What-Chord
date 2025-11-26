# Build Instructions for Windows (.exe)

This project is configured for **One-Click Packaging** on Windows.

## 🚀 One-Click Build (Recommended)

We have provided a batch script to automate the entire process, including setting up CN mirrors for faster downloads.

1.  Navigate to the project root folder.
2.  Right-click **`build_windows.bat`** and select **"Run as Administrator"** (optional, but recommended to avoid permission issues).
3.  Wait for the process to complete.
4.  Find your installer in the **`release/`** folder (e.g., `What Chord Setup 1.0.0.exe`).

## 🛠 Manual Build

If you prefer to run commands manually:

1.  **Install Dependencies**:
    ```bash
    npm install
    ```

2.  **Build Installer**:
    ```bash
    npm run electron:build
    ```
    *Note: If download fails in China, set `ELECTRON_MIRROR` environment variables first.*

## 📦 Output

-   **Installer**: `release/What Chord Setup 1.0.0.exe`
-   **Unpacked Binary**: `release/win-unpacked/What Chord.exe`

## Troubleshooting

-   **Black Screen**: If the app launches with a black screen, ensure your GPU drivers are up to date. The app includes flags to disable hardware acceleration on problematic hardware.
-   **Download Failures**: If `electron-builder` fails to download binaries, ensure you are using the CN mirrors provided in `build_windows.bat`.
