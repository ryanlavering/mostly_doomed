#!/usr/bin/env python3
"""Build dist/pretty-dice-offline.html: index.html with three.js, cannon-es, the addons and the fonts
embedded as data: URLs, so it runs from a double-click (file://) with no network and no vendor/ folder.
Usage: python3 scripts/build-static.py            -> dist/pretty-dice-offline.html
       python3 scripts/build-static.py --artifact -> dist/pretty-dice-artifact.html (libraries from the jsDelivr/Google Fonts CDNs,
       static import map and no fetch probe, for hosts whose CSP only allows those CDNs, e.g. a claude.ai artifact)
       python3 scripts/build-static.py --artifact --release-tour -> dist/pretty-dice-release.html (release build: no review callouts, plus the one-time 'What's new' tour)"""
import base64, json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
v = root / 'vendor'
b64 = lambda data, mime: f"data:{mime};base64," + base64.b64encode(data).decode()
js = lambda p: b64(p.read_bytes(), 'text/javascript')

ARTIFACT = '--artifact' in sys.argv
RELEASE_TOUR = '--release-tour' in sys.argv   # PD-164: with --artifact: the release build (no review flag, no retired list) plus the 'What's new in 4.2' tour
TOUR_VERSION = '4.3'
if '--tour-version' in sys.argv: TOUR_VERSION = sys.argv[sys.argv.index('--tour-version') + 1]   # override, e.g. --tour-version 4.1 (the NF_RELEASE entries in src/main.js are for the current version only)
def put(p, text):
    """Write whole or not at all: test workers build the same file at the same time, and one read it empty while another was writing."""
    import os
    t = p.with_name(f'{p.name}.{os.getpid()}.tmp'); t.write_text(text); os.replace(t, p)

def retired_cards(tasks=None):   # PD-163: card ids whose board card is Review Complete or Done; the 'New' callouts for them are dropped from the artifact.
    # The page cannot read live comment state, so retirement happens at each republish. Fails soft (empty list) when the board is missing.
    import pathlib
    ids = []
    try:
        d = pathlib.Path(tasks) if tasks else pathlib.Path(__file__).resolve().parent.parent.parent / 'pretty_dice-v4' / 'backlog' / 'tasks'
        for f in d.glob('*.md'):
            m = re.match(r'(pd-[\w.]+)\s', f.name, re.I)
            st = re.search(r'^status:\s*(.+?)\s*$', f.read_text(errors='replace')[:2000], re.M)
            if m and st and st.group(1).strip('\'"') in ('Review Complete', 'Done'): ids.append(m.group(1).upper())
    except Exception as e: print('retired_cards: skipped (' + str(e) + ')')
    return sorted(ids)
def multi_decl_exports(src):
    """Line numbers of top-level `export const/let/var A=.., B=..` statements. The bundlers export only the first name of such a line (the rest would be undefined
    at run time, with no error until a number turns NaN), so the build refuses them (PD-222): write one `export const` per name."""
    bad = []
    for m in re.finditer(r"^export (?:const|let|var) [\w$]+\s*=", src, re.M):
        i, depth, n = m.end(), 0, len(src)
        while i < n:
            c = src[i]
            if c in '\'"`':
                q = c; i += 1
                while i < n and src[i] != q:
                    if src[i] == '\\': i += 1
                    if q == '`' and src[i:i+2] == '${':   # template expression: skip to its closing brace
                        d = 0
                        while i < n:
                            if src[i] == '{': d += 1
                            elif src[i] == '}':
                                d -= 1
                                if d == 0: break
                            i += 1
                    i += 1
            elif src.startswith('//', i): i = src.find('\n', i); i = n if i < 0 else i
            elif src.startswith('/*', i): i = src.find('*/', i); i = n if i < 0 else i + 1
            elif c in '([{': depth += 1
            elif c in ')]}': depth -= 1
            elif depth == 0 and c == ';': break
            elif depth == 0 and c == ',' and re.match(r",\s*[\w$]+\s*=(?![=>])", src[i:i+80]):
                bad.append(src.count('\n', 0, m.start()) + 1); break
            i += 1
    return bad
