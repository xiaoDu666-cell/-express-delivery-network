import sys, os
p = r"C:\Users\ASUS\Desktop\未命名1(1).cpp"
b = open(p,"rb").read()
print("bytes:", len(b))
for enc in ("utf-8","gbk","gb18030","big5"):
    try:
        s = b.decode(enc)
        print("DECODED WITH", enc)
        sys.stdout.buffer.write(s.encode("utf-8"))
        break
    except Exception as e:
        print("fail", enc, e)
