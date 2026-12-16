(() => {
  if (globalThis.filter4kConnected) return;
  globalThis.filter4kConnected = true;
  let port, mode, candidate, session, score, timer;

  function stop() {
    if (!session) return;
    const {video, callback, canvas, renderer, overlay, redraw} = session;
    session = null;
    if (callback) video.cancelVideoFrameCallback(callback);
    if (redraw) video.removeEventListener("seeked", redraw);
    overlay?.disconnect();
    canvas?.remove();
    renderer?.dispose();
  }

  function report(status) {
    port.postMessage({status});
  }

  async function start(video) {
    const canvas = document.createElement("canvas");
    const current = session = {video, canvas, src:video.currentSrc, stream:video.srcObject};
    try {
      if (video.mediaKeys) throw Error("encrypted");
      report("Подготовка");
      const passes = await loadPreset(mode);
      if (current !== session) return;
      const renderer = current.renderer = new AnimeRenderer(canvas, passes);
      const overlay = current.overlay = new VideoOverlay(video, canvas, draw);
      function draw() {
        if (session !== current || document.hidden) return;
        try {
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            renderer.draw(video, overlay.w, overlay.h);
            if (!canvas.isConnected) {
              video.after(canvas);
              overlay.layout();
              report("Обработка · " + mode);
            }
          }
        } catch (error) {
          fail(error);
        }
      }
      function next() {
        draw();
        if (session === current && !current.failed) current.callback = video.requestVideoFrameCallback(next);
      }
      current.redraw = () => { if (video.paused) draw(); };
      video.addEventListener("seeked", current.redraw);
      next();
    } catch (error) {
      fail(error);
    }

    function fail(error) {
      if (session !== current) return;
      console.warn("Filter4K", error.message);
      stop();
      session = {video, src:video.currentSrc, stream:video.srcObject, failed:true};
      report(video.mediaKeys ? "Оригинал · защищённое видео" :
        error.name === "SecurityError" ? "Оригинал · нет доступа к кадрам" :
        error.message === "WebGL2" ? "Оригинал · WebGL 2 недоступен" : "Оригинал · обработка недоступна");
    }
  }

  function videoScore(video) {
    if (!video.videoWidth || video.ended) return 0;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && video !== candidate) return 0;
    if (video.paused && !video.currentTime && !video.played.length && video !== candidate) return 0;
    if (video.closest(".ad-showing,.ad-interrupting,.ytp-ad-player-overlay,ytd-video-preview,ytd-moving-thumbnail-renderer,[data-ad-slot],[data-preview],.video-preview,.background-video")) return 0;
    if (!video.checkVisibility({opacityProperty:true,visibilityProperty:true})) return 0;
    const {width,height,top,bottom,left,right} = video.getBoundingClientRect();
    if (bottom <= 0 || top >= innerHeight || right <= 0 || left >= innerWidth) return 0;
    if (video.muted && video.loop && !video.controls && !video.closest("[role=main],main,.html5-video-player") && width < 400) return 0;
    return width * height * (video.paused ? 0.1 : 1);
  }

  function scan() {
    if (!port) return;
    let best = null, area = 0;
    if (!document.hidden) {
      for (const video of document.querySelectorAll("video")) {
        const value = videoScore(video);
        if (value > area) { best = video; area = value; }
      }
    }
    candidate = best;
    if (score !== area) {
      score = area;
      port.postMessage({score});
    }
    if (session && (!mode || session.video !== best || session.src !== best?.currentSrc ||
        session.stream !== best?.srcObject)) stop();
    if (mode && best && !session) start(best);
    else session?.overlay?.layout();
    if (timer && (document.hidden || !document.querySelector("video"))) {
      clearInterval(timer);
      timer = null;
    } else if (!timer && !document.hidden && document.querySelector("video")) {
      timer = setInterval(scan, 800);
    }
  }

  function connect() {
    if (port) return;
    port = browser.runtime.connect();
    port.onMessage.addListener(value => {
      stop();
      mode = value;
      scan();
    });
    scan();
  }
  for (const name of ["playing","pause","seeked","loadeddata","ended","emptied","visibilitychange","fullscreenchange","resize"]) {
    document.addEventListener(name, scan, true);
  }
  window.addEventListener("pagehide", () => {
    stop();
    clearInterval(timer);
    port?.disconnect();
    port = mode = score = timer = null;
  });
  window.addEventListener("pageshow", connect);
  connect();
})();
