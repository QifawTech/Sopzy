/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface PhonePeCheckout {
  transact(options: {
    tokenUrl: string;
    callback: (response: "CONCLUDED" | "USER_CANCEL") => void;
    type?: "IFRAME";
  }): void;
  closePage(): void;
}

interface Window {
  PhonePeCheckout: PhonePeCheckout;
}
