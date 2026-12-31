"use client";
import { VideoPlayer, VideoPlayerContent, VideoPlayerControlBar, VideoPlayerMuteButton, VideoPlayerPlayButton, VideoPlayerSeekBackwardButton, VideoPlayerSeekForwardButton, VideoPlayerTimeDisplay, VideoPlayerTimeRange, VideoPlayerVolumeRange } from "../kibo-ui/video-player";

export function VideoPlayerExample() {
  return <VideoPlayer className="overflow-hidden rounded-xl border"><VideoPlayerContent slot="media" preload="auto" muted className="aspect-video w-full bg-black" /><VideoPlayerControlBar><VideoPlayerPlayButton /><VideoPlayerSeekBackwardButton /><VideoPlayerSeekForwardButton /><VideoPlayerTimeRange /><VideoPlayerTimeDisplay showDuration /><VideoPlayerMuteButton /><VideoPlayerVolumeRange /></VideoPlayerControlBar></VideoPlayer>;
}
