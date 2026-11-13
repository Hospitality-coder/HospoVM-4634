import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { API_URL } from "@/lib/api";
import type { SiteViewHandle, SiteViewProps } from "./site-view.types";

/**
 * Web preview stand-in for the in-app website: an iframe. The page reads the sign-in token from
 * the #otg-app hash and talks back with window.parent.postMessage.
 */
export const SiteView = forwardRef<SiteViewHandle, SiteViewProps>(function SiteView({ path, token, onMessage, onState }, ref) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [nonce, setNonce] = useState(0);
  const origin = API_URL.replace(/^(https?:\/\/[^/]+).*$/, "$1");

  useImperativeHandle(ref, () => ({
    goBack: () => {},
    reload: () => setNonce((n) => n + 1),
  }));

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== origin || typeof e.data !== "string") return;
      onMessage(e.data);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [origin, onMessage]);

  useEffect(() => {
    onState({ loading: true, error: null });
  }, [path, nonce, onState]);

  const hash = token ? `#otg-app=${encodeURIComponent(token)}` : "";
  return createElement("iframe", {
    key: nonce,
    ref: frame,
    src: `${API_URL}${path}${hash}`,
    title: "OT Group",
    onLoad: () => onState({ loading: false }),
    style: { flex: 1, width: "100%", height: "100%", border: 0, backgroundColor: "#F4EEE3" },
  });
});
