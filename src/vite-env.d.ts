/* eslint-disable @typescript-eslint/no-explicit-any */
/// <reference types="vite/client" />

// some global object injected by platform
declare global {
  interface Window {
    aiSdk?: Record<string, any>;
    ywConfig?: Record<string, any>;
    ywSdk?: Record<string, any>;
    electron?: {
      platform: string;
      saveCrashReceipt: (data: any) => Promise<{success: boolean, path?: string}>;
      getGpuConfig: () => Promise<{enabled: boolean}>;
      setGpuConfig: (config: {enabled: boolean}) => Promise<{success: boolean, error?: string}>;
      restartApp: () => Promise<void>;
    };
    debugAPI?: {
      log: (message: string) => void;
      reportMemory: () => Promise<any>;
    };
  }
}

export {};
