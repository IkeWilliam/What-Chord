import React, { Component, ErrorInfo, ReactNode } from 'react';
import { generateCrashReceipt, saveCrashReceipt } from '../utils/crashReporter';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  receiptId: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    receiptId: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, receiptId: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    
    // Auto-generate receipt on crash
    try {
      const receipt = generateCrashReceipt(error, { action: 'Render Crash' });
      this.setState({ receiptId: receipt.id });
      // Optional: Auto-save or wait for user action
      // saveCrashReceipt(receipt); 
    } catch (e) {
      console.error("Failed to generate crash receipt:", e);
    }
  }

  private handleDownloadReceipt = async () => {
    if (this.state.error) {
      const receipt = generateCrashReceipt(this.state.error, { action: 'Render Crash (User Report)' });
      await saveCrashReceipt(receipt);
      this.setState({ receiptId: receipt.id });
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#1E1E1E] text-white p-8">
          <div className="max-w-md w-full bg-[#222] p-6 rounded-xl border border-red-500/30 shadow-2xl">
            <h1 className="text-2xl font-bold text-red-500 mb-4">Application Error</h1>
            <p className="text-gray-300 mb-4">
              An unexpected error occurred. Please report this issue.
            </p>
            
            <pre className="bg-black/30 p-4 rounded-lg text-xs font-mono overflow-auto max-h-40 text-red-300 mb-4">
              {this.state.error?.message}
            </pre>

            {this.state.receiptId && (
              <div className="bg-blue-900/20 border border-blue-500/30 p-3 rounded-lg mb-4 text-sm text-blue-200">
                Receipt ID: <span className="font-mono font-bold">{this.state.receiptId}</span>
              </div>
            )}

            <div className="flex gap-3">
              <button 
                onClick={() => window.location.reload()}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg transition-colors"
              >
                Reload
              </button>
              <button 
                onClick={this.handleDownloadReceipt}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg transition-colors"
              >
                Save Crash Report
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
