from pathlib import Path
from datetime import datetime
import shutil
import sys

root = Path(".")
css_path = root / "styles/style.css"
css = css_path.read_text()

sections = [
    (
        "/* Image metadata cleaner */",
        "/* XML formatter */",
        "styles/tools/image-metadata-cleaner.css",
        ["tools/image-metadata-cleaner.html"],
    ),
    (
        "/* XML formatter */",
        "/* Meme generator */",
        "styles/tools/xml-formatter.css",
        ["tools/xml-formatter.html"],
    ),
    (
        "/* Meme generator */",
        "/* Image converter and compressor */",
        "styles/tools/meme-generator.css",
        ["tools/meme-generator.html"],
    ),
    (
        "/* Image converter and compressor */",
        "/* Preserve component-specific spacing */",
        "styles/tools/media-tools.css",
        ["tools/image-converter.html", "tools/image-compressor.html"],
    ),
    (
        "/* Document Compressor */",
        "/* HTML and Markdown Converter */",
        "styles/tools/document-compressor.css",
        ["tools/document-compressor.html"],
    ),
    (
        "/* HTML and Markdown Converter */",
        "/* Dictionary update notice */",
        "styles/tools/html-to-markdown.css",
        ["tools/html-to-markdown.html"],
    ),
    (
        "/* Dictionary update notice */",
        "/* Responsive layout */",
        "styles/tools/spellchecker.css",
        ["tools/spellchecker.html"],
    ),
]

# Validate all section boundaries before changing anything.
extractions = []
for start_marker, end_marker, destination, pages in sections:
    start = css.find(start_marker)
    if start < 0:
        sys.exit(f"Missing section marker: {start_marker}")

    end = css.find(end_marker, start + len(start_marker))
    if end < 0:
        sys.exit(f"Missing end marker after: {start_marker}")

    if (root / destination).exists():
        sys.exit(f"Destination already exists: {destination}")

    for page in pages:
        path = root / page
        if not path.exists():
            sys.exit(f"Missing tool page: {page}")
        if "</head>" not in path.read_text().lower():
            sys.exit(f"No closing head tag found in: {page}")

    extractions.append((start, end, destination, pages))

# Ensure sections do not overlap.
ordered = sorted(extractions)
for previous, current in zip(ordered, ordered[1:]):
    if previous[1] > current[0]:
        sys.exit("CSS sections overlap. No files have been changed.")

# Back up every file that will be modified.
timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backup_dir = root / f"backups/css-split-{timestamp}"
backup_dir.mkdir(parents=True)

files_to_backup = {css_path}
for _, _, _, pages in extractions:
    files_to_backup.update(root / page for page in pages)

for path in files_to_backup:
    backup_path = backup_dir / path
    backup_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, backup_path)

# Extract CSS and prepare the updated main stylesheet.
updated_css = css
for start, end, destination, pages in sorted(extractions, reverse=True):
    extracted = css[start:end].strip() + "\n"
    target = root / destination
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(extracted)
    updated_css = updated_css[:start] + updated_css[end:]

# Update the main stylesheet and tool-page links.
css_path.write_text(updated_css)

for _, _, destination, pages in extractions:
    href = "/" + destination
    link = f'  <link rel="stylesheet" href="{href}">\n'

    for page in pages:
        path = root / page
        html = path.read_text()
        if href not in html:
            index = html.lower().rfind("</head>")
            html = html[:index] + link + html[index:]
            path.write_text(html)

print("CSS extraction completed.")
print(f"Backup: {backup_dir}")
print("\nCreated stylesheets:")
for _, _, destination, _ in sections:
    print(f"  {destination}")
print("\nUpdated tool pages:")
for _, _, _, pages in sections:
    for page in pages:
        print(f"  {page}")