def check_single_decl_exports(path, src):
    bad = multi_decl_exports(src)
    assert not bad, f"{path}:{bad[0]}: a multi-declarator export (export const A=.., B=..) exports only its first name in the bundle; write one `export const` per name (PD-222)"
def check_exports_cli():   # python3 scripts/build-static.py --check-exports: the multi-declarator guard alone (tests/build-guard.spec.mjs)
    bad = []
    for d in ('src', 'games'):
        for f in sorted((root / d).glob('*.js')):
            for ln in multi_decl_exports(f.read_text()): bad.append(f'{d}/{f.name}:{ln}')
    if bad: print('multi-declarator exports (one `export const` per name): ' + ', '.join(bad)); sys.exit(1)
    print('no multi-declarator exports'); sys.exit(0)
if '--check-exports' in sys.argv: check_exports_cli()
def games_imports():   # games/*.js as data: URLs: index.js is 'pd-games', the rest 'pd-games/<file>'; relative imports become those bare names (offline build only: data: scripts are blocked by the artifact CSP)
    out = {}
    for f in sorted((root / 'games').glob('*.js')):
        src = re.sub(r"(from\s+)'\./([\w-]+\.js)'", r"\1'pd-games/\2'", f.read_text())
        out['pd-games' if f.name == 'index.js' else 'pd-games/' + f.name] = b64(src.encode(), 'text/javascript')
    return out
def games_bundle():   # the engine as plain inline JS: `const GAMES = (() => { ... })();` replaces the main module's `import * as GAMES from 'pd-games'`, so no data: script is needed
    mods = {f.stem: f.read_text() for f in (root / 'games').glob('*.js')}
    imp_star = re.compile(r"^import \* as (\w+) from '\./([\w-]+)\.js';[ \t]*$", re.M)
    imp_named = re.compile(r"^import \{([^}]*)\} from '\./([\w-]+)\.js';[ \t]*$", re.M)
    exp_from = re.compile(r"^export \{([^}]*)\} from '\./([\w-]+)\.js';[ \t]*$", re.M)
    exp_decl = re.compile(r"^export (const|let|var|function|class) (\w+)", re.M)
    order, seen = [], set()
    def visit(name):
        if name in seen: return
        seen.add(name)
        for m in re.finditer(r"from '\./([\w-]+)\.js'", mods[name]): visit(m.group(1))
        order.append(name)
    visit('index')
    parts = []
    for name in order:
        src = mods[name]
        assert '</script' not in src and '<!--' not in src, f'games/{name}.js cannot be inlined in a script tag'
        check_single_decl_exports(f'games/{name}.js', src)
        assert not re.search(r"^export (default|\*)", src, re.M), f'games/{name}.js: unsupported export form'
        exports = []
        src = imp_star.sub(lambda m: f"const {m.group(1)} = __pdm['{m.group(2)}'];", src)
        src = imp_named.sub(lambda m: f"const {{{m.group(1)}}} = __pdm['{m.group(2)}'];", src)
        def reexport(m):
            exports.extend(n.strip() for n in m.group(1).split(',') if n.strip())
            return f"const {{{m.group(1)}}} = __pdm['{m.group(2)}'];"
        src = exp_from.sub(reexport, src)
        exports.extend(m.group(2) for m in exp_decl.finditer(src))
        src = exp_decl.sub(lambda m: f"{m.group(1)} {m.group(2)}", src)
        assert not re.search(r"^(import|export) ", src, re.M), f'games/{name}.js: an import/export was not rewritten'
        parts.append(f"__pdm['{name}'] = (() => {{\n{src}\nreturn {{ {', '.join(exports)} }};\n}})();")
    return "const GAMES = (() => {\nconst __pdm = {};\n" + "\n".join(parts) + "\nreturn __pdm['index'];\n})();"
