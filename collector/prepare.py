"""Download the public o200k_base vocabulary once. No Codex data is read."""
import hashlib
import sys
from pathlib import Path
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
from context_meter import LIB, VOCAB, DIGEST, encoder

URL = 'https://openaipublic.blob.core.windows.net/encodings/o200k_base.tiktoken'


def prepare():
    target = LIB / 'data' / VOCAB
    if not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest() != DIGEST:
        print('Downloading the o200k_base vocabulary...')
        with urlopen(URL, timeout=60) as response:
            data = response.read(8 * 1024 * 1024)
        if hashlib.sha256(data).hexdigest() != DIGEST:
            raise ValueError('Vocabulary checksum mismatch. The file was not installed.')
        target.parent.mkdir(parents=True, exist_ok=True)
        temp = target.with_suffix('.part')
        temp.write_bytes(data)
        temp.replace(target)
    if not encoder().encode_ordinary('HaloFluxCodex'):
        raise RuntimeError('Could not initialize tokenizer')
    print('Local vocabulary verified. Ready for context estimates.')


if __name__ == '__main__':
    prepare()
