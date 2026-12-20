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
print('ok')
