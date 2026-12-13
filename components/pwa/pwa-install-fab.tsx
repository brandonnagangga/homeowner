"use client";

import * as React from "react";
import { Building2, Download, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeStandalone(callback: () => void) {
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    mql.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}

function getStandaloneSnapshot(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

declare global {
  interface Window {
    __deferredPwaPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function PwaInstallFab() {
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const isStandaloneFromBrowser = React.useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false,
  );
  const [installedNow, setInstalledNow] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [installing, setInstalling] = React.useState(false);

  const isStandalone = isStandaloneFromBrowser || installedNow;

  React.useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Ignore service worker registration errors
      });
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__deferredPwaPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__deferredPwaPrompt = null;
      setInstalledNow(true);
      setDeferredPrompt(null);
      setDialogOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isStandalone || dismissed) {
    return null;
  }

  async function handleConfirmInstall() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledNow(true);
        setDialogOpen(false);
      }
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <>
      {/* Compact Bottom-Right Floating Install App Button */}
      <div className="fixed right-3 bottom-20 z-40 flex items-center gap-0.5 rounded-full border border-[#15803D]/20 bg-[#15803D] p-1 text-white shadow-lg lg:right-5 lg:bottom-6">
        <Button
          type="button"
          size="sm"
          onClick={() => {
            if (window.__deferredPwaPrompt && !deferredPrompt) {
              setDeferredPrompt(window.__deferredPwaPrompt);
            }
            setDialogOpen(true);
          }}
          className="h-8 rounded-full bg-[#15803D] px-3 text-xs font-bold text-white hover:bg-[#166534]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Install</span>
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Hide install app button"
          className="mr-1 rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Centered Install App Dialog */}
      {dialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-dialog-title"
          onClick={() => setDialogOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white">
                  <Building2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="pwa-install-dialog-title"
                    className="text-lg font-bold text-[#111827]"
                  >
                    Install Resident Portal
                  </h2>
                  <p className="text-xs font-medium text-[#4B5563]">
                    Add to your home screen for fast mobile access.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                aria-label="Close install dialog"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F5F8F6] hover:text-[#1F2937]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-[#475569]">
              <p>
                Install Resident Portal as an app on your phone or desktop to
                open Check In / Check Out, Resident Profiles, and Guest Passes
                directly from your home screen.
              </p>

              {!deferredPrompt ? (
                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F5F8F6] p-3.5 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-[#1F2937]">
                    <Smartphone className="h-4 w-4 text-[#15803D]" />
                    <span>How to install on your device</span>
                  </p>
                  <p>
                    <strong>Android / Chrome / Edge:</strong> Open the browser
                    menu (⋮) and select <strong>Install app</strong> or{" "}
                    <strong>Add to Home screen</strong>.
                  </p>
                  <p>
                    <strong>iPhone / iPad (Safari):</strong> Tap the{" "}
                    <strong>Share</strong> icon and select{" "}
                    <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDialogOpen(false)}
              >
                Close
              </Button>
              {deferredPrompt ? (
                <Button
                  type="button"
                  disabled={installing}
                  onClick={handleConfirmInstall}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{installing ? "Installing..." : "Install Now"}</span>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
