import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, PhoneOff, X } from "lucide-react";
import type { Store } from "@/types";

// Voice agent widget for the scanner shop page. The widget itself is hosted by
// the voice platform, not by us -- we only inject its <script> with this store's
// slug so the agent talks about the right restaurant.
//
// What this file adds on top of the plain embed is the whole visible surface.
// Both of the widget's own screens are switched off -- the floating phone
// button (data-launcher="none") and the full-screen call interface
// (data-ui="none") -- leaving the voice and nothing else. In their place:
//
//   before the call  a card, because the browser only hands over the
//                    microphone -- and on Safari only unlocks the speaker --
//                    inside a real tap, and because a card naming the actual
//                    restaurant converts where an anonymous phone icon does not
//   during the call  a thin pill, so the menu stays readable while the agent
//                    talks, and so there is still a way to hang up
//
// Every value comes from the environment, written by dev-frontend.ps1 locally
// and set per-deployment in production. If any is missing the widget simply
// does not render, so a deployment that has not configured voice is unaffected.
const WIDGET_URL = import.meta.env.VITE_VOICE_WIDGET_URL as string | undefined;
const WS_HOST = import.meta.env.VITE_VOICE_WS_HOST as string | undefined;
const TENANT_ID = import.meta.env.VITE_VOICE_TENANT_ID as string | undefined;
const API_KEY = import.meta.env.VITE_VOICE_API_KEY as string | undefined;

const SCRIPT_ID = "qifaw-voice-widget-script";

// The widget is an IIFE with no teardown function. It leaves exactly these
// nodes behind, so leaving the shop page has to clear them itself -- otherwise
// coming back would stack a second launcher on top of the first.
const WIDGET_NODE_IDS = [
  "qifaw-launcher",
  "qifaw-call-overlay",
  "qifaw-voice-widget-styles",
];

// The widget publishes this once it has built itself. Its presence is the only
// reliable "ready" signal: the script tag's load event fires before init runs.
type QifawVoice = {
  start: () => void;
  stop: () => void;
  isActive: () => boolean;
  on(event: "start" | "connected" | "end", fn: () => void): () => void;
  on(event: "speaking", fn: (agentSpeaking: boolean) => void): () => void;
};

declare global {
  interface Window {
    QifawVoice?: QifawVoice;
  }
}

// The restaurant's own logo is the agent's face. A generic robot would be one
// more anonymous thing on the page; the logo is what the customer just walked
// past on the signboard. Stores without one fall back to a mic.
function StoreAvatar({
  store,
  size,
  speaking,
}: {
  store: Store;
  size: string;
  speaking: boolean;
}) {
  const face = store.logo ? (
    <img
      src={store.logo}
      alt=""
      className={`${size} rounded-full border border-card-border bg-white object-cover`}
    />
  ) : (
    <span className={`${size} grid place-items-center rounded-full bg-coral text-white`}>
      <Mic size={18} />
    </span>
  );

  return (
    <span className="relative grid shrink-0 place-items-center">
      {/* A ring that swells and fades out from behind the avatar, so the
          customer can see the agent is mid-sentence without reading anything. */}
      {speaking && (
        <span
          aria-hidden
          className={`absolute ${size} animate-voice-ring rounded-full bg-coral`}
        />
      )}
      <span className={`relative ${speaking ? "animate-voice-speak" : ""}`}>
        {face}
      </span>
    </span>
  );
}

function removeWidget(): void {
  document.getElementById(SCRIPT_ID)?.remove();
  for (const id of WIDGET_NODE_IDS) {
    document.getElementById(id)?.remove();
  }
  delete window.QifawVoice;
}

// Poll rather than listen: the widget has no ready event, and a load handler on
// the script tag can win the race against its own DOMContentLoaded path.
function whenReady(cancelled: { value: boolean }): Promise<QifawVoice | null> {
  return new Promise((resolve) => {
    const deadline = Date.now() + 10_000;
    const tick = () => {
      if (cancelled.value) return resolve(null);
      if (window.QifawVoice) return resolve(window.QifawVoice);
      if (Date.now() > deadline) return resolve(null);
      window.setTimeout(tick, 100);
    };
    tick();
  });
}

// A customer who already allowed the microphone on this origin does not need to
// be asked twice, so the agent just starts. Chrome remembers the grant per
// origin; Safari does not expose it here at all and throws, which lands us on
// the card -- the correct fallback, since Safari needs the tap regardless.
async function micAlreadyGranted(): Promise<boolean> {
  try {
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    return status.state === "granted";
  } catch {
    return false;
  }
}

