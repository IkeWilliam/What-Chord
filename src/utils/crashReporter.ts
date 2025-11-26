export interface CrashReceipt {
  id: string;
  timestamp: string;
  appVersion: string;
  environment: {
    userAgent: string;
    platform: string;
    cores: number;
    memory?: number;
    gpuRenderer?: string;
  };
  context: {
    action: string;
    fileInfo?: {
      name: string;
      size: number;
      type: string;
    };
  };
  error: {
    message: string;
    stack?: string;
    name: string;
  };
}

export function generateCrashReceipt(error: Error, context: { action: string, file?: File }): CrashReceipt {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl');
  const debugInfo = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
  const renderer = debugInfo ? gl?.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : 'Unknown';

  return {
    id: `CRASH-${Date.now().toString(36).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    appVersion: '1.0.0', // Should ideally come from config
    environment: {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      cores: navigator.hardwareConcurrency,
      memory: (navigator as any).deviceMemory,
      gpuRenderer: renderer
    },
    context: {
      action: context.action,
      fileInfo: context.file ? {
        name: context.file.name, // Consider masking if sensitive
        size: context.file.size,
        type: context.file.type
      } : undefined
    },
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack
    }
  };
}

export async function saveCrashReceipt(receipt: CrashReceipt) {
  if ((window as any).electron) {
    // Electron mode
    try {
      const result = await (window as any).electron.saveCrashReceipt(JSON.stringify(receipt, null, 2));
      return result;
    } catch (e) {
      console.error("Failed to save crash receipt via Electron:", e);
      // Fallback to download
      downloadReceipt(receipt);
      return "Saved via download (Electron IPC failed)";
    }
  } else {
    // Web mode
    downloadReceipt(receipt);
    return "Downloaded";
  }
}

function downloadReceipt(receipt: CrashReceipt) {
  const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${receipt.id}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
