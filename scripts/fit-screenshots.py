#!/usr/bin/env python3
"""Porta le schermate del sito a 1680x960 (7:4), così nel riquadro non restano bande.

Uso: python3 scripts/fit-screenshots.py   (richiede Pillow)

Lavora su siteweb/screenshots/ e siteweb/screenshots/light/ e sovrascrive i file.
Un'immagine troppo alta viene tagliata in basso; una troppo bassa viene allungata ripetendo
l'ultima riga di pixel. Non deforma e non taglia ai lati.
"""

from pathlib import Path

from PIL import Image

WIDTH, HEIGHT = 1680, 960
ROOT = Path(__file__).resolve().parent.parent / "siteweb" / "screenshots"


def fit(path: Path) -> None:
    with Image.open(path) as source:
        image = source.convert("RGB")
    if image.size == (WIDTH, HEIGHT):
        return
    original = image.size
    height = round(image.width * HEIGHT / WIDTH)
    delta = height - image.height
    if delta <= 0:
        image = image.crop((0, 0, image.width, height))
    else:
        taller = Image.new("RGB", (image.width, height))
        taller.paste(image, (0, 0))
        last_row = image.crop((0, image.height - 1, image.width, image.height))
        taller.paste(last_row.resize((image.width, delta)), (0, image.height))
        image = taller
    image.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS).save(path, optimize=True)
    note = f"{-delta} px tagliati in basso" if delta < 0 else f"{delta} px aggiunti in basso"
    warning = "  <- controllala" if abs(delta) > height * 0.05 else ""
    print(f"{path.relative_to(ROOT)}: {original[0]}x{original[1]}, {note}{warning}")


if __name__ == "__main__":
    for file in sorted([*ROOT.glob("*.png"), *ROOT.glob("light/*.png")]):
        fit(file)
