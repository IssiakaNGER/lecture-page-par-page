import sys, os
os.makedirs('tests/fixtures', exist_ok=True)
def pdf(path, title, pages, marker, outline=None):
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
    extra=""
    if outline:
        # Sommaire intégré (outline) : items chaînés First/Last/Next/Prev
        item_ids=[None]*len(outline)
        outlines_id=len(objs)+1+len(outline)
        for i,(t,pg) in enumerate(outline):
            parts=[f"/Title ({t})",f"/Parent {outlines_id} 0 R",
                   f"/Dest [{page_objs[pg-1]} 0 R /XYZ null null null]"]
            if i>0: parts.append(f"/Prev {len(objs)+i} 0 R")
            if i<len(outline)-1: parts.append(f"/Next {len(objs)+i+2} 0 R")
            item_ids[i]=obj("<< "+" ".join(parts)+" >>")
        oid=obj(f"<< /Type /Outlines /First {item_ids[0]} 0 R /Last {item_ids[-1]} 0 R /Count {len(outline)} >>")
        assert oid==outlines_id
        extra=f" /Outlines {oid} 0 R /PageMode /UseOutlines"
    catalog=obj(f"<< /Type /Catalog /Pages {pages_id} 0 R{extra} >>")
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
pdf('tests/fixtures/sommaire.pdf','Livre Avec Sommaire',6,'Delta',
    outline=[('Chapitre un',1),('Chapitre deux',4)])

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

# --- Fixtures formats v1.4.0 : images, TXT, Markdown, DOCX ---
import struct, zlib, zipfile
from xml.sax.saxutils import escape as xml_escape

def png(path, width, height, rgb):
    def chunk(kind, data):
        return (struct.pack('>I', len(data)) + kind + data
                + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff))
    raw = b''
    for y in range(height):
        row = bytearray()
        for x in range(width):
            shade = 235 if (x // 40 + y // 40) % 2 else 255
            row += bytes((min(rgb[0], shade), min(rgb[1], shade), min(rgb[2], shade)))
        raw += b'\x00' + bytes(row)
    data = (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw))
            + chunk(b'IEND', b''))
    open(path, 'wb').write(data)

os.makedirs('tests/fixtures/images', exist_ok=True)
png('tests/fixtures/images/page-1.png', 640, 880, (225, 240, 232))
png('tests/fixtures/images/page-2.png', 640, 880, (240, 232, 210))
png('tests/fixtures/images/page-10.png', 640, 880, (232, 225, 245))

SENTENCE = ("Lecture régulière, page après page, sans perdre le fil "
            "du gros livre que l'on avance chaque jour. ")
def paragraphs(marker, count=36):
    return [f"Paragraphe {i}. Mot repère {marker}{i}. " + SENTENCE * 7
            for i in range(1, count + 1)]

txt = ("Le café du matin et le mot zebreunique ouvrent ce livre texte.\n"
       "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\n\n"
       + "\n\n".join(paragraphs('txtrepere')))
open('tests/fixtures/livre.txt', 'wb').write(txt.encode('cp1252', errors='replace')
    if False else txt.encode('utf-8'))
# Variante Windows-1252 (accents) pour l'encodage
open('tests/fixtures/accents.txt', 'wb').write(
    "Le café crème brûlée, repère accentunique.\n\n".encode('cp1252')
    + ("\n\n".join(paragraphs('accent', 12))).encode('cp1252', errors='replace'))

md = """# Livre Markdown

Introduction avec **gras**, *italique*, [lien](https://example.org) et `code`.
Mot repère markdownunique et café.

<script>window.__xss = true;</script>
<img src="https://example.org/pixel.png" onerror="window.__xss = true" alt="pixel externe">

## Chapitre un

""" + "\n\n".join(paragraphs('mdrepere', 18)) + """

| Colonne | Valeur |
|---|---|
| Dosage | 10 mg |
| Fréquence | matin |

> Une citation calme pour relire.

```python
print("page par page")
```

## Chapitre deux

""" + "\n\n".join(paragraphs('mdsuite', 18)) + "\n"
open('tests/fixtures/livre.md', 'w', encoding='utf-8').write(md)

def docx(path, hostile=False):
    paras = []
    paras.append('<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>'
                 '<w:r><w:t>Manuel Word de démonstration</w:t></w:r></w:p>')
    paras.append('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'
                 '<w:r><w:t>Chapitre Word un</w:t></w:r></w:p>')
    paras.append('<w:p><w:r><w:t xml:space="preserve">Mot repère wordunique, café et </w:t></w:r>'
                 '<w:r><w:rPr><w:b/></w:rPr><w:t>texte en gras</w:t></w:r>'
                 '<w:r><w:t xml:space="preserve"> avec arabe بِسْمِ ٱللَّهِ.</w:t></w:r></w:p>')
    for text in paragraphs('wordrepere', 18):
        paras.append(f'<w:p><w:r><w:t xml:space="preserve">{xml_escape(text)}</w:t></w:r></w:p>')
    paras.append('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'
                 '<w:r><w:t>Chapitre Word deux</w:t></w:r></w:p>')
    paras.append('<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Dosage</w:t></w:r></w:p></w:tc>'
                 '<w:tc><w:p><w:r><w:t>10 mg le matin</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')
    paras.append('<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">'
                 '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
                 '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
                 '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
                 '<pic:nvPicPr><pic:cNvPr id="1" name="page.png" descr="Image du manuel"/></pic:nvPicPr>'
                 '<pic:blipFill><a:blip r:embed="rId5" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></pic:blipFill>'
                 '<pic:spPr><a:xfrm><a:ext cx="1828800" cy="2286000"/></a:xfrm></pic:spPr>'
                 '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>')
    for text in paragraphs('wordsuite', 18):
        paras.append(f'<w:p><w:r><w:t xml:space="preserve">{xml_escape(text)}</w:t></w:r></w:p>')
    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
      '<w:body>' + ''.join(paras) + '</w:body></w:document>')
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style>'
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>'
      '</w:styles>')
    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      '<Default Extension="xml" ContentType="application/xml"/>'
      '<Default Extension="png" ContentType="image/png"/>'
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
      '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
      '</Relationships>')
    doc_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>'
      '</Relationships>')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', rels)
        z.writestr('word/document.xml', document)
        z.writestr('word/styles.xml', styles)
        z.writestr('word/_rels/document.xml.rels', doc_rels)
        z.write('tests/fixtures/images/page-1.png', 'word/media/image1.png')
        if hostile:
            z.writestr('word/vbaProject.bin', b'macro hostile')

docx('tests/fixtures/livre.docx')
docx('tests/fixtures/hostile.docx', hostile=True)
open('tests/fixtures/ancien.doc', 'wb').write(
    bytes([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]) + b'\x00' * 512)
open('tests/fixtures/tableur.xlsx', 'wb').write(b'PK\x03\x04' + b'\x00' * 200)
print('fixtures formats ok')
