"""Чтение и запись omni.ja: архив Mozilla с оглавлением в начале файла."""
import struct
import zipfile
import zlib

def read(path):
    d = open(path, "rb").read()
    e = d.rindex(b"PK\5\6")
    count, size, off = struct.unpack("<HII", d[e + 10:e + 20])
    out = {}
    p = off
    for _ in range(count):
        assert d[p:p + 4] == b"PK\1\2"
        method, = struct.unpack("<H", d[p + 10:p + 12])
        csize, usize, nl, xl, cl = struct.unpack("<IIHHH", d[p + 20:p + 34])
        lho, = struct.unpack("<I", d[p + 42:p + 46])
        name = d[p + 46:p + 46 + nl].decode()
        n2, x2 = struct.unpack("<HH", d[lho + 26:lho + 30])
        raw = d[lho + 30 + n2 + x2:lho + 30 + n2 + x2 + csize]
        assert method in (0, 8), (name, method)
        out[name] = zlib.decompress(raw, -15) if method == 8 else raw
        assert len(out[name]) == usize
        p += 46 + nl + xl + cl
    return out


def write(path, files):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_STORED) as z:
        for name, data in files.items():
            z.writestr(zipfile.ZipInfo(name, (2010, 1, 1, 0, 0, 0)), data)
