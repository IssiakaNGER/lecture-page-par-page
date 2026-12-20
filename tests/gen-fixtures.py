import sys, os
os.makedirs('tests/fixtures', exist_ok=True)
def pdf(path, title, pages, marker):
    objs=[]
    def obj(s):
        objs.append(s.encode() if isinstance(s,str) else s); return len(objs)
    font=obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    page_ids=[]
    for i in range(1,pages+1):
        text=f"{title} - page {i}. {marker} Le mot Deaf apparait ici. Lecture page par page, un gros livre a la fois. " * 3
        stream=f"BT /F1 13 Tf 56 760 Td ({text}) Tj ET"
        content=obj(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
        page_ids.append((content,i))
    pages_obj_placeholder=None
    kids=[]
    page_objs=[]
    for content,i in page_ids:
        pid=obj(f"<< /Type /Page /Parent PAGESREF /MediaBox [0 0 595 842] /Contents {content} 0 R /Resources << /Font << /F1 {font} 0 R >> >> >>")
        page_objs.append(pid); kids.append(f"{pid} 0 R")
    pages_id=obj(f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {pages} >>")
    objs=[o.replace(b"PAGESREF", f"{pages_id} 0".encode()) for o in objs]
    catalog=obj(f"<< /Type /Catalog /Pages {pages_id} 0 R >>")
    out=b"%PDF-1.4\n"; offsets=[]
    for i,o in enumerate(objs,1):
        offsets.append(len(out)); out+=f"{i} 0 obj\n".encode()+o+b"\nendobj\n"
    xref=len(out)
    out+=f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode()
    for off in offsets: out+=f"{off:010d} 00000 n \n".encode()
    out+=f"trailer\n<< /Size {len(objs)+1} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    open(path,'wb').write(out)
pdf('tests/fixtures/livre-a.pdf','Tafseer Demo',12,'Alpha')
pdf('tests/fixtures/livre-b.pdf','Tafseer Demo',12,'Beta')
pdf('tests/fixtures/protocole.pdf','Protocole Medical',6,'Gamma')

# --- Fixtures arabes (v1.3.1) ---
# Police CID Identity-H sans programme de police embarqué : la table
# ToUnicode suffit à PDF.js pour extraire le texte, ce qui permet de
# simuler les façons dont les vrais PDF livrent l'arabe (ordre visuel
# dans le flux, formes de présentation, ligature, glyphes séparés
# positionnés, zone à usage privé) sans dépendance externe.
def pdf_cid(path, pages_lines):
    chars = sorted({c for lines in pages_lines for t, x, y in lines for c in t})
    cid = {c: i + 1 for i, c in enumerate(chars)}
    objs = []
    def obj(s):
        objs.append(s.encode() if isinstance(s, str) else s); return len(objs)
    def hexs(t):
        return ''.join(f"{cid[c]:04x}" for c in t)
    tu_text = ("/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n"
               "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n"
               "/CIDMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n"
               "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n")
    bf = [f"<{cid[c]:04x}> <{ord(c):04x}>" for c in chars]
    for i in range(0, len(bf), 100):
        chunk = bf[i:i + 100]
        tu_text += f"{len(chunk)} beginbfchar\n" + "\n".join(chunk) + "\nendbfchar\n"
    tu_text += "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend"
    tu = obj(f"<< /Length {len(tu_text)} >>\nstream\n{tu_text}\nendstream")
    fd = obj("<< /Type /FontDescriptor /FontName /FakeArabic /Flags 4 "
             "/FontBBox [0 -200 1000 900] /Ascent 800 /Descent -200 "
             "/CapHeight 700 /StemV 80 >>")
    widths = ' '.join(f"{cid[c]} [{600 if ord(c) > 127 else 500}]" for c in chars)
    cidfont = obj("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /FakeArabic "
                  "/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) "
                  f"/Supplement 0 >> /FontDescriptor {fd} 0 R /DW 600 /W [{widths}] >>")
    font = obj("<< /Type /Font /Subtype /Type0 /BaseFont /FakeArabic "
               f"/Encoding /Identity-H /DescendantFonts [{cidfont} 0 R] "
               f"/ToUnicode {tu} 0 R >>")
    content_ids = []
    for lines in pages_lines:
        stream = ''.join(
            f"BT /F1 16 Tf {x} {y} Td <{hexs(t)}> Tj ET\n" for t, x, y in lines)
        content_ids.append(obj(f"<< /Length {len(stream)} >>\nstream\n{stream}endstream"))
    kids = []
    for content in content_ids:
        pid = obj(f"<< /Type /Page /Parent PAGESREF /MediaBox [0 0 595 842] "
                  f"/Contents {content} 0 R /Resources << /Font << /F1 {font} 0 R >> >> >>")
        kids.append(f"{pid} 0 R")
    pages_id = obj(f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>")
    objs = [o.replace(b"PAGESREF", f"{pages_id} 0".encode()) for o in objs]
    catalog = obj(f"<< /Type /Catalog /Pages {pages_id} 0 R >>")
    out = b"%PDF-1.4\n"; offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out)); out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += (f"trailer\n<< /Size {len(objs) + 1} /Root {catalog} 0 R >>\n"
            f"startxref\n{xref}\n%%EOF").encode()
    open(path, 'wb').write(out)

FILLER = " and the word Deaf appears in this English commentary line."
# Dans le flux d'un vrai PDF, l'arabe est dessiné en ordre visuel
# (inversé) ; PDF.js le remet en ordre logique à l'extraction.
pdf_cid('tests/fixtures/arabe.pdf', [
    # 1 : vocalisé complet, alef wasla, alef suscrit
    [("Verse " + "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ"[::-1] + FILLER, 56, 760)],
    # 2 : formes de présentation
    [("Verse " + "ﺑﺴﻢ ﷲ"[::-1] + FILLER, 56, 760)],
    # 3 : ligature Basmala d'un seul glyphe
    [("Verse ﷽" + FILLER, 56, 760)],
    # 4 : glyphes séparés positionnés visuellement dans une ligne anglaise
    [("Verse ", 56, 760), ("ب", 320, 760), ("س", 300, 760), ("م", 280, 760),
     (" end" + FILLER, 340, 760)],
    # 5 : arabe livré en ordre visuel jusque dans le fragment extrait
    [("Verse بسم" + FILLER, 56, 760)],
    # 6 : variantes (ة ى ئ ؤ), tatweel, lettres espacées, RLM
    [("Words " + "مدرسة على سئل مؤمن"[::-1] + FILLER, 56, 760),
     ("More " + "بســـم"[::-1] + " and " + "ب س م"[::-1]
      + " in this English commentary line.", 56, 720)],
])
# Arabe en glyphes zone à usage privé : aucun texte arabe extractible.
pdf_cid('tests/fixtures/pua.pdf', [
    [("Quoted verse: " + ''.join(chr(0xE001 + i) for i in range(30))
      + " Deaf.", 56, 760)],
])
print('ok')
