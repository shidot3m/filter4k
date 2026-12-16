"""Run against an isolated Zen profile. Requires ffmpeg on PATH."""
import base64
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def receive():
    size = b""
    while (c := stream.read(1)) != b":":
        if not c:
            raise ConnectionError
        size += c
    return json.loads(stream.read(int(size)))


def call(method, **params):
    data = json.dumps([0, 1, method, params]).encode()
    client.sendall(str(len(data)).encode() + b":" + data)
    _, _, error, result = receive()
    if error:
        raise RuntimeError(error["message"])
    return result


def js(script):
    return call("WebDriver:ExecuteScript", script=script, args=[])["value"]


def check():
    call("WebDriver:NewSession", capabilities={})
    call("WebDriver:SetWindowRect", width=1200, height=800, x=20, y=20)
    call("Addon:Install", path=str(Path("extension").resolve()), temporary=True)
    window = call("WebDriver:NewWindow", type="tab")
    call("WebDriver:SwitchToWindow", handle=window["handle"])
    call("WebDriver:Navigate", url=f"http://127.0.0.1:{server.server_port}/")
    def frame():
        wait("document.querySelector('canvas')?.getBoundingClientRect().width === 640")
        time.sleep(.3)
        return screenshot()

    first = frame()
    frames = {first}
    js("document.querySelector('video').className='video-preview'")
    wait("!document.querySelector('canvas')")
    js("""const v=document.querySelector('video');
        const next=v.cloneNode(); next.className=''; next.muted=true;
        v.replaceWith(next); next.play()""")
    assert frame() == first
    popup = call("WebDriver:NewWindow", type="tab")["handle"]
    call("WebDriver:SwitchToWindow", handle=popup)
    call("Marionette:SetContext", value="chrome")
    js("""gBrowser.selectedBrowser.loadURI(
        Services.io.newURI("moz-extension://11111111-2222-4333-8444-555555555555/popup.html"),
        {triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()})""")
    call("Marionette:SetContext", value="content")
    time.sleep(.5)
    wait("document.querySelector('input[value=\"A+A\"]').checked")
    for mode in ["A", "B", "B+B"]:
        js(f"""document.querySelector('input[value="{mode}"]').click()""")
        time.sleep(.3)
        call("WebDriver:SwitchToWindow", handle=window["handle"])
        frames.add(frame())
        call("WebDriver:SwitchToWindow", handle=popup)
    js("document.querySelector('#enabled').click()")
    time.sleep(.3)
    call("WebDriver:SwitchToWindow", handle=window["handle"])
    wait("!document.querySelector('canvas') && !document.querySelector('video').paused")
    original = screenshot()
    assert len(frames) == 4 and original not in frames, len(frames)
    print("Zen: preview, replacement, four distinct outputs and global switch")


def wait(expression):
    for _ in range(60):
        if js("return " + expression):
            return
        time.sleep(.2)
    raise AssertionError(expression)


def screenshot():
    data = call("WebDriver:TakeScreenshot", full=False)["value"]
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "-", "-vf",
                           "crop=600:320:20:20", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                          input=base64.b64decode(data), capture_output=True, check=True).stdout


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    site = root / "site"
    site.mkdir()
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
                    "testsrc2=size=320x180:rate=1,loop=loop=-1:size=1:start=0,fps=12", "-t", "4", "-g", "1", str(site / "clip.webm")], check=True)
    (site / "index.html").write_text('<video width="640" autoplay muted loop src="clip.webm"></video>')
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=site))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    (root / "user.js").write_text(f'user_pref("marionette.port", {port});\n'
                                  'user_pref("browser.shell.checkDefaultBrowser", false);user_pref("zen.welcome-screen.seen", true);')
    ids = json.dumps({"filter4k@local.invalid": "11111111-2222-4333-8444-555555555555"})
    with (root / "user.js").open("a") as prefs:
        prefs.write(f'user_pref("extensions.webextensions.uuids", {json.dumps(ids)});')
    zen = subprocess.Popen([os.getenv("ZEN", r"F:\Zen Browser\zen.exe"), "-no-remote",
                            "-profile", tmp, "-marionette"],
                           env={**os.environ, "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS":"1"})
    try:
        for _ in range(40):
            try:
                client = socket.create_connection(("127.0.0.1", port), timeout=30)
                break
            except ConnectionRefusedError:
                time.sleep(.2)
        else:
            raise TimeoutError("Zen")
        stream = client.makefile("rb")
        receive()
        try:
            check()
        finally:
            call("Marionette:Quit", flags=["eForceQuit"])
            zen.wait(timeout=15)
    finally:
        if zen.poll() is None:
            zen.terminate()
            zen.wait()
        server.shutdown()
