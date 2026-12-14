/// <reference types="vite/client" />

interface Window {
  angryPotatoDesktop?: {
    quit(): void;
    getFullscreen(): Promise<boolean>;
    setFullscreen(enabled: boolean): Promise<void>;
    onFullscreenChange(callback: (enabled: boolean) => void): () => void;
  };
}
