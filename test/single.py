# Packs the game into one offline HTML file: python3 test/single.py
import base64, json, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
b64 = lambda p: base64.b64encode((root / p).read_bytes()).decode()

html = (root / 'index.html').read_text()
MIME = {'.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png'}
css = re.sub(r'url\(\.\./((?:fonts|img)/[^)]+)\)', lambda m: f'url(data:{MIME[pathlib.Path(m[1]).suffix]};base64,{b64(m[1])})', (root / 'css/style.css').read_text())
sounds = {f'sounds/{p.name}': b64(p) for p in sorted((root / 'sounds').glob('*.mp3'))}
pictures = {f'img/{p.name}': b64(p) for p in sorted((root / 'img').iterdir()) if p.suffix in ('.png', '.webp')}
shim = '''(() => {
const S = %s, real = window.fetch;
window.fetch = (u, o) => S[u] ? Promise.resolve(new Response(Uint8Array.from(atob(S[u]), (c) => c.charCodeAt(0)))) : real(u, o);
})();''' % json.dumps({**sounds, **pictures})

def inline(m):
    js = (root / m[1]).read_text()
    return '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>'

html = html.replace('<link rel="stylesheet" href="css/style.css">', f'<style>\n{css}\n</style>')
html = re.sub(r'href="(icon/[^"]+)"', lambda m: f'href="data:image/png;base64,{b64(m[1])}"', html)
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
html = html.replace('<script>', f'<script>{shim}</script>\n<script>', 1)
out = root / 'dist/RedlineDragrace.html'
out.write_text(html)
print(out, round(out.stat().st_size / 1e6, 2), 'MB', len(sounds), 'sounds', len(pictures), 'pictures')
