import "@videojs/react/video/neutral-skin.css";
import { I18nProvider } from "@videojs/react/i18n";
import { NeutralVideoSkin, Video, VideoPlayer as Player } from "@videojs/react/video";

export default function VideoPlayer({ src, label, className = "" }: { src: string; label: string; className?: string }) {
  return (
    <I18nProvider locale="pt-BR">
      <Player>
        <NeutralVideoSkin className={`video-player ${className}`}>
          <Video
            ref={(video) => video?.closest<HTMLElement>("[role=group]")?.focus({ preventScroll: true })}
            src={src}
            autoPlay
            loop
            playsInline
            aria-label={label}
          />
        </NeutralVideoSkin>
      </Player>
    </I18nProvider>
  );
}
