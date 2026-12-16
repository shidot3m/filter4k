class VideoOverlay {
  constructor(video, canvas, draw) {
    this.video = video;
    this.canvas = canvas;
    canvas.style.cssText = "position:absolute;pointer-events:none!important;margin:0;padding:0;border:0;max-width:none;max-height:none;inset:auto";
    canvas.setAttribute("aria-hidden", "true");
    this.resize = () => {
      if (!video.videoWidth) return;
      this.layout();
      draw();
    };
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(video);
    video.addEventListener("resize", this.resize);
    this.updateCaptions = () => this.layout();
    video.textTracks.addEventListener("change", this.updateCaptions);
    this.tracks = new Set();
    this.layout();
  }

  layout() {
    const {video, canvas} = this;
    if (!video.videoWidth) return;
    const nativeFullscreen = document.fullscreenElement === video;
    if (nativeFullscreen && canvas.isConnected && !canvas.matches(":popover-open")) {
      canvas.popover = "manual";
      canvas.showPopover();
    } else if (!nativeFullscreen && canvas.hasAttribute("popover")) {
      canvas.removeAttribute("popover");
    }

    const boxWidth = nativeFullscreen ? innerWidth : video.clientWidth;
    const boxHeight = nativeFullscreen ? innerHeight : video.clientHeight;
    const {objectFit:fit, zIndex} = getComputedStyle(video);
    const scale = Math.min(boxWidth / video.videoWidth, boxHeight / video.videoHeight);
    const width = fit === "contain" ? video.videoWidth * scale : boxWidth;
    const height = fit === "contain" ? video.videoHeight * scale : boxHeight;
    const left = nativeFullscreen ? 0 : video.offsetLeft + video.clientLeft;
    const top = nativeFullscreen ? 0 : video.offsetTop + video.clientTop;
    this.w = Math.max(1, Math.round(width * devicePixelRatio));
    this.h = Math.max(1, Math.round(height * devicePixelRatio));

    // Browser-drawn controls and captions live inside the video element.
    const cues = [];
    for (const track of video.textTracks) {
      if (!this.tracks.has(track)) {
        this.tracks.add(track);
        track.addEventListener("cuechange", this.updateCaptions);
      }
      if (track.mode === "showing" && track.activeCues) cues.push(...Array.from(track.activeCues));
    }
    // Positioned or multi-line cues can occupy any part of the browser's video layer.
    const positioned = cues.length > 1 || cues.some(cue =>
      cue.line !== "auto" || cue.vertical || cue.region || cue.text.includes("\n"));
    const controls = video.controls && (video.paused || video.matches(":hover,:focus-visible"));
    Object.assign(canvas.style, {
      zIndex,
      position:nativeFullscreen ? "fixed" : "absolute",
      left:left + (boxWidth - width)/2 + "px",
      top:top + (boxHeight - height)/2 + "px",
      width:width + "px",
      height:height + "px",
      clipPath:positioned ? "inset(100%)" : cues.length ? "inset(0 0 30%)" :
        controls ? "inset(0 0 60px)" : "none"
    });
  }

  disconnect() {
    this.observer.disconnect();
    this.video.removeEventListener("resize", this.resize);
    this.video.textTracks.removeEventListener("change", this.updateCaptions);
    for (const track of this.tracks) track.removeEventListener("cuechange", this.updateCaptions);
  }
}