export function VoiceWidget({ store }: { store: Store }) {
  // The voice platform's sub-tenant slug IS the Sopzy store slug: the platform
  // syncs them from /voice-agent/restaurants, so no mapping is needed.
  const slug = store.store_id;

  // Three states, only one of them visible at a time: the card before the
  // call, the pill during it, nothing while the widget is still loading.
  const [showCard, setShowCard] = useState(false);
  const [call, setCall] = useState<"idle" | "connecting" | "live">("idle");
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const apiRef = useRef<QifawVoice | null>(null);
  const startRef = useRef<HTMLButtonElement | null>(null);
  // Dismissing is per visit and deliberately not persisted: a customer who
  // waved the card away is not asked again until they scan afresh.
  const dismissedRef = useRef(false);

  useEffect(() => {
    if (!WIDGET_URL || !WS_HOST || !TENANT_ID || !API_KEY || !slug) return;

    // Guard against a second copy (React StrictMode mounts effects twice in dev,
    // and the widget has no double-init guard of its own).
    removeWidget();

    const cancelled = { value: false };
    let unsubscribe: Array<() => void> = [];

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = WIDGET_URL;
    script.async = true;
    script.setAttribute("data-tenant-id", TENANT_ID);
    script.setAttribute("data-api-key", API_KEY);
    script.setAttribute("data-sub-tenant-id", slug);
    script.setAttribute("data-restaurant-name", store.name);
    // Without this the widget assumes the voice server is wherever this page
    // came from -- which is Sopzy's frontend, and has no voice endpoint.
    script.setAttribute("data-ws-host", WS_HOST);
    // Language is NOT forced here — the backend uses the tenant's Voice Config
    // language (set in the voice-agent dashboard). Set data-language only to
    // override that default.
    // Sopzy draws every control, so the widget must not draw any of its own.
    script.setAttribute("data-launcher", "none");
    script.setAttribute("data-ui", "none");
    document.body.appendChild(script);

    void (async () => {
      const api = await whenReady(cancelled);
      if (!api || cancelled.value) return;
      apiRef.current = api;

      // The widget draws nothing now, so these two events are the only thing
      // telling Sopzy whether a call is running.
      unsubscribe = [
        api.on("start", () => {
          setShowCard(false);
          setCall("connecting");
        }),
        api.on("connected", () => setCall("live")),
        api.on("speaking", setAgentSpeaking),
        // Hanging up returns the customer to the menu, so offer the card
        // again -- unless they had dismissed it before the call.
        api.on("end", () => {
          setCall("idle");
          setAgentSpeaking(false);
          if (!dismissedRef.current) setShowCard(true);
        }),
      ];

      if (await micAlreadyGranted()) {
        if (cancelled.value) return;
        api.start();
        return;
      }
      if (!cancelled.value) setShowCard(true);
    })();

    return () => {
      cancelled.value = true;
      for (const off of unsubscribe) off();
      // Walking away from the shop page ends the call; without this the agent
      // keeps listening and billing from a page nobody is looking at.
      if (apiRef.current?.isActive()) apiRef.current.stop();
      apiRef.current = null;
      removeWidget();
    };
  }, [slug, store.name]);

  const handleStart = useCallback(() => {
    // Must stay synchronous: the browser only treats the microphone request as
    // user-initiated while this tap's activation is still live.
    setShowCard(false);
    apiRef.current?.start();
  }, []);

  const handleDismiss = useCallback(() => {
    dismissedRef.current = true;
    setShowCard(false);
  }, []);

  const handleStop = useCallback(() => {
    apiRef.current?.stop();
  }, []);

  // Modal housekeeping: the menu must not scroll underneath the popup, Escape
  // must close it, and the start button is what should be focused -- not the
  // dismiss cross sitting above it in source order.
  useEffect(() => {
    if (!showCard) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    startRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleDismiss();
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showCard, handleDismiss]);

  // While the agent is talking the menu stays in charge of the screen. All
  // that sits on top is a bar thin enough to read past, carrying the one
  // control the widget no longer draws.
  if (call !== "idle") {
    const live = call === "live";
    return (
      <div className="fixed inset-x-0 bottom-0 z-50 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md items-center gap-3 rounded-full border border-card-border bg-white p-2 pl-3 shadow-[0_8px_30px_rgba(0,0,0,0.12)]">
          <StoreAvatar store={store} size="size-9" speaking={agentSpeaking} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-navy">
            {!live ? "Connecting…" : agentSpeaking ? "Speaking…" : "Listening…"}
          </span>
          <button
            type="button"
            onClick={handleStop}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-danger px-4 py-2 text-sm font-semibold text-white"
          >
            <PhoneOff size={15} />
            Stop
          </button>
        </div>
      </div>
    );
  }

  if (!showCard) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-invite-title"
      className="fixed inset-0 z-50 grid animate-voice-fade place-items-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={handleDismiss}
    >
      <div
        // The backdrop dismisses, so a tap landing on the panel must not
        // travel up to it and close the thing the customer just reached for.
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xs animate-voice-pop rounded-3xl bg-white p-6 text-center shadow-2xl"
      >
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Not now"
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-subtle hover:bg-muted-bg"
        >
          <X size={16} />
        </button>

        {/* The avatar sits still here. Nothing is happening yet, and a
            bouncing face in front of an unread menu is just noise. */}
        <span className="relative mx-auto inline-block">
          <StoreAvatar store={store} size="size-20" speaking={false} />
          <span className="absolute right-0 bottom-0 grid size-7 place-items-center rounded-full border-2 border-white bg-coral text-white">
            <Mic size={14} />
          </span>
        </span>

        <h2
          id="voice-invite-title"
          className="mt-4 text-lg leading-snug font-bold text-navy"
        >
          Order by talking
        </h2>
        <p className="mt-1 text-sm text-subtle">
          Say what you want and {store.name} gets it. No typing.
        </p>

        <button
          ref={startRef}
          type="button"
          onClick={handleStart}
          className="mt-5 w-full rounded-xl bg-coral py-3 text-sm font-semibold text-white transition-colors hover:bg-coral-hover"
        >
          Tap to start
        </button>

        <p className="mt-3 text-xs text-subtle">
          Your phone will ask for the microphone.
        </p>
      </div>
    </div>
  );
}
