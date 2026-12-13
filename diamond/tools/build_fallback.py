"""Write the no-JavaScript copy of each active layer's node stories into index.html.

content.js is the single source. Run after editing it:

    uv run --no-project --with quickjs python diamond/tools/build_fallback.py

`--check` exits non-zero if index.html is out of date (used by the tests).
"""
from html import escape
import json
from pathlib import Path
import re
import sys

import quickjs

DIAMOND = Path(__file__).resolve().parents[1]
INDEX = DIAMOND.parent / "index.html"
BOX = re.compile(r'(<div class="nodes" data-layer="(\d)">)(.*?)(</div><!-- /nodes -->|</div>)', re.S)


def load_content():
    js = quickjs.Context()
    js.eval((DIAMOND / "content.js").read_text().replace("export ", ""))
    return json.loads(js.eval("JSON.stringify({ active: ACTIVE_LAYERS, nodes: NODES })"))


def fallback(nodes, indent):
    pad = " " * indent
    out = [f'\n{pad}  <p class="nodes-title">Explore this layer</p>', f'{pad}  <ul class="node-fallback">']
    for node in nodes:
        out.append(f'{pad}    <li id="node-{escape(node["id"])}">')
        out.append(f'{pad}      <h3>{escape(node["name"], quote=False)}</h3>')
        out.append(f'{pad}      <p>{escape(node["text"], quote=False)}</p>')
        if node["skills"]:
            line = "Skills demonstrated: " + " · ".join(node["skills"])
            out.append(f'{pad}      <ul class="node-skills"><li>{escape(line, quote=False)}</li></ul>')
        if node["link"]:
            out.append(f'{pad}      <p><a href="{escape(node["link"])}" rel="noopener noreferrer">Learn more</a></p>')
        out.append(f'{pad}    </li>')
    out.append(f'{pad}  </ul>\n{pad}')
    return "\n".join(out)


def render(html, content):
    def replace(m):
        layer = int(m.group(2))
        nodes = [n for n in content["nodes"] if n["layer"] == layer]
        if layer not in content["active"] or not nodes:
            return f'{m.group(1)}</div>'
        indent = len(html[:m.start()].rsplit("\n", 1)[-1])
        return f'{m.group(1)}{fallback(nodes, indent)}</div><!-- /nodes -->'
    return BOX.sub(replace, html)


def main():
    html = INDEX.read_text()
    new = render(html, load_content())
    if "--check" in sys.argv:
        sys.exit(0 if new == html else "index.html is out of date; run diamond/tools/build_fallback.py")
    INDEX.write_text(new)
    print("index.html updated")


if __name__ == "__main__":
    main()
