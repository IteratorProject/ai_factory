"""Drives the real AI Factory window through WebKitWebDriver inside a private headless compositor (Linux).

Build first:  pnpm tauri build --debug --no-bundle
Use:          app = App(data='/some/scratch/folder'); app.click('Import a folder'); app.shot('home'); app.close()
Always pass a scratch data folder, and use a clone of a site to test publishing. Agents are real and use your quota.
"""
import base64, json, os, pathlib, signal, subprocess, tempfile, time, urllib.request
HERE = pathlib.Path(os.environ.get('E2E_DIR') or tempfile.mkdtemp(prefix='aif-e2e-'))  # logs and screenshots
APP = str(pathlib.Path(__file__).resolve().parent.parent / 'src-tauri/target/debug/app')
class App:
    def __init__(self, data, port=4477):
        self.port, self.sid, self.procs = port, None, []
        env = dict(os.environ)
        rt = HERE / f'rt{port}'; rt.mkdir(exist_ok=True); os.chmod(rt, 0o700)
        for k in ('DISPLAY', 'WAYLAND_DISPLAY', 'HYPRLAND_INSTANCE_SIGNATURE', 'AGENT_ROLE'): env.pop(k, None)
        env['XDG_RUNTIME_DIR'] = str(rt)
        log = open(HERE / f'driver{port}.log', 'w')
        self.procs.append(subprocess.Popen(['dbus-run-session', '--', 'mutter', '--headless', '--wayland', '--no-x11', '--wayland-display', f'aif{port}', '--virtual-monitor', '1440x920'], env=env, stdout=log, stderr=log, start_new_session=True))
        for _ in range(60):
            if (rt / f'aif{port}').exists(): break
            time.sleep(.25)
        env.update(WAYLAND_DISPLAY=f'aif{port}', GDK_BACKEND='wayland', TAURI_AUTOMATION='true', TAURI_WEBVIEW_AUTOMATION='true', WEBKIT_DISABLE_DMABUF_RENDERER='1')
        env['AIF_DATA_DIR'] = str(data)
        self.procs.append(subprocess.Popen(['WebKitWebDriver', f'--port={port}'], env=env, stdout=log, stderr=log, start_new_session=True))
        time.sleep(1)
        r = self.req('POST', '/session', {'capabilities': {'alwaysMatch': {'webkitgtk:browserOptions': {'binary': APP, 'args': []}}}}, raw=True)
        self.sid = r['sessionId']; self.req('POST', '/timeouts', {'script': 60000})
    def req(self, m, path, body=None, raw=False):
        url = f'http://127.0.0.1:{self.port}' + ('' if raw else f'/session/{self.sid}') + path
        q = urllib.request.Request(url, method=m, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
        try: return json.load(urllib.request.urlopen(q, timeout=90))['value']
        except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:600])
    def js(self, code, *a): return self.req('POST', '/execute/sync', {'script': code, 'args': list(a)})
    def text(self): return self.js('return document.body.innerText')
    def shot(self, name):
        p = HERE / f'{name}.png'; p.write_bytes(base64.b64decode(self.req('GET', '/screenshot'))); return str(p)
    def el(self, xp): return list(self.req('POST', '/element', {'using': 'xpath', 'value': xp}).values())[0]
    def click(self, label, nth=1):
        self.req('POST', f"/element/{self.el(f'(//button[contains(normalize-space(.), {json.dumps(label)}) or @aria-label={json.dumps(label)}])[{nth}]')}/click", {})
        time.sleep(.3)
    def type(self, xp, text): self.req('POST', f'/element/{self.el(xp)}/value', {'text': text})
    def wait(self, needle, sec=60, bad=()):
        t = time.time()
        while time.time() - t < sec:
            x = self.text()
            if needle.lower() in x.lower(): return round(time.time() - t)
            for b in bad:
                if b.lower() in x.lower(): raise SystemExit(f'saw {b!r} while waiting for {needle!r}:\n{x[:1500]}')
            time.sleep(1)
        raise SystemExit(f'timeout waiting for {needle!r}:\n{self.text()[:2500]}')
    def button(self, label, sec=60):
        t = time.time()
        while time.time() - t < sec:
            if self.js("return [...document.querySelectorAll('button')].some(b=>!b.disabled&&b.innerText.trim().toLowerCase().startsWith(arguments[0].toLowerCase()))", label): return round(time.time() - t)
            if self.js("return [...document.querySelectorAll('[role=alert]')].map(x=>x.innerText).join(' ')"): print('ALERT', self.js("return [...document.querySelectorAll('[role=alert]')].map(x=>x.innerText).join(' ')"))
            time.sleep(1)
        raise SystemExit(f'no button {label!r}:\n{self.text()[:2500]}')
    def close(self):
        try: self.req('DELETE', '/window'); time.sleep(1.5)
        except Exception as e: print('close:', e)
        try: self.req('DELETE', '')
        except Exception: pass
        for p in reversed(self.procs):
            try: os.killpg(p.pid, signal.SIGTERM)
            except ProcessLookupError: pass