SRC_RULES = """src/ module rules (docs/design/v41-factoring-plan.md): export only const/function/class declarations (no let/var: a live
binding would not survive bundling), no default export or export *, no top-level await, no import cycles; external imports
only as lines the main module already has (they are dropped and the closure sees main's binding)."""
def src_bundle(main):   # inline the ./src/*.js modules the main module imports, in native evaluation order (depth-first), as closures
    imp_main = re.compile(r"^import \{([^}]*)\} from '\./src/([\w-]+)\.js';[ \t]*\n", re.M)
    if not imp_main.search(main): return main
    imp_rel = re.compile(r"^import \{([^}]*)\} from '\./([\w-]+)\.js';[ \t]*$", re.M)
    imp_ext = re.compile(r"^import [^'\n]* from '[^.][^']*';[ \t]*$", re.M)
    exp_decl = re.compile(r"^export (const|function|class|async function) (\w+)", re.M)
    destructure = lambda names: '{ ' + ', '.join(n.strip().replace(' as ', ': ') for n in names.split(',') if n.strip()) + ' }'
    main_ext = set(l.strip() for l in imp_ext.findall(main))
    mods, order, state = {}, [], {}
    def visit(name, path):
        if state.get(name) == 'done': return
        assert state.get(name) != 'visiting', f'src/{name}.js: import cycle {" -> ".join(path + [name])}\n{SRC_RULES}'
        state[name] = 'visiting'
        src = (root / 'src' / f'{name}.js').read_text()
        assert '</script' not in src and '<!--' not in src, f'src/{name}.js cannot be inlined in a script tag'
        check_single_decl_exports(f'src/{name}.js', src)
        assert not re.search(r"^export (default|\*|let|var|\{)", src, re.M), f'src/{name}.js: unsupported export form\n{SRC_RULES}'
        assert not re.search(r"^await |^const \w+\s*=\s*await ", src, re.M), f'src/{name}.js: top-level await\n{SRC_RULES}'
        for m in imp_rel.finditer(src): visit(m.group(2), path + [name])
        mods[name] = src; order.append(name); state[name] = 'done'
    for m in imp_main.finditer(main): visit(m.group(2), [])
    parts = []
    for name in order:
        src = mods[name]
        for line in imp_ext.findall(src): assert line.strip() in main_ext, f'src/{name}.js: external import not in the main module: {line}\n{SRC_RULES}'
        src = imp_ext.sub('', src)
        src = imp_rel.sub(lambda m: f"const {destructure(m.group(1))} = __pdm['{m.group(2)}'];", src)
        exports = [m.group(2) for m in exp_decl.finditer(src)]
        src = exp_decl.sub(lambda m: f"{m.group(1)} {m.group(2)}", src)
        assert not re.search(r"^(import|export) ", src, re.M), f'src/{name}.js: an import/export was not rewritten\n{SRC_RULES}'
        parts.append(f"__pdm['{name}'] = (() => {{\n{src}\nreturn {{ {', '.join(exports)} }};\n}})();\n")
    first = True
    def repl(m):
        nonlocal first
        head = ('const __pdm = {};\n' + ''.join(parts)) if first else ''
        first = False
        return head + f"const {destructure(m.group(1))} = __pdm['{m.group(2)}'];\n"
    return imp_main.sub(repl, main)
def manifold_tag():   # the 3D export engine's wasm (about 0.7 MB as base64), read and instantiated by src/export-solid.js on the first export only (file:// cannot fetch a sibling .wasm)
    return '<script type="application/octet-stream" id="manifold-wasm">' + base64.b64encode((v / 'manifold-3d/manifold.wasm').read_bytes()).decode() + '</script>\n'
def sounds_tag():   # every sample file as base64, keyed like sounds/ ("best/x.wav", "best/manifest.json"); index.html reads window.__SOUNDS before fetching
    d = root / 'sounds'; files = {}
    for sub in ('best', 'kenney'):
        for f in sorted((d / sub).glob('*')):
            if f.suffix in ('.wav', '.json'): files[f'{sub}/{f.name}'] = base64.b64encode(f.read_bytes()).decode()
    return '<script>window.__SOUNDS=' + json.dumps(files) + ';</script>\n'
html = (root / 'index.html').read_text()
main_js = (root / 'src/main.js').read_text()   # the main module: its ./x.js imports are the src/ modules (inlined below, both builds)
main_js = re.sub(r"(from ')\./([\w-]+\.js';)", r"\1./src/\2", main_js)
MAIN_TAG = re.compile(r'<script type="text/plain" id="main-src">[^<]*</script>')
assert len(MAIN_TAG.findall(html)) == 1, 'index.html must hold one placeholder <script type="text/plain" id="main-src">'
html = MAIN_TAG.sub(lambda m: '<script type="module">\n' + src_bundle(main_js) + '</script>', html)   # ./src/*.js modules inlined into the main module (both builds)
def inline_css(html):   # <link rel="stylesheet" href="src/x.css"> -> the same CSS in a <style> element (both builds)
    return re.sub(r'<link rel="stylesheet" href="(src/[\w-]+\.css)">', lambda m: '<style>\n' + (root / m.group(1)).read_text() + '</style>', html)
