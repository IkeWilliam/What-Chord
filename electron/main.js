import { app, BrowserWindow, ipcMain, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import ffmpegPath from 'ffmpeg-static';
import { spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- 1. Define Log Path ---
// If packaged, use the executable directory (Installation Directory).
// If dev, use Desktop for easy access.
const logPath = app.isPackaged 
  ? path.join(path.dirname(process.execPath), 'what_chord_debug_log.txt')
  : path.join(app.getPath('desktop'), 'what_chord_debug_log.txt');

// --- 2. Log Write Function ---
function writeLog(type, message) {
  const time = new Date().toISOString();
  const logLine = `[${time}] [${type}] ${message}\n`;
  
  // Sync write to ensure it's saved before crash
  try {
    fs.appendFileSync(logPath, logLine);
    console.log(logLine.trim());
  } catch (e) {
    console.error("Failed to write log", e);
  }
}

// Init log
try {
  fs.writeFileSync(logPath, "--- NEW SESSION STARTED ---\n");
} catch (e) {
  console.error("Failed to init log file", e);
}

// --- GPU Configuration Management ---
const configPath = path.join(app.getPath('userData'), 'gpu-config.json');
let gpuConfig = { enabled: false }; // Default to disabled for safety

try {
  // FORCE RESET: Always disable GPU to prevent black screen crashes
  // The previous logic allowed a config file to override this, which caused issues.
  // We now enforce safe mode by default and overwrite the config.
  gpuConfig.enabled = false;
  fs.writeFileSync(configPath, JSON.stringify(gpuConfig, null, 2));
  writeLog('SYSTEM', 'GPU Config FORCED RESET to DISABLED for stability.');

} catch (e) {
  writeLog('ERROR', `Failed to reset GPU config: ${e.message}`);
}

writeLog('SYSTEM', `GPU Config Loaded: ${JSON.stringify(gpuConfig)}`);

// Apply GPU flags based on config
if (!gpuConfig.enabled) {
  // Disable hardware acceleration to prevent black screen/rendering issues on some GPUs
  // 1. Basic GPU disabling (Safe & Effective)
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-software-rasterizer');
  app.commandLine.appendSwitch('disable-gpu-compositing');
  
  app.disableHardwareAcceleration();
  writeLog('SYSTEM', 'GPU Acceleration: DISABLED (via config)');
} else {
  writeLog('SYSTEM', 'GPU Acceleration: ENABLED (via config)');
}

// 2. Memory & Feature flags (Always apply these optimizations)
app.commandLine.appendSwitch('disable-features', 'OutOfBlinkCors'); 
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');

function createWindow() {
  const isDev = !app.isPackaged;
  
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false, // Prevent throttling in background
    },
    title: "What Chord",
    backgroundColor: '#1E1E1E',
    icon: path.join(__dirname, isDev ? '../public/icon.png' : '../dist/icon.png')
  });

  // --- 3. Listen for Render Process Crash (Critical) ---
  win.webContents.on('render-process-gone', (event, details) => {
    writeLog('CRITICAL', `Render Process Gone! Reason: ${details.reason}, Exit Code: ${details.exitCode}`);
    // details.reason: 'crashed', 'oom', 'killed', 'integrity-failure'
  });

  win.webContents.on('unresponsive', () => {
    writeLog('WARNING', 'Window Unresponsive');
  });

  // In production, load the built index.html
  // In development, load the vite server
  
  if (isDev) {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
  
  win.setMenuBarVisibility(false);
}

app.whenReady().then(() => {
  writeLog('SYSTEM', `App Started.`);
  writeLog('SYSTEM', `CPU Architecture: ${process.arch}`);
  createWindow();

  // Monitor memory every 2 seconds
  setInterval(() => {
    process.getProcessMemoryInfo().then(mem => {
        // Log main process memory if needed, but render process is more critical
    });
  }, 2000);

  // IPC Handler for Crash Receipts
  ipcMain.handle('save-crash-receipt', async (event, data) => {
    // ... (existing code)
  });

  // IPC for GPU Config
  ipcMain.handle('get-gpu-config', () => gpuConfig);
  
  ipcMain.handle('set-gpu-config', (event, config) => {
    try {
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      gpuConfig = config;
      writeLog('CONFIG', `GPU Config Updated: ${JSON.stringify(config)}`);
      return { success: true };
    } catch (e) {
      writeLog('ERROR', `Failed to save GPU config: ${e.message}`);
      return { success: false, error: e.message };
    }
  });

  // IPC for FFmpeg Decode
  ipcMain.handle('ffmpeg-decode', async (event, filePath) => {
    writeLog('FFMPEG', `Starting decode for: ${filePath}`);
    return new Promise((resolve, reject) => {
      const chunks = [];
      // ffmpeg -i input -f f32le -ac 1 -ar 44100 pipe:1
      const ffmpeg = spawn(ffmpegPath, [
        '-i', filePath,
        '-f', 'f32le',
        '-ac', '1',
        '-ar', '44100',
        'pipe:1'
      ]);

      ffmpeg.stdout.on('data', (chunk) => {
        chunks.push(chunk);
      });

      ffmpeg.stderr.on('data', (data) => {
        // Optional: Log stderr if needed, but it can be verbose
        // writeLog('FFMPEG_STDERR', data.toString()); 
      });

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          const buffer = Buffer.concat(chunks);
          writeLog('FFMPEG', `Decode success. Size: ${buffer.length}`);
          resolve(buffer);
        } else {
          writeLog('FFMPEG', `Decode failed with code ${code}`);
          reject(new Error(`FFmpeg exited with code ${code}`));
        }
      });

      ffmpeg.on('error', (err) => {
        writeLog('FFMPEG', `Spawn error: ${err.message}`);
        reject(err);
      });
    });
  });
  
  ipcMain.handle('restart-app', () => {
    writeLog('SYSTEM', 'App Restart Requested');
    app.relaunch();
    app.exit();
  });

  // --- 4. Receive Logs from UI ---
  ipcMain.on('ui-log', (event, message) => {
      writeLog('UI', message);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
