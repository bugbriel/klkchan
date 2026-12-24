"""Quita los metadatos de las fotos antes de guardarlas.

Las cámaras de teléfono anotan la ubicación GPS, la fecha y el modelo dentro del archivo: en un
foro con publicaciones anónimas eso delata al autor. La imagen en sí no se recomprime.
"""

_JPEG_DROP = {0xE1, 0xED, 0xFE}  # EXIF/XMP, IPTC y comentarios
_PNG_DROP = {b"eXIf", b"tEXt", b"zTXt", b"iTXt", b"tIME"}
_WEBP_DROP = {b"EXIF", b"XMP "}


def _orientation(segment: bytes) -> int:
    """Lee solo la orientación de un bloque EXIF (sin ella la foto saldría girada)."""
    if not segment.startswith(b"Exif\x00\x00"):
        return 1
    tiff = segment[6:]
    order = "little" if tiff[:2] == b"II" else "big"
    start = int.from_bytes(tiff[4:8], order)
    for i in range(int.from_bytes(tiff[start:start + 2], order)):
        entry = tiff[start + 2 + i * 12:start + 14 + i * 12]
        if len(entry) == 12 and int.from_bytes(entry[:2], order) == 0x0112:
            value = int.from_bytes(entry[8:10], order)
            return value if 1 <= value <= 8 else 1
    return 1


def _orientation_segment(value: int) -> bytes:
    exif = (b"Exif\x00\x00MM\x00\x2a\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01"
            + value.to_bytes(2, "big") + b"\x00\x00\x00\x00\x00\x00")
    return b"\xff\xe1" + (len(exif) + 2).to_bytes(2, "big") + exif


def _jpeg(data: bytes) -> bytes:
    out, orientation, pos = bytearray(), 1, 2
    while pos + 1 < len(data):
        if data[pos] != 0xFF:  # datos comprimidos: se copian hasta el próximo marcador
            end = data.find(b"\xff", pos)
            end = len(data) if end < 0 else end
            out += data[pos:end]
            pos = end
            continue
        marker = data[pos + 1]
        if marker == 0xFF:  # relleno
            pos += 1
        elif marker == 0x00 or 0xD0 <= marker <= 0xD7 or marker == 0x01:
            out += data[pos:pos + 2]
            pos += 2
        elif marker == 0xD9:  # fin de la imagen: lo que venga detrás no se guarda
            out += b"\xff\xd9"
            break
        else:
            size = int.from_bytes(data[pos + 2:pos + 4], "big")
            payload = data[pos + 4:pos + 2 + size]
            if marker == 0xE1:
                orientation = max(orientation, _orientation(payload))
            if marker not in _JPEG_DROP and not (marker == 0xE2 and payload.startswith(b"MPF\x00")):
                out += data[pos:pos + 2 + size]
            pos += 2 + max(size, 2)
    head = b"\xff\xd8" + (_orientation_segment(orientation) if orientation > 1 else b"")
    return head + bytes(out)


def _png(data: bytes) -> bytes:
    out, pos = bytearray(data[:8]), 8
    while pos + 8 <= len(data):
        end = pos + 12 + int.from_bytes(data[pos:pos + 4], "big")
        kind = data[pos + 4:pos + 8]
        if kind not in _PNG_DROP:
            out += data[pos:end]
        if kind == b"IEND":
            break
        pos = end
    else:
        out += data[pos:]
    return bytes(out)


def _webp(data: bytes) -> bytes:
    out, pos = bytearray(), 12
    while pos + 8 <= len(data):
        kind = data[pos:pos + 4]
        size = int.from_bytes(data[pos + 4:pos + 8], "little")
        end = pos + 8 + size + (size & 1)
        chunk = bytearray(data[pos:end])
        if kind == b"VP8X" and len(chunk) > 8:
            chunk[8] &= ~0x0C  # ya no hay EXIF ni XMP
        if kind not in _WEBP_DROP:
            out += chunk
        pos = end
    out += data[pos:]
    return b"RIFF" + (len(out) + 4).to_bytes(4, "little") + b"WEBP" + bytes(out)


def strip_metadata(data: bytes, ext: str) -> bytes:
    """`ext` es el formato ya verificado por su firma. El GIF no lleva estos datos de cámara."""
    clean = {"jpg": _jpeg, "png": _png, "webp": _webp}.get(ext)
    return clean(data) if clean else data
