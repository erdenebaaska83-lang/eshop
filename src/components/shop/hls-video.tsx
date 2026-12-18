"use client";

import { useEffect, useRef } from "react";

/** ImageKit adaptive bitrate stream for an uploaded mp4: https://imagekit.io/docs/adaptive-bitrate-streaming */
const hlsUrl = (src: string) => `${src}/ik-master.m3u8?tr=sr-240_360_480_720_1080`;

/**
 * Plays an ImageKit video over HLS: through hls.js where Media Source is available, natively
 * otherwise (older iOS), and falls back to the original mp4 if streaming fails.
 */
export function HlsVideo({ src, ...props }: { src: string } & React.ComponentProps<"video">) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current!;
    const fallback = () => {
      video.src = src;
    };

    let hls: import("hls.js").default | undefined;
    let cancelled = false;
    // hls.js first, even where native HLS exists: native players start on the lowest rung,
    // and a short clip is a single segment, so they never step up.
    import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        video.addEventListener("error", fallback, { once: true });
        video.src = video.canPlayType("application/vnd.apple.mpegurl") ? hlsUrl(src) : src;
        return;
      }
      hls = new Hls({ capLevelToPlayerSize: true });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        hls?.destroy();
        fallback();
      });
      hls.loadSource(hlsUrl(src));
      hls.attachMedia(video);
    });
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [src]);

  return <video ref={ref} poster={`${src}/ik-thumbnail.jpg`} {...props} />;
}
