"""Ресурсы exe: разобрать, поменять значки и описание, записать новой секцией в конец файла."""
import struct

RT_ICON, RT_GROUP_ICON, RT_VERSION = 3, 14, 16


def pad(data, n):
    return data + bytes(-len(data) % n)


def headers(d):
    pe = struct.unpack_from("<I", d, 60)[0]
    count, opt = struct.unpack_from("<H", d, pe + 6)[0], struct.unpack_from("<H", d, pe + 20)[0]
    return pe, count, pe + 24 + opt


def read(d):
    """{(тип, имя, язык): данные}; тип и имя — число или строка."""
    pe, count, table = headers(d)
    rva = struct.unpack_from("<I", d, pe + 24 + 112 + 16)[0]
    for i in range(count):
        size, va, raw_size, raw = struct.unpack_from("<IIII", d, table + 40 * i + 8)
        if va <= rva < va + max(size, raw_size):
            shift = raw - va
    base, out = rva + shift, {}

    def walk(offset, path):
        named, ids = struct.unpack_from("<HH", d, base + offset + 12)
        for i in range(named + ids):
            key, to = struct.unpack_from("<II", d, base + offset + 16 + 8 * i)
            if key >> 31:
                at = base + (key & 0x7FFFFFFF)
                key = bytes(d[at + 2:at + 2 + 2 * struct.unpack_from("<H", d, at)[0]]).decode("utf-16-le")
            if to >> 31:
                walk(to & 0x7FFFFFFF, path + (key,))
            else:
                data, size = struct.unpack_from("<II", d, base + to)
                out[path + (key,)] = bytes(d[data + shift:data + shift + size])
    walk(0, ())
    return out


def build(items, rva):
    tree = {}
    for (kind, name, lang), data in items.items():
        tree.setdefault(kind, {}).setdefault(name, {})[lang] = data
    order = lambda node: sorted(node, key=lambda k: (isinstance(k, int), k))
    dirs, queue, size = [], [tree], 0
    while queue:
        node = queue.pop(0)
        dirs.append((size, node))
        size += 16 + 8 * len(node)
        queue += [node[k] for k in order(node) if isinstance(node[k], dict)]
    where = {id(node): at for at, node in dirs}
    leaves = [(node, k) for _, node in dirs for k in order(node) if not isinstance(node[k], dict)]
    entry = {(id(n), k): size + 16 * i for i, (n, k) in enumerate(leaves)}
    strings, names = b"", {}
    for _, node in dirs:
        for k in node:
            if isinstance(k, str) and k not in names:
                names[k] = size + 16 * len(leaves) + len(strings)
                strings += struct.pack("<H", len(k)) + k.encode("utf-16-le")
    head = b""
    for _, node in dirs:
        keys = order(node)
        text = sum(isinstance(k, str) for k in keys)
        head += struct.pack("<IIHHHH", 0, 0, 0, 0, text, len(keys) - text)
        for k in keys:
            child = node[k]
            to = where[id(child)] | 1 << 31 if isinstance(child, dict) else entry[id(node), k]
            head += struct.pack("<II", names[k] | 1 << 31 if isinstance(k, str) else k, to)
    start = len(pad(bytes(size + 16 * len(leaves)) + strings, 8))
    table, blob = b"", b""
    for node, k in leaves:
        table += struct.pack("<IIII", rva + start + len(blob), len(node[k]), 0, 0)
        blob = pad(blob + node[k], 8)
    return pad(head + table + strings, 8) + blob


def set_icon(items, ico, groups):
    count = struct.unpack_from("<H", ico, 4)[0]
    first = max(k[1] for k in items if k[0] == RT_ICON) + 1
    group = ico[:6]
    for i in range(count):
        info = ico[6 + 16 * i:22 + 16 * i]
        size, at = struct.unpack_from("<II", info, 8)
        items[RT_ICON, first + i, 1033] = ico[at:at + size]
        group += info[:12] + struct.pack("<H", first + i)
    for key in [k for k in items if k[0] == RT_GROUP_ICON and k[1] in groups]:
        items[key] = group


def version_info(numbers, strings):
    def block(key, value=b"", text=False, children=b""):
        body = pad(bytes(6) + (key + "\0").encode("utf-16-le"), 4) + value
        body = pad(body, 4) + children if children else body
        return struct.pack("<HHH", len(body), len(value) // (2 if text else 1), int(text)) + body[6:]
    a, b, c, e = numbers
    fixed = struct.pack("<13I", 0xFEEF04BD, 0x10000, a << 16 | b, c << 16 | e, a << 16 | b, c << 16 | e, 0x3F, 0, 4, 1, 0, 0, 0)
    table = b"".join(pad(block(k, (v + "\0").encode("utf-16-le"), True), 4) for k, v in strings.items())
    info = pad(block("StringFileInfo", children=block("041904b0", children=table)), 4)
    info += block("VarFileInfo", children=block("Translation", struct.pack("<HH", 0x0419, 1200)))
    return block("VS_VERSION_INFO", fixed, children=info)


def write(d, items):
    """Старая секция остаётся в файле, но на неё больше ничего не указывает."""
    pe, count, table = headers(d)
    section, file = struct.unpack_from("<II", d, pe + 24 + 32)
    last = max(sum(struct.unpack_from("<II", d, table + 40 * i + 8)) for i in range(count))
    rva = -(-last // section) * section
    new = table + 40 * count
    assert new + 40 <= struct.unpack_from("<I", d, pe + 24 + 60)[0] and not any(d[new:new + 40]), "нет места в заголовке"
    data = build(items, rva)
    d = bytearray(pad(bytes(d), file))
    struct.pack_into("<8sIIIIIIHHI", d, new, b".rsrc2", len(data), rva, len(pad(data, file)), len(d), 0, 0, 0, 0, 0x40000040)
    struct.pack_into("<H", d, pe + 6, count + 1)
    struct.pack_into("<I", d, pe + 24 + 56, -(-(rva + len(data)) // section) * section)
    struct.pack_into("<II", d, pe + 24 + 112 + 16, rva, len(data))
    return d + pad(data, file)
