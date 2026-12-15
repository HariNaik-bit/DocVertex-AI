from gzip import GzipFile
from hashlib import file_digest
from pathlib import Path
from shutil import copyfile, copyfileobj
import sys

assets = Path(__file__).resolve().parents[1] / "runtime_assets"
assets.mkdir(exist_ok=True)
source = Path(sys.argv[1])
files = {
    "model.onnx": ("windows-onnx-preflight/model.onnx", "6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452"),
    "tokenizer.json": ("windows-onnx-preflight/tokenizer.json", "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037"),
    "eng.traineddata": ("tessdata/eng.traineddata", "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2"),
}
for name, (relative, expected) in files.items():
    path = source / relative
    with path.open("rb") as data:
        if file_digest(data, "sha256").hexdigest() != expected:
            raise SystemExit(f"Asset checksum mismatch: {name}")
    if name == "model.onnx":
        with path.open("rb") as source_file, (assets / "model.onnx.gz").open("wb") as output:
            with GzipFile(filename="", fileobj=output, mode="wb", compresslevel=6, mtime=0) as compressed:
                copyfileobj(source_file, compressed)
        (assets / name).unlink(missing_ok=True)  # Remove the prior raw copy from this POC.
    else:
        copyfile(path, assets / name)
print("PASS pinned FP32 graph, tokenizer and English OCR data")
