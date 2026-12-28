#!/bin/bash
set -e

# Define the target folder, build output, and public output
FOLDER="src"
BUILD_DIR="build"
PUBLIC_DIR="public"
ZIP_NAME="patient-cards.zip"
OUTPUT="$BUILD_DIR/$ZIP_NAME"

# Check if the folder exists
if [ -d "$FOLDER" ]; then
    mkdir -p "$BUILD_DIR" "$PUBLIC_DIR"
    rm -f "$OUTPUT"

    echo "Zipping contents of $FOLDER..."
    if command -v zip >/dev/null 2>&1; then
        (cd "$FOLDER" && zip -r "../$OUTPUT" .)
    else
        python3 - "$FOLDER" "$OUTPUT" <<'EOF'
import os, sys, zipfile

src_dir, out_path = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src_dir):
        for fname in sorted(files):
            full_path = os.path.join(root, fname)
            rel_path = os.path.relpath(full_path, src_dir)
            zf.write(full_path, rel_path)
EOF
    fi

    cp "$OUTPUT" "$PUBLIC_DIR/$ZIP_NAME"
    echo "Done! Zip file created: $OUTPUT and copied to $PUBLIC_DIR/$ZIP_NAME."
else
    echo "Error: Folder $FOLDER does not exist."
    exit 1
fi