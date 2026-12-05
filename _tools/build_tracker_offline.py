#!/usr/bin/env python3
"""Build tracker/Tracker-offline.html, the single-file "Download for Mac/PC" copy.

Run from the repo root after any change to tracker/index.html:
    python3 _tools/build_tracker_offline.py

It removes everything marked <!-- online-only --> ... <!-- /online-only -->
(analytics, visit counter, offline-app setup, download link), inlines the
icons, and points relative links back to albertvela.com, so the file works
on its own with no internet. (Folders starting with _ are not published.)
"""
import base64, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'tracker' / 'index.html'
out = root / 'tracker' / 'Tracker-offline.html'

s = src.read_text(encoding='utf-8')
s = re.sub(r'\A---\n.*?\n---\n', '', s, count=1, flags=re.S)              # Jekyll front matter
s, n = re.subn(r'[ \t]*<!-- online-only -->.*?<!-- /online-only -->\n?', '', s, flags=re.S)
if n == 0:
    sys.exit('No online-only blocks found; check the markers in tracker/index.html')
if '{{' in s or '{%' in s:
    sys.exit('Template tags left in the offline copy; wrap them in online-only markers')

def data_uri(name, mime):
    return f'data:{mime};base64,' + base64.b64encode((root / 'tracker' / name).read_bytes()).decode()

icon_svg = data_uri('icon.svg', 'image/svg+xml')
reps = [
    ('<link rel="icon" type="image/svg+xml" href="icon.svg">', f'<link rel="icon" type="image/svg+xml" href="{icon_svg}">'),
    ('<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">',
     f'<link rel="icon" type="image/png" sizes="32x32" href="{data_uri("favicon-32.png", "image/png")}">'),
    ('<link rel="apple-touch-icon" href="apple-touch-icon.png">', ''),
    ('<img src="icon.svg"', f'<img src="{icon_svg}"'),
    ('href="Tracker-How-To.pdf"', 'href="https://albertvela.com/tracker/Tracker-How-To.pdf"'),
    ('<a href="/" ', '<a href="https://albertvela.com/" '),
    ('<p class="tagline">Score sound live.</p>',
     '<p class="tagline">Score sound live.</p>\n        <p class="creation-date">Offline copy &middot; newest version at '
     '<a href="https://albertvela.com/tracker/">albertvela.com/tracker</a></p>'),
]
for old, new in reps:
    count = s.count(old)
    if count == 0:
        sys.exit(f'Expected text not found: {old[:60]}')
    s = s.replace(old, new)

for rel in re.findall(r'(?:src|href)="(?!https?:|data:|#|mailto:)([^"]+)"', s):
    sys.exit(f'Relative link left in the offline copy: {rel}')

out.write_text(s, encoding='utf-8')
print(f'Wrote {out.relative_to(root)} ({out.stat().st_size // 1024} KB)')
