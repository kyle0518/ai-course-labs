"""Assemble a GitHub Pages artifact from explicit static file lists only."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from shutil import copyfile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"
HOME = ("index.html", "style.css", "icon.svg", "legacy.js")
GAME = ("index.html", "style.css", "app.js", "engine.js")
LABS = {
    "mlp-regression": ("index.html", "style.css", "icon.svg", "app.js", "engine.js", "worker.js"),
    "search": GAME,
    "row-column-game-ai": GAME,
}


def source_file(path):
    if path.resolve() != path or not path.is_file() or path.stat().st_size == 0:
        raise ValueError(f"Missing, empty or non-regular site file: {path.relative_to(ROOT)}")
    return path


class RelativeLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.deps = []

    def handle_starttag(self, tag, attrs):
        self.deps.extend(value for key, value in attrs if key in ("src", "href") and value)


def build():
    files = {Path(name): source_file(ROOT / "web" / name) for name in HOME}
    for lab, paths in LABS.items():
        source = "spreading-cells-search" if lab == "search" else lab
        for name in paths:
            files[Path(lab, name)] = source_file(ROOT / "labs" / source / "site" / name)

    # Refuse to upload stale, unexpected or symlinked output from an earlier build.
    allowed = set(files) | {Path(".nojekyll"), *(Path(lab) for lab in LABS)}
    if OUT.resolve() != OUT:
        raise ValueError("Output directory cannot be a symlink")
    if OUT.exists():
        if not OUT.is_dir():
            raise ValueError("Output path is not a directory")
        for path in OUT.rglob("*"):
            if path.is_symlink() or path.relative_to(OUT) not in allowed:
                raise ValueError(f"Unexpected output: {path.relative_to(OUT)}")
    for path, source in files.items():
        target = OUT / path
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source, target)
    (OUT / ".nojekyll").touch()

    # Catch broken relative HTML paths across /repository-name/ and each lab route.
    for page in sorted(OUT.rglob("*.html")):
        parser = RelativeLinks()
        parser.feed(page.read_text(encoding="utf-8"))
        for link in parser.deps:
            url = urlsplit(link)
            if url.scheme or url.netloc or not url.path:
                continue
            if url.path.startswith("/"):
                raise ValueError(f"Root-absolute link in {page.relative_to(OUT)}: {link}")
            target = (page.parent / unquote(url.path)).resolve()
            if target.is_dir():
                target = target / "index.html"
            if not target.is_relative_to(OUT) or not target.is_file():
                raise ValueError(f"Broken path in {page.relative_to(OUT)}: {link}")
    print(f"Verified {len(files)} static files and 4 index pages in _site/.")


if __name__ == "__main__":
    build()
