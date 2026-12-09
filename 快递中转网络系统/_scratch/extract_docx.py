import docx, sys
d = docx.Document(r"C:\Users\ASUS\Desktop\数据结构课程设计说明.docx")
out=[]
for p in d.paragraphs:
    t=p.text.strip()
    if t: out.append(t)
body=d.element.body
for ti,tb in enumerate(d.tables):
    out.append(f"--- TABLE {ti} ---")
    for row in tb.rows:
        out.append(" | ".join(c.text.strip().replace("\n"," ") for c in row.cells))
sys.stdout.buffer.write("\n".join(out).encode("utf-8"))