html = inline_css(html)
import subprocess
try: _sha = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=root, capture_output=True, text=True).stdout.strip() or 'dev'
except Exception: _sha = 'dev'
html = html.replace('<!--BOOTSTRAP-->', f"<script>window.__PD_SHA='{_sha}';</script>\n<!--BOOTSTRAP-->", 1)   # the debug-info blob names the build
m = re.search(r'<!--BOOTSTRAP-->.*?<!--/BOOTSTRAP-->', html, re.S)
if not m: sys.exit('bootstrap markers not found in index.html')

if ARTIFACT:
    V = 'https://cdn.jsdelivr.net/npm/three@0.160.0/'
    cdn = {'three': V + 'build/three.module.js', 'cannon-es': 'https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js', 'three/addons/': V + 'examples/jsm/', 'manifold-3d': 'https://cdn.jsdelivr.net/npm/manifold-3d@3.5.5/manifold.js'}
    fl = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;800&family=Inter:wght@400;500;600;800&family=Uncial+Antiqua&family=Metamorphous&display=swap'
    marker = "import * as GAMES from 'pd-games';"
    assert html.count(marker) == 1, 'index.html must import the engine with exactly: ' + marker
    html = html.replace(marker, games_bundle())
    flags = f"<script>window.__PD_RELEASE_TOUR='{TOUR_VERSION}';</script>" if RELEASE_TOUR else '<script>window.__PD_REVIEW=1;window.__PD_RETIRED=' + json.dumps(retired_cards()) + ';</script>'
    out = html.replace(m.group(0), flags + '\n<script type="importmap">' + json.dumps({'imports': cdn}) + '</script>\n<link rel="stylesheet" href="' + fl + '">\n' + manifold_tag() + sounds_tag())
    (root / 'dist').mkdir(exist_ok=True)
    p = root / ('dist/pretty-dice-release.html' if RELEASE_TOUR else 'dist/pretty-dice-artifact.html'); put(p, out); print(f'wrote {p} ({p.stat().st_size/1e6:.2f} MB)'); sys.exit(0)

imports = {
    **games_imports(),
    'three': js(v / 'three/build/three.module.js'),
    'cannon-es': js(v / 'cannon-es/dist/cannon-es.js'),
    'manifold-3d': js(v / 'manifold-3d/manifold.js'),
}
addons = v / 'three/examples/jsm'
for rel in ['environments/RoomEnvironment.js', 'loaders/OBJLoader.js', 'loaders/STLLoader.js', 'utils/BufferGeometryUtils.js']:
    imports['three/addons/' + rel] = js(addons / rel)
# GLTFLoader imports BufferGeometryUtils relatively, which cannot resolve from a data: URL; point it at the import map instead
gltf = (addons / 'loaders/GLTFLoader.js').read_text()
assert "'../utils/BufferGeometryUtils.js'" in gltf
imports['three/addons/loaders/GLTFLoader.js'] = b64(gltf.replace("'../utils/BufferGeometryUtils.js'", "'three/addons/utils/BufferGeometryUtils.js'").encode(), 'text/javascript')

fonts = (v / 'fonts/fonts.css').read_text()
fonts = re.sub(r'url\(([^)]+\.woff2)\)', lambda f: 'url(' + b64((v / 'fonts' / f.group(1)).read_bytes(), 'font/woff2') + ')', fonts)

static = ('<script type="importmap">' + json.dumps({'imports': imports}) + '</script>\n<style>' + fonts + '</style>\n' + manifold_tag() + sounds_tag())
out = html.replace(m.group(0), static)
(root / 'dist').mkdir(exist_ok=True)
p = root / 'dist/pretty-dice-offline.html'
put(p, out)
print(f'wrote {p} ({p.stat().st_size/1e6:.1f} MB)')
